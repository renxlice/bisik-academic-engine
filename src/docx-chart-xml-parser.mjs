/**
 * Lossless Native OOXML Chart Parser (word/charts/chart*.xml)
 * Zero-dependency Node/Browser implementation of Bisik's local DOCX chart extractor.
 *
 * Standard DOCX parsers only read `word/document.xml`, skipping embedded Word/Excel
 * charts stored inside `word/charts/chartN.xml`. This parser reads chart titles,
 * series names (`<c:tx>`), categories (`<c:cat>` / `<c:xVal>`), and exact numeric values
 * (`<c:val>` / `<c:yVal>`) directly from the XML without losing a single decimal.
 */

function decodeXmlEntities(str) {
  return String(str || "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function extractBlocks(xml, tagName) {
  const re = new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}>`, "g");
  const out = [];
  let m;
  while ((m = re.exec(xml)) !== null) {
    out.push(m[1]);
  }
  return out;
}

function readPointsMap(sectionXml) {
  const map = new Map();
  if (!sectionXml) return map;
  const ptRe = /<c:pt\b[^>]*\bidx="(\d+)"[^>]*>([\s\S]*?)<\/c:pt>/g;
  let m;
  while ((m = ptRe.exec(sectionXml)) !== null) {
    const idx = Number(m[1]);
    const vMatch = m[2].match(/<c:v\b[^>]*>([\s\S]*?)<\/c:v>/);
    if (Number.isFinite(idx) && vMatch) {
      const val = decodeXmlEntities(vMatch[1]).trim();
      if (val) map.set(idx, val);
    }
  }
  return map;
}

/**
 * Parses a raw OOXML `word/charts/chart*.xml` document into a structured Markdown table.
 *
 * @param {string} chartXmlText Raw XML text from `word/charts/chartN.xml`.
 * @param {string} fallbackLabel Fallback chart label if `<c:title>` is absent.
 * @returns {{ title: string, headers: string[], rows: string[][], markdown: string } | null}
 */
export function parseDocxChartXml(chartXmlText, fallbackLabel = "Word Chart") {
  const xml = String(chartXmlText || "");
  if (!xml || xml.length > 5 * 1024 * 1024) return null;

  let chartTitle = "";
  const titleBlock = extractBlocks(xml, "c:title")[0];
  if (titleBlock) {
    const aTexts = extractBlocks(titleBlock, "a:t").map((t) => decodeXmlEntities(t).trim()).filter(Boolean);
    const parts =
      aTexts.length > 0
        ? aTexts
        : extractBlocks(titleBlock, "c:v").map((t) => decodeXmlEntities(t).trim()).filter(Boolean);
    chartTitle = parts.join(" ").replace(/\s+/g, " ").trim();
  }

  const serBlocks = extractBlocks(xml, "c:ser");
  if (serBlocks.length === 0) return null;

  const seriesList = [];
  const allIndices = new Set();
  let masterCats = new Map();

  for (let s = 0; s < serBlocks.length; s++) {
    const ser = serBlocks[s];
    let serName = `Series ${s + 1}`;
    const txBlock = extractBlocks(ser, "c:tx")[0];
    if (txBlock) {
      const vMatch = txBlock.match(/<c:v\b[^>]*>([\s\S]*?)<\/c:v>/);
      if (vMatch && decodeXmlEntities(vMatch[1]).trim()) {
        serName = decodeXmlEntities(vMatch[1]).trim();
      }
    }

    const catBlock = extractBlocks(ser, "c:cat")[0] || extractBlocks(ser, "c:xVal")[0] || "";
    const valBlock = extractBlocks(ser, "c:val")[0] || extractBlocks(ser, "c:yVal")[0] || "";
    const cats = readPointsMap(catBlock);
    const vals = readPointsMap(valBlock);

    if (cats.size > masterCats.size) masterCats = cats;
    for (const k of vals.keys()) allIndices.add(k);
    for (const k of cats.keys()) allIndices.add(k);
    if (vals.size > 0) seriesList.push({ name: serName, vals });
  }

  if (seriesList.length === 0) return null;

  const sortedIdx = [...allIndices].sort((a, b) => a - b).slice(0, 100);
  const headers = ["Category", ...seriesList.map((s) => s.name)];
  const rows = [];
  for (const idx of sortedIdx) {
    const cat = masterCats.get(idx) || String(idx + 1);
    const vals = seriesList.map((s) => (s.vals.has(idx) ? s.vals.get(idx) : "-"));
    rows.push([cat, ...vals]);
  }

  const label = chartTitle || fallbackLabel;
  const mdLines = [
    `| ${headers.join(" | ")} |`,
    `| ${headers.map(() => "---").join(" | ")} |`,
    ...rows.map((r) => `| ${r.join(" | ")} |`)
  ];

  return {
    title: label,
    headers,
    rows,
    markdown: `[Visual: Native Word Chart - ${label}]\n${mdLines.join("\n")}\n[/Visual]`
  };
}
