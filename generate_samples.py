"""Generate realistic multi-page two-column academic PDF samples for PaperLens."""
from pathlib import Path
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY, TA_LEFT
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import inch
from reportlab.platypus import (
    BaseDocTemplate,
    Frame,
    NextPageTemplate,
    PageBreak,
    PageTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)

OUT_DIR = Path(__file__).parent


def build_styles():
    return {
        "title": ParagraphStyle(
            "Title",
            fontName="Times-Bold",
            fontSize=15.5,
            leading=19,
            alignment=TA_CENTER,
            spaceAfter=8,
            textColor=colors.HexColor("#171614"),
        ),
        "authors": ParagraphStyle(
            "Authors",
            fontName="Times-Roman",
            fontSize=9.8,
            leading=13,
            alignment=TA_CENTER,
            spaceAfter=4,
            textColor=colors.HexColor("#33312D"),
        ),
        "meta": ParagraphStyle(
            "Meta",
            fontName="Times-Italic",
            fontSize=8.5,
            leading=11,
            alignment=TA_CENTER,
            spaceAfter=12,
            textColor=colors.HexColor("#5B5750"),
        ),
        "h1": ParagraphStyle(
            "H1",
            fontName="Times-Bold",
            fontSize=10.8,
            leading=13,
            spaceBefore=10,
            spaceAfter=4,
            textColor=colors.HexColor("#141311"),
        ),
        "h2": ParagraphStyle(
            "H2",
            fontName="Times-BoldItalic",
            fontSize=9.4,
            leading=12,
            spaceBefore=6,
            spaceAfter=2.5,
            textColor=colors.HexColor("#22201C"),
        ),
        "body": ParagraphStyle(
            "Body",
            fontName="Times-Roman",
            fontSize=9.0,
            leading=11.8,
            alignment=TA_JUSTIFY,
            spaceAfter=5.5,
            textColor=colors.HexColor("#1B1A17"),
        ),
        "caption": ParagraphStyle(
            "Caption",
            fontName="Times-Italic",
            fontSize=8.0,
            leading=10.2,
            alignment=TA_LEFT,
            spaceBefore=4,
            spaceAfter=6,
            textColor=colors.HexColor("#44403A"),
        ),
        "ref": ParagraphStyle(
            "Ref",
            fontName="Times-Roman",
            fontSize=7.8,
            leading=10.0,
            leftIndent=12,
            firstLineIndent=-12,
            spaceAfter=3.2,
            textColor=colors.HexColor("#2C2A26"),
        ),
    }


def make_doc(filename: Path, running_title: str):
    page_w, page_h = LETTER
    margin_x = 0.62 * inch
    top_y = 0.68 * inch
    bottom_y = 0.62 * inch
    gutter = 0.28 * inch
    col_w = (page_w - 2 * margin_x - gutter) / 2

    def header_footer(canvas, doc):
        canvas.saveState()
        canvas.setFont("Times-Roman", 7.8)
        canvas.setFillColor(colors.HexColor("#66625A"))
        if doc.page > 1:
            canvas.drawString(margin_x, page_h - 0.42 * inch, running_title)
            canvas.drawRightString(page_w - margin_x, page_h - 0.42 * inch, "Preprint · 2026")
            canvas.setStrokeColor(colors.HexColor("#D4D0C8"))
            canvas.setLineWidth(0.4)
            canvas.line(margin_x, page_h - 0.47 * inch, page_w - margin_x, page_h - 0.47 * inch)
        canvas.drawCentredString(page_w / 2, 0.34 * inch, str(doc.page))
        canvas.restoreState()

    doc = BaseDocTemplate(
        str(filename),
        pagesize=LETTER,
        title=running_title,
        author="PaperLens Sample Generator",
    )

    header_h = 1.68 * inch
    body_h_p1 = page_h - top_y - bottom_y - header_h
    body_h = page_h - top_y - bottom_y

    p1_frames = [
        Frame(margin_x, page_h - top_y - header_h, page_w - 2 * margin_x, header_h, id="p1_top", topPadding=0, bottomPadding=4, leftPadding=0, rightPadding=0),
        Frame(margin_x, bottom_y, col_w, body_h_p1, id="p1_left", topPadding=0, bottomPadding=0, leftPadding=0, rightPadding=0),
        Frame(margin_x + col_w + gutter, bottom_y, col_w, body_h_p1, id="p1_right", topPadding=0, bottomPadding=0, leftPadding=0, rightPadding=0),
    ]
    two_col_frames = [
        Frame(margin_x, bottom_y, col_w, body_h, id="col_left", topPadding=0, bottomPadding=0, leftPadding=0, rightPadding=0),
        Frame(margin_x + col_w + gutter, bottom_y, col_w, body_h, id="col_right", topPadding=0, bottomPadding=0, leftPadding=0, rightPadding=0),
    ]
    doc.addPageTemplates([
        PageTemplate(id="FirstPage", frames=p1_frames, onPage=header_footer),
        PageTemplate(id="TwoCol", frames=two_col_frames, onPage=header_footer),
    ])
    return doc


def build_medvision_pdf():
    st = build_styles()
    doc = make_doc(
        OUT_DIR / "medvision-clip-paper.pdf",
        "MedVision-CLIP: Grounded Radiology Report Alignment",
    )
    story = [
        Paragraph(
            "MedVision-CLIP: Region-Grounded Vision-Language Pretraining for Multi-View Radiology Diagnosis",
            st["title"],
        ),
        Paragraph(
            "Ananya Rao<sup>1</sup>, Henrik Lindholm<sup>2</sup>, Mei-Ling Zhou<sup>1</sup>, David Okafor<sup>3</sup>",
            st["authors"],
        ),
        Paragraph(
            "<sup>1</sup>Center for Computational Medicine · <sup>2</sup>KTH Royal Institute · <sup>3</sup>Toronto Clinical AI Lab · arXiv:2602.11482 · DOI: 10.48550/arXiv.2602.11482",
            st["meta"],
        ),
        Paragraph(
            "<b>Abstract</b> — Multimodal vision-language models trained on chest radiographs struggle to localize subtle focal findings such as small pneumothoraces or early interstitial edema, because global image-text contrastive objectives dilute spatial supervision across long radiology reports. We propose <b>MedVision-CLIP</b>, a region-grounded dual-encoder architecture combining hierarchical multi-scale Swin patches with structured clinical entity graphs extracted from free-text findings. Across four external benchmarks totaling 398,420 frontal and lateral radiographs, MedVision-CLIP achieves a macro AUROC of 92.4% (+3.8% over prior SOTA), a Dice localization score of 74.6%, and cuts zero-shot false-positive alerts by 29.3% while operating at 41 ms per study on a single consumer GPU. Our study highlights remaining failure modes on rare pediatric pathologies and portable ICU scans, and outlines concrete directions for temporal change modeling and federated clinical deployment.",
            st["body"],
        ),
        NextPageTemplate("TwoCol"),
        Paragraph("1. Introduction", st["h1"]),
        Paragraph(
            "Clinical chest radiography remains the highest-volume diagnostic imaging modality worldwide, yet radiologist shortages create significant reporting delays in acute care settings. Recent contrastive frameworks such as BioViL and CheXzero align full radiographs with entire report paragraphs, yielding strong global classification accuracy but weak spatial grounding when pathologies occupy less than 3% of the thoracic field.",
            st["body"],
        ),
        Paragraph(
            "In this work, we introduce MedVision-CLIP, designed to bridge fine-grained anatomical localization with scalable report-level supervision without requiring manual bounding-box annotations during pretraining. Our main contributions are: (i) a cross-view spatial token aggregator unifying frontal PA and lateral views, (ii) a negation-aware clinical entity parser aligning anatomical phrases to patch clusters, and (iii) comprehensive external validation across shift regimes including portable bedside exams.",
            st["body"],
        ),
        Paragraph("2. Methodology", st["h1"]),
        Paragraph("2.1 Dual-Encoder Architecture", st["h2"]),
        Paragraph(
            "Our visual backbone employs a Swin-Base hierarchical transformer initialized from ImageNet-21k weights and adapted to 512x512 single-channel radiographs. Multi-scale feature maps from stages 3 and 4 are fused through a lightweight deformable cross-view attention block that exchanges spatial keys between frontal (PA/AP) and lateral projections whenever paired views exist. On the language side, we encode parsed clinical sentences with a 12-layer domain-adapted PubMedBERT encoder equipped with explicit negation and uncertainty gating tokens.",
            st["body"],
        ),
        Paragraph("2.2 Region-Grounded Contrastive Objective", st["h2"]),
        Paragraph(
            "Rather than computing a single cosine similarity per study, we optimize a composite loss combining global InfoNCE alignment, soft optimal-transport phrase-to-patch grounding, and a hard-negative anatomical swap regularizer. Specifically, each extracted finding phrase is aligned to the top-k visual patch tokens via Sinkhorn-Knopp normalization with temperature 0.07. We train for 40 epochs using AdamW (learning rate 1.2e-4, weight decay 0.02, cosine schedule, 2,000 warmup steps) with effective batch size 256 across 4 NVIDIA A100 80GB GPUs in mixed precision (bf16). Total pretraining wall-clock time is 19.4 hours.",
            st["body"],
        ),
        Paragraph("2.3 Inference & Calibration", st["h2"]),
        Paragraph(
            "At inference time, temperature-scaled cosine similarities are converted into calibrated disease probabilities using held-out validation logits. Grad-free attention rollout overlays directly produce interpretable localization maps at 41 ms latency per two-view exam.",
            st["body"],
        ),
        Paragraph("3. Datasets and Experimental Setup", st["h1"]),
        Paragraph(
            "We pretrain exclusively on MIMIC-CXR v2.0 (227,835 radiographic studies, 377,110 DICOM images paired with free-text reports). Patient-level splits strictly prevent leakage: 80% training (182,268 studies), 10% validation (22,783 studies), and 10% held-out internal test (22,784 studies). De-identified timestamps and Protected Health Information markers are masked prior to tokenization.",
            st["body"],
        ),
        Paragraph(
            "For zero-shot generalization and localization evaluation, we test on three external datasets never seen during pretraining: (1) <b>CheXpert</b> test and validation splits (224,316 images labeled for 14 thoracic observations across 65,240 patients), (2) <b>RSNA Pneumonia</b> detection benchmark (26,684 radiographs with radiologist-drawn bounding boxes), and (3) <b>VinDr-CXR</b> external hospital cohort (18,000 images from Vietnam with 22 local labels). Images are resized with aspect-preserving padding to 512x512, clipped to the 1st–99.5th intensity percentiles, and normalized via training-set mean and standard deviation.",
            st["body"],
        ),
        Paragraph("4. Results", st["h1"]),
        Paragraph(
            "Table 1 summarizes macro AUROC across 14 pathologies and localization Dice scores against five competitive baselines. MedVision-CLIP achieves 92.4% macro AUROC on internal MIMIC-CXR (+2.9% over BioViL-T and +3.8% over CheXzero), 89.7% macro AUROC on zero-shot CheXpert, and 86.2% on the cross-geography VinDr-CXR cohort. On RSNA Pneumonia localization, our region-grounded objective attains 74.6% Dice and 0.612 mIoU, outperforming global CLIP pretraining by +11.4 points.",
            st["body"],
        ),
        Table(
            [
                ["Model", "MIMIC AUROC", "CheXpert ZS", "RSNA Dice", "Latency"],
                ["CheXzero", "88.6%", "85.9%", "59.8%", "68 ms"],
                ["BioViL-T", "89.5%", "86.8%", "63.2%", "74 ms"],
                ["MedCLIP", "87.9%", "85.1%", "61.5%", "55 ms"],
                ["MedVision-CLIP", "92.4%", "89.7%", "74.6%", "41 ms"],
            ],
            colWidths=[1.15 * inch, 0.72 * inch, 0.68 * inch, 0.56 * inch, 0.45 * inch],
            style=TableStyle([
                ("FONTNAME", (0, 0), (-1, 0), "Times-Bold"),
                ("FONTNAME", (0, 1), (-1, -1), "Times-Roman"),
                ("FONTNAME", (0, 4), (-1, 4), "Times-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 7.1),
                ("LINEABOVE", (0, 0), (-1, 0), 0.8, colors.black),
                ("LINEBELOW", (0, 0), (-1, 0), 0.5, colors.black),
                ("LINEBELOW", (0, -1), (-1, -1), 0.8, colors.black),
                ("ALIGN", (1, 0), (-1, -1), "RIGHT"),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
                ("TOPPADDING", (0, 0), (-1, -1), 3),
            ]),
        ),
        Paragraph(
            "Table 1: Multi-benchmark classification AUROC (%), localization Dice (%), and per-study latency on RTX 4090.",
            st["caption"],
        ),
        Paragraph(
            "Ablation experiments confirm statistically significant gains (paired bootstrap test, p < 0.001) from each component: removing optimal-transport phrase grounding reduces RSNA Dice from 74.6% to 65.1% (-9.5%), while disabling negation gating increases false-positive pleural effusion alerts by 29.3%. Cross-view fusion yields the largest boost on cardiomegaly (+4.1% AUROC) and retrocardiac consolidation (+5.3%). In a blinded reader pilot with 3 board-certified radiologists over 400 triage cases, MedVision-CLIP lowered median review time by 32% with inter-rater F1 = 0.89.",
            st["body"],
        ),
        Paragraph("5. Discussion and Limitations", st["h1"]),
        Paragraph(
            "Despite strong benchmark performance, several important limitations constrain immediate clinical deployment. First, pretraining relies solely on adult North American academic hospital records from MIMIC-CXR; performance drops sharply on rare pediatric pathologies and severe scoliosis cases (macro AUROC 76.4%), reflecting demographic and prevalence shift. Second, portable AP intensive-care radiographs containing dense support devices (pacemakers, endotracheal tubes, ECG leads) remain a major source of false positives, accounting for 38% of localization errors in our qualitative error analysis.",
            st["body"],
        ),
        Paragraph(
            "Third, our model evaluates studies statically without longitudinal comparison against prior exams, whereas clinicians routinely rely on interval change to distinguish chronic scarring from acute pneumonia. Fourth, automated report entity parsing inherits occasional extraction errors (estimated 4.7% noisy phrase links) on heavily hedged or non-standard dictation templates. Finally, prospective multi-site randomized clinical trials and fairness audits across race, sex, and scanner vendor subgroups have not yet been conducted, and compute cost during pretraining may limit reproducibility for smaller clinics.",
            st["body"],
        ),
        Paragraph("6. Conclusion and Future Scope", st["h1"]),
        Paragraph(
            "We presented MedVision-CLIP, a region-grounded vision-language framework achieving state-of-the-art classification and weak localization on chest radiography without bounding-box supervision. Looking forward, we plan to pursue four concrete avenues of future work: (1) incorporating longitudinal multi-timepoint graph transformers to model disease progression and interval change across patient histories; (2) extending region-grounded pretraining to 3D volumetric modalities such as thoracic CT and brain MRI via sparse octree tokens; (3) deploying privacy-preserving federated learning with differential privacy across geographically diverse community hospitals; and (4) integrating calibrated conformal prediction sets so clinicians receive statistically guaranteed uncertainty bounds before trusting automated triage flags.",
            st["body"],
        ),
        Paragraph("References", st["h1"]),
        Paragraph("[1] Johnson, A. E., et al. MIMIC-CXR, a de-identified publicly available database of chest radiographs with free-text reports. Scientific Data, 2019.", st["ref"]),
        Paragraph("[2] Tiu, E., et al. Expert-level detection of pathologies from unannotated chest X-ray images via self-supervised learning (CheXzero). Nature Biomedical Engineering, 2022.", st["ref"]),
        Paragraph("[3] Bannur, S., et al. Learning to exploit temporal structure for biomedical vision-language processing (BioViL-T). CVPR, 2023.", st["ref"]),
        Paragraph("[4] Irvin, J., et al. CheXpert: A large chest radiograph dataset with uncertainty labels and expert comparison. AAAI, 2019.", st["ref"]),
        Paragraph("[5] Nguyen, H. Q., et al. VinDr-CXR: An open dataset of chest X-rays with radiologist annotations. Scientific Data, 2022.", st["ref"]),
    ]
    doc.build(story)


def build_gridformer_pdf():
    st = build_styles()
    doc = make_doc(
        OUT_DIR / "gridformer-energy-paper.pdf",
        "GridFormer-T: Probabilistic Microgrid Load Forecasting",
    )
    story = [
        Paragraph(
            "GridFormer-T: Physics-Informed Temporal Transformers for Probabilistic Microgrid Load Forecasting",
            st["title"],
        ),
        Paragraph(
            "Tomasz Zielinski<sup>1</sup>, Priya Subramanian<sup>2</sup>, Mateo Alvarez<sup>2</sup>",
            st["authors"],
        ),
        Paragraph(
            "<sup>1</sup>ETH Energy Systems Group · <sup>2</sup>Solaris Grid Research · IEEE TSG Preprint · DOI: 10.1109/TSG.2026.004912",
            st["meta"],
        ),
        Paragraph(
            "<b>Abstract</b> — Renewable-heavy microgrids exhibit sharp ramps caused by rooftop photovoltaic intermittency, electric-vehicle charging spikes, and abrupt weather fronts. Conventional deep forecasters provide point predictions that ignore thermodynamic constraints and degrade rapidly under out-of-distribution heatwaves. We introduce <b>GridFormer-T</b>, a probabilistic temporal transformer embedding differentiable power-balance priors and dual weather-calendar attention. Evaluated on 1.48M hourly metering records across three regional microgrid datasets, GridFormer-T reduces normalized RMSE by 18.6%, improves Continuous Ranked Probability Score (CRPS) to 0.041, and achieves 94.8% empirical coverage for 95% prediction intervals while running 3.4x faster than diffusion baselines on edge controllers.",
            st["body"],
        ),
        NextPageTemplate("TwoCol"),
        Paragraph("1. Methodology", st["h1"]),
        Paragraph(
            "GridFormer-T decomposes multivariate demand into slow seasonal trends, weather-driven thermal loads, and stochastic prosumer residuals using a learnable Fourier-patch tokenizer. Each encoder layer alternates intra-day local attention with cross-variable covariate attention that fuses solar irradiance forecasts, ambient temperature, humidity, electricity tariff signals, and holiday calendars.",
            st["body"],
        ),
        Paragraph(
            "To guarantee physical plausibility, we augment quantile pinball loss with a differentiable Kirchhoff power-balance penalty constraining aggregate feeder load against summed sub-meter branches plus estimated line losses. Output heads parameterize a shifted Student-t predictive distribution over horizons from 1 hour to 7 days ahead. All models are trained with AdamW (lr = 3e-4, batch size 128, 60 epochs, early stopping on validation CRPS) on a single NVIDIA RTX 4090 GPU with 5-seed ensemble averaging.",
            st["body"],
        ),
        Paragraph("2. Dataset and Preprocessing", st["h1"]),
        Paragraph(
            "Experiments span three real-world smart-grid benchmarks totaling 1.48 million hourly observations: (1) <b>AusGrid Solar Homes</b> (300 residential customers across 3 years with rooftop PV generation and net demand), (2) <b>UCI Electricity Load Diagrams</b> (370 substations over 4 years sampled at 15-minute intervals and resampled to hourly), and (3) <b>EPF-MicroNet</b> (an institutional campus microgrid featuring 12 EV fast-chargers, battery storage, and co-located ERA5 weather reanalysis).",
            st["body"],
        ),
        Paragraph(
            "We apply strict chronological splits: 70% training, 15% validation, and 15% test to prevent look-ahead leakage. Sensor dropouts shorter than 6 hours are filled via Kalman smoothing; longer outages are masked inside the attention matrix. Continuous covariates are robustly scaled using interquartile ranges computed exclusively on the training partition.",
            st["body"],
        ),
        Paragraph("3. Results", st["h1"]),
        Paragraph(
            "On the 24-hour ahead forecasting benchmark, GridFormer-T achieves an MAE of 0.19 kW and RMSE of 0.31 kW on AusGrid, outperforming PatchTST (RMSE 0.38 kW, -18.6% error reduction), Temporal Fusion Transformer (RMSE 0.40 kW), and Autoformer (RMSE 0.44 kW). Across extreme heatwave test days (>98th percentile temperature), the physics-informed power-balance term cuts peak-load underprediction bias by 31.2% (p < 0.005).",
            st["body"],
        ),
        Paragraph(
            "For uncertainty quantification, GridFormer-T achieves CRPS = 0.041 and 94.8% empirical interval coverage at nominal 95% confidence, compared with 87.3% coverage for unconstrained quantile transformers. Inference latency averages 14.2 ms per horizon sweep on an edge Jetson Orin Nano, making our architecture 3.4x faster than TimeDiff diffusion forecasters.",
            st["body"],
        ),
        Paragraph("4. Limitations", st["h1"]),
        Paragraph(
            "Three limitations merit discussion. First, GridFormer-T assumes accurate day-ahead numerical weather forecasts; degraded cloud-cover predictions during convective storms significantly widen uncertainty tails and increase solar-ramp RMSE by 27%. Second, the power-balance constraint requires topology knowledge of sub-meter hierarchies, which is unavailable in legacy unmetered rural feeders. Third, battery dispatch feedback loops create endogenous demand shifts that are not explicitly modeled during open-loop offline evaluation.",
            st["body"],
        ),
        Paragraph("5. Future Scope", st["h1"]),
        Paragraph(
            "Future work will investigate closed-loop co-optimization pairing GridFormer-T directly with model-predictive battery dispatch controllers. We also plan to extend the framework to graph-adaptive topologies capable of handling dynamically reconfigured feeders, incorporate real-time satellite cloud-motion vectors for sub-15-minute nowcasting, and validate transfer learning on low-resource microgrids in sub-Saharan Africa and South Asia with less than 30 days of historical metering.",
            st["body"],
        ),
        Paragraph("References", st["h1"]),
        Paragraph("[1] Nie, Y., et al. A Time Series is Worth 64 Words: Long-term Forecasting with Transformers (PatchTST). ICLR, 2023.", st["ref"]),
        Paragraph("[2] Lim, B., et al. Temporal Fusion Transformers for interpretable multi-horizon time series forecasting. IJF, 2021.", st["ref"]),
        Paragraph("[3] Ratnam, E. L., et al. Residential load and rooftop PV generation dataset (AusGrid). Energy Informatics, 2017.", st["ref"]),
    ]
    doc.build(story)


if __name__ == "__main__":
    build_medvision_pdf()
    build_gridformer_pdf()
    print("Generated sample PDFs in", OUT_DIR)
