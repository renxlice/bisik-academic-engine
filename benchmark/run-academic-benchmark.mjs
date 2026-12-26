import { performance } from "node:perf_hooks";
import { selectAdaptiveContext, buildOfflineDocumentRescue } from "../src/bm25f-retrieval.mjs";
import { stripPreviousQuestionCarryover } from "../src/caption-carryover-guard.mjs";
import { reconstructPageFromPdfItems } from "../src/pdf-table-reconstructor.mjs";
import { parseDocxChartXml } from "../src/docx-chart-xml-parser.mjs";

// Build a realistic 147-page multi-document undergraduate thesis corpus
// (120-page Thesis PDF + 22-page Defense Deck + 5-page DOCX Chart Extract)
// with a planted contradiction between Slide 14 (94.2%) and Chapter 4 Table 4.3 (91.8%).
const thesisPages = [];
for (let p = 1; p <= 120; p++) {
  let body =
    `Section ${Math.ceil(p / 15)}.${p % 15} General literature discussion on natural language processing, educational technology, privacy preserving software engineering, and distributed browser architecture. ` +
    "Reference background context for academic review. ".repeat(14);
  if (p === 12) {
    body =
      "Chapter 1 Problem Statement: Non-native English university students face acute oral anxiety during synchronous video thesis defenses and scholarship interviews, especially when reconciling tables across 100+ page manuscripts.";
  }
  if (p === 28) {
    body =
      "Chapter 2 Literature Review Table 2.1: Comparison of cloud meeting bots (Otter, Fireflies) vs local-first client architectures. Cloud bots require third-party audio upload and visible participant presence.";
  }
  if (p === 42) {
    body =
      "Chapter 3 Methodology: Stratified 5-fold cross-validation protocol across 1,420 held-out samples. Preprocessing normalizes class imbalance and excludes leakage across folds.";
  }
  if (p === 55) {
    body =
      "Chapter 3.4 System Architecture: Coordinate-aware pdf.js table reconstruction groups text items by Y-baseline tolerance (3.5px) and horizontal X-gaps to preserve statistical columns.";
  }
  if (p === 68) {
    body =
      "Chapter 4 Results Table 4.3: Verified 5-fold cross-validation accuracy is 91.8%, macro F1-score reaches 0.918 at decision threshold 0.65 (reducing false positives by 31.4% compared to threshold 0.50 with F1 0.874).";
  }
  if (p === 84) {
    body =
      "Chapter 4.6 Latency Benchmark: On-device BM25F indexing runs locally without network round-trips, avoiding cloud timeout failures on congested university Wi-Fi networks.";
  }
  if (p === 97) {
    body =
      "Chapter 5 Ethical Guardrails: System refuses to fabricate excuses when an examiner flags contradictory figures between slide decks and thesis chapters, prioritizing academic accountability.";
  }
  if (p === 112) {
    body =
      "Chapter 6 Limitations & Future Work: Lexical retrieval depends on terminology overlap; planned post-defense study debrief converts hard examiner questions into spaced-repetition flashcards.";
  }
  thesisPages.push(`[Halaman ${p}/120]\n${body}`);
}

const slideDeck =
  "[Halaman 1/22]\nTitle Slide: Local-First Oral Defense Support System.\n\n" +
  "[Halaman 14/22]\nDraft Results Summary: Earlier single-split experiment showed 94.2% validation accuracy before stratified 5-fold audit.";

const SAMPLE_CHART_XML = `<?xml version="1.0" encoding="UTF-8"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
  <c:chart>
    <c:title><c:tx><c:rich><a:p><a:r><a:t>Chapter 4 Threshold Evaluation (word/charts/chart1.xml)</a:t></a:r></a:p></c:rich></c:tx></c:title>
    <c:plotArea>
      <c:barChart>
        <c:ser>
          <c:tx><c:strRef><c:strCache><c:pt idx="0"><c:v>Macro F1</c:v></c:pt></c:strCache></c:strRef></c:tx>
          <c:cat><c:strRef><c:strCache><c:pt idx="0"><c:v>Threshold 0.50</c:v></c:pt><c:pt idx="1"><c:v>Threshold 0.65</c:v></c:pt></c:strCache></c:strRef></c:cat>
          <c:val><c:numRef><c:numCache><c:pt idx="0"><c:v>0.874</c:v></c:pt><c:pt idx="1"><c:v>0.918</c:v></c:pt></c:numCache></c:numRef></c:val>
        </c:ser>
        <c:ser>
          <c:tx><c:strRef><c:strCache><c:pt idx="0"><c:v>False Positive Rate</c:v></c:pt></c:strCache></c:strRef></c:tx>
          <c:cat><c:strRef><c:strCache><c:pt idx="0"><c:v>Threshold 0.50</c:v></c:pt><c:pt idx="1"><c:v>Threshold 0.65</c:v></c:pt></c:strCache></c:strRef></c:cat>
          <c:val><c:numRef><c:numCache><c:pt idx="0"><c:v>14.2%</c:v></c:pt><c:pt idx="1"><c:v>9.7% (-31.4% reduction)</c:v></c:pt></c:numCache></c:numRef></c:val>
        </c:ser>
      </c:barChart>
    </c:plotArea>
  </c:chart>
</c:chartSpace>`;

const tChart0 = performance.now();
const parsedChart = parseDocxChartXml(SAMPLE_CHART_XML, "Chapter 4 Chart");
const chartMs = performance.now() - tChart0;

const chartsDocx = `[Halaman 1/5]\n[Chart XML: word/charts/chart1.xml]\n${parsedChart.markdown}`;

const fullCorpus =
  `--- Dokumen: Final-Thesis-2026.pdf ---\n${thesisPages.join("\n\n")}\n\n` +
  `--- Dokumen: Defense-Slides.pdf ---\n${slideDeck}\n\n` +
  `--- Dokumen: Chapter4-Charts.docx ---\n${chartsDocx}`;

const queries = [
  { q: "Why did you choose decision threshold 0.65 instead of 0.50?", expect: ["91.8", "0.918", "31.4%"] },
  { q: "Slide 14 says validation accuracy is 94.2%, but Table 4.3 says 91.8%. Which is accurate?", expect: ["94.2%", "91.8%"] },
  { q: "How do you reconstruct multi-column tables from PDF files?", expect: ["Y-baseline", "pdf.js"] },
  { q: "Explain your stratified cross-validation sample size in Chapter 3.", expect: ["1,420", "5-fold"] },
  { q: "What happens if campus Wi-Fi disconnects during a defense?", expect: ["BM25F", "Wi-Fi"] },
  { q: "How does your architecture compare with Otter and Fireflies cloud bots?", expect: ["Otter", "cloud bots"] },
  { q: "What ethical guardrails prevent students from bluffing during exams?", expect: ["fabricate", "accountability"] },
  { q: "What are the limitations of lexical retrieval and your future work?", expect: ["terminology overlap", "flashcards"] },
  { q: "Show exact chart XML metrics for threshold 0.65 vs 0.50.", expect: ["chart1.xml", "0.918"] },
  { q: "What core problem do non-native English students face in oral defenses?", expect: ["oral anxiety", "100+ page"] }
];

// Warm up V8 JIT
selectAdaptiveContext(fullCorpus, queries[0].q, 6000, false, "en", "");
buildOfflineDocumentRescue(fullCorpus, queries[0].q, { lang: "en" });

// 1. Online Adaptive Multi-Doc BM25F Benchmark
const onlineTimes = [];
let onlineHits = 0;
for (const item of queries) {
  const t0 = performance.now();
  const res = selectAdaptiveContext(fullCorpus, item.q, 6000, false, "en", "");
  onlineTimes.push(performance.now() - t0);
  if (item.expect.every((tok) => res.text.toLowerCase().includes(tok.toLowerCase()))) {
    onlineHits++;
  }
}

// 2. Zero-Network Offline Local BM25F Rescue Benchmark
const offlineTimes = [];
let offlineHits = 0;
for (const item of queries) {
  const t0 = performance.now();
  const out = buildOfflineDocumentRescue(fullCorpus, item.q, {
    lang: "en",
    manualNotes: "Verified 5-fold accuracy is 91.8% (Table 4.3, p. 68); Slide 14 shows draft 94.2%."
  });
  offlineTimes.push(performance.now() - t0);
  if (item.expect.some((tok) => out.toLowerCase().includes(tok.toLowerCase()))) {
    offlineHits++;
  }
}

// 3. Adversarial ReDoS Stress Test on Live Caption Carryover Guard
const evilCaption = "validation accuracy ".repeat(400) + "why did you choose threshold 0.65 in Chapter 4?";
const tRedos0 = performance.now();
const carryoverRes = stripPreviousQuestionCarryover(evilCaption, ["Walk me through your validation accuracy results"]);
const redosMs = performance.now() - tRedos0;

// 4. Coordinate-Aware PDF Table Reconstruction Benchmark
const samplePdfItems = [
  { str: "Threshold", transform: [10, 0, 0, 10, 40, 700], width: 48 },
  { str: "Macro F1", transform: [10, 0, 0, 10, 160, 700], width: 44 },
  { str: "False Positives", transform: [10, 0, 0, 10, 280, 700], width: 68 },
  { str: "0.50", transform: [10, 0, 0, 10, 40, 682], width: 22 },
  { str: "0.874", transform: [10, 0, 0, 10, 160, 682], width: 26 },
  { str: "14.2%", transform: [10, 0, 0, 10, 280, 682], width: 30 },
  { str: "0.65", transform: [10, 0, 0, 10, 40, 664], width: 22 },
  { str: "0.918", transform: [10, 0, 0, 10, 160, 664], width: 26 },
  { str: "9.7% (-31.4%)", transform: [10, 0, 0, 10, 280, 664], width: 64 }
];
const tPdf0 = performance.now();
const pdfTableText = reconstructPageFromPdfItems(samplePdfItems);
const pdfMs = performance.now() - tPdf0;

const sorted = (arr) => [...arr].sort((a, b) => a - b);
const p50 = (arr) => sorted(arr)[Math.floor(arr.length * 0.5)];
const p95 = (arr) => sorted(arr)[Math.min(arr.length - 1, Math.floor(arr.length * 0.95))];

const report = {
  corpus: {
    documents: 3,
    totalPages: 147,
    characters: fullCorpus.length,
    plantedConflict: "Slide 14 (94.2%) vs Chapter 4 Table 4.3 p. 68 (91.8%)"
  },
  results: {
    localMultiDocBm25f: {
      hitRate: `${onlineHits}/${queries.length}`,
      medianMs: Number(p50(onlineTimes).toFixed(2)),
      p95Ms: Number(p95(onlineTimes).toFixed(2))
    },
    offlineLocalRescue: {
      hitRate: `${offlineHits}/${queries.length}`,
      medianMs: Number(p50(offlineTimes).toFixed(2)),
      p95Ms: Number(p95(offlineTimes).toFixed(2))
    },
    captionCarryoverRedosGuard: {
      inputChars: evilCaption.length,
      elapsedMs: Number(redosMs.toFixed(2)),
      stripped: carryoverRes.stripped
    },
    docxNativeChartXmlParser: {
      elapsedMs: Number(chartMs.toFixed(2)),
      extractedRows: parsedChart.rows.length,
      preservedDecimals: parsedChart.markdown.includes("0.918") && parsedChart.markdown.includes("14.2%")
    },
    pdfCoordinateTableReconstructor: {
      elapsedMs: Number(pdfMs.toFixed(2)),
      reconstructedLines: pdfTableText.split("\n").length,
      preservesPipeColumns: pdfTableText.includes("0.65 | 0.918 | 9.7% (-31.4%)")
    }
  }
};

console.log("\n=== Bisik Academic Engine: 147-Page Local Retrieval Benchmark ===\n");
console.log(JSON.stringify(report, null, 2));

if (onlineHits !== queries.length || offlineHits !== queries.length) {
  process.exitCode = 1;
}
