/**
 * Coordinate-Aware PDF Table Reconstructor
 * Extracted directly from Bisik's local pdf.js extraction pipeline.
 *
 * Standard pdf.js text extraction concatenates text runs in stream order, scrambling
 * multi-column academic tables. This module clusters text items by Y-baseline tolerance
 * and inserts Markdown pipe separators (` | `) whenever horizontal X-gaps exceed column
 * thresholds, preserving statistical rows and cell alignment locally in the browser.
 */

/**
 * Reconstructs clean multi-column lines and pipe-delimited tables from raw pdf.js text items.
 *
 * @param {Array<{ str: string, transform?: number[], width?: number }>} items pdf.js `page.getTextContent().items`
 * @returns {string} Reconstructed page text with intact column separators.
 */
export function reconstructPageFromPdfItems(items) {
  if (!Array.isArray(items) || items.length === 0) return "";

  const rows = [];
  for (const item of items) {
    const rawStr = String(item?.str || "");
    if (!rawStr.trim()) continue;
    const tr = Array.isArray(item.transform) ? item.transform : [1, 0, 0, 10, 0, 0];
    const x = Number(tr[4]) || 0;
    const y = Number(tr[5]) || 0;
    const fontH = Math.max(6, Math.abs(Number(tr[3]) || Number(tr[0]) || 10));
    const width = Number(item.width) || rawStr.length * fontH * 0.5;

    let row = rows.find((r) => Math.abs(r.y - y) <= Math.max(2.5, fontH * 0.35));
    if (!row) {
      row = { y, items: [] };
      rows.push(row);
    }
    row.items.push({ x, width, fontH, str: rawStr });
  }

  // PDF coordinate space puts higher Y near the top of the page
  rows.sort((a, b) => b.y - a.y);

  const pageLines = [];
  for (const row of rows) {
    row.items.sort((a, b) => a.x - b.x);
    let line = "";
    let prevEnd = null;
    let prevH = 10;
    for (const it of row.items) {
      if (prevEnd !== null) {
        const gap = it.x - prevEnd;
        if (gap > Math.max(14, prevH * 1.45)) {
          line += " | ";
        } else if (gap > 1.5 && !line.endsWith(" ") && !it.str.startsWith(" ")) {
          line += " ";
        }
      }
      line += it.str;
      prevEnd = it.x + it.width;
      prevH = it.fontH;
    }
    const trimmed = line.replace(/[ \t]+/g, " ").trim();
    if (trimmed) pageLines.push(trimmed);
  }

  return pageLines.join("\n").trim();
}
