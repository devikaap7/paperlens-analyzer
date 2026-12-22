/**
 * PaperLens deterministic research paper analysis engine.
 * Works 100% locally in the browser with zero API keys and zero hallucinated facts.
 */
(function (global) {
  const { DEFAULT_ORDER } = global.PaperLensConfig;

  const HEADING_RULES = [
    {
      lens: 'abstract',
      patterns: [
        /^abstract\b/i,
        /^executive\s+summary\b/i,
        /^summary\b/i,
        /^paper\s+overview\b/i,
        /^highlights?\b/i
      ]
    },
    {
      lens: 'futureScope',
      patterns: [
        /^conclusions?\s*(?:and|&|\/)\s*future\s*(?:work|scope|directions?|research|outlook)/i,
        /^future\s*(?:work|scope|directions?|research|prospects?|outlook|extensions?|avenues?|opportunities)/i,
        /^open\s*(?:problems?|questions?|challenges?)\s*(?:and|&)?\s*(?:future)?/i,
        /^next\s+steps\b/i,
        /^outlook\b/i,
        /^recommendations?\b/i,
        /^directions?\s+for\s+future/i
      ]
    },
    {
      lens: 'limitations',
      patterns: [
        /^limitations?\b/i,
        /^discussion\s*(?:and|&)\s*limitations?\b/i,
        /^scope\s*(?:and|&)\s*limitations?\b/i,
        /^threats?\s+to\s+validity\b/i,
        /^weaknesses?\b/i,
        /^failure\s*(?:modes?|cases?|analysis)\b/i,
        /^error\s+analysis\b/i,
        /^challenges?\s*(?:and|&)\s*limitations?\b/i,
        /^constraints?\s*(?:and|&)\s*limitations?\b/i,
        /^drawbacks?\b/i,
        /^broader\s+impacts?\s*(?:and|&)\s*limitations?\b/i
      ]
    },
    {
      lens: 'dataset',
      patterns: [
        /^datasets?\b/i,
        /^data\s*(?:set|sets|description|collection|sources?|preprocessing|preparation|curation|annotation|statistics|acquisition)\b/i,
        /^corpora\b|^corpus\b/i,
        /^benchmarks?\s*(?:and|&)?\s*(?:data|datasets?)?/i,
        /^participants?\b|^cohort\b|^study\s+population\b/i,
        /^datasets?\s*(?:and|&)\s*(?:experimental\s+setup|setup|preprocessing|metrics?|baselines?)/i
      ]
    },
    {
      lens: 'methodology',
      patterns: [
        /^methodolog(?:y|ies)\b/i,
        /^methods?\b/i,
        /^materials?\s*(?:and|&)\s*methods?\b/i,
        /^proposed\s+(?:method|methodology|framework|model|approach|system|architecture|algorithm|pipeline)/i,
        /^(?:our\s+)?(?:approach|framework|model|architecture|system\s+design|model\s+design|technical\s+approach|formulation|algorithm|pipeline)\b/i,
        /^problem\s+formulation\b/i,
        /^system\s+overview\b/i,
        /^implementation(?:\s+details)?\b/i,
        /^training\s*(?:setup|details?|objective|procedure)\b/i,
        /^study\s+design\b/i,
        /^inference\s*(?:and|&)?\s*(?:calibration|optimization)?\b/i,
        /^research\s+design\b/i
      ]
    },
    {
      lens: 'results',
      patterns: [
        /^(?:main\s+|experimental\s+|empirical\s+|quantitative\s+|qualitative\s+)?results?\b/i,
        /^experiments?\s*(?:and|&)\s*(?:results?|evaluation|analysis|discussion)/i,
        /^evaluations?\b/i,
        /^empirical\s+(?:evaluation|analysis|findings?)/i,
        /^findings?\b/i,
        /^performance(?:\s+(?:evaluation|analysis|comparison))?\b/i,
        /^ablation(?:\s+(?:studies|study|experiments?|analysis))?\b/i,
        /^comparison\s+(?:with|to|against)\s+(?:baselines?|state[- ]of[- ]the[- ]art)/i,
        /^discussion\s+of\s+results?\b/i,
        /^case\s+stud(?:y|ies)\b/i
      ]
    },
    {
      lens: 'other_intro',
      patterns: [
        /^introduction\b/i,
        /^background\b/i,
        /^related\s+work\b/i,
        /^literature\s+review\b/i,
        /^prior\s+work\b/i,
        /^motivation\b/i,
        /^preliminaries\b/i
      ]
    },
    {
      lens: 'other_discussion',
      patterns: [
        /^discussion\b/i,
        /^ethical\s+(?:considerations?|statement|implications?)\b/i,
        /^broader\s+impacts?\b/i,
        /^social\s+impacts?\b/i
      ]
    },
    {
      lens: 'other_conclusion',
      patterns: [
        /^conclusions?\b/i,
        /^concluding\s+remarks?\b/i,
        /^closing\s+remarks?\b/i
      ]
    },
    {
      lens: 'references',
      patterns: [
        /^references?\b/i,
        /^bibliography\b/i,
        /^works?\s+cited\b/i,
        /^acknowledg(?:e)?ments?\b/i,
        /^funding\b/i,
        /^author\s+contributions?\b/i,
        /^ethics\s+statement\b/i
      ]
    }
  ];

  // Weighted lexical cues for cross-section sentence routing & rescue
  const CUE_RULES = {
    abstract: [
      [/\bin\s+this\s+(?:paper|work|study|article)\b/i, 1.4],
      [/\bwe\s+(?:propose|introduce|present|develop|evaluate|demonstrate)\b/i, 1.2],
      [/\bour\s+(?:study|results?|findings?|experiments?)\s+(?:show|highlight|demonstrate|suggest|outline)\b/i, 1.1]
    ],
    methodology: [
      [/\b(?:architecture|backbone|encoder|decoder|transformer|classifier|framework|pipeline|algorithm|module|layer|block|tokenizer|attention)\b/i, 1.5],
      [/\b(?:loss\s+function|objective|InfoNCE|cross[- ]entropy|pinball\s+loss|regulariz|penalty|optimization|Sinkhorn|gradient|backprop)\b/i, 1.8],
      [/\b(?:trained?\s+(?:for|with|using)|hyperparameter|learning\s+rate|\blr\s*=|batch\s+size|epochs?|AdamW?|SGD|RMSProp|warmup|cosine\s+schedule|weight\s+decay|mixed\s+precision|bf16|fp16|dropout|early\s+stopping)\b/i, 2.1],
      [/\b(?:we\s+(?:employ|use|adopt|design|formulate|augment|optimize|fuse|decompose|initialize|convert|parameterize|compute)|A100|V100|H100|RTX\s*\d+|TPU|GPU)\b/i, 1.3],
      [/\b(?:inference\s+time|temperature[- ]scaled|calibrated|equation|formulation|cross[- ]view|feature\s+map)\b/i, 1.1]
    ],
    dataset: [
      [/\b(?:dataset|datasets|data\s+set|corpus|corpora|benchmark|cohort|participants?|patients?|subjects?|records?|observations?|samples?|images?|radiographs?|documents?|examples?)\b/i, 1.6],
      [/\b(?:train(?:ing)?|val(?:idation)?|test)\s*(?:\/\s*(?:val(?:idation)?|test))?\s*(?:split|partition|set)s?\b/i, 2.4],
      [/\b\d{1,3}\s*%\s*(?:train|training|validation|test|hold[- ]out)\b/i, 2.4],
      [/\b(?:k[- ]fold|\d+[- ]fold\s+cross[- ]validation|chronological\s+split|patient[- ]level\s+split|held[- ]out)\b/i, 2.2],
      [/\b(?:preprocess|normaliz|resized?|tokenized?|resampled?|de[- ]identified|annotated|labeled|curated|scraped|filtered|missing\s+values?|imputed?|smoothing|outliers?|masked|interquartile|DICOM|PHI)\b/i, 1.8],
      [/\b(?:totaling|comprising|consists?\s+of|contains?|spans?)\s+[\d,.]+\s*(?:k|m|b|million|thousand|billion)?\b/i, 1.5],
      [/\b(?:MIMIC|CheXpert|RSNA|VinDr|ImageNet|COCO|CIFAR|MNIST|GLUE|SuperGLUE|SQuAD|PubMed|AusGrid|UCI|Penn\s+Treebank|WMT|LibriSpeech|Kinetics|CelebA|MS[- ]MARCO|MMLU|GSM8K|HumanEval|CaseHOLD|CUAD|LexGLUE)\b/, 2.4]
    ],
    results: [
      [/\b(?:achiev(?:es?|ed|ing)|outperform(?:s|ed|ing)?|surpass(?:es|ed)?|beat(?:s)?|attains?|yields?|reduces?|lowers?|improves?|boosts?|increases?|cuts?)\b/i, 1.5],
      [/\b(?:AUROC|AUC|ROC[- ]AUC|mAP|mIoU|IoU|Dice|F1|precision|recall|accuracy|acc\.?|BLEU|ROUGE|METEOR|BERTScore|RMSE|MAE|MSE|MAPE|CRPS|R²|R\^2|perplexity|PPL|WER|CER|exact\s+match|EM|top[- ]1|top[- ]5|error\s+rate|false[- ]positive|coverage|latency|throughput|speedup|faster)\b/i, 2.1],
      [/\b(?:p\s*[<≤=]\s*0?\.\d+|statistically\s+significant|paired\s+bootstrap|t[- ]test|confidence\s+interval|ablation|table\s+\d+|fig(?:ure)?\.?\s*\d+|baseline|SOTA|state[- ]of[- ]the[- ]art|inter[- ]rater|blinded\s+reader)\b/i, 2.0],
      [/[+-]\s*\d+(?:\.\d+)?\s*(?:%|points?|pts?)/, 1.7],
      [/\b\d+(?:\.\d+)?\s*(?:x|×)\s*(?:faster|slower|higher|lower|improvement|reduction|speedup)/i, 2.2]
    ],
    limitations: [
      [/\b(?:limitation|limitations|limited\s+by|limited\s+to|constrain(?:s|ed|t|ts)?|drawback|weakness|shortcoming|caveat|downside|bottleneck)\b/i, 2.6],
      [/\b(?:fails?\s+to|failure\s+(?:mode|case)|struggles?\s+(?:to|with)|drops?\s+(?:sharply|significantly)|degrades?\s+(?:rapidly|under|when)|major\s+source\s+of\s+false\s+positives?|error\s+analysis|misclassif)/i, 2.2],
      [/\b(?:does\s+not\s+(?:explicitly|account|model|generalize|capture|handle)|not\s+yet\s+(?:been\s+)?(?:conducted|evaluated|tested|validated)|have\s+not\s+been\s+(?:conducted|evaluated|tested)|unable\s+to|cannot\s+(?:capture|generalize|handle)|unavailable\s+in|assumes?\s+accurate|relies?\s+solely\s+on)\b/i, 2.0],
      [/\b(?:bias|biases|demographic\s+shift|distribution\s+shift|prevalence\s+shift|domain\s+shift|noisy|leakage|unrepresentative|small\s+sample|overfit|hallucinat|compute\s+cost|reproducibility|threats?\s+to\s+validity|merit\s+discussion|remains?\s+(?:a\s+)?(?:challenge|major\s+source)|widen\s+uncertainty)\b/i, 1.9],
      [/\b(?:despite\s+(?:strong|promising|these)|however,\s+(?:our|the|this|performance|it)|one\s+(?:key\s+)?concern)\b/i, 0.9]
    ],
    futureScope: [
      [/\b(?:future\s+(?:work|scope|research|direction|directions|studies|study|iterations?|avenues?)|in\s+the\s+future|going\s+forward|looking\s+(?:ahead|forward))\b/i, 3.0],
      [/\b(?:we\s+(?:plan|aim|intend|hope|propose)\s+to|will\s+(?:investigate|explore|extend|integrate|deploy|validate|focus|examine|incorporate|address))\b/i, 2.4],
      [/\b(?:promising\s+(?:direction|avenue|area|path)|next\s+steps?|open\s+(?:problem|question|challenge)s?|remains?\s+to\s+be\s+(?:explored|seen|investigated)|worth\s+(?:exploring|investigating)|could\s+be\s+extended|should\s+be\s+explored|merits?\s+further)\b/i, 2.3],
      [/\b(?:federated\s+learning|prospective\s+(?:trials?|studies)|real[- ]world\s+deployment|closed[- ]loop|transfer\s+learning\s+on\s+low[- ]resource|concrete\s+avenues)\b/i, 1.1]
    ]
  };

  const KNOWN_DATASETS = [
    'MIMIC-CXR', 'MIMIC-III', 'MIMIC-IV', 'CheXpert', 'RSNA Pneumonia', 'VinDr-CXR', 'ChestX-ray14',
    'PadChest', 'NIH-CXR', 'ImageNet-21k', 'ImageNet', 'MS-COCO', 'COCO', 'CIFAR-10', 'CIFAR-100',
    'MNIST', 'Fashion-MNIST', 'Cityscapes', 'ADE20K', 'VOC', 'Kinetics-400', 'CelebA', 'LFW',
    'GLUE', 'SuperGLUE', 'SQuAD', 'SQuAD 2.0', 'MMLU', 'GSM8K', 'HumanEval', 'MBPP', 'MATH',
    'WMT14', 'WMT16', 'Penn Treebank', 'WikiText-103', 'MS MARCO', 'BEIR', 'HotpotQA', 'Natural Questions',
    'PubMedQA', 'MedQA', 'LibriSpeech', 'AudioSet', 'Common Voice', 'UCI Electricity Load Diagrams',
    'AusGrid Solar Homes', 'AusGrid', 'EPF-MicroNet', 'ERA5', 'ETTh1', 'ETTh2',
    'LexGLUE', 'CaseHOLD', 'CUAD', 'ContractNLI', 'MultiLegalPile', 'LegalBench', 'EUR-LEX',
    'UK Biobank', 'TCGA', 'BraTS', 'ADNI', 'MovieLens', 'Yelp', 'Amazon Reviews', 'UCI Adult'
  ];

  const LIMIT_CATEGORIES = [
    { label: 'Generalization', re: /\b(?:shift|pediatric|rare|cross[- ]geography|external|out[- ]of[- ]distribution|OOD|domain|low[- ]resource|generaliz|rural|legacy)\b/i },
    { label: 'Data & Bias', re: /\b(?:bias|demographic|race|sex|gender|fairness|adult|North American|noisy|label|annotation|report|unmetered|dropout|skew|imbalance|prevalence)\b/i },
    { label: 'Errors & Robustness', re: /\b(?:false\s+positive|error|failure|portable|ICU|device|storm|cloud|hallucinat|citation|temporal|static|longitudinal|feedback|endogenous|loop|degrad)\b/i },
    { label: 'Compute & Cost', re: /\b(?:compute|GPU|memory|cost|latency|expensive|reproducib|parameter|energy|budget)\b/i },
    { label: 'Validation Gap', re: /\b(?:trial|prospective|not\s+yet|offline|closed[- ]loop|randomized|audit|human\s+eval|user\s+study|pilot)\b/i }
  ];

  const METHOD_TECH_TERMS = [
    'Swin-Base', 'Swin', 'ViT', 'Vision Transformer', 'ResNet', 'ConvNeXt', 'UNet', 'U-Net', 'CLIP',
    'PubMedBERT', 'BioBERT', 'DeBERTa', 'RoBERTa', 'BERT', 'GPT-4', 'Llama', 'T5', 'BART', 'Transformer',
    'PatchTST', 'Autoformer', 'Temporal Fusion Transformer', 'GNN', 'Graph Transformer', 'GCN', 'GAT',
    'XGBoost', 'LightGBM', 'CatBoost', 'Random Forest', 'SVM', 'LSTM', 'GRU', 'BiLSTM', 'CNN', 'MLP',
    'LoRA', 'QLoRA', 'RLHF', 'DPO', 'RAG', 'InfoNCE', 'Sinkhorn-Knopp', 'Optimal Transport',
    'Cross-View Attention', 'Fourier-Patch', 'Kirchhoff', 'Power-Balance', 'Student-t', 'Quantile',
    'Diffusion', 'DDPM', 'GAN', 'VAE', 'Kalman', 'Conformal Prediction', 'AdamW', 'Adam', 'SGD',
    'Cosine Schedule', 'Mixed Precision', 'bf16', 'fp16', 'Cross-Validation', 'Bayesian', 'SHAP', 'LIME',
    'A100', 'H100', 'V100', 'RTX 4090', 'TPU', 'Jetson Orin Nano'
  ];

  const STOPWORDS = new Set([
    'a', 'an', 'the', 'and', 'or', 'but', 'if', 'then', 'else', 'when', 'while', 'where', 'with',
    'without', 'from', 'into', 'onto', 'upon', 'about', 'above', 'below', 'between', 'through',
    'during', 'before', 'after', 'over', 'under', 'for', 'of', 'in', 'on', 'at', 'to', 'by', 'as',
    'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did',
    'this', 'that', 'these', 'those', 'their', 'our', 'we', 'it', 'its', 'they', 'them', 'can',
    'may', 'will', 'would', 'should', 'could', 'also', 'such', 'more', 'most', 'very', 'than',
    'each', 'other', 'both', 'all', 'any', 'only', 'using', 'used', 'based', 'which', 'who'
  ]);

  function normalizeSpace(s) {
    return (s || '').replace(/\s+/g, ' ').trim();
  }

  function cleanHeadingText(lineText) {
    return normalizeSpace(lineText)
      .replace(/^(?:section\s+)?(?:\d+(?:\.\d+)*|[IVXLCDM]+|[A-Z])[\.\)\-:]?\s+(?=[A-Za-z])/i, '')
      .replace(/[:.\-—–]+$/, '')
      .trim();
  }

  function matchHeading(line) {
    const text = normalizeSpace(line.text);
    if (!text || text.length < 3) return null;

    // Handle inline "Abstract — ..." or "Abstract: ..." even when line exceeds heading length
    const inlineAbstract = text.match(/^abstract\s*[:\-—–]\s*(.+)$/i);
    if (inlineAbstract && inlineAbstract[1].length > 16) {
      return { lens: 'abstract', heading: 'Abstract', inlineRest: inlineAbstract[1] };
    }

    if (text.length > 92) return null;
    if (/[,;]$/.test(text)) return null;
    const wordCount = text.split(/\s+/).length;
    if (wordCount > 11) return null;

    // Exclude captions & figure references like "Table 1: Results..." or "Figure 2."
    if (/^(?:table|fig(?:ure)?|algorithm|listing|eq(?:uation)?)\.?\s+\d+/i.test(text)) return null;
    // Exclude reference list entries
    if (/^\[\d+\]/.test(text)) return null;
    // Exclude lines that end with sentence periods unless it's short title
    if (/\.$/.test(text) && wordCount > 4) return null;
    // Exclude numeric data rows
    if (/^[\d.,%\s\-+±()]+$/.test(text)) return null;

    const stripped = cleanHeadingText(text);
    if (!stripped || stripped.length < 3) return null;

    const looksHeading =
      line.isBold ||
      (line.fontRatio && line.fontRatio >= 1.07) ||
      /^(?:\d+(?:\.\d+){0,2}|[IVX]{1,4})[\.\)\-:]?\s+[A-Z]/.test(text) ||
      (text === text.toUpperCase() && /[A-Z]{3}/.test(text)) ||
      wordCount <= 4;

    if (!looksHeading) return null;

    for (const rule of HEADING_RULES) {
      for (const re of rule.patterns) {
        if (re.test(stripped)) {
          return { lens: rule.lens, heading: text, inlineRest: null };
        }
      }
    }

    // Recognize generic numbered subsection headings (e.g., "2.1 Dual-Encoder Architecture") so they break paragraphs cleanly
    if (/^\d+\.\d+(?:\.\d+)?\s+[A-Z][A-Za-z0-9\-&\/,\s()]+$/.test(text) && wordCount <= 8 && !/[.!?]$/.test(text)) {
      return { lens: 'subheading', heading: text, inlineRest: null };
    }
    return null;
  }

  function splitSentences(rawText) {
    if (!rawText) return [];
    let t = rawText
      .replace(/([a-z])-\s+([a-z])/g, '$1$2')
      .replace(/\s+/g, ' ')
      .trim();

    if (!t) return [];

    // Protect common abbreviations and decimal / figure markers
    const placeholders = [
      [/\bet\s+al\./gi, 'et al__DOT__'],
      [/\b(e\.g|i\.e|vs|cf|approx|ca|resp|incl|excl|no|vol|pp|fig|figs|eq|eqs|sec|tab|ref|refs|dr|prof|mr|ms|mrs|st|jr|sr)\./gi, '$1__DOT__'],
      [/\b([A-Z])\./g, '$1__DOT__'],
      [/(\d)\.(\d)/g, '$1__DEC__$2'],
      [/\b(v\d+)\.(\d+)/gi, '$1__DEC__$2']
    ];
    for (const [re, rep] of placeholders) {
      t = t.replace(re, rep);
    }

    // Split on sentence punctuation followed by capital letter / digit / bullet / quote
    const parts = t
      .split(/(?<=[.!?])\s+(?=[A-Z0-9"“(\[])/)
      .map((s) =>
        s
          .replace(/__DOT__/g, '.')
          .replace(/__DEC__/g, '.')
          .trim()
      )
      .filter((s) => s.length >= 24);

    // Further trim noisy standalone headers or references
    return parts.filter((s) => {
      const words = s.split(/\s+/).length;
      if (words < 5) return false;
      if (/^\[?\d+\]?\s+[A-Z][a-z]+,\s+[A-Z]\./.test(s)) return false;
      if (/^(?:copyright|preprint|accepted\s+at|proceedings\s+of|isbn|issn)\b/i.test(s) && words < 16) return false;
      return true;
    });
  }

  function scoreSentenceCues(text) {
    const scores = {
      abstract: 0,
      methodology: 0,
      dataset: 0,
      results: 0,
      limitations: 0,
      futureScope: 0
    };
    const matchedReasons = {};

    for (const [lens, rules] of Object.entries(CUE_RULES)) {
      let total = 0;
      const hits = [];
      for (const [re, weight] of rules) {
        const m = text.match(re);
        if (m) {
          total += weight;
          if (hits.length < 2) hits.push(m[0].trim());
        }
      }
      scores[lens] = total;
      matchedReasons[lens] = hits;
    }

    return { scores, matchedReasons };
  }

  function tokenize(text) {
    return (text.toLowerCase().match(/[a-z][a-z0-9\-]{2,}/g) || []).filter((w) => !STOPWORDS.has(w));
  }

  function jaccard(setA, setB) {
    if (!setA.size || !setB.size) return 0;
    let inter = 0;
    for (const x of setA) if (setB.has(x)) inter++;
    return inter / (setA.size + setB.size - inter);
  }

  function selectSynthesisLead(snippets, lensId, maxCount = 2) {
    if (!snippets.length) return { summary: '', leadIds: [] };
    if (snippets.length === 1) {
      return { summary: snippets[0].text, leadIds: [snippets[0].id] };
    }

    // Build word frequency map within section for centrality scoring
    const df = new Map();
    const tokenSets = snippets.map((sn) => {
      const toks = tokenize(sn.text);
      const set = new Set(toks);
      for (const w of set) df.set(w, (df.get(w) || 0) + 1);
      return set;
    });

    const scored = snippets.map((sn, idx) => {
      const words = sn.text.split(/\s+/).length;
      const lenBonus = words >= 12 && words <= 42 ? 1.15 : words > 42 && words <= 65 ? 0.9 : 0.6;
      let centrality = 0;
      for (const w of tokenSets[idx]) {
        const freq = df.get(w) || 1;
        if (freq > 1) centrality += freq / snippets.length;
      }
      const normCentrality = tokenSets[idx].size ? centrality / Math.sqrt(tokenSets[idx].size) : 0;
      const numericBonus = /\d+(?:\.\d+)?\s*(?:%|kW|ms|h|hours|k\b|M\b|AUROC|Dice|F1|RMSE|MAE|CRPS|p\s*<)/i.test(sn.text)
        ? (lensId === 'results' || lensId === 'dataset' ? 1.0 : 0.35)
        : 0;
      const pinBonus = sn.pinned ? 10 : 0;
      const posBonus = idx === 0 ? 0.55 : idx === 1 ? 0.25 : 0;
      const total = pinBonus + (sn.score || 1) * 0.5 + normCentrality * 1.4 + numericBonus + lenBonus * 0.4 + posBonus;
      return { sn, set: tokenSets[idx], score: total, idx };
    });

    scored.sort((a, b) => b.score - a.score);

    const chosen = [];
    for (const cand of scored) {
      if (chosen.length >= maxCount) break;
      const redundant = chosen.some((c) => jaccard(c.set, cand.set) > 0.52);
      if (!redundant) chosen.push(cand);
    }
    chosen.sort((a, b) => a.idx - b.idx);
    return {
      summary: chosen.map((c) => c.sn.text).join(' '),
      leadIds: chosen.map((c) => c.sn.id)
    };
  }

  function extractMetadata(pages, fullText, fileName) {
    const firstPage = pages[0] || { lines: [] };
    const lines = firstPage.lines || [];

    // Estimate title: largest font lines near top of page 1 (skipping section headings/meta)
    let title = '';
    const candidateLines = lines.slice(0, 14).filter((l) => {
      const t = normalizeSpace(l.text);
      if (!t || t.length < 6) return false;
      if (/^(?:arxiv:|preprint|doi:|http|www\.|proceedings|copyright|\d{1,3}$)/i.test(t)) return false;
      if (/^(?:abstract|introduction|methodology|methods?|datasets?|results?|experiments?|evaluation|limitations?|future\s+(?:work|scope)|conclusion|references?)\b/i.test(t)) return false;
      return true;
    });

    if (candidateLines.length) {
      const maxFont = Math.max(...candidateLines.map((l) => l.fontSize || 10));
      const titleGroup = [];
      for (const l of candidateLines) {
        if ((l.fontSize || 10) >= maxFont * 0.9 && titleGroup.length < 4) {
          titleGroup.push(normalizeSpace(l.text));
        } else if (titleGroup.length) {
          break;
        }
      }
      title = titleGroup.join(' ').replace(/\s*[:\-]\s*$/, '');
    }

    if (!title || title.length < 6) {
      title = (fileName || 'Untitled Research Paper')
        .replace(/\.pdf$/i, '')
        .replace(/[_\-]+/g, ' ')
        .trim();
    }

    // Extract authors from lines immediately after title (before Abstract / email / DOI)
    let authors = '';
    if (lines.length > 1) {
      const titleWords = new Set(tokenize(title));
      for (let i = 1; i < Math.min(12, lines.length); i++) {
        const t = normalizeSpace(lines[i].text);
        if (!t || t.length < 4) continue;
        if (/^abstract\b|^1\.?\s+introduction\b/i.test(t)) break;
        const tToks = tokenize(t);
        const overlap = tToks.length ? tToks.filter((w) => titleWords.has(w)).length / tToks.length : 1;
        if (overlap > 0.65) continue;
        if (/doi:|arxiv:|department|university|institute|center for|lab\b|@/i.test(t) && !/,/.test(t.replace(/.*·/, ''))) continue;
        const cleanAuthor = t.replace(/[0-9†‡∗*]+(?=,|\s|$)/g, '').replace(/\s+,/g, ',').replace(/\s+/g, ' ').trim();
        if (cleanAuthor.length >= 5 && cleanAuthor.length <= 160 && /[A-Z][a-z]+/.test(cleanAuthor)) {
          authors = cleanAuthor.replace(/[,;·]+$/, '');
          break;
        }
      }
    }

    const headText = lines.slice(0, 20).map((l) => l.text).join(' ');
    const doiMatch = (headText + ' ' + fullText.slice(0, 3000)).match(/\b(10\.\d{4,9}\/[-._;()\/:A-Z0-9]+)\b/i);
    const arxivMatch = (headText + ' ' + fullText.slice(0, 3000)).match(/\barXiv\s*:\s*(\d{4}\.\d{4,5}(?:v\d+)?)\b/i);
    const arxivYear = arxivMatch ? `20${arxivMatch[1].slice(0, 2)}` : '';
    const yearMatch = headText.match(/\b(199\d|20[0-3]\d)\b/) || fullText.slice(0, 2500).match(/\b(199\d|20[0-3]\d)\b/);
    const venueMatch = headText.match(/\b(NeurIPS|ICML|ICLR|CVPR|ICCV|ECCV|ACL|EMNLP|NAACL|AAAI|IJCAI|KDD|SIGIR|WWW|CHI|IEEE\s+[A-Z]{2,6}|ACM|Nature(?:\s+[A-Za-z]+)?|Science|PNAS|Lancet|MICCAI|Preprint|Scientific\s+Data|JMLR)\b/);

    const words = fullText.trim() ? fullText.trim().split(/\s+/).length : 0;
    const figureCount = new Set((fullText.match(/\bFig(?:ure)?\.?\s*\d+/gi) || []).map((s) => s.toLowerCase().replace(/figure/, 'fig').replace(/\s+/g, ''))).size;
    const tableCount = new Set((fullText.match(/\bTable\s*\d+/gi) || []).map((s) => s.toLowerCase().replace(/\s+/g, ''))).size;

    // Count references heuristically
    const refIdx = fullText.search(/\n\s*(?:references?|bibliography)\s*\n/i);
    let refCount = 0;
    if (refIdx !== -1) {
      const refTail = fullText.slice(refIdx);
      const bracketRefs = refTail.match(/\[\d{1,3}\]/g);
      refCount = bracketRefs ? new Set(bracketRefs).size : (refTail.match(/\n\s*\d+\.\s+[A-Z]/g) || []).length;
    }

    const doiRaw = doiMatch ? doiMatch[1].replace(/[.,;>\]\)]+$/, '') : '';
    const doi = doiRaw;
    return {
      title,
      authors: authors || 'Authors not explicitly parsed',
      year: yearMatch ? yearMatch[1] : arxivYear,
      venue: venueMatch ? venueMatch[1] : (arxivMatch ? 'arXiv' : ''),
      doi,
      arxiv: arxivMatch ? arxivMatch[1] : '',
      pageCount: pages.length,
      wordCount: words,
      readTimeMin: Math.max(1, Math.round(words / 230)),
      figureCount,
      tableCount,
      refCount
    };
  }

  function extractStructuredFacts(sections, fullText) {
    // 1. Datasets
    const datasetNames = new Set();
    const datasetPool = [...sections.dataset.map((s) => s.text), ...sections.results.map((s) => s.text), ...sections.abstract.map((s) => s.text)].join(' ');
    for (const name of KNOWN_DATASETS) {
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`\\b${escaped}\\b`, name.length <= 4 ? '' : 'i');
      if (re.test(datasetPool) || re.test(fullText)) {
        datasetNames.add(name);
      }
    }
    // Remove substring duplicates like 'ImageNet' when 'ImageNet-21k' already matched
    const dsList = Array.from(datasetNames).filter((item, _, arr) => {
      if (item === 'AusGrid' && arr.includes('AusGrid Solar Homes')) return false;
      if (item === 'COCO' && arr.includes('MS-COCO')) return false;
      if (item === 'SQuAD' && arr.includes('SQuAD 2.0')) return false;
      if (item === 'ImageNet' && arr.includes('ImageNet-21k')) return false;
      return true;
    }).slice(0, 8);

    // Dataset scale / split snippets
    const scaleMatches = [];
    const scaleText = sections.dataset.map((s) => s.text).join(' ') + ' ' + sections.abstract.map((s) => s.text).join(' ');
    const scaleRe = /\b(\d[\d,.]*\s*(?:million|thousand|[kKmMbB])?\s+(?:images?|radiographs?|studies|patients?|customers?|substations?|observations?|records?|documents?|samples?|cases?|tokens?|sentences?|articles?|examples?|pairs?|questions?|contracts?))\b/gi;
    let sm;
    const seenScale = new Set();
    while ((sm = scaleRe.exec(scaleText)) !== null && scaleMatches.length < 5) {
      const val = normalizeSpace(sm[1]);
      const key = val.toLowerCase();
      if (!seenScale.has(key) && !/^0\b|^1\s+/.test(val)) {
        seenScale.add(key);
        scaleMatches.push(val);
      }
    }
    const splitMatch = scaleText.match(/\b(\d{2}\s*%\s*train(?:ing)?[^.;]{0,115}?\d{1,2}\s*%\s*(?:held[- ]out\s+(?:internal\s+)?)?test)/i) ||
      scaleText.match(/\b(\d{2}\/\d{1,2}\/\d{1,2}\s*split|\d+[- ]fold\s+cross[- ]validation)/i);

    // 2. Method tech tags
    const methodText = sections.methodology.map((s) => s.text).join(' ');
    const rawMethodTags = [];
    for (const term of METHOD_TECH_TERMS) {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`\\b${escaped}\\b`, term.length <= 4 ? '' : 'i');
      if (re.test(methodText) && !rawMethodTags.includes(term)) {
        rawMethodTags.push(term);
      }
    }
    const methodTags = rawMethodTags.filter((item, _, arr) => {
      if (item === 'Swin' && arr.includes('Swin-Base')) return false;
      if (item === 'Adam' && arr.includes('AdamW')) return false;
      if (item === 'U-Net' && arr.includes('UNet')) return false;
      return true;
    }).slice(0, 10);

    // 3. Training hyperparams quick pills
    const hyperparams = [];
    const lrM = methodText.match(/\b(?:learning\s+rate|lr)\s*(?:=|of|:)?\s*([\d.]+e[-−]?\d+|0\.\d+)\b/i);
    if (lrM) hyperparams.push({ label: 'LR', value: lrM[1] });
    const epM = methodText.match(/\b(\d{1,4})\s+epochs?\b/i);
    if (epM) hyperparams.push({ label: 'Epochs', value: epM[1] });
    const bsM = methodText.match(/\bbatch\s+size\s*(?:=|of|:)?\s*(\d{1,5})\b/i);
    if (bsM) hyperparams.push({ label: 'Batch', value: bsM[1] });
    const hwM = methodText.match(/\b(\d+\s+(?:NVIDIA\s+)?(?:A100|H100|V100|RTX\s*\d{4}|TPU(?:\s*v\d+)?)(?:\s+\d+GB)?|Jetson\s+Orin\s+Nano)\b/i);
    if (hwM) hyperparams.push({ label: 'Hardware', value: hwM[1].replace('NVIDIA ', '') });

    // 4. Quantitative Result Metrics (for Executive Metric Strip & Results card)
    const metrics = [];
    const seenMetricKeys = new Set();
    const resultPool = [
      ...sections.results.map((s) => ({ text: s.text, page: s.page, id: s.id })),
      ...sections.abstract.map((s) => ({ text: s.text, page: s.page, id: s.id }))
    ];

    const metricPatterns = [
      { label: 'AUROC', re: /\b(?:macro\s+)?AUROC\s*(?:of|=|:|is)?\s*(\d{1,2}(?:\.\d+)?\s*%|\d\.\d{2,4})|(\d{1,2}(?:\.\d+)?\s*%)\s*(?:macro\s+)?AUROC/i, chartable: true },
      { label: 'Accuracy', re: /\baccuracy\s*(?:of|=|:|is|at)?\s*(\d{1,3}(?:\.\d+)?\s*%)|(\d{1,3}(?:\.\d+)?\s*%)\s*accuracy/i, chartable: true },
      { label: 'Precision', re: /\b(?:citation\s+)?precision\s*(?:of|=|:|from|to)?\s*(\d{1,3}(?:\.\d+)?\s*%)|(\d{1,3}(?:\.\d+)?\s*%)\s*(?:citation\s+)?precision/i, chartable: true },
      { label: 'Recall', re: /\brecall\s*(?:of|=|:)?\s*(\d{1,3}(?:\.\d+)?\s*%)|(\d{1,3}(?:\.\d+)?\s*%)\s*recall/i, chartable: true },
      { label: 'Dice', re: /\bDice(?:\s+localization\s+score|\s+score)?\s*(?:of|=|:)?\s*(\d{1,3}(?:\.\d+)?\s*%)|(\d{1,3}(?:\.\d+)?\s*%)\s*Dice/i, chartable: true },
      { label: 'F1 Score', re: /\bF1(?:\s+score)?\s*(?:=|of|:|to)?\s*(0?\.\d{2,4}|\d{1,3}(?:\.\d+)?\s*%)|(\d{1,3}(?:\.\d+)?\s*%)\s*F1(?:\s+score)?/i, chartable: true },
      { label: 'mIoU', re: /\b(0?\.\d{2,4})\s*mIoU|\bmIoU\s*(?:of|=|:)?\s*(0?\.\d{2,4}|\d{1,2}\.\d+\s*%)/i, chartable: false },
      { label: 'BLEU', re: /\bBLEU\s*(?:score)?\s*(?:of|=|:)?\s*(\d{1,2}(?:\.\d+)?)/i, chartable: false },
      { label: 'ROUGE-L', re: /\bROUGE[- ]?[L12]\s*(?:of|=|:)?\s*(\d{1,2}(?:\.\d+)?\s*%?)/i, chartable: false },
      { label: 'RMSE', re: /\bRMSE\s*(?:of|=|:)?\s*(\d+\.\d+(?:\s*(?:kW|MW|°C|ms|Å))?)/i, chartable: false },
      { label: 'MAE', re: /\bMAE\s*(?:of|=|:)?\s*(\d+\.\d+(?:\s*(?:kW|MW|°C|ms|Å))?)/i, chartable: false },
      { label: 'CRPS', re: /\bCRPS\s*(?:of|=|:|to)?\s*(0\.\d{2,4})/i, chartable: false },
      { label: 'Coverage', re: /\b(\d{2}(?:\.\d+)?\s*%)\s*empirical\s+(?:interval\s+)?coverage/i, chartable: true },
      { label: 'Error Cut', re: /\breduces?\s+[a-z\-\s]{0,22}?by\s+(\d{1,2}(?:\.\d+)?\s*%)/i, chartable: false },
      { label: 'Speedup', re: /\b(\d+(?:\.\d+)?\s*[x×])\s*faster/i, chartable: false },
      { label: 'Latency', re: /\b(\d+(?:\.\d+)?\s*ms)\s+(?:per\s+|latency|on\s+)/i, chartable: false },
      { label: 'p-value', re: /\b(p\s*[<≤]\s*0?\.\d+)/i, chartable: false }
    ];

    for (const item of resultPool) {
      for (const mp of metricPatterns) {
        if (metrics.length >= 8) break;
        const m = item.text.match(mp.re);
        if (!m) continue;
        const rawVal = normalizeSpace(m[1] || m[2] || '');
        if (!rawVal) continue;
        const key = `${mp.label}:${rawVal}`.toLowerCase();
        if (seenMetricKeys.has(mp.label.toLowerCase())) continue;
        seenMetricKeys.add(mp.label.toLowerCase());
        metrics.push({
          label: mp.label,
          value: rawVal.replace(/\s+%/g, '%').replace(/x$/i, '×'),
          numericPct: toPercent(rawVal, mp.label),
          chartable: mp.chartable && toPercent(rawVal, mp.label) !== null,
          page: item.page,
          snippetId: item.id,
          context: item.text.slice(0, 140)
        });
      }
    }

    // 5. Limitation categories present
    const limitText = sections.limitations.map((s) => s.text).join(' ');
    const limitTags = LIMIT_CATEGORIES.filter((c) => c.re.test(limitText)).map((c) => c.label);

    // 6. Abstract structured triad (Objective / Approach / Outcome)
    const abstractSnips = sections.abstract;
    const abstractTriad = {
      objective: '',
      approach: '',
      outcome: ''
    };
    for (const sn of abstractSnips) {
      if (!abstractTriad.approach && /\bwe\s+(?:propose|introduce|present|develop|design)\b/i.test(sn.text)) {
        abstractTriad.approach = sn.text;
      } else if (!abstractTriad.outcome && /\b(?:achiev|outperform|reduces?|improves?|demonstrat|evaluat|AUROC|RMSE|accuracy|F1|Dice|\d+%)/i.test(sn.text)) {
        abstractTriad.outcome = sn.text;
      } else if (!abstractTriad.objective) {
        abstractTriad.objective = sn.text;
      }
    }

    return {
      datasets: dsList,
      scaleMatches,
      splitInfo: splitMatch ? normalizeSpace(splitMatch[1]) : '',
      methodTags,
      hyperparams,
      metrics,
      limitTags,
      abstractTriad
    };
  }

  function toPercent(val, label) {
    const pm = String(val).match(/(\d{1,3}(?:\.\d+)?)\s*%/);
    if (pm) {
      const n = parseFloat(pm[1]);
      return n > 0 && n <= 100 ? n : null;
    }
    if ((label === 'F1 Score' || label === 'AUROC' || label === 'Dice') && /^0\.\d+$/.test(String(val))) {
      return Math.round(parseFloat(val) * 1000) / 10;
    }
    return null;
  }

  function classifySentence(text, activeHeadingLens, sourceHeading) {
    const { scores, matchedReasons } = scoreSentenceCues(text);

    // Strong structural prior from the containing section heading
    const PRIOR_BOOST = 2.8;
    const directLens = ['abstract', 'methodology', 'dataset', 'results', 'limitations', 'futureScope'].includes(activeHeadingLens)
      ? activeHeadingLens
      : null;

    if (directLens) {
      scores[directLens] += PRIOR_BOOST;
    }

    // Handle combined "Discussion and Limitations" or "Conclusion and Future Work"
    if (activeHeadingLens === 'other_discussion') {
      scores.limitations += 1.4;
      scores.results += 0.6;
    }
    if (activeHeadingLens === 'other_conclusion') {
      scores.futureScope += 1.4;
      scores.results += 0.4;
    }

    // Rescue cross-section sentences even inside direct sections if another lens clearly dominates
    let bestLens = null;
    let bestScore = 0;
    let secondScore = 0;

    for (const lens of DEFAULT_ORDER) {
      const s = scores[lens];
      if (s > bestScore) {
        secondScore = bestScore;
        bestScore = s;
        bestLens = lens;
      } else if (s > secondScore) {
        secondScore = s;
      }
    }

    // Inside Abstract, keep everything in Abstract (unless user wants to drag out later)
    if (activeHeadingLens === 'abstract') {
      return {
        lens: 'abstract',
        score: Math.max(scores.abstract, 3.0),
        origin: 'heading',
        reason: 'Abstract section'
      };
    }

    // Require strong cross-section signal to pull a sentence OUT of an explicit heading section
    if (directLens && bestLens !== directLens) {
      const leadDiff = bestScore - scores[directLens];
      if (leadDiff < 1.35 || bestScore < 3.0) {
        return {
          lens: directLens,
          score: scores[directLens],
          origin: 'heading',
          reason: sourceHeading ? `From "${sourceHeading}"` : 'Heading match'
        };
      }
      return {
        lens: bestLens,
        score: bestScore,
        origin: 'inferred',
        reason: matchedReasons[bestLens]?.length ? `Cue: ${matchedReasons[bestLens][0]}` : 'Keyword cue'
      };
    }

    if (bestLens && bestScore >= 1.8) {
      const isHeadingMatch = directLens === bestLens;
      return {
        lens: bestLens,
        score: bestScore,
        origin: isHeadingMatch ? 'heading' : 'inferred',
        reason: isHeadingMatch
          ? (sourceHeading ? `From "${sourceHeading}"` : 'Heading match')
          : (matchedReasons[bestLens]?.length ? `Cue: ${matchedReasons[bestLens][0]}` : 'Keyword cue')
      };
    }

    return {
      lens: 'other',
      score: bestScore,
      origin: 'unassigned',
      reason: sourceHeading ? `From "${sourceHeading}"` : 'Unclassified'
    };
  }

  function analyzePages(pages, options = {}) {
    const fileName = options.fileName || 'Research Paper.pdf';
    const fullText = pages.map((p) => p.lines.map((l) => l.text).join('\n')).join('\n\n');
    const metadata = extractMetadata(pages, fullText, fileName);

    const sections = {
      abstract: [],
      methodology: [],
      dataset: [],
      results: [],
      limitations: [],
      futureScope: []
    };
    const other = [];
    const pageSectionTags = {}; // pageNum -> Set of lens ids
    const headingStatus = {}; // lens -> 'heading' | 'inferred' | 'missing'

    let activeLens = null;
    let activeHeading = '';
    let inReferences = false;
    let snippetCounter = 1;
    const seenSentences = new Set();

    // Flush buffer of paragraph text under current heading before changing heading
    let bufferText = [];
    let bufferPage = 1;

    function flushBuffer() {
      if (!bufferText.length || inReferences) {
        bufferText = [];
        return;
      }
      const joined = bufferText.join(' ');
      const sentences = splitSentences(joined);
      for (const sent of sentences) {
        const normKey = sent.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 90);
        if (normKey.length < 18 || seenSentences.has(normKey)) continue;
        seenSentences.add(normKey);

        // Skip tiny pure author/affiliation lines before abstract
        if (!activeLens && /(?:@|university|institute|department|preprint|arXiv)/i.test(sent)) continue;

        const cls = classifySentence(sent, activeLens, activeHeading);
        const item = {
          id: `sn_${snippetCounter++}`,
          text: sent,
          page: bufferPage,
          score: Number(cls.score.toFixed(2)),
          origin: cls.origin,
          reason: cls.reason,
          sourceHeading: activeHeading || '',
          pinned: false,
          userNote: false
        };

        if (cls.lens === 'other') {
          other.push(item);
        } else {
          sections[cls.lens].push(item);
          if (!pageSectionTags[bufferPage]) pageSectionTags[bufferPage] = new Set();
          pageSectionTags[bufferPage].add(cls.lens);
          if (cls.origin === 'heading') headingStatus[cls.lens] = 'heading';
          else if (headingStatus[cls.lens] !== 'heading') headingStatus[cls.lens] = 'inferred';
        }
      }
      bufferText = [];
    }

    for (const page of pages) {
      const pNum = page.pageNumber;
      for (const line of page.lines) {
        const raw = normalizeSpace(line.text);
        if (!raw) {
          flushBuffer();
          continue;
        }
        // Skip bare page numbers
        if (/^\d{1,3}$/.test(raw)) continue;

        const hMatch = matchHeading(line);
        if (hMatch) {
          flushBuffer();
          if (hMatch.lens === 'references') {
            inReferences = true;
            activeLens = 'references';
            activeHeading = hMatch.heading;
            continue;
          }
          // Only exit references if a major non-reference section appears? Usually references are end.
          if (inReferences) continue;

          // Subheadings split paragraph flow cleanly while keeping parent lens active
          if (hMatch.lens === 'subheading') {
            continue;
          }

          activeLens = hMatch.lens;
          activeHeading = hMatch.heading;
          if (hMatch.inlineRest) {
            bufferPage = pNum;
            bufferText.push(hMatch.inlineRest);
          }
          continue;
        }

        if (inReferences) continue;

        // Avoid table captions being mixed into prose when very tabular
        if (/^table\s+\d+[:.]/i.test(raw)) {
          flushBuffer();
          bufferPage = pNum;
          bufferText.push(raw);
          flushBuffer();
          continue;
        }

        // Start a new page-attributed paragraph chunk when page changes mid-sentence?
        // Actually keep sentence page anchored to start page for clean citation jump.
        if (!bufferText.length) bufferPage = pNum;
        bufferText.push(raw);

        // Flush when buffer ends with terminal punctuation and has decent size
        if (/[.!?]$/.test(raw) && bufferText.join(' ').length > 260) {
          flushBuffer();
        }
      }
      flushBuffer();
    }

    // Fallback: if abstract was empty, check first page for "Abstract" paragraph inline
    if (!sections.abstract.length && pages[0]) {
      const p1 = pages[0].lines.map((l) => l.text).join(' ');
      const absM = p1.match(/\bAbstract\b[\s:—–\-]+([\s\S]{80,1400}?)(?:\b1\.?\s+Introduction\b|\bKeywords?\b|\bIndex\s+Terms\b|$)/i);
      if (absM) {
        const sents = splitSentences(absM[1]);
        for (const sent of sents) {
          sections.abstract.push({
            id: `sn_${snippetCounter++}`,
            text: sent,
            page: 1,
            score: 3.5,
            origin: 'heading',
            reason: 'Abstract section',
            sourceHeading: 'Abstract',
            pinned: false,
            userNote: false
          });
        }
        headingStatus.abstract = 'heading';
      }
    }

    // Build synthesis leads & status for all 6 lenses
    const summaries = {};
    const status = {};
    for (const lens of DEFAULT_ORDER) {
      const lead = selectSynthesisLead(sections[lens], lens, lens === 'abstract' ? 2 : 2);
      summaries[lens] = lead;
      if (sections[lens].length === 0) {
        status[lens] = 'missing';
      } else {
        status[lens] = headingStatus[lens] === 'heading' ? 'heading' : 'inferred';
      }
    }

    const facts = extractStructuredFacts(sections, fullText);
    const pageTagsSerialized = {};
    for (const [k, v] of Object.entries(pageSectionTags)) {
      pageTagsSerialized[k] = Array.from(v);
    }

    const isLikelyScanned = pages.length > 0 && metadata.wordCount < 25;

    const id = options.id || `paper_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    return {
      id,
      fileName,
      isSample: Boolean(options.isSample),
      isLikelyScanned,
      sampleBadge: options.sampleBadge || '',
      hasPdfBinary: Boolean(options.hasPdfBinary),
      analyzedAt: new Date().toISOString(),
      aiEnhanced: false,
      metadata,
      order: [...DEFAULT_ORDER],
      sections,
      other: other.slice(0, 60),
      summaries,
      status,
      facts,
      pageTags: pageTagsSerialized,
      pageTexts: pages.map((p) => ({
        pageNumber: p.pageNumber,
        text: p.lines.map((l) => l.text).join('\n')
      }))
    };
  }

  function recomputeDerived(paper) {
    for (const lens of DEFAULT_ORDER) {
      const list = paper.sections[lens] || [];
      paper.summaries[lens] = selectSynthesisLead(list, lens, 2);
      if (list.length === 0) {
        paper.status[lens] = 'missing';
      } else if (paper.status[lens] === 'missing') {
        paper.status[lens] = list.some((s) => s.origin === 'heading') ? 'heading' : 'inferred';
      }
    }
    const fullText = (paper.pageTexts || []).map((p) => p.text).join('\n\n');
    paper.facts = extractStructuredFacts(paper.sections, fullText);
    return paper;
  }

  global.PaperLensExtractor = {
    analyzePages,
    recomputeDerived,
    splitSentences
  };
})(window);
