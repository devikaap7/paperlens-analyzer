# PaperLens — Research Paper Analyzer

Drag and drop any research paper PDF and PaperLens extracts and organizes its **Abstract**, **Methodology**, **Dataset**, **Results**, **Limitations**, and **Future Scope**—100% locally in your browser with zero backend or API key required.

## Features

- **Drag-and-Drop PDF Upload**: Drop single or multiple PDFs onto the desk (or anywhere in the browser window).
- **Column-Aware Academic Parsing**: Powered by bundled `PDF.js` (`vendor/pdf.min.js`), handles single- and two-column IEEE/ACM/arXiv layouts, strips repeating headers/footers, detects headings by font scale and section aliases, and isolates references so citations don't pollute findings.
- **6 Structured Semantic Lenses**:
  1. Abstract
  2. Methodology (with extracted architecture, optimizer, hyperparameter, and GPU chips)
  3. Dataset (with detected corpora, sample scale, and split ratios)
  4. Results (with inline metric percentage bar chart and key-signal strip)
  5. Limitations (with category tags like Generalization, Data & Bias, Validation Gap)
  6. Future Scope
- **Tactile Drag-and-Drop Organization**:
  - Drag lens cards to reorder your reading brief.
  - Drag any evidence snippet between lenses (including from/to the **Other extracted sentences** drawer) with instant **Undo** (`Ctrl+Z`).
  - Add custom notes, pin key evidence, and edit titles or snippets inline.
- **Split-Pane PDF Source Inspector**: Click any `p. N` citation badge to open the exact page right beside your lenses (with rendered PDF view and searchable extracted text view).
- **Side-by-Side Compare View**: Compare any two analyzed papers across all 6 lenses—even drag papers from your **Library** drawer onto slots A or B.
- **Export**: Copy Markdown, download `.md`, download `.json`, or Print / Save as PDF.
- **Optional AI Assist**: Bring your own Gemini or OpenAI-compatible API key (stored only in `localStorage`) if you want optional LLM-polished summaries.

## Quick Start

Double-click `index.html` to run offline, or serve locally:

```powershell
cd paperlens
python -m http.server 8080
```

Then open `http://localhost:8080` and drag in `samples/medvision-clip-paper.pdf` or `samples/gridformer-energy-paper.pdf` (or any research paper PDF of your own!).
