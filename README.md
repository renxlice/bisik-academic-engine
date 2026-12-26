# Bisik Academic Engine

Zero-dependency local-first retrieval, offline rescue, document parsing, and live caption isolation modules extracted from **Bisik: Honest Academic Speaking Copilot** (submitted to ConstructEd 2026).

This repository publishes the core client-side academic algorithms and the exact 147-page multi-document benchmark so educators, students, and hackathon judges can inspect the code and reproduce every latency and accuracy claim locally on Node.js with zero API keys and zero network calls.

## Quickstart (Reproduce Benchmarks in 2 Seconds)

Requires Node.js 18+ (zero external npm packages needed).

```bash
git clone https://github.com/renxlice/bisik-academic-engine.git
cd bisik-academic-engine

# Run the automated unit and adversarial test suite
npm test

# Run the reproducible 147-page multi-document thesis defense benchmark
npm run benchmark
```

## Included Modules

| Module | File | What It Does |
| :--- | :--- | :--- |
| **Multi-Doc Adaptive BM25F & Offline Rescue** | `src/bm25f-retrieval.mjs` | Indexes up to 5 local student files with page anchors, trilingual (EN/ID/ZH) conceptual bridges, neighbor-page cohesion, two-pass fair multi-doc selection (so a 120-page thesis never starves a 22-page slide deck), and zero-network `buildOfflineDocumentRescue`. |
| **Caption Carryover & ReDoS Guard** | `src/caption-carryover-guard.mjs` | Strips stale tails of previously answered questions that bleed into live Google Meet / Zoom / Teams captions across EN, ID, and CJK while protecting intentional comparative follow-ups (`"compare that with..."`) in linear time. |
| **Coordinate-Aware PDF Table Reconstructor** | `src/pdf-table-reconstructor.mjs` | Clusters raw `pdf.js` text items by Y-baseline tolerance and horizontal X-gaps to preserve multi-column statistical tables (`Col A | Col B | Col C`). |
| **Lossless DOCX Native Chart XML Parser** | `src/docx-chart-xml-parser.mjs` | Extracts chart titles, series names, categories, and exact decimals directly from OOXML `word/charts/chart*.xml` without cloud uploads or OCR hallucinations. |

## Reproducible 147-Page Academic Benchmark

Running `npm run benchmark` evaluates the real modules against a synthetic 3-file student defense corpus totaling **147 pages (~102,500 characters)**:

1. `Final-Thesis-2026.pdf` (120 pages, including Chapter 3 stratified 5-fold methodology on p. 42 and Chapter 4 Table 4.3 verified `91.8%` accuracy / `0.918` F1 on p. 68).
2. `Defense-Slides.pdf` (22 slides, including a planted contradiction on Slide 14 showing `94.2%` from an earlier single-split draft).
3. `Chapter4-Charts.docx` (parsed directly from OOXML `word/charts/chart1.xml`).

Expected verification checks:
- **Local Multi-Doc BM25F Retrieval:** `10/10` (100%) hit rate in `<5 ms` median, surfacing both `94.2%` (Slide 14) and `91.8%` (Chapter 4 Table 4.3) simultaneously for honest discrepancy checking.
- **Offline Local BM25F Rescue (zero network):** `10/10` (100%) hit rate in `<4 ms` median.
- **Adversarial ReDoS Caption Stress Test:** Linear-time execution on a 10,000-character repeated caption input.
- **PDF Table & DOCX Chart XML Parsers:** Exact column alignment and lossless decimal extraction.

## Related Links

- Official 3-Minute Demo Video (ConstructEd 2026): https://youtu.be/y9HVzu6mw2o
- Live Chrome Web Store Extension (v2.7.9): https://chromewebstore.google.com/detail/gplopjghkoaokdkboilkjchlpmbgblga
- Live Windows & macOS Desktop Releases (v2.6.12 + `SHA256SUMS.txt`): https://github.com/renxlice/bisik-releases/releases/latest
- Product Documentation & Setup Guide: https://usebisik.com/en/

## Scope Note

To protect live Chrome Web Store anti-abuse logic, desktop signing workflows, and Cloudflare edge licensing controls, the full production distribution repositories remain private. Every core local-first educational algorithm referenced in the ConstructEd 2026 Technical Evaluation Brief is published openly here under the MIT License.
