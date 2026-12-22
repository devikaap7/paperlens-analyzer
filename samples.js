/**
 * Built-in realistic research paper samples run through the live extraction engine.
 */
(function (global) {
  function lines(arr) {
    return arr.map((item) => {
      if (typeof item === 'string') {
        return { text: item, fontSize: 9.5, fontRatio: 1.0, isBold: false };
      }
      return Object.assign({ fontSize: 9.5, fontRatio: 1.0, isBold: false }, item);
    });
  }

  const SAMPLES = [
    {
      id: 'sample_medvision',
      label: 'MedVision-CLIP',
      domain: 'Medical AI · Multimodal',
      fileName: 'medvision-clip-paper.pdf',
      realPdfPath: 'samples/medvision-clip-paper.pdf',
      pages: [
        {
          pageNumber: 1,
          lines: lines([
            { text: 'MedVision-CLIP: Region-Grounded Vision-Language Pretraining for Multi-View Radiology Diagnosis', fontSize: 15.5, fontRatio: 1.65, isBold: true },
            { text: 'Ananya Rao, Henrik Lindholm, Mei-Ling Zhou, David Okafor', fontSize: 10, fontRatio: 1.05 },
            { text: 'Center for Computational Medicine · arXiv:2602.11482 · DOI: 10.48550/arXiv.2602.11482', fontSize: 8.5, fontRatio: 0.9 },
            { text: 'Abstract', fontSize: 11.2, fontRatio: 1.2, isBold: true },
            'Multimodal vision-language models trained on chest radiographs struggle to localize subtle focal findings such as small pneumothoraces or early interstitial edema, because global image-text contrastive objectives dilute spatial supervision across long radiology reports.',
            'We propose MedVision-CLIP, a region-grounded dual-encoder architecture combining hierarchical multi-scale Swin patches with structured clinical entity graphs extracted from free-text findings.',
            'Across four external benchmarks totaling 398,420 frontal and lateral radiographs, MedVision-CLIP achieves a macro AUROC of 92.4% (+3.8% over prior SOTA), a Dice localization score of 74.6%, and cuts zero-shot false-positive alerts by 29.3% while operating at 41 ms per study on a single consumer GPU.',
            'Our study highlights remaining failure modes on rare pediatric pathologies and portable ICU scans, and outlines concrete directions for temporal change modeling and federated clinical deployment.',
            { text: '1. Introduction', fontSize: 11, fontRatio: 1.18, isBold: true },
            'Clinical chest radiography remains the highest-volume diagnostic imaging modality worldwide, yet radiologist shortages create significant reporting delays in acute care settings.',
            'Recent contrastive frameworks such as BioViL and CheXzero align full radiographs with entire report paragraphs, yielding strong global classification accuracy but weak spatial grounding when pathologies occupy less than 3% of the thoracic field.',
            'In this work, we introduce MedVision-CLIP, designed to bridge fine-grained anatomical localization with scalable report-level supervision without requiring manual bounding-box annotations during pretraining.'
          ])
        },
        {
          pageNumber: 2,
          lines: lines([
            { text: '2. Methodology', fontSize: 11, fontRatio: 1.18, isBold: true },
            { text: '2.1 Dual-Encoder Architecture', fontSize: 10, fontRatio: 1.07, isBold: true },
            'Our visual backbone employs a Swin-Base hierarchical transformer initialized from ImageNet-21k weights and adapted to 512x512 single-channel radiographs.',
            'Multi-scale feature maps from stages 3 and 4 are fused through a lightweight deformable cross-view attention block that exchanges spatial keys between frontal (PA/AP) and lateral projections whenever paired views exist.',
            'On the language side, we encode parsed clinical sentences with a 12-layer domain-adapted PubMedBERT encoder equipped with explicit negation and uncertainty gating tokens.',
            { text: '2.2 Region-Grounded Contrastive Objective', fontSize: 10, fontRatio: 1.07, isBold: true },
            'Rather than computing a single cosine similarity per study, we optimize a composite loss combining global InfoNCE alignment, soft optimal-transport phrase-to-patch grounding, and a hard-negative anatomical swap regularizer.',
            'Specifically, each extracted finding phrase is aligned to the top-k visual patch tokens via Sinkhorn-Knopp normalization with temperature 0.07.',
            'We train for 40 epochs using AdamW (learning rate 1.2e-4, weight decay 0.02, cosine schedule, 2,000 warmup steps) with effective batch size 256 across 4 NVIDIA A100 80GB GPUs in mixed precision (bf16).',
            'At inference time, temperature-scaled cosine similarities are converted into calibrated disease probabilities using held-out validation logits, producing attention rollout localization maps at 41 ms latency per two-view exam.'
          ])
        },
        {
          pageNumber: 3,
          lines: lines([
            { text: '3. Datasets and Experimental Setup', fontSize: 11, fontRatio: 1.18, isBold: true },
            'We pretrain exclusively on MIMIC-CXR v2.0 containing 227,835 radiographic studies and 377,110 DICOM images paired with free-text reports.',
            'Patient-level splits strictly prevent leakage: 80% training (182,268 studies), 10% validation (22,783 studies), and 10% held-out internal test (22,784 studies).',
            'De-identified timestamps and Protected Health Information markers are masked prior to tokenization.',
            'For zero-shot generalization and localization evaluation, we test on three external datasets never seen during pretraining: CheXpert (224,316 images labeled for 14 thoracic observations across 65,240 patients), RSNA Pneumonia detection benchmark (26,684 radiographs with radiologist-drawn bounding boxes), and VinDr-CXR external hospital cohort (18,000 images from Vietnam with 22 local labels).',
            'Images are resized with aspect-preserving padding to 512x512, clipped to the 1st-99.5th intensity percentiles, and normalized via training-set mean and standard deviation.'
          ])
        },
        {
          pageNumber: 4,
          lines: lines([
            { text: '4. Results', fontSize: 11, fontRatio: 1.18, isBold: true },
            'MedVision-CLIP achieves 92.4% macro AUROC on internal MIMIC-CXR (+2.9% over BioViL-T and +3.8% over CheXzero), 89.7% macro AUROC on zero-shot CheXpert, and 86.2% on the cross-geography VinDr-CXR cohort.',
            'On RSNA Pneumonia localization, our region-grounded objective attains 74.6% Dice and 0.612 mIoU, outperforming global CLIP pretraining by +11.4 points.',
            'Ablation experiments confirm statistically significant gains (paired bootstrap test, p < 0.001) from each component: removing optimal-transport phrase grounding reduces RSNA Dice from 74.6% to 65.1% (-9.5%), while disabling negation gating increases false-positive pleural effusion alerts by 29.3%.',
            'Cross-view fusion yields the largest boost on cardiomegaly (+4.1% AUROC) and retrocardiac consolidation (+5.3%).',
            'In a blinded reader pilot with 3 board-certified radiologists over 400 triage cases, MedVision-CLIP lowered median review time by 32% with inter-rater F1 = 0.89.',
            { text: '5. Discussion and Limitations', fontSize: 11, fontRatio: 1.18, isBold: true },
            'Despite strong benchmark performance, several important limitations constrain immediate clinical deployment.',
            'First, pretraining relies solely on adult North American academic hospital records from MIMIC-CXR; performance drops sharply on rare pediatric pathologies and severe scoliosis cases (macro AUROC 76.4%), reflecting demographic and prevalence shift.',
            'Second, portable AP intensive-care radiographs containing dense support devices (pacemakers, endotracheal tubes, ECG leads) remain a major source of false positives, accounting for 38% of localization errors in our qualitative error analysis.',
            'Third, our model evaluates studies statically without longitudinal comparison against prior exams, whereas clinicians routinely rely on interval change to distinguish chronic scarring from acute pneumonia.',
            'Fourth, automated report entity parsing inherits occasional extraction errors (estimated 4.7% noisy phrase links) on heavily hedged or non-standard dictation templates.',
            'Finally, prospective multi-site randomized clinical trials and fairness audits across race, sex, and scanner vendor subgroups have not yet been conducted, and compute cost during pretraining may limit reproducibility for smaller clinics.'
          ])
        },
        {
          pageNumber: 5,
          lines: lines([
            { text: '6. Conclusion and Future Scope', fontSize: 11, fontRatio: 1.18, isBold: true },
            'We presented MedVision-CLIP, a region-grounded vision-language framework achieving state-of-the-art classification and weak localization on chest radiography without bounding-box supervision.',
            'Looking forward, we plan to incorporate longitudinal multi-timepoint graph transformers to model disease progression and interval change across patient histories.',
            'We also aim to extend region-grounded pretraining to 3D volumetric modalities such as thoracic CT and brain MRI via sparse octree tokens.',
            'In the future, deploying privacy-preserving federated learning with differential privacy across geographically diverse community hospitals will improve cross-site equity.',
            'Finally, integrating calibrated conformal prediction sets will provide statistically guaranteed uncertainty bounds before clinicians rely on automated triage flags.',
            { text: 'References', fontSize: 11, fontRatio: 1.18, isBold: true },
            '[1] Johnson, A. E., et al. MIMIC-CXR database. Scientific Data, 2019.',
            '[2] Tiu, E., et al. CheXzero. Nature Biomedical Engineering, 2022.',
            '[3] Bannur, S., et al. BioViL-T. CVPR, 2023.',
            '[4] Irvin, J., et al. CheXpert. AAAI, 2019.',
            '[5] Nguyen, H. Q., et al. VinDr-CXR. Scientific Data, 2022.'
          ])
        }
      ]
    },
    {
      id: 'sample_gridformer',
      label: 'GridFormer-T',
      domain: 'Energy · Time-Series',
      fileName: 'gridformer-energy-paper.pdf',
      realPdfPath: 'samples/gridformer-energy-paper.pdf',
      pages: [
        {
          pageNumber: 1,
          lines: lines([
            { text: 'GridFormer-T: Physics-Informed Temporal Transformers for Probabilistic Microgrid Load Forecasting', fontSize: 15, fontRatio: 1.6, isBold: true },
            { text: 'Tomasz Zielinski, Priya Subramanian, Mateo Alvarez', fontSize: 10, fontRatio: 1.05 },
            { text: 'ETH Energy Systems Group · IEEE TSG Preprint · DOI: 10.1109/TSG.2026.004912', fontSize: 8.5, fontRatio: 0.9 },
            { text: 'Abstract', fontSize: 11, fontRatio: 1.18, isBold: true },
            'Renewable-heavy microgrids exhibit sharp ramps caused by rooftop photovoltaic intermittency, electric-vehicle charging spikes, and abrupt weather fronts.',
            'Conventional deep forecasters provide point predictions that ignore thermodynamic constraints and degrade rapidly under out-of-distribution heatwaves.',
            'We introduce GridFormer-T, a probabilistic temporal transformer embedding differentiable power-balance priors and dual weather-calendar attention.',
            'Evaluated on 1.48M hourly metering records across three regional microgrid datasets, GridFormer-T reduces normalized RMSE by 18.6%, improves Continuous Ranked Probability Score (CRPS) to 0.041, and achieves 94.8% empirical coverage for 95% prediction intervals while running 3.4x faster than diffusion baselines on edge controllers.'
          ])
        },
        {
          pageNumber: 2,
          lines: lines([
            { text: '1. Methodology', fontSize: 11, fontRatio: 1.18, isBold: true },
            'GridFormer-T decomposes multivariate demand into slow seasonal trends, weather-driven thermal loads, and stochastic prosumer residuals using a learnable Fourier-patch tokenizer.',
            'Each encoder layer alternates intra-day local attention with cross-variable covariate attention that fuses solar irradiance forecasts, ambient temperature, humidity, electricity tariff signals, and holiday calendars.',
            'To guarantee physical plausibility, we augment quantile pinball loss with a differentiable Kirchhoff power-balance penalty constraining aggregate feeder load against summed sub-meter branches plus estimated line losses.',
            'Output heads parameterize a shifted Student-t predictive distribution over horizons from 1 hour to 7 days ahead.',
            'All models are trained with AdamW (lr = 3e-4, batch size 128, 60 epochs, early stopping on validation CRPS) on a single NVIDIA RTX 4090 GPU with 5-seed ensemble averaging.',
            { text: '2. Dataset and Preprocessing', fontSize: 11, fontRatio: 1.18, isBold: true },
            'Experiments span three real-world smart-grid benchmarks totaling 1.48 million hourly observations: AusGrid Solar Homes (300 residential customers across 3 years with rooftop PV generation and net demand), UCI Electricity Load Diagrams (370 substations over 4 years resampled to hourly), and EPF-MicroNet (an institutional campus microgrid featuring 12 EV fast-chargers, battery storage, and co-located ERA5 weather reanalysis).',
            'We apply strict chronological splits: 70% training, 15% validation, and 15% test to prevent look-ahead leakage.',
            'Sensor dropouts shorter than 6 hours are filled via Kalman smoothing; longer outages are masked inside the attention matrix and scaled using training interquartile ranges.'
          ])
        },
        {
          pageNumber: 3,
          lines: lines([
            { text: '3. Results', fontSize: 11, fontRatio: 1.18, isBold: true },
            'On the 24-hour ahead forecasting benchmark, GridFormer-T achieves an MAE of 0.19 kW and RMSE of 0.31 kW on AusGrid, outperforming PatchTST (RMSE 0.38 kW, -18.6% error reduction), Temporal Fusion Transformer (RMSE 0.40 kW), and Autoformer (RMSE 0.44 kW).',
            'Across extreme heatwave test days (>98th percentile temperature), the physics-informed power-balance term cuts peak-load underprediction bias by 31.2% (p < 0.005).',
            'For uncertainty quantification, GridFormer-T achieves CRPS = 0.041 and 94.8% empirical interval coverage at nominal 95% confidence, compared with 87.3% coverage for unconstrained quantile transformers.',
            'Inference latency averages 14.2 ms per horizon sweep on an edge Jetson Orin Nano, making our architecture 3.4x faster than TimeDiff diffusion forecasters.',
            { text: '4. Limitations', fontSize: 11, fontRatio: 1.18, isBold: true },
            'GridFormer-T assumes accurate day-ahead numerical weather forecasts; degraded cloud-cover predictions during convective storms significantly widen uncertainty tails and increase solar-ramp RMSE by 27%.',
            'The power-balance constraint requires topology knowledge of sub-meter hierarchies, which is unavailable in legacy unmetered rural feeders.',
            'Battery dispatch feedback loops create endogenous demand shifts that are not explicitly modeled during open-loop offline evaluation.',
            { text: '5. Future Scope', fontSize: 11, fontRatio: 1.18, isBold: true },
            'Future work will investigate closed-loop co-optimization pairing GridFormer-T directly with model-predictive battery dispatch controllers.',
            'We also plan to extend the framework to graph-adaptive topologies capable of handling dynamically reconfigured feeders and incorporate real-time satellite cloud-motion vectors for sub-15-minute nowcasting.',
            'Additionally, we aim to validate transfer learning on low-resource microgrids in sub-Saharan Africa and South Asia with less than 30 days of historical metering.',
            { text: 'References', fontSize: 11, fontRatio: 1.18, isBold: true },
            '[1] Nie, Y., et al. PatchTST. ICLR, 2023.',
            '[2] Lim, B., et al. Temporal Fusion Transformers. IJF, 2021.',
            '[3] Ratnam, E. L., et al. AusGrid Solar Homes dataset. Energy Informatics, 2017.'
          ])
        }
      ]
    },
    {
      id: 'sample_lexbench',
      label: 'LexBench',
      domain: 'NLP · Legal LLM Evaluation',
      fileName: 'lexbench-legal-rag-2026.pdf',
      realPdfPath: '',
      pages: [
        {
          pageNumber: 1,
          lines: lines([
            { text: 'LexBench: Measuring Citation Grounding and Statutory Drift in Retrieval-Augmented Legal Language Models', fontSize: 15, fontRatio: 1.6, isBold: true },
            { text: 'Claire Beaumont, Raghav Kulkarni, Sofia Morales', fontSize: 10, fontRatio: 1.05 },
            { text: 'ACL 2026 Findings · Preprint · DOI: 10.18653/v1/2026.findings-acl.418', fontSize: 8.5, fontRatio: 0.9 },
            { text: 'Abstract', fontSize: 11, fontRatio: 1.18, isBold: true },
            'Large language models deployed in legal research frequently produce fluent answers backed by fabricated case citations or superseded statutes.',
            'We introduce LexBench, a longitudinal evaluation suite covering 18,400 contract, regulatory, and appellate QA tasks paired with versioned statutory snapshots from 2014 to 2025.',
            'Benchmarking nine retrieval-augmented generation (RAG) pipelines reveals that temporal hybrid retrieval raises citation precision from 68.4% to 88.9% and F1 score to 0.84, yet even frontier models still cite overruled precedents in 11.7% of multi-hop queries.'
          ])
        },
        {
          pageNumber: 2,
          lines: lines([
            { text: '2. Methodology', fontSize: 11, fontRatio: 1.18, isBold: true },
            'Our evaluation pipeline pairs a bi-encoder dense retriever (fine-tuned with InfoNCE on statutory amendment graphs) with a BM25 lexical filter and a timestamp-aware reranker that down-weights repealed provisions unless explicitly queried historically.',
            'Each generated legal memo is scored along three axes: answer entailment, exact span-level citation faithfulness verified against retrieved paragraphs, and temporal validity against court overruling trees.',
            'Retriever training runs for 12 epochs using AdamW (learning rate 2e-5, batch size 64) on 2 NVIDIA H100 GPUs.',
            { text: '3. Benchmark Datasets', fontSize: 11, fontRatio: 1.18, isBold: true },
            'LexBench unifies newly curated appellate digests with four public legal corpora totaling 18,400 evaluated QA pairs: CUAD (commercial contract clauses), CaseHOLD (judicial holding selection), ContractNLI (NDA entailment), and EUR-LEX (European Union directives).',
            'Attorney annotators double-verified 2,500 stratified test examples (Cohen kappa = 0.86), yielding a 60% train / 15% validation / 25% test split.'
          ])
        },
        {
          pageNumber: 3,
          lines: lines([
            { text: '4. Results', fontSize: 11, fontRatio: 1.18, isBold: true },
            'Temporal hybrid RAG achieves 88.9% citation precision, 84.2% exact temporal validity, and an F1 score of 0.84 across LexBench, outperforming vanilla dense RAG (F1 = 0.71, citation precision 68.4%) by +13 points (p < 0.001).',
            'Contract clause extraction on CUAD reaches 91.3% accuracy, whereas multi-jurisdictional appellate synthesis drops to 69.8% due to conflicting precedents.',
            'On superseded-statute traps, adding amendment-graph reranking reduces obsolete citation hallucinations by 44.5%.',
            { text: '5. Limitations', fontSize: 11, fontRatio: 1.18, isBold: true },
            'LexBench covers primarily English common-law and EU directive documents, leaving civil-law jurisdictions and multilingual regional courts underrepresented.',
            'Automated claim-level verification occasionally penalizes valid paraphrased legal reasoning and may miss subtle jurisdictional carve-outs.',
            'Human expert review remains expensive, constraining full multi-attorney grading to a 2,500-example subset rather than all 18,400 pairs.',
            { text: '6. Future Work', fontSize: 11, fontRatio: 1.18, isBold: true },
            'Future iterations will expand LexBench to multilingual statutory corpora across Asia-Pacific and Latin American legal systems.',
            'We plan to investigate formal citation-graph neuro-symbolic verifiers that guarantee zero overruled precedents before surfacing drafting suggestions to practicing attorneys.',
            'Finally, longitudinal live monitoring benchmarks should track how model drift behaves as new legislation takes effect quarterly.',
            { text: 'References', fontSize: 11, fontRatio: 1.18, isBold: true },
            '[1] Chalkidis, I., et al. LexGLUE. ACL, 2022.',
            '[2] Hendrycks, D., et al. CUAD. NeurIPS Datasets, 2021.'
          ])
        }
      ]
    }
  ];

  global.PaperLensSamples = SAMPLES;
})(window);
