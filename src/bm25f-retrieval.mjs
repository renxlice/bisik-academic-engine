/**
 * Local Multi-Document Adaptive BM25F/IDF Retrieval & Zero-Network Offline Rescue
 * Extracted directly from Bisik's client-side academic engine (zero external dependencies).
 *
 * Capabilities:
 * - Page-anchored multi-document indexing across up to 5 simultaneous files
 * - Two-pass fair multi-document selection so a 120-page thesis never starves a 22-page slide deck
 * - Trilingual (English / Indonesian / Mandarin Chinese) conceptual synonym bridges & CJK n-grams
 * - Neighbor-page cohesion boosts for split tables and cross-page methodology sections
 * - Zero-network Offline Local BM25F Rescue for fragile campus Wi-Fi resilience
 */

const STOPWORDS = new Set([
  // Indonesian
  "yang", "dan", "di", "ke", "dari", "ini", "itu", "untuk", "pada", "dengan",
  "adalah", "apa", "apakah", "bagaimana", "gimana", "kenapa", "mengapa", "bisa",
  "tidak", "nggak", "gak", "ada", "saya", "anda", "kita", "kami", "mereka", "nya",
  "atau", "juga", "sudah", "udah", "akan", "dalam", "sebagai", "tersebut", "karena",
  "jadi", "kalau", "jika", "bapak", "ibu", "dosen", "penguji", "juri", "tolong",
  "coba", "jelaskan", "jelasin", "sebutkan", "uraikan", "bandingkan", "menurut",
  "mengenai", "tentang", "sih", "ya", "kan", "kok", "nih", "deh", "dong", "tapi",
  "tetapi", "namun", "lebih", "paling", "sangat", "cukup", "masih", "belum", "harus",
  // English
  "the", "and", "for", "that", "this", "with", "from", "what", "how", "why", "who",
  "when", "where", "which", "explain", "describe", "tell", "about", "into", "onto",
  "is", "are", "was", "were", "be", "been", "being", "to", "of", "in", "on", "at",
  "by", "as", "an", "or", "if", "it", "its", "we", "us", "our", "you", "your", "they",
  "them", "their", "he", "she", "his", "her", "can", "could", "would", "should", "will",
  "do", "does", "did", "done", "has", "have", "had", "not", "no", "yes", "but", "so",
  "than", "then", "there", "these", "those", "just", "very", "also", "more", "most",
  "some", "such", "only", "any", "all", "out", "up", "down", "over", "under", "please"
]);

const ZH_STOPWORDS = new Set([
  "什么", "怎么", "如何", "为什么", "是否", "可以", "请问", "一下", "我们", "你们", "他们",
  "这个", "那个", "这些", "那些", "就是", "还是", "或者", "因为", "所以", "如果", "但是",
  "关于", "介绍", "说明", "解释", "告诉", "一下吗", "有没有", "能不能", "多少"
]);

const CONCEPT_SYNONYMS = [
  ["monetisasi", "revenue", "pendapatan", "pricing", "harga", "margin", "profit", "bisnis", "subscription", "价格", "营收", "商业模式"],
  ["kompetitor", "competitor", "pesaing", "moat", "keunggulan", "differentiation", "diferensiasi", "banding", "竞品", "竞争", "优势"],
  ["risiko", "risk", "mitigasi", "mitigation", "kendala", "kelemahan", "weakness", "tantangan", "challenge", "batasan", "limitation", "风险", "挑战", "限制"],
  ["metode", "metodologi", "methodology", "algoritma", "algorithm", "arsitektur", "architecture", "framework", "pendekatan", "approach", "方法", "架构", "算法"],
  ["biaya", "cost", "budget", "anggaran", "investasi", "investment", "roi", "efisiensi", "成本", "预算", "效率"],
  ["pengguna", "user", "klien", "client", "pelanggan", "customer", "pasar", "market", "segment", "target", "responden", "sampel", "用户", "客户", "市场"],
  ["hasil", "result", "temuan", "finding", "evaluasi", "evaluation", "pengujian", "testing", "akurasi", "accuracy", "skor", "score", "validasi", "结果", "数据", "测试", "准确率", "评估"],
  ["keamanan", "security", "privasi", "privacy", "enkripsi", "encryption", "lokal", "local", "compliance", "regulasi", "安全", "隐私", "本地", "加密"],
  ["roadmap", "timeline", "jadwal", "rencana", "tahap", "implementasi", "implementation", "skalabilitas", "scalability", "路线图", "规划", "计划"],
  ["beasiswa", "scholarship", "lpdp", "chevening", "fulbright", "mext", "erasmus", "funding", "tuition", "stipend", "奖学金", "资助"],
  ["kontribusi", "contribution", "dampak", "impact", "rencana studi", "study plan", "esai", "essay", "sop", "motivation", "motivasi", "贡献", "学习计划", "动机"],
  ["supervisor", "pembimbing", "profesor", "professor", "advisor", "lab", "laboratorium", "admisi", "admission", "universitas", "kampus", "university", "kurikulum", "curriculum", "导师", "教授", "实验室", "录取"]
];

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function buildDocumentOutline(fullText, maxOutlineChars = 1800) {
  if (!fullText) return "";
  const lines = fullText.split("\n");
  const headings = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.length > 120) continue;
    if (
      /^(BAB\s+[IVX0-9]+|CHAPTER\s+\d+|ABSTRAK|ABSTRACT|RINGKASAN|KESIMPULAN|METODOLOGI|TINJAUAN|PENDAHULUAN|HASIL|PEMBAHASAN|DAFTAR\s+PUSTAKA|REFERENCES|TABEL\s+\d+|GAMBAR\s+\d+|TABLE\s+\d+|FIGURE\s+\d+|\[Visual\b|STATEMENT\s+OF\s+PURPOSE|STUDY\s+PLAN|RESEARCH\s+PROPOSAL|METHODOLOGY|RESULTS|LIMITATIONS|CONCLUSION|\d+\.\d+\s+[A-Z]|第[一二三四五六七八九十百0-9]+[章节部分]|摘要|结论|方法|架构|参考文献)/i.test(line)
    ) {
      headings.push(line);
    }
  }
  const joined = headings.join("\n");
  return joined.length > maxOutlineChars ? joined.slice(0, maxOutlineChars) + "\n..." : joined;
}

export function extractSearchTerms(qLower) {
  const terms = new Set();
  const latinWords = qLower
    .replace(/[^\p{L}\p{N}\s.-]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w));
  for (const w of latinWords) {
    if (/[\u4e00-\u9fff]/.test(w)) {
      const subLatin = w.match(/[a-z0-9][a-z0-9.-]{1,}/gi) || [];
      for (const sl of subLatin) {
        if (!STOPWORDS.has(sl)) terms.add(sl);
      }
      const cjkRuns = w.match(/[\u4e00-\u9fff]{2,}/g) || [];
      for (const run of cjkRuns) {
        if (run.length <= 4 && !ZH_STOPWORDS.has(run)) terms.add(run);
        for (let i = 0; i <= run.length - 2; i++) {
          const bi = run.slice(i, i + 2);
          if (!ZH_STOPWORDS.has(bi)) terms.add(bi);
        }
        if (run.length >= 3) {
          for (let i = 0; i <= run.length - 3; i++) {
            const tri = run.slice(i, i + 3);
            if (!ZH_STOPWORDS.has(tri)) terms.add(tri);
          }
        }
      }
    } else {
      terms.add(w);
    }
  }
  return [...terms];
}

export function expandConceptualTerms(terms) {
  const expanded = new Set(terms);
  for (const t of terms) {
    for (const group of CONCEPT_SYNONYMS) {
      if (group.some((g) => g === t || (t.length >= 5 && g.includes(t)) || (g.length >= 5 && t.includes(g)))) {
        for (const syn of group) expanded.add(syn);
      }
    }
  }
  return [...expanded];
}

function splitManualNotesFromText(fullText, explicitNotes = "") {
  let docText = String(fullText || "");
  let notesText = String(explicitNotes || "").trim();
  const markerRe = /\n*---\s*Catatan Manual\s*---\n([\s\S]*)$/i;
  const m = docText.match(markerRe);
  if (m) {
    if (!notesText && m[1]) notesText = m[1].trim();
    docText = docText.slice(0, m.index).trim();
  }
  return { docText: docText.trim(), notesText };
}

/**
 * Adaptive (<5ms) BM25/IDF + neighbor-page + conceptual multi-document retrieval.
 *
 * @param {string} fullText Combined multi-document text using `--- Dokumen: <name> ---` and `[Halaman X/Y]` markers.
 * @param {string} query Live examiner question.
 * @param {number} maxChars Character budget for retrieved prompt context (default 6000).
 * @param {boolean} forceFullRetrieval Boost broad structural sections across files.
 * @param {"en"|"id"|"zh"} uiLang UI language for headers.
 * @param {string} explicitNotes Optional pinned student manual notes.
 */
export function selectAdaptiveContext(
  fullText,
  query,
  maxChars = 6000,
  forceFullRetrieval = false,
  uiLang = "en",
  explicitNotes = ""
) {
  const { docText, notesText } = splitManualNotesFromText(fullText, explicitNotes);
  const en = uiLang === "en";

  if (!docText && !notesText) return { mode: "none", text: "", notesText: "" };
  if (!docText && notesText) {
    return { mode: "notes-only", text: "", notesText: notesText.slice(0, 4500) };
  }

  const qLower = (query || "").toLowerCase();
  const rawTerms = extractSearchTerms(qLower);
  const synonymTerms = expandConceptualTerms(rawTerms).filter((t) => !rawTerms.includes(t));

  const qWordsClean = qLower
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
  const phrases = [];
  for (let i = 0; i < qWordsClean.length - 1; i++) {
    phrases.push(`${qWordsClean[i]} ${qWordsClean[i + 1]}`);
  }

  const chunks = [];
  const docSections = docText.includes("--- Dokumen:")
    ? docText.split(/(?=--- Dokumen:)/).filter((s) => s.trim())
    : [docText];

  for (const section of docSections) {
    const docHeaderMatch = section.match(/^--- Dokumen:\s*([^\n]+?) ---\n?/);
    const docLabel = docHeaderMatch ? docHeaderMatch[1].trim() : "";
    const bodyText = docHeaderMatch ? section.slice(docHeaderMatch[0].length) : section;

    if (bodyText.includes("[Halaman ")) {
      const rawPages = bodyText.split(/(?=\[Halaman \d+)/).filter((p) => p.trim());
      for (const pText of rawPages) {
        const m = pText.match(/^\[Halaman (\d+)/);
        chunks.push({
          index: chunks.length,
          docLabel,
          pageNum: m ? Number(m[1]) : null,
          text:
            docLabel && chunks.filter((c) => c.docLabel === docLabel).length === 0
              ? `[Dokumen: ${docLabel}]\n${pText.trim()}`
              : pText.trim()
        });
      }
    } else {
      const chunkSize = 1400;
      const overlap = 200;
      for (let i = 0; i < bodyText.length; i += chunkSize - overlap) {
        const slice = bodyText.slice(i, i + chunkSize).trim();
        if (!slice) continue;
        chunks.push({
          index: chunks.length,
          docLabel,
          pageNum: null,
          text: i === 0 && docLabel ? `[Dokumen: ${docLabel}]\n${slice}` : slice
        });
      }
    }
  }

  const pinnedNotes = notesText ? notesText.slice(0, 3500) : "";
  const effectiveMaxChars = Math.max(4000, maxChars - (pinnedNotes ? Math.min(pinnedNotes.length + 120, 3620) : 0));

  if (docText.length <= effectiveMaxChars) {
    return { mode: "full", text: docText, notesText: pinnedNotes };
  }

  const requestedPages = new Set();
  for (const m of qLower.matchAll(/\b(?:halaman|hal\.?|page|slide)\s*(\d{1,4})\b/g)) {
    requestedPages.add(Number(m[1]));
  }
  for (const m of qLower.matchAll(/第?\s*(\d{1,4})\s*页/g)) {
    requestedPages.add(Number(m[1]));
  }
  const romanToArab = { i: "1", ii: "2", iii: "3", iv: "4", v: "5", vi: "6", vii: "7", viii: "8" };
  const arabToRoman = { "1": "i", "2": "ii", "3": "iii", "4": "iv", "5": "v", "6": "vi", "7": "vii", "8": "viii" };
  const requestedChapters = new Set();
  for (const m of qLower.matchAll(/\b(bab|chapter)\s*([ivx]+|\d+)\b/gi)) {
    const kw = m[1].toLowerCase();
    const num = m[2].toLowerCase();
    requestedChapters.add(`${kw} ${num}`);
    if (romanToArab[num]) requestedChapters.add(`${kw} ${romanToArab[num]}`);
    if (arabToRoman[num]) requestedChapters.add(`${kw} ${arabToRoman[num]}`);
  }
  const requestedRefs = new Set();
  for (const m of qLower.matchAll(/\b(tabel|table|gambar|figure|fig\.?|bagan|grafik|lampiran|appendix)\s*(\d+(?:\.\d+)?)\b/gi)) {
    requestedRefs.add(`${m[1].toLowerCase().replace(/\.$/, "")} ${m[2]}`);
  }

  const lowerChunks = chunks.map((c) => c.text.toLowerCase());
  const N = Math.max(1, chunks.length);
  const countOccurrences = (haystack, term) => {
    const isCjk = /[\u4e00-\u9fff]/.test(term);
    if (!isCjk && term.length <= 3) {
      const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(term)}(?![\\p{L}\\p{N}])`, "gu");
      const m = haystack.match(re);
      return m ? m.length : 0;
    }
    let pos = 0;
    let cnt = 0;
    while ((pos = haystack.indexOf(term, pos)) !== -1) {
      cnt++;
      pos += term.length;
    }
    return cnt;
  };

  const df = new Map();
  for (const term of [...rawTerms, ...synonymTerms]) {
    let hits = 0;
    for (const lc of lowerChunks) {
      if (countOccurrences(lc, term) > 0) hits++;
    }
    df.set(term, hits);
  }

  const isBroadSynthesis =
    Boolean(forceFullRetrieval) ||
    /\b(ringkas|rangkum|keseluruhan|seluruh|semua bab|semua halaman|semua dokumen|antar dokumen|lintas dokumen|kelemahan|keterbatasan|kesimpulan|inkonsistensi|ketidaksesuaian|beda angka|kontradiksi|kesalahan|koreksi|overview|summarize|summary|all chapters|all files|across documents|compare files|limitations?|weakness(?:es)?|conclusions?|inconsistenc|discrepanc|mismatch|contradict|wrong number|conflict(?:ing)?)\b/i.test(qLower) ||
    /(总结|概括|全文|跨文档|局限|不足|结论|对比|矛盾|不一致|不符|错误|核对)/.test(qLower);

  const asksForCitation =
    /\b(rujukan|referensi|sumber|sitasi|daftar pustaka|peneliti|penulis|teori|jurnal|paper|citation|reference|source|according to|literature|bibliography|prior work|author)\b|参考|引用|文献|来源|作者/.test(qLower);

  const asksForTableOrFigure =
    /\b(tabel|table|gambar|grafik|diagram|figure|fig\.|chart|bagan|angka|data|hasil uji|nilai|persentase|alur|arsitektur|flowchart|kurva|confusion matrix|visual)\b|表|图|数据|指标|流程图/.test(qLower);

  const structuralHitRe = /\b(abstrak|abstract|bab\s*[ivx0-9]+|chapter\s*\d+|rumusan masalah|tujuan penelitian|metodologi|hasil penelitian|pembahasan|pengujian|kesimpulan|keterbatasan|kelemahan|limitations?|conclusion|methodology|findings?|recommendations?|study plan|research proposal)\b|摘要|结论|局限|方法|研究问题/i;
  const citationHitRe = /\b(daftar pustaka|references|bibliography|et al\.|dkk\.|slide\s+\d+|section\s+\d+)\b|\([A-Z][A-Za-z-]+(?:\s+(?:et al\.|dkk\.|&\s*[A-Z][A-Za-z-]+))?,\s*(?:19|20)\d{2}[a-z]?\)/i;
  const tableHitRe = /\b(tabel\s+\d+|table\s+\d+|gambar\s+\d+|figure\s+\d+)\b|\[Tabel\]|\[Visual\b|\s\|\s/;

  let maxRawMatchScore = 0;
  const scored = chunks.map((chunk, idx) => {
    const lower = lowerChunks[idx];
    let matchScore = 0;
    let uniqueExact = 0;

    if (chunk.pageNum && requestedPages.has(chunk.pageNum)) matchScore += 120;
    if (chunk.pageNum && (requestedPages.has(chunk.pageNum - 1) || requestedPages.has(chunk.pageNum + 1))) {
      matchScore += 14;
    }
    for (const ch of requestedChapters) {
      if (lower.includes(ch)) {
        matchScore += 24;
        break;
      }
    }
    for (const ref of requestedRefs) {
      if (lower.includes(ref)) {
        matchScore += 36;
      }
    }

    for (const term of rawTerms) {
      const cnt = countOccurrences(lower, term);
      if (cnt > 0) {
        uniqueExact++;
        const idf = Math.log(1 + N / (1 + (df.get(term) || 0))) + 0.5;
        const numBoost = /^\d+([.,]\d+)?%?$/.test(term) ? 1.5 : 1.0;
        matchScore += (1 + Math.log(1 + cnt)) * idf * numBoost;
      }
    }

    for (const syn of synonymTerms) {
      const cnt = countOccurrences(lower, syn);
      if (cnt > 0) {
        const idf = Math.log(1 + N / (1 + (df.get(syn) || 0))) + 0.3;
        matchScore += (0.55 + 0.35 * Math.log(1 + cnt)) * idf;
      }
    }

    for (const ph of phrases) {
      if (lower.includes(ph)) matchScore += 4.5;
    }

    matchScore += uniqueExact * 1.1;
    if (matchScore > maxRawMatchScore) maxRawMatchScore = matchScore;

    const docNameHit = chunk.docLabel
      ? extractSearchTerms(chunk.docLabel.toLowerCase()).some((dt) => dt.length >= 3 && rawTerms.includes(dt))
      : false;
    const bonus =
      (chunk.index < 2 ? 0.35 : 0) +
      (chunk.index >= chunks.length - 2 ? 0.2 : 0) +
      (docNameHit ? 18.0 : 0) +
      (isBroadSynthesis && structuralHitRe.test(lower) ? 6.5 : 0) +
      (asksForCitation && citationHitRe.test(chunk.text) ? 5.5 : 0) +
      (asksForTableOrFigure && tableHitRe.test(chunk.text) ? 5.0 : 0);
    return { ...chunk, rawScore: matchScore, score: matchScore + bonus };
  });

  if (scored.length > 2) {
    const topHit = scored.reduce((best, cur) => (cur.rawScore > best.rawScore ? cur : best), scored[0]);
    if (topHit.rawScore >= 6) {
      for (const delta of [-1, 1]) {
        const ni = topHit.index + delta;
        if (ni >= 0 && ni < scored.length && scored[ni].docLabel === topHit.docLabel) {
          scored[ni].score += Math.min(4.5, topHit.rawScore * 0.22);
        }
      }
    }
  }

  if (maxRawMatchScore < 1.8) {
    for (const item of scored) {
      const l = item.text.toLowerCase();
      if (structuralHitRe.test(l)) item.score += 5.0;
      if (citationHitRe.test(item.text)) item.score += 2.0;
    }
  }

  scored.sort((a, b) => b.score - a.score);

  const isMultiDoc = docSections.length > 1;
  const outlineCap = Math.min(2200, Math.floor(effectiveMaxChars * 0.12));
  let outline = "";
  if (isMultiDoc) {
    const perDocOutline = Math.max(200, Math.floor(outlineCap / docSections.length));
    const outlineParts = [];
    for (const sec of docSections) {
      const hm = sec.match(/^--- Dokumen:\s*([^\n]+?) ---\n?/);
      const lbl = hm ? hm[1].trim() : "Dokumen";
      const subOut = buildDocumentOutline(hm ? sec.slice(hm[0].length) : sec, perDocOutline);
      if (subOut) outlineParts.push(`[${lbl}]\n${subOut}`);
    }
    outline = outlineParts.join("\n\n").slice(0, outlineCap);
  } else {
    outline = buildDocumentOutline(docText, Math.min(1800, Math.floor(effectiveMaxChars * 0.1)));
  }

  const introCap = Math.min(isMultiDoc ? 2600 : 1800, Math.floor(effectiveMaxChars * (isMultiDoc ? 0.16 : 0.12)));
  let pinnedIntro = "";
  if (isMultiDoc) {
    const manifestLines = [];
    const introParts = [];
    const perDocIntro = Math.max(220, Math.floor((introCap - 240) / docSections.length));
    docSections.forEach((sec, i) => {
      const hm = sec.match(/^--- Dokumen:\s*([^\n]+?) ---\n?/);
      const lbl = hm ? hm[1].trim() : `Dokumen ${i + 1}`;
      const bodyOnly = (hm ? sec.slice(hm[0].length) : sec).trim();
      const visHits = (bodyOnly.match(/\[Visual\b/g) || []).length;
      manifestLines.push(`${i + 1}. ${lbl}${visHits > 0 ? ` (${visHits} indexed visuals)` : ""}`);
      introParts.push(`[Dokumen: ${lbl}]\n${bodyOnly.slice(0, perDocIntro)}`);
    });
    const manifestHeader = en
      ? `ACTIVE UPLOADED DOCUMENTS (${docSections.length} files, cross-check all relevant files):\n${manifestLines.join("\n")}`
      : `DAFTAR DOKUMEN AKTIF (${docSections.length} file, hubungkan fakta dari seluruh file relevan):\n${manifestLines.join("\n")}`;
    pinnedIntro = `${manifestHeader}\n\n${introParts.join("\n\n")}`.slice(0, introCap);
  } else {
    pinnedIntro = docText.slice(0, introCap);
  }

  const budget = Math.max(2000, effectiveMaxChars - outline.length - pinnedIntro.length - 280);
  const selected = [];
  const selectedIdx = new Set();
  let total = 0;

  // Two-pass fair multi-document selection: guarantees every uploaded file gets its #1 best chunk first
  if (isMultiDoc) {
    const byDoc = new Map();
    for (const item of scored) {
      const k = item.docLabel || "Dokumen";
      if (!byDoc.has(k)) byDoc.set(k, []);
      byDoc.get(k).push(item);
    }
    const perDocGuarantee = Math.max(600, Math.floor((budget * 0.52) / Math.max(1, byDoc.size)));
    for (const [, list] of byDoc.entries()) {
      let pick = list[0];
      if (asksForTableOrFigure && pick && !tableHitRe.test(pick.text)) {
        const visCand = list.find((c) => tableHitRe.test(c.text));
        if (visCand) pick = visCand;
      }
      if (!pick) continue;
      const chunkText = pick.text.length > perDocGuarantee ? pick.text.slice(0, perDocGuarantee) : pick.text;
      if (total + chunkText.length <= budget) {
        selected.push({ ...pick, text: chunkText });
        selectedIdx.add(pick.index);
        total += chunkText.length;
      }
    }
  }

  // Pass 2 fills remaining budget with globally highest-scoring chunks
  for (const item of scored) {
    if (selectedIdx.has(item.index)) continue;
    if (total + item.text.length > budget) {
      if (selected.length === 0) {
        selected.push({ ...item, text: item.text.slice(0, budget) });
      }
      continue;
    }
    selected.push(item);
    selectedIdx.add(item.index);
    total += item.text.length;
  }

  selected.sort((a, b) => a.index - b.index);
  const body = selected
    .map((s) => {
      if (isMultiDoc && s.docLabel && !s.text.startsWith("[Dokumen:")) {
        return `[Dokumen: ${s.docLabel}]\n${s.text}`;
      }
      return s.text;
    })
    .join("\n\n");

  return {
    mode: "doc-fast",
    notesText: pinnedNotes,
    selectedCount: selected.length,
    text: en
      ? `[DOCUMENT CORE]\n${pinnedIntro}\n\n${outline ? `[STRUCTURE MAP]\n${outline}\n\n` : ""}[MOST RELEVANT SECTIONS]\n${body}`
      : `[INTI DOKUMEN]\n${pinnedIntro}\n\n${outline ? `[PETA STRUKTUR]\n${outline}\n\n` : ""}[BAGIAN PALING RELEVAN]\n${body}`
  };
}

/**
 * Zero-network Offline Local BM25F Rescue.
 * Activates automatically if campus Wi-Fi disconnects mid-defense, returning cited snippets straight from local files.
 */
export function buildOfflineDocumentRescue(docText, question, opts = {}) {
  const notesText = String(opts.manualNotes || "").trim();
  const lang = opts.lang || "en";
  if (!String(docText || "").trim() && !notesText) return "";

  const termSet = new Set();
  const rawWords = String(question || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s.-]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w));
  for (const w of rawWords) {
    if (/[\u4e00-\u9fff]/.test(w)) {
      const subLatin = w.match(/[a-z0-9][a-z0-9.-]{1,}/gi) || [];
      for (const sl of subLatin) if (!STOPWORDS.has(sl)) termSet.add(sl);
      const cjkRuns = w.match(/[\u4e00-\u9fff]{2,}/g) || [];
      for (const run of cjkRuns) {
        if (run.length <= 4 && !ZH_STOPWORDS.has(run)) termSet.add(run);
        for (let i = 0; i <= run.length - 2; i++) {
          const bi = run.slice(i, i + 2);
          if (!ZH_STOPWORDS.has(bi)) termSet.add(bi);
        }
        if (run.length >= 3) {
          for (let i = 0; i <= run.length - 3; i++) {
            const tri = run.slice(i, i + 3);
            if (!ZH_STOPWORDS.has(tri)) termSet.add(tri);
          }
        }
      }
    } else if (w.length >= 3) {
      termSet.add(w);
    }
  }
  const terms = [...termSet];

  const blocks = [];
  if (notesText) {
    blocks.push({
      label: lang === "zh" ? "补充备注" : lang === "en" ? "Additional Notes" : "Catatan Tambahan",
      body: notesText.replace(/\s+/g, " ").trim(),
      isNotes: true
    });
  }
  const docSections = docText.includes("--- Dokumen:")
    ? docText.split(/(?=--- Dokumen:)/).filter((s) => s.trim())
    : docText.trim()
      ? [docText]
      : [];
  for (const sec of docSections) {
    const hm = sec.match(/^--- Dokumen:\s*([^\n]+?) ---\n?/);
    const docName = hm ? hm[1].trim() : "";
    const bodyOnly = hm ? sec.slice(hm[0].length) : sec;
    if (bodyOnly.includes("[Halaman ")) {
      for (const part of bodyOnly.split(/(?=\[Halaman \d+)/)) {
        const clean = part.trim();
        if (!clean) continue;
        const m = clean.match(/^\[Halaman (\d+)\/(\d+)\]\n?([\s\S]*)$/);
        const pageLbl = m ? (lang === "zh" ? `第 ${m[1]} 页` : lang === "en" ? `Page ${m[1]}` : `Halaman ${m[1]}`) : "";
        const label = docName && pageLbl ? `${docName} · ${pageLbl}` : docName || pageLbl;
        blocks.push({
          label,
          body: (m ? m[3] : clean).replace(/\s+/g, " ").trim(),
          isNotes: false
        });
      }
    } else if (bodyOnly.trim()) {
      for (let i = 0; i < bodyOnly.length; i += 700) {
        const body = bodyOnly.slice(i, i + 700).replace(/\s+/g, " ").trim();
        if (body) blocks.push({ label: docName, body, isNotes: false });
      }
    }
  }

  const lowerBlocks = blocks.map((b) => b.body.toLowerCase());
  const N = Math.max(1, blocks.length);
  const avgLen = lowerBlocks.reduce((s, l) => s + l.length, 0) / N || 500;
  const df = new Map();
  for (const term of terms) {
    let c = 0;
    for (const lb of lowerBlocks) if (lb.includes(term)) c++;
    df.set(term, c);
  }

  const scored = blocks
    .map((b, i) => {
      const low = lowerBlocks[i];
      let score = 0;
      let hitPos = -1;
      const lenNorm = 1 - 0.35 + 0.35 * (low.length / avgLen);
      for (const term of terms) {
        const idx = low.indexOf(term);
        if (idx !== -1) {
          const idf = Math.log(1 + N / (1 + (df.get(term) || 0))) + 0.5;
          score += ((b.isNotes ? 2.4 : 1.8) * idf) / Math.max(0.5, lenNorm);
          if (hitPos === -1 || idx < hitPos) hitPos = idx;
        }
      }
      return { ...b, score, hitPos };
    })
    .filter((b) => b.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  const picks = scored.length > 0 ? scored : blocks.slice(0, 2);
  if (picks.length === 0) return "";

  const bullets = picks.map((p) => {
    const start = p.hitPos > 60 ? p.hitPos - 60 : 0;
    const snippet = p.body.slice(start, start + 260).trim();
    const prefix = p.label ? `**${p.label}:** ` : "";
    return `- ${prefix}${start > 0 ? "..." : ""}${snippet}${p.body.length > start + 260 ? "..." : ""}`;
  });

  const heading = lang === "en" ? "Offline Local BM25F Excerpts" : "Kutipan Lokal Offline (BM25F)";
  return `**${heading}**\n\n${bullets.join("\n")}`;
}
