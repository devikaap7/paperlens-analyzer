/**
 * PaperLens configuration and semantic section definitions.
 */
(function (global) {
  const LENSES = [
    {
      id: 'abstract',
      title: 'Abstract',
      shortTitle: 'Abstract',
      subtitle: 'Problem, approach & core takeaway',
      emptyHint: 'No explicit abstract found. Drag snippets here or add a note.',
      color: '#2563EB',
      colorSoft: '#EFF6FF',
      darkColor: '#60A5FA',
      darkSoft: 'rgba(96, 165, 250, 0.14)',
      icon: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M4.2 3.5h11.6v13H4.2z"/><path d="M7 7h6M7 10h6M7 13h3.8"/></svg>`
    },
    {
      id: 'methodology',
      title: 'Methodology',
      shortTitle: 'Method',
      subtitle: 'Architecture, algorithm & training setup',
      emptyHint: 'No explicit methodology detected. Drag relevant snippets here.',
      color: '#4F46E5',
      colorSoft: '#EEF2FF',
      darkColor: '#818CF8',
      darkSoft: 'rgba(129, 140, 248, 0.15)',
      icon: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3.5" width="5" height="4.5" rx="1"/><rect x="12" y="3.5" width="5" height="4.5" rx="1"/><rect x="7.5" y="12" width="5" height="4.5" rx="1"/><path d="M8 5.75h4M5.5 8v2a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1V8M10 11v1"/></svg>`
    },
    {
      id: 'dataset',
      title: 'Dataset',
      shortTitle: 'Dataset',
      subtitle: 'Corpora, sample sizes, splits & preprocessing',
      emptyHint: 'No dataset details detected. Drag data or benchmark mentions here.',
      color: '#B45309',
      colorSoft: '#FFFBEB',
      darkColor: '#FBBF24',
      darkSoft: 'rgba(251, 191, 36, 0.14)',
      icon: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="10" cy="5.2" rx="6" ry="2.2"/><path d="M4 5.2v9.6c0 1.2 2.7 2.2 6 2.2s6-1 6-2.2V5.2"/><path d="M4 10c0 1.2 2.7 2.2 6 2.2s6-1 6-2.2"/></svg>`
    },
    {
      id: 'results',
      title: 'Results',
      shortTitle: 'Results',
      subtitle: 'Metrics, benchmarks, ablations & findings',
      emptyHint: 'No quantitative results isolated. Drag finding snippets here.',
      color: '#059669',
      colorSoft: '#ECFDF5',
      darkColor: '#34D399',
      darkSoft: 'rgba(52, 211, 153, 0.14)',
      icon: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 16.5h13"/><rect x="5" y="10.5" width="2.4" height="6" rx="0.5"/><rect x="8.8" y="7" width="2.4" height="9.5" rx="0.5"/><rect x="12.6" y="4" width="2.4" height="12.5" rx="0.5"/></svg>`
    },
    {
      id: 'limitations',
      title: 'Limitations',
      shortTitle: 'Limitations',
      subtitle: 'Weaknesses, failure cases, biases & constraints',
      emptyHint: 'No explicit limitations stated. Drag caveats or error notes here.',
      color: '#DC2626',
      colorSoft: '#FEF2F2',
      darkColor: '#F87171',
      darkSoft: 'rgba(248, 113, 113, 0.14)',
      icon: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3.2 2.8 15.8a1 1 0 0 0 .87 1.5h12.66a1 1 0 0 0 .87-1.5L10 3.2Z"/><path d="M10 8v3.6M10 14.3h.01"/></svg>`
    },
    {
      id: 'futureScope',
      title: 'Future Scope',
      shortTitle: 'Future Scope',
      subtitle: 'Open problems, extensions & next steps',
      emptyHint: 'No explicit future work found. Drag forward-looking ideas here.',
      color: '#7C3AED',
      colorSoft: '#F5F3FF',
      darkColor: '#A78BFA',
      darkSoft: 'rgba(167, 139, 250, 0.15)',
      icon: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="6.8"/><path d="M12.8 7.2 11 11l-3.8 1.8L9 9l3.8-1.8Z"/></svg>`
    }
  ];

  const LENS_MAP = Object.fromEntries(LENSES.map((l) => [l.id, l]));
  const DEFAULT_ORDER = LENSES.map((l) => l.id);

  const STORAGE_KEYS = {
    library: 'paperlens_library_v1',
    theme: 'paperlens_theme_v1',
    aiConfig: 'paperlens_ai_config_v1',
    viewMode: 'paperlens_view_mode_v1'
  };

  global.PaperLensConfig = {
    LENSES,
    LENS_MAP,
    DEFAULT_ORDER,
    STORAGE_KEYS
  };
})(window);
