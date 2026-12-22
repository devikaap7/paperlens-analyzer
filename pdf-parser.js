/**
 * Column-aware academic PDF parser powered by bundled PDF.js.
 * Works cleanly both over HTTP/HTTPS (Web Worker) and offline file:// (script fallback).
 */
(function (global) {
  let workerReadyPromise = null;

  function ensurePdfJs() {
    if (!global.pdfjsLib) {
      throw new Error('PDF.js failed to load. Check that vendor/pdf.min.js is present.');
    }
    if (workerReadyPromise) return workerReadyPromise;

    if (global.location && global.location.protocol === 'file:') {
      // Load worker script directly into global scope so PDF.js uses its same-origin fake worker cleanly on file://
      if (global.pdfjsWorker) {
        workerReadyPromise = Promise.resolve();
        return workerReadyPromise;
      }
      workerReadyPromise = new Promise((resolve) => {
        const s = document.createElement('script');
        s.src = 'vendor/pdf.worker.min.js';
        s.onload = () => resolve();
        s.onerror = () => {
          // Proceed anyway; PDF.js will try workerSrc fallback
          global.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
          resolve();
        };
        document.head.appendChild(s);
      });
      return workerReadyPromise;
    }

    global.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
    workerReadyPromise = Promise.resolve();
    return workerReadyPromise;
  }

  function median(nums) {
    if (!nums.length) return 0;
    const sorted = [...nums].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }

  /**
   * Groups raw PDF.js text items into horizontal visual lines while preserving font metrics and column positions.
   */
  function itemsToLines(items, styles, pageWidth, medianFontSize) {
    const tokens = [];
    for (const item of items) {
      if (!item || typeof item.str !== 'string') continue;
      const text = item.str.replace(/\u00A0/g, ' ');
      if (!text.trim()) continue;
      const tr = item.transform || [1, 0, 0, 1, 0, 0];
      const fontSize = Math.max(Math.abs(tr[0]), Math.abs(tr[3]), item.height || 0, 1);
      const x = tr[4];
      const y = tr[5];
      const w = item.width || Math.max(text.length * fontSize * 0.45, 1);
      const fontFamily = (styles && item.fontName && styles[item.fontName] && styles[item.fontName].fontFamily) || '';
      const fontNameLower = `${item.fontName || ''} ${fontFamily}`.toLowerCase();
      const isBold = /bold|black|heavy|semibold|demi|medi|\bb\b/.test(fontNameLower);
      tokens.push({ str: text, x, y, w, x2: x + w, fontSize, isBold });
    }

    if (!tokens.length) return [];

    // Detect two-column layout via vertical empty-gutter projection across [0.42W, 0.58W].
    // This handles ragged-right left columns and short trailing right columns cleanly.
    const bandTol = Math.max(medianFontSize * 0.5, 3.5);
    const sortedByY = [...tokens].sort((a, b) => b.y - a.y || a.x - b.x);
    const bands = [];
    for (const tok of sortedByY) {
      let band = bands[bands.length - 1];
      if (!band || Math.abs(band.y - tok.y) > bandTol) {
        band = { y: tok.y, tokens: [tok] };
        bands.push(band);
      } else {
        band.tokens.push(tok);
      }
    }

    const searchMin = Math.floor(pageWidth * 0.40);
    const searchMax = Math.ceil(pageWidth * 0.60);
    const minGutterWidth = Math.max(13, medianFontSize * 1.45);
    const gutterScores = [];
    let bestX = pageWidth * 0.5;
    let bestCount = 0;

    // Exclude top-most full-width header/title bands and tiny footer page numbers from gutter scoring
    const bodyBands = bands.filter((b) => {
      const span = Math.max(...b.tokens.map((t) => t.x2)) - Math.min(...b.tokens.map((t) => t.x));
      return span > pageWidth * 0.12;
    });

    for (let x = searchMin; x <= searchMax; x += 2) {
      let leftOnly = 0;
      let rightOnly = 0;
      let bothClean = 0;
      let crosses = 0;
      for (const b of bodyBands) {
        const hasLeft = b.tokens.some((t) => t.x2 <= x - minGutterWidth / 2);
        const hasRight = b.tokens.some((t) => t.x >= x + minGutterWidth / 2);
        const cross = b.tokens.some((t) => t.x < x + minGutterWidth / 2 && t.x2 > x - minGutterWidth / 2);
        if (cross) crosses++;
        else if (hasLeft && hasRight) bothClean++;
        else if (hasLeft) leftOnly++;
        else if (hasRight) rightOnly++;
      }
      const totalValid = bothClean + leftOnly + rightOnly;
      // Score strongly favors a clean vertical gap with tokens strictly on both sides across the page
      const score = bothClean * 3 + Math.min(leftOnly, rightOnly) - crosses * 1.4;
      gutterScores.push({ x, score, bothClean, leftOnly, rightOnly, crosses, totalValid });
      if (score > bestCount) {
        bestCount = score;
        bestX = x;
      }
    }

    const best = gutterScores.find((g) => g.x === bestX) || { bothClean: 0, leftOnly: 0, rightOnly: 0, crosses: 99, totalValid: 1 };
    const isTwoCol =
      best.bothClean >= 3 &&
      (best.bothClean + best.leftOnly + best.rightOnly) >= Math.max(6, bodyBands.length * 0.45) &&
      best.crosses <= Math.max(12, Math.floor(bodyBands.length * 0.45));
    const gutterX = isTwoCol ? bestX : pageWidth * 0.5;
    const gutterCandidates = isTwoCol
      ? bodyBands.filter((b) => {
          const hasLeft = b.tokens.some((t) => t.x2 <= gutterX - minGutterWidth / 2);
          const hasRight = b.tokens.some((t) => t.x >= gutterX + minGutterWidth / 2);
          const cross = b.tokens.some((t) => t.x < gutterX + minGutterWidth / 2 && t.x2 > gutterX - minGutterWidth / 2);
          return !cross && (hasLeft || hasRight);
        }).map((b) => ({ y: b.y, gapMid: gutterX }))
      : [];

    function buildColumnLines(colTokens) {
      if (!colTokens.length) return [];
      const sorted = [...colTokens].sort((a, b) => b.y - a.y || a.x - b.x);
      const rawLines = [];
      for (const tok of sorted) {
        let line = rawLines[rawLines.length - 1];
        if (!line || Math.abs(line.y - tok.y) > Math.max(tok.fontSize * 0.52, 3.2)) {
          line = { y: tok.y, tokens: [tok] };
          rawLines.push(line);
        } else {
          line.tokens.push(tok);
        }
      }

      return rawLines.map((rl) => {
        const ordered = rl.tokens.sort((a, b) => a.x - b.x);
        let text = '';
        for (let i = 0; i < ordered.length; i++) {
          const cur = ordered[i];
          if (i === 0) {
            text += cur.str;
          } else {
            const prev = ordered[i - 1];
            const gap = cur.x - prev.x2;
            const spaceThresh = Math.min(cur.fontSize, prev.fontSize) * 0.16;
            const needsSpace =
              gap > spaceThresh &&
              !/\s$/.test(text) &&
              !/^\s/.test(cur.str) &&
              !/^[,.;:!?%)\]]/.test(cur.str);
            text += (needsSpace ? ' ' : '') + cur.str;
          }
        }
        const avgFont = ordered.reduce((s, t) => s + t.fontSize * t.str.length, 0) /
          Math.max(1, ordered.reduce((s, t) => s + t.str.length, 0));
        const boldChars = ordered.filter((t) => t.isBold).reduce((s, t) => s + t.str.trim().length, 0);
        const totalChars = Math.max(1, ordered.reduce((s, t) => s + t.str.trim().length, 0));
        return {
          text: text.replace(/\s+/g, ' ').trim(),
          y: rl.y,
          x: ordered[0].x,
          x2: ordered[ordered.length - 1].x2,
          fontSize: Number(avgFont.toFixed(2)),
          fontRatio: Number((avgFont / Math.max(1, medianFontSize)).toFixed(2)),
          isBold: boldChars / totalChars > 0.55
        };
      }).filter((l) => {
        if (!l.text.length) return false;
        // Drop orphaned superscript clusters floating above author lines (e.g., "1 2")
        if (l.fontRatio < 0.78 && /^[\d\s,†‡∗*]+$/.test(l.text) && l.text.length <= 12) return false;
        return true;
      });
    }

    if (!isTwoCol) {
      return buildColumnLines(tokens);
    }

    // Separate full-width top/bottom lines (title, authors, abstract) from left & right columns
    const splitYs = gutterCandidates.map((g) => g.y);
    const highestSplitY = Math.max(...splitYs);
    const lowestSplitY = Math.min(...splitYs);

    const topFull = [];
    const leftCol = [];
    const rightCol = [];
    const bottomFull = [];

    // Re-group tokens by band to keep full-width lines intact
    for (const band of bands) {
      const minX = Math.min(...band.tokens.map((t) => t.x));
      const maxX = Math.max(...band.tokens.map((t) => t.x2));
      const crossesGutter = minX < gutterX - pageWidth * 0.08 && maxX > gutterX + pageWidth * 0.08;
      const bandHasGapAtGutter = (() => {
        const sx = [...band.tokens].sort((a, b) => a.x - b.x);
        for (let i = 0; i < sx.length - 1; i++) {
          if (sx[i].x2 <= gutterX + 10 && sx[i + 1].x >= gutterX - 10 && sx[i + 1].x - sx[i].x2 > medianFontSize * 0.9) {
            return true;
          }
        }
        return false;
      })();

      if (band.y > highestSplitY + medianFontSize * 0.8) {
        topFull.push(...band.tokens);
        continue;
      }
      if (band.y < lowestSplitY - medianFontSize * 1.4 && (crossesGutter && !bandHasGapAtGutter)) {
        bottomFull.push(...band.tokens);
        continue;
      }
      if (crossesGutter && !bandHasGapAtGutter && band.y >= highestSplitY - medianFontSize * 4) {
        topFull.push(...band.tokens);
        continue;
      }
      for (const tok of band.tokens) {
        const midX = (tok.x + tok.x2) / 2;
        if (midX <= gutterX) leftCol.push(tok);
        else rightCol.push(tok);
      }
    }

    return [
      ...buildColumnLines(topFull),
      ...buildColumnLines(leftCol),
      ...buildColumnLines(rightCol),
      ...buildColumnLines(bottomFull)
    ];
  }

  function stripRepeatingHeadersFooters(pages) {
    if (pages.length < 3) return pages;
    const edgeFreq = new Map();
    for (const p of pages) {
      const candidates = [...p.lines.slice(0, 2), ...p.lines.slice(-2)];
      const seen = new Set();
      for (const l of candidates) {
        const key = l.text.replace(/\d+/g, '#').trim().toLowerCase();
        if (key.length >= 4 && key.length <= 90 && !seen.has(key)) {
          seen.add(key);
          edgeFreq.set(key, (edgeFreq.get(key) || 0) + 1);
        }
      }
    }
    const threshold = Math.max(2, Math.floor(pages.length * 0.55));
    return pages.map((p) => {
      const total = p.lines.length;
      return {
        ...p,
        lines: p.lines.filter((l, idx) => {
          const isEdge = idx < 2 || idx >= total - 2;
          if (!isEdge) return true;
          const key = l.text.replace(/\d+/g, '#').trim().toLowerCase();
          return (edgeFreq.get(key) || 0) < threshold;
        })
      };
    });
  }

  async function parsePdfFile(fileOrBuffer, onProgress) {
    await ensurePdfJs();
    const arrayBuffer = fileOrBuffer instanceof ArrayBuffer
      ? fileOrBuffer.slice(0)
      : await fileOrBuffer.arrayBuffer();

    const loadingTask = global.pdfjsLib.getDocument({
      data: new Uint8Array(arrayBuffer),
      verbosity: 0
    });

    let pdfDoc;
    try {
      pdfDoc = await loadingTask.promise;
    } catch (err) {
      if (err && err.name === 'PasswordException') {
        throw new Error('This PDF is password-protected and cannot be read locally.');
      }
      if (err && err.name === 'InvalidPDFException') {
        throw new Error('Invalid or corrupted PDF file. Please try another PDF.');
      }
      throw err;
    }
    const totalPages = pdfDoc.numPages;

    const rawPagesData = [];
    const fontSamples = [];

    for (let i = 1; i <= totalPages; i++) {
      if (onProgress) onProgress({ stage: 'Reading PDF pages', current: i, total: totalPages });
      const page = await pdfDoc.getPage(i);
      const viewport = page.getViewport({ scale: 1 });
      const textContent = await page.getTextContent({ normalizeWhitespace: true });
      const items = textContent.items || [];
      for (const item of items) {
        if (item.str && item.str.trim().length > 2) {
          const tr = item.transform || [1, 0, 0, 1, 0, 0];
          const fs = Math.max(Math.abs(tr[0]), Math.abs(tr[3]), item.height || 0);
          if (fs > 4 && fs < 36) fontSamples.push(fs);
        }
      }
      rawPagesData.push({
        pageNumber: i,
        width: viewport.width,
        height: viewport.height,
        items,
        styles: textContent.styles || {}
      });
    }

    const medianFont = fontSamples.length ? median(fontSamples) : 10;
    const pages = rawPagesData.map((p) => ({
      pageNumber: p.pageNumber,
      width: p.width,
      height: p.height,
      lines: itemsToLines(p.items, p.styles, p.width, medianFont)
    }));

    const cleanedPages = stripRepeatingHeadersFooters(pages);
    return {
      pdfDoc,
      arrayBuffer,
      pages: cleanedPages,
      medianFontSize: Number(medianFont.toFixed(2))
    };
  }

  function parseRawText(rawText, titleHint) {
    const blocks = rawText.replace(/\r\n/g, '\n').split(/\n{2,}/);
    const pages = [];
    const linesPerPage = 42;
    const allLines = [];
    const headingCheckRe = /^(?:abstract|introduction|methodology|methods?|datasets?|data|results?|experiments?|evaluation|limitations?|discussion|future\s+work|future\s+scope|conclusion|references?)\b/i;

    let assignedTitle = false;
    if (titleHint && titleHint.trim()) {
      allLines.push({ text: titleHint.trim(), fontSize: 15, fontRatio: 1.5, isBold: true });
      assignedTitle = true;
    }

    for (const block of blocks) {
      const subLines = block.split('\n').map((s) => s.trim()).filter(Boolean);
      for (const s of subLines) {
        const isLikelyHeading =
          s.length < 75 &&
          !/[.,;]$/.test(s) &&
          (headingCheckRe.test(s) || /^\d+(?:\.\d+)*\.?\s+[A-Z]/.test(s));

        if (!assignedTitle && !isLikelyHeading && s.length >= 6 && s.length <= 160) {
          allLines.push({
            text: s,
            fontSize: 15,
            fontRatio: 1.5,
            isBold: true
          });
          assignedTitle = true;
        } else {
          allLines.push({
            text: s,
            fontSize: isLikelyHeading ? 11.5 : 10,
            fontRatio: isLikelyHeading ? 1.15 : 1.0,
            isBold: isLikelyHeading
          });
        }
      }
      allLines.push({ text: '', fontSize: 10, fontRatio: 1, isBold: false });
    }

    for (let i = 0; i < allLines.length; i += linesPerPage) {
      pages.push({
        pageNumber: Math.floor(i / linesPerPage) + 1,
        width: 612,
        height: 792,
        lines: allLines.slice(i, i + linesPerPage)
      });
    }

    return pages.length ? pages : [{ pageNumber: 1, width: 612, height: 792, lines: [] }];
  }

  global.PaperLensPDF = {
    parsePdfFile,
    parseRawText,
    ensurePdfJs
  };
})(window);
