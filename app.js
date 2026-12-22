/**
 * PaperLens — Standard Interactive Research Paper Workbench
 */
(function () {
  const { LENSES, LENS_MAP, DEFAULT_ORDER, STORAGE_KEYS } = window.PaperLensConfig;
  const { parsePdfFile, parseRawText } = window.PaperLensPDF;
  const { analyzePages, recomputeDerived } = window.PaperLensExtractor;
  const SAMPLES = window.PaperLensSamples || [];
  const AI = window.PaperLensAI;

  const VALID_VIEWS = new Set(['grid', 'board', 'reader']);

  const state = {
    papers: [],
    activePaperId: null,
    mode: 'landing', // 'landing' | 'workspace' | 'compare'
    viewMode: loadViewMode(),
    searchQuery: '',
    inspectorOpen: false,
    inspectorTab: 'pdf', // 'pdf' | 'text'
    inspectorPage: 1,
    inspectorZoom: 1.0,
    inspectorHighlight: '',
    activeRenderTask: null,
    expandedLenses: new Set(),
    abstractRawExpanded: false,
    activeNoteLens: null,
    editingSnippetId: null,
    otherExpanded: false,
    compareA: null,
    compareB: null,
    dragPayload: null,
    undoAction: null,
    toastTimer: null,
    globalDragDepth: 0
  };

  const pdfDocCache = new Map();

  function $(id) {
    return document.getElementById(id);
  }

  function loadStorage(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v ? JSON.parse(v) : fallback;
    } catch {
      return fallback;
    }
  }

  function loadViewMode() {
    const v = loadStorage(STORAGE_KEYS.viewMode, 'grid');
    return VALID_VIEWS.has(v) ? v : 'grid';
  }

  function saveLibrary() {
    try {
      const trimmed = state.papers.slice(0, 18).map((p) => ({
        ...p,
        pageTexts: (p.pageTexts || []).slice(0, 25).map((pg) => ({
          pageNumber: pg.pageNumber,
          text: pg.text.slice(0, 14000)
        }))
      }));
      localStorage.setItem(STORAGE_KEYS.library, JSON.stringify(trimmed));
    } catch {
      // Silently handle storage quota limit
    }
    updateLibraryBadge();
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function highlightQuery(text, query) {
    const safe = escapeHtml(text);
    const q = (query || '').trim();
    if (!q || q.length < 2) return safe;
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return safe.replace(new RegExp(`(${escaped})`, 'gi'), '<mark>$1</mark>');
  }

  function getActivePaper() {
    return state.papers.find((p) => p.id === state.activePaperId) || null;
  }

  function getLensColors(lens) {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    return {
      fg: isDark ? lens.darkColor : lens.color,
      soft: isDark ? lens.darkSoft : lens.colorSoft
    };
  }

  function showToast(msg, undoFn = null) {
    const toast = $('toast');
    $('toastMessage').textContent = msg;
    const undoBtn = $('toastUndoBtn');
    state.undoAction = undoFn;
    undoBtn.classList.toggle('hidden', !undoFn);
    toast.classList.remove('hidden');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      toast.classList.add('hidden');
      state.undoAction = null;
    }, undoFn ? 5200 : 3200);
  }

  function clonePaperData(paper) {
    return JSON.parse(JSON.stringify({
      order: paper.order,
      sections: paper.sections,
      other: paper.other,
      summaries: paper.summaries,
      status: paper.status
    }));
  }

  function restorePaperSnapshot(paper, snap) {
    paper.order = snap.order;
    paper.sections = snap.sections;
    paper.other = snap.other;
    paper.summaries = snap.summaries;
    paper.status = snap.status;
    recomputeDerived(paper);
    saveLibrary();
    renderWorkspace();
  }

  function updateLibraryBadge() {
    $('libraryCount').textContent = String(state.papers.length);
  }

  function updateAiStatusUi() {
    const cfg = AI.loadConfig();
    const hasKey = Boolean(cfg.apiKey && cfg.apiKey.trim());
    $('aiStatusDot').classList.toggle('hidden', !hasKey);
    const enhanceBtn = $('enhanceAiBtn');
    if (enhanceBtn) enhanceBtn.classList.toggle('hidden', !hasKey);
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(STORAGE_KEYS.theme, JSON.stringify(theme));
    } catch { /* ignore */ }
    renderLandingDecor();
    if (state.mode === 'workspace') renderWorkspace();
    if (state.mode === 'compare') renderCompare();
  }

  function toggleTheme() {
    const cur = document.documentElement.getAttribute('data-theme') || 'light';
    applyTheme(cur === 'light' ? 'dark' : 'light');
  }

  function setMode(mode) {
    state.mode = mode;
    $('landingView').classList.toggle('hidden', mode !== 'landing');
    $('workspaceView').classList.toggle('hidden', mode !== 'workspace');
    $('compareView').classList.toggle('hidden', mode !== 'compare');
    $('newPdfBtn').classList.toggle('hidden', mode === 'landing');
    $('navAnalyzeBtn').classList.toggle('active', mode !== 'compare');
    $('compareToggleBtn').classList.toggle('active', mode === 'compare');

    if (mode === 'workspace') {
      renderWorkspace();
      if (state.inspectorOpen) renderInspector();
    } else if (mode === 'compare') {
      ensureCompareSelection();
      renderCompare();
    }
  }

  // ---------------- Landing Decor & Samples ----------------
  function renderLandingDecor() {
    $('lensPreviewPills').innerHTML = LENSES.map((l) => {
      const c = getLensColors(l);
      return `
        <div class="overview-card" style="--pill-bg:${c.soft};--pill-fg:${c.fg};">
          <div class="overview-icon">${l.icon}</div>
          <div class="overview-title">${escapeHtml(l.title)}</div>
        </div>
      `;
    }).join('');

    const samplesGrid = $('samplesGrid');
    samplesGrid.innerHTML = SAMPLES.map((s) => `
      <article class="sample-card">
        <div>
          <h3 class="sample-title">${escapeHtml(s.label)}</h3>
          <div class="sample-domain">${escapeHtml(s.domain)}</div>
        </div>
        <div class="sample-actions">
          <button type="button" class="sample-open-btn" data-sample-btn="${escapeHtml(s.id)}">Try sample →</button>
          ${s.realPdfPath
            ? `<a class="sample-pdf-link" href="${escapeHtml(s.realPdfPath)}" download="${escapeHtml(s.fileName)}" title="Download PDF to test drag-and-drop">Download PDF</a>`
            : `<span class="sample-pdf-link">Built-in</span>`}
        </div>
      </article>
    `).join('');

    samplesGrid.querySelectorAll('[data-sample-btn]').forEach((btn) => {
      btn.addEventListener('click', () => loadSamplePaper(btn.getAttribute('data-sample-btn')));
    });
  }

  function loadSamplePaper(sampleId) {
    const sample = SAMPLES.find((s) => s.id === sampleId);
    if (!sample) return;

    const existing = state.papers.find((p) => p.id === sample.id);
    if (existing) {
      state.activePaperId = existing.id;
      state.inspectorPage = 1;
      state.inspectorHighlight = '';
      state.abstractRawExpanded = false;
      setMode('workspace');
      showToast(`Opened sample: ${sample.label}`);
      return;
    }

    const paper = analyzePages(sample.pages, {
      id: sample.id,
      fileName: sample.fileName,
      isSample: true,
      sampleBadge: sample.realPdfPath || '',
      hasPdfBinary: Boolean(sample.realPdfPath)
    });
    state.papers.unshift(paper);
    state.activePaperId = paper.id;
    state.inspectorPage = 1;
    state.inspectorHighlight = '';
    state.abstractRawExpanded = false;
    saveLibrary();
    setMode('workspace');
    showToast(`Analyzed sample paper: ${sample.label}`);
  }

  // ---------------- PDF / Text Ingestion ----------------
  function setParsingProgress(active, stage = '', pct = 0, meta = '') {
    if (!active) {
      $('dropZoneIdle').classList.remove('hidden');
      $('dropZoneProgress').classList.add('hidden');
      $('globalProgressBar').classList.add('hidden');
      return;
    }
    const widthPct = `${Math.max(6, Math.min(100, pct))}%`;
    if (state.mode === 'landing') {
      $('dropZoneIdle').classList.add('hidden');
      $('dropZoneProgress').classList.remove('hidden');
      $('globalProgressBar').classList.add('hidden');
      $('progressStageText').textContent = stage;
      $('progressBarFill').style.width = widthPct;
      $('progressMetaText').textContent = meta;
    } else {
      $('globalProgressBar').classList.remove('hidden');
      $('globalProgressText').textContent = meta ? `${stage} (${meta})` : stage;
      $('globalProgressFill').style.width = widthPct;
    }
  }

  async function handlePdfFiles(fileList) {
    const files = Array.from(fileList || []).filter(
      (f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name)
    );
    if (!files.length) {
      showToast('Please select a valid PDF file (.pdf).');
      return;
    }

    setParsingProgress(true, `Opening ${files[0].name}…`, 10, `1 / ${files.length}`);

    let lastLoaded = null;
    let duplicateHit = false;
    try {
      for (let idx = 0; idx < files.length; idx++) {
        const file = files[idx];
        const parsed = await parsePdfFile(file, (prog) => {
          const pct = 12 + Math.round(((idx + prog.current / Math.max(1, prog.total)) / files.length) * 76);
          setParsingProgress(
            true,
            `Reading ${file.name}…`,
            pct,
            `Page ${prog.current} of ${prog.total}`
          );
        });

        setParsingProgress(true, `Organizing sections…`, 92, file.name);
        const paper = analyzePages(parsed.pages, {
          fileName: file.name,
          isSample: false,
          hasPdfBinary: true
        });

        // Deduplicate if user re-drops the exact same non-sample PDF
        const dup = state.papers.find((p) =>
          !p.isSample &&
          p.fileName === paper.fileName &&
          p.metadata.wordCount === paper.metadata.wordCount &&
          p.metadata.pageCount === paper.metadata.pageCount
        );
        if (dup) {
          pdfDocCache.set(dup.id, parsed.pdfDoc);
          lastLoaded = dup;
          duplicateHit = true;
        } else {
          pdfDocCache.set(paper.id, parsed.pdfDoc);
          state.papers.unshift(paper);
          lastLoaded = paper;
        }
      }

      saveLibrary();
      if (lastLoaded) {
        state.activePaperId = lastLoaded.id;
        state.inspectorPage = 1;
        state.inspectorHighlight = '';
        state.abstractRawExpanded = false;
        state.searchQuery = '';
        $('searchInput').value = '';
        setMode('workspace');
        const foundCount = DEFAULT_ORDER.filter((l) => lastLoaded.sections[l]?.length > 0).length;
        if (duplicateHit && files.length === 1) {
          showToast(`Opened existing analysis for "${lastLoaded.fileName}"`);
        } else if (lastLoaded.isLikelyScanned) {
          showToast('This PDF appears to be scanned/image-only (no selectable text).');
        } else {
          showToast(
            files.length > 1
              ? `Analyzed ${files.length} PDFs · Opened "${lastLoaded.metadata.title.slice(0, 38)}"`
              : `Found ${foundCount}/6 sections across ${lastLoaded.metadata.pageCount} page${lastLoaded.metadata.pageCount === 1 ? '' : 's'}`
          );
        }
      }
    } catch (err) {
      console.error(err);
      showToast(err?.message || 'Could not read PDF file. Check if it is corrupted or encrypted.');
    } finally {
      setParsingProgress(false);
      $('pdfFileInput').value = '';
    }
  }

  function handleAnalyzePastedText() {
    const title = $('pasteTitleInput').value.trim();
    const raw = $('pasteContentInput').value.trim();
    if (raw.length < 40) {
      showToast('Paste at least a short paragraph of paper text.');
      return;
    }
    const pages = parseRawText(raw, title);
    const paper = analyzePages(pages, {
      fileName: title ? `${title.slice(0, 36)}.txt` : 'Pasted paper.txt',
      isSample: false,
      hasPdfBinary: false
    });
    state.papers.unshift(paper);
    state.activePaperId = paper.id;
    state.inspectorPage = 1;
    state.inspectorHighlight = '';
    state.abstractRawExpanded = false;
    saveLibrary();
    closeModal('pasteModal');
    $('pasteTitleInput').value = '';
    $('pasteContentInput').value = '';
    setMode('workspace');
    showToast('Analyzed pasted text');
  }

  // ---------------- Workspace Rendering ----------------
  function renderWorkspace() {
    const paper = getActivePaper();
    if (!paper) {
      setMode('landing');
      return;
    }

    $('workspaceView').classList.toggle('inspector-open', state.inspectorOpen);
    $('pdfInspector').classList.toggle('hidden', !state.inspectorOpen);

    // Warning banner for scanned or non-standard PDFs
    const banner = $('paperWarningBanner');
    const foundCount = DEFAULT_ORDER.filter((id) => (paper.sections[id] || []).length > 0).length;
    if (paper.isLikelyScanned) {
      banner.textContent = 'This PDF appears to be scanned or image-only with no selectable text layer. Upload an OCR-processed PDF or use Paste Text.';
      banner.classList.remove('hidden');
    } else if (foundCount === 0) {
      banner.textContent = 'No standard research headings were detected in this PDF. Open "Other Extracted Sentences" below to review and drag text into any section.';
      banner.classList.remove('hidden');
    } else {
      banner.classList.add('hidden');
    }

    // Header metadata
    const m = paper.metadata;
    $('paperOriginBadge').textContent = paper.isSample ? 'Sample Paper' : (paper.hasPdfBinary ? 'Local PDF' : 'Pasted Text');
    const venueBadge = $('paperVenueBadge');
    if (m.venue || m.year) {
      venueBadge.textContent = [m.venue, m.year].filter(Boolean).join(' · ');
      venueBadge.classList.remove('hidden');
    } else {
      venueBadge.classList.add('hidden');
    }
    $('paperAiBadge').classList.toggle('hidden', !paper.aiEnhanced);

    $('paperTitle').textContent = m.title;
    $('paperAuthors').textContent = m.authors;

    const metaChips = [
      `<span class="meta-chip">${m.pageCount} pg</span>`,
      `<span class="meta-chip">${m.wordCount.toLocaleString()} words</span>`,
      `<span class="meta-chip">~${m.readTimeMin} min read</span>`
    ];
    if (m.figureCount) metaChips.push(`<span class="meta-chip">${m.figureCount} fig${m.figureCount > 1 ? 's' : ''}</span>`);
    if (m.tableCount) metaChips.push(`<span class="meta-chip">${m.tableCount} tbl${m.tableCount > 1 ? 's' : ''}</span>`);
    if (m.refCount) metaChips.push(`<span class="meta-chip">${m.refCount} refs</span>`);
    if (m.arxiv) {
      metaChips.push(`<span class="meta-chip"><a href="https://arxiv.org/abs/${encodeURIComponent(m.arxiv)}" target="_blank" rel="noopener noreferrer">arXiv:${escapeHtml(m.arxiv)}</a></span>`);
    } else if (m.doi) {
      metaChips.push(`<span class="meta-chip"><a href="https://doi.org/${encodeURIComponent(m.doi)}" target="_blank" rel="noopener noreferrer">DOI:${escapeHtml(m.doi)}</a></span>`);
    }
    $('paperMetaRow').innerHTML = metaChips.join('');

    // Completeness bar + dots
    $('completenessScore').textContent = `${foundCount} / 6`;
    $('completenessBar').style.width = `${Math.round((foundCount / 6) * 100)}%`;
    $('completenessDots').innerHTML = paper.order.map((id) => {
      const lens = LENS_MAP[id];
      const c = getLensColors(lens);
      const st = paper.status[id] || 'missing';
      const cls = st === 'heading' ? 'filled' : (st === 'inferred' ? 'inferred' : '');
      const count = (paper.sections[id] || []).length;
      return `<button type="button" class="comp-dot ${cls}" style="--dot-color:${c.fg};" title="${escapeHtml(lens.title)}: ${count} item${count === 1 ? '' : 's'} (${st})" data-jump-lens="${id}"></button>`;
    }).join('');
    $('completenessDots').querySelectorAll('[data-jump-lens]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const el = document.querySelector(`.lens-card[data-lens-id="${btn.getAttribute('data-jump-lens')}"]`);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    });

    renderSignalsStrip(paper);

    const grid = $('lensGrid');
    grid.className = `lens-grid layout-${state.viewMode}`;
    document.querySelectorAll('.seg-btn').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-view') === state.viewMode);
    });
    $('resetOrderBtn').classList.toggle('hidden', paper.order.join(',') === DEFAULT_ORDER.join(','));

    renderLensCards(paper);
    renderOtherDrawer(paper);
  }

  function renderSignalsStrip(paper) {
    const strip = $('signalsStrip');
    const metrics = (paper.facts && paper.facts.metrics) || [];
    const datasets = (paper.facts && paper.facts.datasets) || [];
    if (!metrics.length && !datasets.length) {
      strip.classList.add('hidden');
      strip.innerHTML = '';
      return;
    }
    strip.classList.remove('hidden');
    const parts = [];
    if (metrics.length) {
      parts.push(`<span class="signal-label">Key Metrics</span>`);
      for (const m of metrics.slice(0, 6)) {
        parts.push(`
          <button type="button" class="signal-chip" data-jump-snippet="${escapeHtml(m.snippetId || '')}" data-jump-page="${m.page || 1}" title="${escapeHtml(m.context)}">
            <span class="signal-chip-key">${escapeHtml(m.label)}</span>
            <span class="signal-chip-val">${escapeHtml(m.value)}</span>
          </button>
        `);
      }
    }
    if (datasets.length) {
      parts.push(`<span class="signal-label" style="margin-left:6px;">Datasets</span>`);
      for (const ds of datasets.slice(0, 4)) {
        parts.push(`<button type="button" class="signal-chip dataset-chip" data-filter-term="${escapeHtml(ds)}">${escapeHtml(ds)}</button>`);
      }
    }
    strip.innerHTML = parts.join('');

    strip.querySelectorAll('[data-jump-snippet]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.getAttribute('data-jump-snippet');
        const el = sid ? document.querySelector(`[data-snippet-id="${sid}"]`) : null;
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.classList.remove('pulse-highlight');
          void el.offsetWidth;
          el.classList.add('pulse-highlight');
        } else {
          openInspectorAt(parseInt(btn.getAttribute('data-jump-page'), 10) || 1, '');
        }
      });
    });

    strip.querySelectorAll('[data-filter-term]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const term = btn.getAttribute('data-filter-term');
        state.searchQuery = state.searchQuery === term ? '' : term;
        $('searchInput').value = state.searchQuery;
        renderLensCards(paper);
      });
    });
  }

  function renderStructuredExtras(paper, lensId) {
    const f = paper.facts || {};
    if (lensId === 'methodology') {
      const chips = [
        ...(f.methodTags || []).slice(0, 7).map((t) => `<span class="fact-chip accent">${escapeHtml(t)}</span>`),
        ...(f.hyperparams || []).map((h) => `<span class="fact-chip">${escapeHtml(h.label)}: <strong>${escapeHtml(h.value)}</strong></span>`)
      ];
      return chips.length ? `<div class="structured-chips">${chips.join('')}</div>` : '';
    }
    if (lensId === 'dataset') {
      const chips = [
        ...(f.datasets || []).map((d) => `<span class="fact-chip accent">${escapeHtml(d)}</span>`),
        ...(f.scaleMatches || []).slice(0, 3).map((s) => `<span class="fact-chip"><strong>${escapeHtml(s)}</strong></span>`),
        ...(f.splitInfo ? [`<span class="fact-chip">Split: <strong>${escapeHtml(f.splitInfo)}</strong></span>`] : [])
      ];
      return chips.length ? `<div class="structured-chips">${chips.join('')}</div>` : '';
    }
    if (lensId === 'results') {
      const chartMetrics = (f.metrics || []).filter((m) => m.chartable && m.numericPct !== null).slice(0, 5);
      if (chartMetrics.length < 2) return '';
      return `
        <div class="mini-chart" aria-label="Extracted metric percentages">
          ${chartMetrics.map((m) => `
            <div class="mini-chart-row">
              <span class="mini-chart-label">${escapeHtml(m.label)}</span>
              <div class="mini-chart-track"><div class="mini-chart-bar" style="width:${Math.max(4, Math.min(100, m.numericPct))}%;"></div></div>
              <span class="mini-chart-val">${escapeHtml(m.value)}</span>
            </div>
          `).join('')}
        </div>
      `;
    }
    if (lensId === 'limitations') {
      const tags = f.limitTags || [];
      return tags.length
        ? `<div class="structured-chips">${tags.map((t) => `<span class="fact-chip accent">${escapeHtml(t)}</span>`).join('')}</div>`
        : '';
    }
    return '';
  }

  function renderSnippetHtml(sn, lensId, query, isLead = false) {
    if (state.editingSnippetId === sn.id) {
      return `
        <div class="snippet-item editing" data-snippet-id="${escapeHtml(sn.id)}" data-lens-id="${escapeHtml(lensId)}">
          <div class="snippet-main">
            <div class="note-composer">
              <textarea class="edit-snippet-area" rows="3">${escapeHtml(sn.text)}</textarea>
              <div class="note-composer-actions">
                <button type="button" class="btn btn-ghost btn-xs" data-cancel-edit>Cancel</button>
                <button type="button" class="btn btn-primary btn-xs" data-save-edit="${escapeHtml(sn.id)}" data-edit-lens="${escapeHtml(lensId)}">Save</button>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    return `
      <div class="snippet-item ${sn.pinned ? 'pinned' : ''}" draggable="true" data-snippet-id="${escapeHtml(sn.id)}" data-lens-id="${escapeHtml(lensId)}">
        <div class="snippet-grip" title="Drag to move to another section" aria-hidden="true">
          <svg viewBox="0 0 12 16" fill="currentColor"><circle cx="3.5" cy="3.5" r="1.1"/><circle cx="8.5" cy="3.5" r="1.1"/><circle cx="3.5" cy="8" r="1.1"/><circle cx="8.5" cy="8" r="1.1"/><circle cx="3.5" cy="12.5" r="1.1"/><circle cx="8.5" cy="12.5" r="1.1"/></svg>
        </div>
        <div class="snippet-main">
          <p class="snippet-text">${highlightQuery(sn.text, query)}</p>
          <div class="snippet-meta">
            <div class="snippet-tags">
              ${sn.userNote
                ? `<span class="page-cite-btn">Note</span>`
                : `<button type="button" class="page-cite-btn" data-open-page="${sn.page}" data-highlight-text="${escapeHtml(sn.text)}" title="View page ${sn.page} in Source Viewer">p. ${sn.page}</button>`}
              ${isLead ? `<span class="snippet-lead-tag">Key</span>` : ''}
              <span class="snippet-reason">${escapeHtml(sn.reason || '')}</span>
            </div>
            <div class="snippet-actions">
              <button type="button" class="sn-act-btn ${sn.pinned ? 'active' : ''}" data-pin-snippet="${escapeHtml(sn.id)}" data-pin-lens="${escapeHtml(lensId)}" title="${sn.pinned ? 'Unpin' : 'Pin item'}" aria-label="${sn.pinned ? 'Unpin' : 'Pin'}">
                <svg viewBox="0 0 20 20" fill="${sn.pinned ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="m10 2.8 2.15 4.4 4.85.7-3.5 3.4.82 4.8L10 13.8l-4.32 2.3.82-4.8-3.5-3.4 4.85-.7L10 2.8Z"/></svg>
              </button>
              <button type="button" class="sn-act-btn" data-edit-snippet="${escapeHtml(sn.id)}" title="Edit" aria-label="Edit snippet">
                <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 3.8a2 2 0 0 1 2.8 2.8L7.2 15.7 3.5 16.5l.8-3.7 9.2-9Z"/></svg>
              </button>
              <button type="button" class="sn-act-btn delete" data-del-snippet="${escapeHtml(sn.id)}" data-del-lens="${escapeHtml(lensId)}" title="Delete" aria-label="Delete snippet">
                <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4.5 6h11M8 6V4.2h4V6M6.5 6l.8 10h5.4l.8-10"/></svg>
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderLensCards(paper) {
    const grid = $('lensGrid');
    const q = state.searchQuery.trim().toLowerCase();

    grid.innerHTML = paper.order.map((lensId, idx) => {
      const lens = LENS_MAP[lensId];
      const c = getLensColors(lens);
      const allSnippets = paper.sections[lensId] || [];
      const filtered = q
        ? allSnippets.filter((s) => s.text.toLowerCase().includes(q) || (s.reason || '').toLowerCase().includes(q))
        : allSnippets;

      const sumObj = paper.summaries[lensId] || { summary: '', leadIds: [] };
      const st = paper.status[lensId] || 'missing';
      const stLabel = st === 'heading' ? 'Found' : (st === 'inferred' ? 'Inferred' : 'Not found');

      // Avoid repeating identical text in Abstract when structured Context/Method/Result summary is shown
      const triad = lensId === 'abstract' && !paper.aiEnhanced && paper.facts?.abstractTriad;
      const hasTriad = !q && triad && [triad.objective, triad.approach, triad.outcome].filter(Boolean).length >= 2;
      const hideAbstractSnips = hasTriad && !state.abstractRawExpanded && !state.activeNoteLens;

      const isExpanded = state.expandedLenses.has(lensId) || Boolean(q) || state.viewMode === 'reader';
      const maxVisible = isExpanded ? filtered.length : (state.viewMode === 'board' ? 3 : 4);
      const visibleSnips = hideAbstractSnips ? [] : filtered.slice(0, maxVisible);
      const hiddenCount = hideAbstractSnips ? filtered.length : (filtered.length - visibleSnips.length);
      const showComposer = state.activeNoteLens === lensId;

      return `
        <article class="lens-card" data-lens-id="${lensId}" style="--lens-color:${c.fg};--lens-soft:${c.soft};">
          <div class="lens-card-header" draggable="true" data-card-drag="${lensId}">
            <div class="lens-head-left">
              <div class="card-drag-handle" title="Drag to reorder section" aria-hidden="true">
                <svg viewBox="0 0 12 16" fill="currentColor"><circle cx="3.5" cy="3.5" r="1.2"/><circle cx="8.5" cy="3.5" r="1.2"/><circle cx="3.5" cy="8" r="1.2"/><circle cx="8.5" cy="8" r="1.2"/><circle cx="3.5" cy="12.5" r="1.2"/><circle cx="8.5" cy="12.5" r="1.2"/></svg>
              </div>
              <div class="lens-icon-box">${lens.icon}</div>
              <div class="lens-title-wrap">
                <div class="lens-title-row">
                  <h2 class="lens-title">${escapeHtml(lens.title)}</h2>
                  <span class="lens-status ${st}">${stLabel}</span>
                </div>
                <p class="lens-sub">${escapeHtml(lens.subtitle)}</p>
              </div>
            </div>

            <div class="lens-head-actions">
              <button type="button" class="icon-btn icon-btn-sm" data-move-card="${lensId}" data-dir="-1" ${idx === 0 ? 'disabled' : ''} title="Move up" aria-label="Move ${escapeHtml(lens.title)} up">
                <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m6 12 4-4 4 4"/></svg>
              </button>
              <button type="button" class="icon-btn icon-btn-sm" data-move-card="${lensId}" data-dir="1" ${idx === paper.order.length - 1 ? 'disabled' : ''} title="Move down" aria-label="Move ${escapeHtml(lens.title)} down">
                <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m6 8 4 4 4-4"/></svg>
              </button>
              <button type="button" class="icon-btn icon-btn-sm" data-focus-lens="${lensId}" title="Expand section" aria-label="Expand ${escapeHtml(lens.title)}">
                <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12.5 3.5h4v4M7.5 16.5h-4v-4M16.5 3.5 11.8 8.2M3.5 16.5l4.7-4.7"/></svg>
              </button>
            </div>
          </div>

          <div class="lens-card-body" data-drop-lens="${lensId}">
            ${hasTriad ? `
              <div class="synthesis-box">
                <span class="synthesis-label">Structured Summary</span>
                <div class="triad-list">
                  ${triad.objective ? `<div class="triad-row"><span class="triad-key">Context</span>${escapeHtml(triad.objective)}</div>` : ''}
                  ${triad.approach ? `<div class="triad-row"><span class="triad-key">Approach</span>${escapeHtml(triad.approach)}</div>` : ''}
                  ${triad.outcome ? `<div class="triad-row"><span class="triad-key">Result</span>${escapeHtml(triad.outcome)}</div>` : ''}
                </div>
              </div>
            ` : (sumObj.summary && !q ? `
              <div class="synthesis-box">
                <span class="synthesis-label">${paper.aiEnhanced ? 'AI Summary' : 'Key Takeaway'}</span>
                ${escapeHtml(sumObj.summary)}
                ${Array.isArray(sumObj.aiBullets) && sumObj.aiBullets.length
                  ? `<ul class="ai-bullets">${sumObj.aiBullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>`
                  : ''}
              </div>
            ` : '')}

            ${!q ? renderStructuredExtras(paper, lensId) : ''}

            ${hideAbstractSnips ? '' : `
              <div class="snippets-list" data-drop-lens="${lensId}">
                ${visibleSnips.length
                  ? visibleSnips.map((sn) => renderSnippetHtml(sn, lensId, state.searchQuery, (sumObj.leadIds || []).includes(sn.id))).join('')
                  : `<div class="empty-drop-zone">${q ? 'No matching snippets in this section.' : escapeHtml(lens.emptyHint)}</div>`}
              </div>
            `}

            ${showComposer ? `
              <div class="note-composer">
                <textarea id="newNoteInput_${lensId}" rows="2" placeholder="Write a note or drag a snippet from another section…"></textarea>
                <div class="note-composer-actions">
                  <button type="button" class="btn btn-ghost btn-xs" data-cancel-note>Cancel</button>
                  <button type="button" class="btn btn-primary btn-xs" data-save-note="${lensId}">Save Note</button>
                </div>
              </div>
            ` : ''}

            <div class="card-footer-row">
              <button type="button" class="add-note-btn" data-open-note="${lensId}">+ Add note</button>
              ${hasTriad && filtered.length
                ? `<button type="button" class="toggle-more-btn" data-toggle-abstract-raw>${state.abstractRawExpanded ? 'Hide sentences' : `View sentences (${filtered.length})`}</button>`
                : (hiddenCount > 0
                  ? `<button type="button" class="toggle-more-btn" data-toggle-expand="${lensId}">Show ${hiddenCount} more</button>`
                  : (state.expandedLenses.has(lensId) && filtered.length > 4 && state.viewMode !== 'reader'
                    ? `<button type="button" class="toggle-more-btn" data-toggle-expand="${lensId}">Show less</button>`
                    : ''))}
            </div>
          </div>
        </article>
      `;
    }).join('');

    bindLensCardEvents(paper);
  }

  function renderOtherDrawer(paper) {
    const other = paper.other || [];
    const drawer = $('otherDrawer');
    if (!other.length) {
      drawer.classList.add('hidden');
      return;
    }
    drawer.classList.remove('hidden');
    $('otherCount').textContent = String(other.length);
    $('otherDrawerToggle').setAttribute('aria-expanded', state.otherExpanded ? 'true' : 'false');
    const body = $('otherDrawerBody');
    body.classList.toggle('hidden', !state.otherExpanded);
    if (state.otherExpanded) {
      body.innerHTML = other.map((sn) => renderSnippetHtml(sn, 'other', state.searchQuery)).join('');
      bindSnippetEvents(body, paper);
    }
  }

  function bindSnippetEvents(container, paper) {
    container.querySelectorAll('.snippet-item[draggable="true"]').forEach((el) => {
      el.addEventListener('dragstart', (e) => {
        e.stopPropagation();
        if (!e.dataTransfer) return;
        const sid = el.getAttribute('data-snippet-id');
        const fromLens = el.getAttribute('data-lens-id');
        state.dragPayload = { type: 'snippet', snippetId: sid, fromLens };
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', `snippet:${fromLens}:${sid}`);
        requestAnimationFrame(() => el.classList.add('dragging'));
      });
      el.addEventListener('dragend', () => {
        el.classList.remove('dragging');
        clearDropHighlights();
        state.dragPayload = null;
      });
    });

    container.querySelectorAll('[data-open-page]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        openInspectorAt(parseInt(btn.getAttribute('data-open-page'), 10) || 1, btn.getAttribute('data-highlight-text') || '');
      });
    });

    container.querySelectorAll('[data-pin-snippet]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const sid = btn.getAttribute('data-pin-snippet');
        const lens = btn.getAttribute('data-pin-lens');
        const list = lens === 'other' ? paper.other : paper.sections[lens];
        const item = (list || []).find((s) => s.id === sid);
        if (!item) return;
        item.pinned = !item.pinned;
        recomputeDerived(paper);
        saveLibrary();
        renderWorkspace();
      });
    });

    container.querySelectorAll('[data-edit-snippet]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        state.editingSnippetId = btn.getAttribute('data-edit-snippet');
        renderWorkspace();
        const area = document.querySelector('.edit-snippet-area');
        if (area) area.focus();
      });
    });

    container.querySelectorAll('[data-cancel-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.editingSnippetId = null;
        renderWorkspace();
      });
    });

    container.querySelectorAll('[data-save-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.getAttribute('data-save-edit');
        const lens = btn.getAttribute('data-edit-lens');
        const area = btn.closest('.note-composer').querySelector('textarea');
        const val = area ? area.value.trim() : '';
        if (!val) return;
        const list = lens === 'other' ? paper.other : paper.sections[lens];
        const item = (list || []).find((s) => s.id === sid);
        if (item) {
          item.text = val;
          recomputeDerived(paper);
          saveLibrary();
        }
        state.editingSnippetId = null;
        renderWorkspace();
        showToast('Updated snippet');
      });
    });

    container.querySelectorAll('[data-del-snippet]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const sid = btn.getAttribute('data-del-snippet');
        const lens = btn.getAttribute('data-del-lens');
        const snap = clonePaperData(paper);
        const list = lens === 'other' ? paper.other : paper.sections[lens];
        const idx = (list || []).findIndex((s) => s.id === sid);
        if (idx === -1) return;
        list.splice(idx, 1);
        recomputeDerived(paper);
        saveLibrary();
        renderWorkspace();
        showToast('Removed snippet', () => restorePaperSnapshot(paper, snap));
      });
    });
  }

  function clearDropHighlights() {
    document.querySelectorAll('.card-drop-target, .snippet-drop-target, .drop-active').forEach((el) => {
      el.classList.remove('card-drop-target', 'snippet-drop-target', 'drop-active');
    });
  }

  function bindLensCardEvents(paper) {
    const grid = $('lensGrid');

    grid.querySelectorAll('[data-card-drag]').forEach((header) => {
      const card = header.closest('.lens-card');
      header.addEventListener('dragstart', (e) => {
        if (e.target.closest('button') || !e.dataTransfer) {
          e.preventDefault();
          return;
        }
        const lensId = header.getAttribute('data-card-drag');
        state.dragPayload = { type: 'card', lensId };
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', `card:${lensId}`);
        requestAnimationFrame(() => card.classList.add('card-dragging'));
      });
      header.addEventListener('dragend', () => {
        card.classList.remove('card-dragging');
        clearDropHighlights();
        state.dragPayload = null;
      });
    });

    // Keyboard-accessible card move buttons (up/down)
    grid.querySelectorAll('[data-move-card]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const lid = btn.getAttribute('data-move-card');
        const dir = parseInt(btn.getAttribute('data-dir'), 10);
        const idx = paper.order.indexOf(lid);
        const targetIdx = idx + dir;
        if (idx === -1 || targetIdx < 0 || targetIdx >= paper.order.length) return;
        const snap = clonePaperData(paper);
        const next = [...paper.order];
        const [moved] = next.splice(idx, 1);
        next.splice(targetIdx, 0, moved);
        paper.order = next;
        saveLibrary();
        renderWorkspace();
        showToast(`Moved "${LENS_MAP[moved].title}"`, () => restorePaperSnapshot(paper, snap));
      });
    });

    grid.querySelectorAll('.lens-card').forEach((card) => {
      const targetLens = card.getAttribute('data-lens-id');
      card.addEventListener('dragover', (e) => {
        if (!state.dragPayload) return;
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
        clearDropHighlights();
        if (state.dragPayload.type === 'card' && state.dragPayload.lensId !== targetLens) {
          card.classList.add('card-drop-target');
        } else if (state.dragPayload.type === 'snippet' && state.dragPayload.fromLens !== targetLens) {
          card.classList.add('snippet-drop-target');
        }
      });

      card.addEventListener('dragleave', (e) => {
        if (!card.contains(e.relatedTarget)) {
          card.classList.remove('card-drop-target', 'snippet-drop-target');
        }
      });

      card.addEventListener('drop', (e) => {
        if (!state.dragPayload) return;
        e.preventDefault();
        const payload = state.dragPayload;
        clearDropHighlights();
        state.dragPayload = null;

        if (payload.type === 'card' && payload.lensId !== targetLens) {
          const snap = clonePaperData(paper);
          const order = [...paper.order];
          const fromIdx = order.indexOf(payload.lensId);
          const toIdx = order.indexOf(targetLens);
          if (fromIdx === -1 || toIdx === -1) return;
          const [moved] = order.splice(fromIdx, 1);
          order.splice(toIdx, 0, moved);
          paper.order = order;
          saveLibrary();
          renderWorkspace();
          showToast(`Reordered "${LENS_MAP[moved].title}"`, () => restorePaperSnapshot(paper, snap));
        } else if (payload.type === 'snippet' && payload.fromLens !== targetLens) {
          moveSnippet(paper, payload.snippetId, payload.fromLens, targetLens);
        }
      });
    });

    grid.querySelectorAll('[data-focus-lens]').forEach((btn) => {
      btn.addEventListener('click', () => openFocusModal(paper, btn.getAttribute('data-focus-lens')));
    });

    grid.querySelectorAll('[data-toggle-expand]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lid = btn.getAttribute('data-toggle-expand');
        if (state.expandedLenses.has(lid)) state.expandedLenses.delete(lid);
        else state.expandedLenses.add(lid);
        renderLensCards(paper);
      });
    });

    grid.querySelectorAll('[data-toggle-abstract-raw]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.abstractRawExpanded = !state.abstractRawExpanded;
        renderLensCards(paper);
      });
    });

    grid.querySelectorAll('[data-open-note]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lid = btn.getAttribute('data-open-note');
        state.activeNoteLens = lid;
        if (lid === 'abstract') state.abstractRawExpanded = true;
        renderLensCards(paper);
        const inp = $(`newNoteInput_${lid}`);
        if (inp) inp.focus();
      });
    });

    grid.querySelectorAll('[data-cancel-note]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeNoteLens = null;
        renderLensCards(paper);
      });
    });

    grid.querySelectorAll('[data-save-note]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lid = btn.getAttribute('data-save-note');
        const inp = $(`newNoteInput_${lid}`);
        const text = inp ? inp.value.trim() : '';
        if (!text) return;
        paper.sections[lid].unshift({
          id: `note_${Date.now()}`,
          text,
          page: 1,
          score: 5,
          origin: 'note',
          reason: 'User note',
          sourceHeading: '',
          pinned: true,
          userNote: true
        });
        state.activeNoteLens = null;
        recomputeDerived(paper);
        saveLibrary();
        renderWorkspace();
        showToast(`Added note to ${LENS_MAP[lid].title}`);
      });
    });

    bindSnippetEvents(grid, paper);
  }

  function moveSnippet(paper, snippetId, fromLens, toLens) {
    const srcList = fromLens === 'other' ? paper.other : paper.sections[fromLens];
    const dstList = toLens === 'other' ? paper.other : paper.sections[toLens];
    if (!srcList || !dstList) return;
    const idx = srcList.findIndex((s) => s.id === snippetId);
    if (idx === -1) return;

    const snap = clonePaperData(paper);
    const [item] = srcList.splice(idx, 1);
    item.reason = toLens === 'other' ? 'Moved to other' : `Moved from ${fromLens === 'other' ? 'Other' : LENS_MAP[fromLens].shortTitle}`;
    dstList.unshift(item);

    recomputeDerived(paper);
    saveLibrary();
    renderWorkspace();
    const label = toLens === 'other' ? 'Other Extracted Sentences' : LENS_MAP[toLens].title;
    showToast(`Moved snippet to ${label}`, () => restorePaperSnapshot(paper, snap));
  }

  // ---------------- Focus Modal ----------------
  function openFocusModal(paper, lensId) {
    const lens = LENS_MAP[lensId];
    const c = getLensColors(lens);
    const iconBox = $('focusLensIcon');
    iconBox.innerHTML = lens.icon;
    iconBox.style.setProperty('--lens-color', c.fg);
    iconBox.style.setProperty('--lens-soft', c.soft);
    $('focusModalTitle').textContent = lens.title;
    $('focusModalSub').textContent = `${paper.metadata.title} · ${(paper.sections[lensId] || []).length} item${(paper.sections[lensId] || []).length === 1 ? '' : 's'}`;

    const body = $('focusModalBody');
    const sum = paper.summaries[lensId]?.summary || '';
    const snips = paper.sections[lensId] || [];

    body.innerHTML = `
      ${sum ? `
        <div class="synthesis-box" style="--lens-color:${c.fg};--lens-soft:${c.soft};">
          <span class="synthesis-label">${paper.aiEnhanced ? 'AI Summary' : 'Key Takeaway'}</span>
          ${escapeHtml(sum)}
        </div>` : ''}
      ${renderStructuredExtras(paper, lensId)}
      <div class="snippets-list" style="--lens-color:${c.fg};--lens-soft:${c.soft};">
        ${snips.length
          ? snips.map((sn) => `
              <div class="snippet-item ${sn.pinned ? 'pinned' : ''}">
                <div class="snippet-main">
                  <p class="snippet-text" style="font-size:0.9rem;color:var(--ink);">${escapeHtml(sn.text)}</p>
                  <div class="snippet-meta">
                    <div class="snippet-tags">
                      ${sn.userNote ? `<span class="page-cite-btn">Note</span>` : `<button type="button" class="page-cite-btn" data-focus-page="${sn.page}" data-focus-hl="${escapeHtml(sn.text)}">p. ${sn.page}</button>`}
                      <span class="snippet-reason">${escapeHtml(sn.reason || '')}</span>
                    </div>
                  </div>
                </div>
              </div>
            `).join('')
          : `<div class="empty-drop-zone">${escapeHtml(lens.emptyHint)}</div>`}
      </div>
    `;

    body.querySelectorAll('[data-focus-page]').forEach((btn) => {
      btn.addEventListener('click', () => {
        closeModal('focusModal');
        openInspectorAt(parseInt(btn.getAttribute('data-focus-page'), 10) || 1, btn.getAttribute('data-focus-hl') || '');
      });
    });

    openModal('focusModal');
  }

  // ---------------- Split-Pane PDF Source Viewer ----------------
  function openInspectorAt(pageNum, highlightText = '') {
    const paper = getActivePaper();
    if (!paper) return;
    state.inspectorOpen = true;
    state.inspectorPage = Math.max(1, Math.min(paper.metadata.pageCount || 1, pageNum || 1));
    state.inspectorHighlight = highlightText || '';
    if (!pdfDocCache.has(paper.id) && !(paper.sampleBadge && location.protocol !== 'file:')) {
      state.inspectorTab = 'text';
    }
    renderWorkspace();
    renderInspector();
  }

  async function renderInspector() {
    const paper = getActivePaper();
    if (!paper || !state.inspectorOpen) return;

    const noteBar = $('inspectorNoteBar');
    noteBar.classList.add('hidden');

    let pdfDoc = pdfDocCache.get(paper.id);
    if (state.inspectorTab === 'pdf' && !pdfDoc && paper.sampleBadge && location.protocol !== 'file:') {
      try {
        const resp = await fetch(paper.sampleBadge);
        if (resp.ok) {
          const buf = await resp.arrayBuffer();
          const parsed = await parsePdfFile(buf);
          pdfDoc = parsed.pdfDoc;
          pdfDocCache.set(paper.id, pdfDoc);
        }
      } catch {
        // Fallback handled below
      }
    }

    const totalPages = state.inspectorTab === 'pdf' && pdfDoc
      ? pdfDoc.numPages
      : (paper.metadata.pageCount || 1);

    if (state.inspectorTab === 'pdf' && pdfDoc && paper.isSample && pdfDoc.numPages !== paper.metadata.pageCount) {
      noteBar.textContent = `Showing compact ${pdfDoc.numPages}-page sample PDF layout.`;
      noteBar.classList.remove('hidden');
    }

    state.inspectorPage = Math.max(1, Math.min(totalPages, state.inspectorPage));
    $('pageJumpInput').value = String(state.inspectorPage);
    $('pageJumpInput').max = String(totalPages);
    $('pageTotalLabel').textContent = String(totalPages);
    $('zoomLabel').textContent = `${Math.round(state.inspectorZoom * 100)}%`;

    const pageLenses = (paper.pageTags && paper.pageTags[state.inspectorPage]) || [];
    $('inspectorPageTags').innerHTML = pageLenses.map((lid) => {
      const l = LENS_MAP[lid];
      if (!l) return '';
      const c = getLensColors(l);
      return `<span class="page-tag-dot" style="background:${c.fg};" title="${escapeHtml(l.title)} on page ${state.inspectorPage}"></span>`;
    }).join('');

    const hlBar = $('inspectorHighlightBar');
    if (state.inspectorHighlight) {
      $('inspectorHighlightText').textContent = state.inspectorHighlight;
      hlBar.classList.remove('hidden');
    } else {
      hlBar.classList.add('hidden');
    }

    $('inspTabPdf').classList.toggle('active', state.inspectorTab === 'pdf');
    $('inspTabText').classList.toggle('active', state.inspectorTab === 'text');
    $('pdfCanvasWrap').classList.toggle('hidden', state.inspectorTab !== 'pdf');
    $('extractedTextWrap').classList.toggle('hidden', state.inspectorTab !== 'text');

    if (state.inspectorTab === 'text') {
      renderInspectorText(paper);
      return;
    }

    const canvas = $('pdfRenderCanvas');
    const fallback = $('pdfFallbackMsg');

    if (!pdfDoc) {
      canvas.style.display = 'none';
      fallback.classList.remove('hidden');
      fallback.innerHTML = paper.sampleBadge
        ? `Real PDF preview requires serving over HTTP or dragging <code>${escapeHtml(paper.fileName)}</code> onto the page. Switch to <strong>Text</strong> view to inspect content.`
        : `PDF preview is available during the active session. Switch to <strong>Text</strong> view to read extracted text.`;
      return;
    }

    try {
      // Cancel any in-flight render task to prevent PDF.js concurrent canvas crash
      if (state.activeRenderTask) {
        try { state.activeRenderTask.cancel(); } catch { /* ignore */ }
        state.activeRenderTask = null;
      }

      fallback.classList.add('hidden');
      canvas.style.display = 'block';
      const page = await pdfDoc.getPage(Math.min(state.inspectorPage, pdfDoc.numPages));
      const baseViewport = page.getViewport({ scale: 1 });
      const availW = Math.max(260, $('inspectorScrollArea').clientWidth - 34);
      const fitScale = (availW / baseViewport.width) * state.inspectorZoom;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const viewport = page.getViewport({ scale: fitScale });
      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const task = page.render({ canvasContext: ctx, viewport });
      state.activeRenderTask = task;
      await task.promise;
      if (state.activeRenderTask === task) state.activeRenderTask = null;
    } catch (err) {
      if (err && err.name === 'RenderingCancelledException') return;
      canvas.style.display = 'none';
      fallback.classList.remove('hidden');
      fallback.textContent = `Could not render page: ${err?.message || 'Unknown error'}`;
    }
  }

  function renderInspectorText(paper) {
    const pg = (paper.pageTexts || []).find((p) => p.pageNumber === state.inspectorPage);
    const wrap = $('extractedTextWrap');
    if (!pg || !pg.text.trim()) {
      wrap.textContent = 'No extracted text recorded for this page.';
      return;
    }
    let html = escapeHtml(pg.text);
    const hl = (state.inspectorHighlight || '').trim();
    if (hl.length >= 16) {
      const probe = hl.split(/\s+/).slice(0, 7).join(' ').replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
      try {
        html = html.replace(new RegExp(`(${probe}[^.!?]{0,220}[.!?]?)`, 'i'), '<mark>$1</mark>');
      } catch { /* ignore regex edge case */ }
    }
    wrap.innerHTML = html;
    const mark = wrap.querySelector('mark');
    if (mark) mark.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  // ---------------- Library Drawer ----------------
  function openLibrary() {
    $('libraryBackdrop').classList.remove('hidden');
    $('libraryDrawer').classList.remove('hidden');
    renderLibraryList();
  }

  function closeLibrary() {
    $('libraryBackdrop').classList.add('hidden');
    $('libraryDrawer').classList.add('hidden');
  }

  function renderLibraryList() {
    const list = $('libraryList');
    if (!state.papers.length) {
      list.innerHTML = `<div class="lib-empty">No analyzed papers yet.<br/>Upload a PDF or try a sample paper on the home screen.</div>`;
      return;
    }

    list.innerHTML = state.papers.map((p) => {
      const found = DEFAULT_ORDER.filter((id) => (p.sections[id] || []).length > 0).length;
      const activeCls = p.id === state.activePaperId ? 'active' : '';
      return `
        <div class="lib-item ${activeCls}" draggable="true" data-lib-id="${escapeHtml(p.id)}">
          <div class="lib-item-top">
            <span class="lib-item-title">${escapeHtml(p.metadata.title)}</span>
            <button type="button" class="sn-act-btn delete" data-lib-del="${escapeHtml(p.id)}" title="Remove from library" aria-label="Remove paper">
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M5 5l10 10M15 5 5 15"/></svg>
            </button>
          </div>
          <div class="lib-item-meta">
            <span>${found}/6 sections</span>
            <span>·</span>
            <span>${p.metadata.pageCount} pg</span>
            ${p.isSample ? `<span>·</span><span>Sample</span>` : ''}
          </div>
        </div>
      `;
    }).join('');

    list.querySelectorAll('.lib-item').forEach((item) => {
      const pid = item.getAttribute('data-lib-id');
      item.addEventListener('click', (e) => {
        if (e.target.closest('[data-lib-del]')) return;
        state.activePaperId = pid;
        state.inspectorPage = 1;
        state.inspectorHighlight = '';
        state.abstractRawExpanded = false;
        closeLibrary();
        setMode('workspace');
      });
      item.addEventListener('dragstart', (e) => {
        if (!e.dataTransfer) return;
        state.dragPayload = { type: 'paper', paperId: pid };
        e.dataTransfer.setData('text/plain', `paper:${pid}`);
      });
      item.addEventListener('dragend', () => {
        state.dragPayload = null;
      });
    });

    list.querySelectorAll('[data-lib-del]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const pid = btn.getAttribute('data-lib-del');
        state.papers = state.papers.filter((p) => p.id !== pid);
        pdfDocCache.delete(pid);
        if (state.activePaperId === pid) {
          state.activePaperId = state.papers[0]?.id || null;
        }
        saveLibrary();
        renderLibraryList();
        if (state.mode === 'workspace') renderWorkspace();
        if (state.mode === 'compare') renderCompare();
      });
    });
  }

  // ---------------- Compare View ----------------
  function ensureCompareSelection() {
    const existingTitles = new Set(state.papers.map((p) => (p.metadata?.title || '').toLowerCase().trim()));
    if (state.papers.length < 2 || existingTitles.size < 2) {
      for (const s of SAMPLES) {
        const sTitle = (s.pages[0]?.lines[0]?.text || s.label).toLowerCase().trim();
        if (existingTitles.has(sTitle) || state.papers.some((p) => p.id === s.id)) continue;
        state.papers.push(analyzePages(s.pages, {
          id: s.id,
          fileName: s.fileName,
          isSample: true,
          sampleBadge: s.realPdfPath || ''
        }));
        existingTitles.add(sTitle);
        if (existingTitles.size >= 2) break;
      }
      saveLibrary();
    }
    if (!state.compareA || !state.papers.some((p) => p.id === state.compareA)) {
      state.compareA = state.papers[0]?.id || null;
    }
    const pA = state.papers.find((p) => p.id === state.compareA);
    const pATitle = (pA?.metadata?.title || '').toLowerCase().trim();
    const pB = state.papers.find((p) => p.id === state.compareB);
    if (!pB || pB.id === state.compareA || (pB.metadata?.title || '').toLowerCase().trim() === pATitle) {
      const distinct = state.papers.find((p) => p.id !== state.compareA && (p.metadata?.title || '').toLowerCase().trim() !== pATitle);
      state.compareB = distinct ? distinct.id : (state.papers.find((p) => p.id !== state.compareA)?.id || state.compareA);
    }
  }

  function renderCompare() {
    const selA = $('compareSelectA');
    const selB = $('compareSelectB');
    const optionsHtml = state.papers.map((p) => {
      const tag = p.isSample ? ' (Sample)' : '';
      return `<option value="${escapeHtml(p.id)}">${escapeHtml(p.metadata.title.slice(0, 68))}${tag}</option>`;
    }).join('');
    selA.innerHTML = optionsHtml;
    selB.innerHTML = optionsHtml;
    if (state.compareA) selA.value = state.compareA;
    if (state.compareB) selB.value = state.compareB;

    const pA = state.papers.find((p) => p.id === state.compareA);
    const pB = state.papers.find((p) => p.id === state.compareB);
    const matrix = $('compareMatrix');
    if (!pA || !pB) {
      matrix.innerHTML = `<div class="empty-drop-zone">Analyze at least two papers to compare them side by side.</div>`;
      return;
    }

    matrix.innerHTML = LENSES.map((lens) => {
      const c = getLensColors(lens);
      const colHtml = (paper) => {
        const sum = paper.summaries[lens.id]?.summary || '';
        const extra = lens.id === 'results'
          ? (paper.facts?.metrics || []).slice(0, 4).map((m) => `<span class="fact-chip"><strong>${escapeHtml(m.label)}: ${escapeHtml(m.value)}</strong></span>`).join('')
          : lens.id === 'dataset'
            ? (paper.facts?.datasets || []).slice(0, 4).map((d) => `<span class="fact-chip accent">${escapeHtml(d)}</span>`).join('')
            : '';
        return `
          <div class="compare-col">
            ${extra ? `<div class="structured-chips" style="margin-bottom:8px;--lens-color:${c.fg};--lens-soft:${c.soft};">${extra}</div>` : ''}
            ${sum ? escapeHtml(sum) : `<span style="color:var(--ink-faint);">Not explicitly found in this paper.</span>`}
          </div>
        `;
      };
      return `
        <div class="compare-row" style="--lens-color:${c.fg};--lens-soft:${c.soft};">
          <div class="compare-row-head">${lens.icon}<span>${escapeHtml(lens.title)}</span></div>
          <div class="compare-row-cols">${colHtml(pA)}${colHtml(pB)}</div>
        </div>
      `;
    }).join('');
  }

  // ---------------- Exports ----------------
  function buildMarkdown(paper) {
    const m = paper.metadata;
    const lines = [
      `# ${m.title}`,
      '',
      `**Authors:** ${m.authors}`,
      `**Details:** ${[m.venue, m.year, `${m.pageCount} pages`, `${m.wordCount.toLocaleString()} words`, m.doi ? `DOI: ${m.doi}` : ''].filter(Boolean).join(' · ')}`,
      ''
    ];
    for (const lid of paper.order) {
      const lens = LENS_MAP[lid];
      lines.push(`## ${lens.title}`, '');
      const sum = paper.summaries[lid]?.summary;
      if (sum) lines.push(`> ${sum}`, '');
      const snips = paper.sections[lid] || [];
      if (!snips.length) {
        lines.push('_No explicit statements extracted._', '');
      } else {
        for (const sn of snips) {
          lines.push(`- ${sn.text} *(p. ${sn.page})*`);
        }
        lines.push('');
      }
    }
    return lines.join('\n');
  }

  function downloadFile(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function slugify(str) {
    return (str || 'paper').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'paper';
  }

  function openModal(id) {
    $(id).classList.remove('hidden');
  }

  function closeModal(id) {
    $(id).classList.add('hidden');
  }

  // ---------------- Init & Event Listeners ----------------
  function init() {
    const savedTheme = loadStorage(STORAGE_KEYS.theme, 'light');
    document.documentElement.setAttribute('data-theme', savedTheme === 'dark' ? 'dark' : 'light');
    const savedPapers = loadStorage(STORAGE_KEYS.library, []);
    state.papers = Array.isArray(savedPapers) ? savedPapers : [];
    updateLibraryBadge();
    updateAiStatusUi();
    renderLandingDecor();

    $('brandHomeBtn').addEventListener('click', () => setMode('landing'));
    $('navAnalyzeBtn').addEventListener('click', () => setMode(getActivePaper() ? 'workspace' : 'landing'));
    $('newPdfBtn').addEventListener('click', () => $('pdfFileInput').click());
    $('themeToggleBtn').addEventListener('click', toggleTheme);
    $('libraryBtn').addEventListener('click', openLibrary);
    $('closeLibraryBtn').addEventListener('click', closeLibrary);
    $('libraryBackdrop').addEventListener('click', closeLibrary);
    $('libraryAddPdfBtn').addEventListener('click', () => {
      closeLibrary();
      $('pdfFileInput').click();
    });
    $('clearLibraryBtn').addEventListener('click', () => {
      if (!state.papers.length) return;
      state.papers = [];
      pdfDocCache.clear();
      state.activePaperId = null;
      saveLibrary();
      renderLibraryList();
      setMode('landing');
      showToast('Cleared library');
    });

    $('compareToggleBtn').addEventListener('click', () => setMode('compare'));
    $('exitCompareBtn').addEventListener('click', () => setMode(getActivePaper() ? 'workspace' : 'landing'));
    $('compareSelectA').addEventListener('change', (e) => { state.compareA = e.target.value; renderCompare(); });
    $('compareSelectB').addEventListener('change', (e) => { state.compareB = e.target.value; renderCompare(); });

    document.querySelectorAll('.compare-slot').forEach((slot) => {
      slot.addEventListener('dragover', (e) => {
        if (state.dragPayload?.type !== 'paper') return;
        e.preventDefault();
        slot.classList.add('drag-over');
      });
      slot.addEventListener('dragleave', () => slot.classList.remove('drag-over'));
      slot.addEventListener('drop', (e) => {
        if (state.dragPayload?.type !== 'paper') return;
        e.preventDefault();
        slot.classList.remove('drag-over');
        if (slot.getAttribute('data-compare-slot') === 'A') state.compareA = state.dragPayload.paperId;
        else state.compareB = state.dragPayload.paperId;
        renderCompare();
      });
    });

    const dz = $('dropZone');
    $('browsePdfBtn').addEventListener('click', (e) => { e.stopPropagation(); $('pdfFileInput').click(); });
    $('pasteTextBtn').addEventListener('click', (e) => { e.stopPropagation(); openModal('pasteModal'); });
    $('analyzePastedBtn').addEventListener('click', handleAnalyzePastedText);
    dz.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      $('pdfFileInput').click();
    });
    $('pdfFileInput').addEventListener('change', (e) => handlePdfFiles(e.target.files));

    dz.addEventListener('dragover', (e) => {
      if (!e.dataTransfer || !Array.from(e.dataTransfer.types).includes('Files')) return;
      e.preventDefault();
      dz.classList.add('drag-over');
    });
    dz.addEventListener('dragleave', () => dz.classList.remove('drag-over'));
    dz.addEventListener('drop', (e) => {
      e.preventDefault();
      dz.classList.remove('drag-over');
      $('globalDropOverlay').classList.remove('visible');
      state.globalDragDepth = 0;
      if (e.dataTransfer?.files?.length) handlePdfFiles(e.dataTransfer.files);
    });

    window.addEventListener('dragenter', (e) => {
      if (state.dragPayload || !e.dataTransfer || !Array.from(e.dataTransfer.types).includes('Files')) return;
      e.preventDefault();
      state.globalDragDepth++;
      $('globalDropOverlay').classList.add('visible');
    });
    window.addEventListener('dragover', (e) => {
      if (state.dragPayload || !e.dataTransfer || !Array.from(e.dataTransfer.types).includes('Files')) return;
      e.preventDefault();
    });
    window.addEventListener('dragleave', (e) => {
      if (state.dragPayload) return;
      state.globalDragDepth = Math.max(0, state.globalDragDepth - 1);
      if (state.globalDragDepth === 0 || (!e.relatedTarget && e.clientX === 0 && e.clientY === 0)) {
        $('globalDropOverlay').classList.remove('visible');
      }
    });
    window.addEventListener('drop', (e) => {
      if (state.dragPayload || !e.dataTransfer?.files?.length) return;
      e.preventDefault();
      state.globalDragDepth = 0;
      $('globalDropOverlay').classList.remove('visible');
      dz.classList.remove('drag-over');
      handlePdfFiles(e.dataTransfer.files);
    });

    const titleEl = $('paperTitle');
    titleEl.addEventListener('dblclick', () => {
      titleEl.contentEditable = 'true';
      titleEl.focus();
      document.execCommand('selectAll', false, null);
    });
    titleEl.addEventListener('blur', () => {
      titleEl.contentEditable = 'false';
      const p = getActivePaper();
      if (p && titleEl.textContent.trim()) {
        p.metadata.title = titleEl.textContent.trim();
        saveLibrary();
      }
    });
    titleEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); titleEl.blur(); }
    });

    $('searchInput').addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      const p = getActivePaper();
      if (p) {
        renderLensCards(p);
        renderOtherDrawer(p);
      }
    });

    document.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.viewMode = btn.getAttribute('data-view');
        try { localStorage.setItem(STORAGE_KEYS.viewMode, JSON.stringify(state.viewMode)); } catch { /* ignore */ }
        renderWorkspace();
      });
    });

    $('resetOrderBtn').addEventListener('click', () => {
      const p = getActivePaper();
      if (!p) return;
      p.order = [...DEFAULT_ORDER];
      saveLibrary();
      renderWorkspace();
      showToast('Restored default section order');
    });

    $('otherDrawerToggle').addEventListener('click', () => {
      state.otherExpanded = !state.otherExpanded;
      const p = getActivePaper();
      if (p) renderOtherDrawer(p);
    });
    const otherDropZone = $('otherDrawerBody');
    otherDropZone.addEventListener('dragover', (e) => {
      if (state.dragPayload?.type !== 'snippet' || state.dragPayload.fromLens === 'other') return;
      e.preventDefault();
      otherDropZone.classList.add('drop-active');
    });
    otherDropZone.addEventListener('dragleave', () => otherDropZone.classList.remove('drop-active'));
    otherDropZone.addEventListener('drop', (e) => {
      otherDropZone.classList.remove('drop-active');
      if (state.dragPayload?.type !== 'snippet' || state.dragPayload.fromLens === 'other') return;
      e.preventDefault();
      const p = getActivePaper();
      if (p) moveSnippet(p, state.dragPayload.snippetId, state.dragPayload.fromLens, 'other');
      state.dragPayload = null;
    });

    $('toggleInspectorBtn').addEventListener('click', () => {
      state.inspectorOpen = !state.inspectorOpen;
      renderWorkspace();
      if (state.inspectorOpen) renderInspector();
    });
    $('closeInspectorBtn').addEventListener('click', () => {
      state.inspectorOpen = false;
      renderWorkspace();
    });
    $('prevPageBtn').addEventListener('click', () => { state.inspectorPage--; renderInspector(); });
    $('nextPageBtn').addEventListener('click', () => { state.inspectorPage++; renderInspector(); });
    $('pageJumpInput').addEventListener('change', (e) => {
      state.inspectorPage = parseInt(e.target.value, 10) || 1;
      renderInspector();
    });
    $('zoomInBtn').addEventListener('click', () => { state.inspectorZoom = Math.min(2.2, state.inspectorZoom + 0.15); renderInspector(); });
    $('zoomOutBtn').addEventListener('click', () => { state.inspectorZoom = Math.max(0.6, state.inspectorZoom - 0.15); renderInspector(); });
    $('inspTabPdf').addEventListener('click', () => { state.inspectorTab = 'pdf'; renderInspector(); });
    $('inspTabText').addEventListener('click', () => { state.inspectorTab = 'text'; renderInspector(); });
    $('clearHighlightBtn').addEventListener('click', () => { state.inspectorHighlight = ''; renderInspector(); });

    const expBtn = $('exportMenuBtn');
    const expMenu = $('exportDropdown');
    expBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const closed = expMenu.classList.toggle('hidden');
      expBtn.setAttribute('aria-expanded', String(!closed));
    });
    document.addEventListener('click', () => {
      expMenu.classList.add('hidden');
      expBtn.setAttribute('aria-expanded', 'false');
    });
    expMenu.querySelectorAll('[data-export]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const p = getActivePaper();
        if (!p) return;
        const action = btn.getAttribute('data-export');
        const slug = slugify(p.metadata.title);
        if (action === 'copy-md') {
          try {
            await navigator.clipboard.writeText(buildMarkdown(p));
            showToast('Copied Markdown to clipboard');
          } catch {
            downloadFile(buildMarkdown(p), `${slug}-paperlens.md`, 'text/markdown');
            showToast('Downloaded Markdown file');
          }
        } else if (action === 'download-md') {
          downloadFile(buildMarkdown(p), `${slug}-paperlens.md`, 'text/markdown');
          showToast('Downloaded Markdown report');
        } else if (action === 'download-json') {
          downloadFile(JSON.stringify(p, null, 2), `${slug}-paperlens.json`, 'application/json');
          showToast('Downloaded JSON data');
        } else if (action === 'print') {
          window.print();
        }
      });
    });

    function setAiModalStatus(text, kind = 'info') {
      const box = $('aiModalStatus');
      if (!text) {
        box.classList.add('hidden');
        box.textContent = '';
        box.className = 'ai-status-box hidden';
        return;
      }
      box.textContent = text;
      box.className = `ai-status-box ${kind}`;
    }

    function readAiFormConfig() {
      return {
        provider: $('aiProviderSelect').value,
        model: $('aiModelInput').value.trim(),
        endpoint: $('aiEndpointInput').value.trim(),
        apiKey: $('aiKeyInput').value.trim()
      };
    }

    $('aiSettingsBtn').addEventListener('click', () => {
      const cfg = AI.loadConfig();
      $('aiProviderSelect').value = cfg.provider;
      $('aiModelInput').value = cfg.model || (cfg.provider === 'gemini' ? AI.DEFAULT_GEMINI_MODEL : AI.DEFAULT_OPENAI_MODEL);
      $('aiEndpointInput').value = cfg.endpoint || '';
      $('aiKeyInput').value = cfg.apiKey || '';
      $('aiEndpointGroup').classList.toggle('hidden', cfg.provider === 'gemini');
      setAiModalStatus('');
      openModal('aiModal');
    });
    $('aiProviderSelect').addEventListener('change', (e) => {
      const isGem = e.target.value === 'gemini';
      $('aiEndpointGroup').classList.toggle('hidden', isGem);
      $('aiModelInput').value = isGem ? AI.DEFAULT_GEMINI_MODEL : AI.DEFAULT_OPENAI_MODEL;
      $('aiModelSuggestions').innerHTML = '';
      setAiModalStatus('');
    });
    $('testAiKeyBtn').addEventListener('click', async () => {
      const btn = $('testAiKeyBtn');
      const cfg = readAiFormConfig();
      if (!cfg.apiKey) {
        setAiModalStatus('Paste your API key above before testing.', 'error');
        return;
      }
      btn.disabled = true;
      btn.textContent = 'Testing…';
      setAiModalStatus('Checking API key and loading active models…', 'info');
      try {
        const res = await AI.testConnection(cfg);
        if (res.models?.length) {
          $('aiModelSuggestions').innerHTML = res.models
            .map((m) => `<option value="${escapeHtml(m)}"></option>`)
            .join('');
        }
        if (res.recommendedModel) {
          $('aiModelInput').value = res.recommendedModel;
        }
        AI.saveConfig({ ...cfg, model: $('aiModelInput').value.trim() });
        updateAiStatusUi();
        setAiModalStatus(res.message, 'success');
      } catch (err) {
        setAiModalStatus(err?.message || 'Connection test failed.', 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Test & Load Models';
      }
    });
    $('saveAiConfigBtn').addEventListener('click', () => {
      const cfg = readAiFormConfig();
      AI.saveConfig(cfg);
      updateAiStatusUi();
      closeModal('aiModal');
      showToast(
        cfg.apiKey
          ? (state.mode === 'workspace' ? 'Saved! Click Enhance in the paper header.' : 'Saved! Open or upload a PDF, then click Enhance.')
          : 'Saved AI Assist settings'
      );
    });
    $('clearAiKeyBtn').addEventListener('click', () => {
      AI.saveConfig({ provider: 'gemini', model: AI.DEFAULT_GEMINI_MODEL, endpoint: '', apiKey: '' });
      $('aiModelSuggestions').innerHTML = '';
      setAiModalStatus('');
      updateAiStatusUi();
      closeModal('aiModal');
      showToast('Removed API key');
    });
    $('enhanceAiBtn').addEventListener('click', async () => {
      const p = getActivePaper();
      if (!p) return;
      const btn = $('enhanceAiBtn');
      const labelSpan = btn.querySelector('span');
      const origLabel = labelSpan ? labelSpan.textContent : 'Enhance';
      btn.disabled = true;
      if (labelSpan) labelSpan.textContent = 'Enhancing…';
      showToast('Generating AI summaries…');
      try {
        await AI.enhancePaper(p);
        saveLibrary();
        renderWorkspace();
        showToast(`Enhanced summaries using ${p.aiModelUsed || 'AI'}`);
      } catch (err) {
        const msg = err?.message || 'AI enhancement failed';
        const banner = $('paperWarningBanner');
        banner.textContent = `AI Assist error: ${msg}`;
        banner.classList.remove('hidden');
        banner.scrollIntoView({ behavior: 'smooth', block: 'center' });
        showToast(msg);
      } finally {
        btn.disabled = false;
        if (labelSpan) labelSpan.textContent = origLabel;
      }
    });

    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.getAttribute('data-close-modal')));
    });
    document.querySelectorAll('.modal').forEach((m) => {
      m.addEventListener('click', (e) => {
        if (e.target === m) m.classList.add('hidden');
      });
    });

    $('toastUndoBtn').addEventListener('click', () => {
      if (state.undoAction) {
        const fn = state.undoAction;
        state.undoAction = null;
        $('toast').classList.add('hidden');
        fn();
      }
    });

    document.addEventListener('keydown', (e) => {
      const active = document.activeElement;
      const inEditable = active && (/INPUT|TEXTAREA|SELECT/.test(active.tagName) || active.isContentEditable);

      if (e.key === 'Escape') {
        document.querySelectorAll('.modal').forEach((m) => m.classList.add('hidden'));
        closeLibrary();
        expMenu.classList.add('hidden');
      }
      if (e.key === '/' && state.mode === 'workspace' && !inEditable) {
        e.preventDefault();
        $('searchInput').focus();
      }
      // Never hijack native text undo while editing inside inputs/textareas/contentEditable
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !inEditable && state.undoAction) {
        e.preventDefault();
        const fn = state.undoAction;
        state.undoAction = null;
        $('toast').classList.add('hidden');
        fn();
      }
    });
  }

  init();
})();
