/**
 * Optional client-side AI enhancement (BYO API key, stored only in localStorage).
 * PaperLens works 100% locally without this module being configured.
 */
(function (global) {
  const { STORAGE_KEYS, DEFAULT_ORDER } = global.PaperLensConfig;

  const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';
  const DEFAULT_OPENAI_MODEL = 'gpt-6-luna';

  const RETIRED_GEMINI_MODELS = new Set([
    'gemini-1.0-pro',
    'gemini-1.5-flash',
    'gemini-1.5-pro',
    'gemini-2.0-flash',
    'gemini-2.0-flash-exp',
    'gemini-2.5-flash',
    'gemini-2.5-pro'
  ]);

  const RETIRED_OPENAI_MODELS = new Set([
    'gpt-4o-mini',
    'gpt-4.1-mini',
    'gpt-5-mini'
  ]);

  function normalizeModel(provider, rawModel) {
    const m = String(rawModel || '').trim().replace(/^models\//, '');
    if (provider === 'gemini') {
      if (!m || RETIRED_GEMINI_MODELS.has(m)) return DEFAULT_GEMINI_MODEL;
      return m;
    }
    if (!m || RETIRED_OPENAI_MODELS.has(m)) return DEFAULT_OPENAI_MODEL;
    return m;
  }

  function loadConfig() {
    const defaults = {
      provider: 'gemini',
      apiKey: '',
      model: DEFAULT_GEMINI_MODEL,
      endpoint: ''
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.aiConfig);
      if (!raw) return defaults;
      const parsed = Object.assign({}, defaults, JSON.parse(raw));
      parsed.model = normalizeModel(parsed.provider, parsed.model);
      return parsed;
    } catch {
      return defaults;
    }
  }

  function saveConfig(cfg) {
    try {
      localStorage.setItem(STORAGE_KEYS.aiConfig, JSON.stringify(cfg));
    } catch {
      // Ignore storage quota errors
    }
  }

  function formatApiError(provider, status, rawBody) {
    let detail = '';
    try {
      const j = JSON.parse(rawBody);
      detail = j?.error?.message || j?.message || '';
    } catch {
      detail = String(rawBody || '').slice(0, 180);
    }

    if (status === 401 || status === 403) {
      return `Invalid or unauthorized API key (${status}). ${detail || 'Double-check your key and provider permissions.'}`;
    }
    if (status === 404) {
      return `Model not found or retired (404). Click "Test & Load Models" in AI Assist to pick an active model. ${detail}`;
    }
    if (status === 429) {
      return `Rate limit or quota exceeded (429). Wait a moment or check your billing/free-tier quota. ${detail}`;
    }
    if (status === 400) {
      return `Bad request (400): ${detail || 'Check your model name and API key format.'}`;
    }
    return `${provider === 'gemini' ? 'Gemini' : 'API'} request failed (${status}): ${detail || 'Unexpected error.'}`;
  }

  function formatNetworkError(err) {
    const msg = err?.message || String(err);
    if (/failed to fetch|networkerror|load failed/i.test(msg)) {
      if (global.location && global.location.protocol === 'file:') {
        return 'Network/CORS blocked from file:// URL. Serve PaperLens via http://localhost (run "python -m http.server 8080" in the paperlens folder) or check your internet connection.';
      }
      return 'Network or CORS error reaching the API endpoint. Check your internet connection, VPN/ad-blocker, or custom endpoint URL.';
    }
    return msg;
  }

  function extractJsonObject(rawText) {
    const cleaned = String(rawText || '')
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    if (!cleaned) throw new Error('The AI model returned an empty response.');
    try {
      return JSON.parse(cleaned);
    } catch {
      const start = cleaned.indexOf('{');
      const end = cleaned.lastIndexOf('}');
      if (start !== -1 && end > start) {
        return JSON.parse(cleaned.slice(start, end + 1));
      }
      throw new Error('The AI response was not valid JSON. Try another model or retry.');
    }
  }

  function pickPreferredGeminiModel(models) {
    if (!models.length) return '';
    const priority = [
      (m) => m === 'gemini-4-hydrogen',
      (m) => /hydrogen/i.test(m),
      (m) => /flash/i.test(m) && !/lite|preview-tts|image|audio/i.test(m),
      (m) => /flash/i.test(m),
      (m) => !/embedding|imagen|veo|tts|audio/i.test(m)
    ];
    for (const pred of priority) {
      const hit = models.find(pred);
      if (hit) return hit;
    }
    return models[0];
  }

  async function listModels(cfg) {
    const active = cfg || loadConfig();
    const key = String(active.apiKey || '').trim();
    if (!key) throw new Error('Paste your API key first.');

    if (active.provider === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`;
      let res;
      try {
        res = await fetch(url);
      } catch (err) {
        throw new Error(formatNetworkError(err));
      }
      if (!res.ok) {
        throw new Error(formatApiError('gemini', res.status, await res.text()));
      }
      const data = await res.json();
      return (data.models || [])
        .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
        .map((m) => String(m.name || '').replace(/^models\//, ''))
        .filter((name) => name && !/embedding|imagen|veo|tts|audio/i.test(name));
    }

    const base = (active.endpoint || 'https://api.openai.com/v1').replace(/\/+$/, '');
    let res;
    try {
      res = await fetch(`${base}/models`, {
        headers: { Authorization: `Bearer ${key}` }
      });
    } catch (err) {
      throw new Error(formatNetworkError(err));
    }
    if (!res.ok) {
      throw new Error(formatApiError('openai', res.status, await res.text()));
    }
    const data = await res.json();
    return (data.data || [])
      .map((m) => String(m.id || ''))
      .filter((id) => id && !/embedding|whisper|tts|dall-e|moderation|realtime/i.test(id))
      .slice(0, 60);
  }

  async function testConnection(cfg) {
    const active = cfg || loadConfig();
    const models = await listModels(active);
    const chosen = normalizeModel(active.provider, active.model);
    let recommended = chosen;
    if (models.length && !models.includes(chosen)) {
      recommended = active.provider === 'gemini' ? pickPreferredGeminiModel(models) : models[0];
    }
    return {
      ok: true,
      models,
      recommendedModel: recommended,
      switched: Boolean(recommended && recommended !== chosen),
      message: models.length
        ? (recommended !== chosen
          ? `Connected! Loaded ${models.length} models. Selected active model: ${recommended}.`
          : `Connected! Verified ${models.length} available models using "${chosen}".`)
        : 'Connected! Your API key is valid.'
    };
  }

  function buildPrompt(paper) {
    const corpus = (paper.pageTexts || [])
      .slice(0, 14)
      .map((p) => `--- PAGE ${p.pageNumber} ---\n${p.text.slice(0, 3200)}`)
      .join('\n\n')
      .slice(0, 26000);

    return `You are a careful academic paper analyst. Read ONLY the provided extracted text from a research paper and produce a concise, faithful, strictly grounded JSON summary for these 6 sections: abstract, methodology, dataset, results, limitations, futureScope. Do NOT fabricate facts, metrics, or citations. If a section is not present in the text, return an empty summary string and empty bullets array.

Return ONLY valid JSON matching this exact shape:
{
  "abstract": { "summary": "2-3 crisp sentences", "bullets": ["concise factual point"] },
  "methodology": { "summary": "2-3 crisp sentences", "bullets": ["..."] },
  "dataset": { "summary": "2-3 crisp sentences", "bullets": ["..."] },
  "results": { "summary": "2-3 crisp sentences with exact numbers", "bullets": ["..."] },
  "limitations": { "summary": "2-3 crisp sentences", "bullets": ["..."] },
  "futureScope": { "summary": "2-3 crisp sentences", "bullets": ["..."] }
}

Paper title hint: ${paper.metadata.title}
Extracted text:
${corpus}`;
  }

  async function callGemini(model, key, prompt, useJsonMime = true) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
    const body = {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: useJsonMime ? { responseMimeType: 'application/json' } : {}
    };
    let res;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
    } catch (err) {
      throw new Error(formatNetworkError(err));
    }
    return res;
  }

  async function callOpenAI(base, model, key, prompt, useJsonFormat = true) {
    const body = {
      model,
      messages: [{ role: 'user', content: prompt }]
    };
    if (useJsonFormat) body.response_format = { type: 'json_object' };
    let res;
    try {
      res = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${key}`
        },
        body: JSON.stringify(body)
      });
    } catch (err) {
      throw new Error(formatNetworkError(err));
    }
    return res;
  }

  async function enhancePaper(paper, cfg) {
    const active = cfg || loadConfig();
    const key = String(active.apiKey || '').trim();
    if (!key) {
      throw new Error('Add an API key in AI Assist settings first.');
    }
    const textLen = (paper.pageTexts || []).reduce((s, p) => s + (p.text || '').trim().length, 0);
    if (textLen < 30) {
      throw new Error('This PDF has no selectable text to send to AI. Upload an OCR-processed PDF or paste text.');
    }

    const prompt = buildPrompt(paper);
    let model = normalizeModel(active.provider, active.model);
    let rawText = '';

    if (active.provider === 'gemini') {
      let res = await callGemini(model, key, prompt, true);

      // If model retired/not found (404), auto-discover an active model and retry once
      if (res.status === 404) {
        const available = await listModels({ ...active, apiKey: key }).catch(() => []);
        const fallback = pickPreferredGeminiModel(available);
        if (fallback && fallback !== model) {
          model = fallback;
          saveConfig({ ...active, apiKey: key, model });
          res = await callGemini(model, key, prompt, true);
        }
      }
      // If responseMimeType rejected (400), retry without it
      if (res.status === 400) {
        const errBody = await res.clone().text();
        if (/responseMimeType|response_mime_type|json/i.test(errBody)) {
          res = await callGemini(model, key, prompt, false);
        }
      }
      if (!res.ok) {
        throw new Error(formatApiError('gemini', res.status, await res.text()));
      }
      const data = await res.json();
      const parts = data?.candidates?.[0]?.content?.parts || [];
      // Filter out reasoning/thought parts emitted before the actual answer
      rawText = parts
        .filter((p) => !p.thought && typeof p.text === 'string')
        .map((p) => p.text)
        .join('\n');
    } else {
      const base = (active.endpoint || 'https://api.openai.com/v1').replace(/\/+$/, '');
      let res = await callOpenAI(base, model, key, prompt, true);
      if (res.status === 400) {
        const errBody = await res.clone().text();
        if (/response_format|json_object/i.test(errBody)) {
          res = await callOpenAI(base, model, key, prompt, false);
        }
      }
      if (!res.ok) {
        throw new Error(formatApiError('openai', res.status, await res.text()));
      }
      const data = await res.json();
      rawText = data?.choices?.[0]?.message?.content || '';
    }

    const parsed = extractJsonObject(rawText);
    for (const lens of DEFAULT_ORDER) {
      if (parsed[lens]?.summary) {
        paper.summaries[lens] = {
          summary: String(parsed[lens].summary),
          leadIds: paper.summaries[lens]?.leadIds || [],
          aiBullets: Array.isArray(parsed[lens].bullets) ? parsed[lens].bullets.map(String).slice(0, 5) : []
        };
      }
    }
    paper.aiEnhanced = true;
    paper.aiModelUsed = model;
    return paper;
  }

  global.PaperLensAI = {
    DEFAULT_GEMINI_MODEL,
    DEFAULT_OPENAI_MODEL,
    loadConfig,
    saveConfig,
    listModels,
    testConnection,
    enhancePaper
  };
})(window);
