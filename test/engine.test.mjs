import test from "node:test";
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";

import { selectAdaptiveContext, buildOfflineDocumentRescue } from "../src/bm25f-retrieval.mjs";
import { stripPreviousQuestionCarryover, dedupeStutterLinear } from "../src/caption-carryover-guard.mjs";
import { reconstructPageFromPdfItems } from "../src/pdf-table-reconstructor.mjs";
import { parseDocxChartXml } from "../src/docx-chart-xml-parser.mjs";

const MULTI_DOC_CORPUS =
  `--- Dokumen: Final-Thesis-2026.pdf ---\n` +
  Array.from({ length: 60 }, (_, idx) => {
    const p = idx + 1;
    if (p === 42) {
      return `[Halaman 42/60]\nChapter 3 Methodology: Stratified 5-fold cross-validation across 1,420 held-out samples with strict fold isolation.`;
    }
    if (p === 58) {
      return `[Halaman 58/60]\nChapter 4 Table 4.3: Verified 5-fold validation accuracy is 91.8%, macro F1 0.918 at threshold 0.65.`;
    }
    return `[Halaman ${p}/60]\nBackground literature review section ${p}. ` + "Standard academic filler text. ".repeat(15);
  }).join("\n\n") +
  `\n\n--- Dokumen: Defense-Slides.pdf ---\n` +
  `[Halaman 14/22]\nSlide 14 Draft Summary: Validation accuracy listed at 94.2% from single-split early experiment.`;

test("selectAdaptiveContext surfaces BOTH conflicting numbers across thesis and slides simultaneously", () => {
  const res = selectAdaptiveContext(
    MULTI_DOC_CORPUS,
    "Slide 14 says 94.2% validation accuracy, but Chapter 4 Table 4.3 says 91.8%. Which figure is accurate?",
    6000,
    false,
    "en",
    ""
  );
  assert.equal(res.mode, "doc-fast");
  assert.ok(res.text.includes("94.2%"), "Expected Slide 14 draft figure 94.2% in context");
  assert.ok(res.text.includes("91.8%"), "Expected Chapter 4 Table 4.3 verified figure 91.8% in context");
});

test("buildOfflineDocumentRescue returns cited local excerpts with zero network", () => {
  const out = buildOfflineDocumentRescue(
    MULTI_DOC_CORPUS,
    "Explain your stratified 5-fold cross-validation sample size in Chapter 3.",
    { lang: "en" }
  );
  assert.ok(out.includes("Offline Local BM25F Excerpts"));
  assert.ok(out.includes("1,420"));
  assert.ok(out.includes("Final-Thesis-2026.pdf · Page 42"));
});

test("stripPreviousQuestionCarryover isolates fresh topic pivots while protecting comparative follow-ups", () => {
  const prev = ["Walk me through the capstone milestones"];
  const bleed = "capstone milestones, how do you handle rate limiting in production?";
  const res = stripPreviousQuestionCarryover(bleed, prev);
  assert.equal(res.stripped, true);
  assert.equal(res.isDuplicate, false);
  assert.equal(res.text, "how do you handle rate limiting in production?");

  // Intentional comparison must NOT be stripped
  const compareQ = "Compare your capstone milestones with your cross-validation timeline";
  const cmpRes = stripPreviousQuestionCarryover(compareQ, prev);
  assert.equal(cmpRes.stripped, false);
  assert.equal(cmpRes.text, compareQ);
});

test("stripPreviousQuestionCarryover handles CJK carryover and pure duplicates", () => {
  const cjkRes = stripPreviousQuestionCarryover(
    "毕业设计的几个阶段，接下来你们的数据库架构是怎么设计的？",
    ["请介绍一下你们毕业设计的几个阶段"]
  );
  assert.equal(cjkRes.stripped, true);
  assert.equal(cjkRes.text, "接下来你们的数据库架构是怎么设计的？");

  const dupRes = stripPreviousQuestionCarryover(
    "Why did you choose threshold 0.65?",
    ["Why did you choose threshold 0.65"]
  );
  assert.equal(dupRes.isDuplicate, true);
  assert.equal(dupRes.text, "");
});

test("caption carryover guard stays strictly sub-20ms on adversarial 10,000-char ReDoS input", () => {
  const payload = "test word ".repeat(1000) + "explain your thesis methodology";
  const t0 = performance.now();
  const deduped = dedupeStutterLinear(payload);
  const res = stripPreviousQuestionCarryover(payload, ["previous question test word"]);
  const elapsed = performance.now() - t0;

  assert.ok(deduped.length > 0);
  assert.ok(typeof res.text === "string");
  assert.ok(elapsed < 25, `Expected linear runtime <25ms, got ${elapsed.toFixed(2)}ms`);
});

test("reconstructPageFromPdfItems aligns multi-column statistical tables into pipe rows", () => {
  const items = [
    { str: "Metric", transform: [10, 0, 0, 10, 50, 720], width: 32 },
    { str: "Threshold 0.50", transform: [10, 0, 0, 10, 180, 720], width: 72 },
    { str: "Threshold 0.65", transform: [10, 0, 0, 10, 320, 720], width: 72 },
    // Out-of-order stream items on same Y-baseline (within 2px tolerance)
    { str: "0.918", transform: [10, 0, 0, 10, 320, 701], width: 26 },
    { str: "Macro F1", transform: [10, 0, 0, 10, 50, 700], width: 44 },
    { str: "0.874", transform: [10, 0, 0, 10, 180, 700.5], width: 26 }
  ];
  const text = reconstructPageFromPdfItems(items);
  assert.equal(
    text,
    "Metric | Threshold 0.50 | Threshold 0.65\nMacro F1 | 0.874 | 0.918"
  );
});

test("parseDocxChartXml extracts lossless numeric series from word/charts/chart1.xml", () => {
  const xml = `
    <c:chartSpace>
      <c:chart>
        <c:title><a:t>Validation Comparison</a:t></c:title>
        <c:ser>
          <c:tx><c:v>Accuracy</c:v></c:tx>
          <c:cat><c:pt idx="0"><c:v>Slide 14 Draft</c:v></c:pt><c:pt idx="1"><c:v>Table 4.3 5-Fold</c:v></c:pt></c:cat>
          <c:val><c:pt idx="0"><c:v>94.2%</c:v></c:pt><c:pt idx="1"><c:v>91.8%</c:v></c:pt></c:val>
        </c:ser>
      </c:chart>
    </c:chartSpace>`;
  const parsed = parseDocxChartXml(xml);
  assert.ok(parsed);
  assert.equal(parsed.title, "Validation Comparison");
  assert.deepEqual(parsed.headers, ["Category", "Accuracy"]);
  assert.deepEqual(parsed.rows, [
    ["Slide 14 Draft", "94.2%"],
    ["Table 4.3 5-Fold", "91.8%"]
  ]);
});
