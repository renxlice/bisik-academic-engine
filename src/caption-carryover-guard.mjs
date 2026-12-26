/**
 * Live Caption & Audio Carryover Isolation Engine (ReDoS-Safe)
 * Extracted directly from Bisik's client-side caption processing pipeline.
 *
 * Solves the real-world Live Captions bug where the tail of an already-answered
 * question bleeds into the start of the next question, while protecting intentional
 * comparative follow-ups ("compare that with...", "difference between both...") and
 * handling English, Indonesian, and Mandarin Chinese (CJK) captions cleanly.
 */

export function tokenMatchFuzzy(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length >= 4 && b.length >= 4) {
    if (a.startsWith(b) || b.startsWith(a)) {
      if (Math.min(a.length, b.length) / Math.max(a.length, b.length) >= 0.72) return true;
    }
    const bg = new Map();
    for (let i = 0; i < a.length - 1; i++) {
      const k = a.slice(i, i + 2);
      bg.set(k, (bg.get(k) || 0) + 1);
    }
    let inter = 0;
    for (let i = 0; i < b.length - 1; i++) {
      const k = b.slice(i, i + 2);
      const c = bg.get(k) || 0;
      if (c > 0) {
        inter++;
        bg.set(k, c - 1);
      }
    }
    if ((2 * inter) / (a.length + b.length - 2) >= 0.76) return true;
  }
  return false;
}

export function tokenizeWithOffsets(str) {
  const out = [];
  const re = /[\p{L}\p{N}]+/gu;
  let m;
  while ((m = re.exec(str)) !== null) {
    out.push({ raw: m[0], norm: m[0].toLowerCase(), start: m.index, end: m.index + m[0].length });
  }
  return out;
}

/**
 * Strips repeated adjacent caption echoes in linear time (ReDoS-safe, capped input length).
 */
export function dedupeStutterLinear(rawText) {
  const bounded = String(rawText || "").slice(0, 4000).replace(/\s+/g, " ").trim();
  if (!bounded) return "";
  const words = bounded.split(" ");
  const out = [];
  let i = 0;
  while (i < words.length) {
    // 2-word immediate echo check
    if (
      i + 3 < words.length &&
      words[i].toLowerCase() === words[i + 2].toLowerCase() &&
      words[i + 1].toLowerCase() === words[i + 3].toLowerCase()
    ) {
      out.push(words[i], words[i + 1]);
      i += 4;
      continue;
    }
    // 1-word immediate echo check
    if (out.length > 0 && out[out.length - 1].toLowerCase() === words[i].toLowerCase()) {
      i++;
      continue;
    }
    out.push(words[i]);
    i++;
  }
  return out.join(" ");
}

/**
 * Strips stale fragments from previously answered questions while protecting
 * intentional comparative follow-ups and pronoun dependencies.
 *
 * @param {string} rawNewText Incoming caption/transcript text.
 * @param {string[]} priorTexts Recently answered questions.
 * @returns {{ text: string, stripped: boolean, isDuplicate: boolean }}
 */
export function stripPreviousQuestionCarryover(rawNewText, priorTexts = []) {
  // Bound input length upfront so adversarial caption floods remain strictly O(n)
  const text = dedupeStutterLinear(rawNewText);
  if (!text) return { text: "", stripped: false, isDuplicate: false };

  const priors = (Array.isArray(priorTexts) ? priorTexts : [priorTexts])
    .map((p) => String(p || "").slice(0, 1200).replace(/^[^:\n]{1,36}:\s*/, "").replace(/\s+/g, " ").trim())
    .filter((p) => p.length >= 4);
  if (priors.length === 0) return { text, stripped: false, isDuplicate: false };

  // Guard: never strip when speaker explicitly compares or links back to the earlier topic
  if (/\b(bandingkan|dibandingkan|perbedaan|hubungannya|kaitannya|keduanya|compare|compared|contrast|relationship\s+between|both\s+of)\b|对比|比较|两者|关联/i.test(text)) {
    return { text, stripped: false, isDuplicate: false };
  }

  const depStartRe = /^(tersebut|itu|ini|tadi|di\s+atas|yang|nya|adalah|yaitu|yakni|merupakan|punya|memiliki|butuh|membutuhkan|perlu|memerlukan|vs|versus|dengan|sama|that|this|these|those|it|its|is|are|was|were|which|whose|needs?|requires?|takes?|versus|vs)\b/i;
  const pivotStartRe = /^(terus|trus|lalu|nah|oke|ok|baik|selanjutnya|sekarang|kalau|kalo|coba|tolong|apa|apakah|bagaimana|gimana|kenapa|mengapa|berapa|siapa|kapan|dimana|jelaskan|sebutkan|uraikan|next|now|then|so|also|what|how|why|when|where|who|explain|describe|tell|could|can)$/i;

  // 1. CJK clause carryover check
  if (/[\u4e00-\u9fff]/.test(text)) {
    const mCjk = text.match(/^([^，,。.?？;；]{3,40})[，,。.?？;；]+\s*(.+)$/);
    if (mCjk) {
      const head = mCjk[1].trim();
      const tail = mCjk[2].trim();
      const headCjk = head.replace(/[^\u4e00-\u9fff]/g, "");
      if (headCjk.length >= 3 && tail.length >= 6 && !/^(这个|那个|这些|那些|它|它们|两者|上面)/.test(tail)) {
        for (const prev of priors) {
          const prevCjk = prev.replace(/[^\u4e00-\u9fff]/g, "");
          if (prevCjk.includes(headCjk) || (headCjk.length >= 5 && prevCjk.includes(headCjk.slice(-4)))) {
            return { text: tail, stripped: true, isDuplicate: false };
          }
        }
      }
    }
  }

  const newToks = tokenizeWithOffsets(text).slice(0, 120);
  if (newToks.length === 0) return { text, stripped: false, isDuplicate: false };

  let bestCutChar = -1;
  let bestMatchLen = 0;

  for (const prev of priors) {
    const prevToks = tokenizeWithOffsets(prev).slice(0, 120);
    if (prevToks.length === 0) continue;

    // Duplicate / punctuation-revision echo check
    if (newToks.length >= 2 && newToks.length <= prevToks.length + 1) {
      let matched = 0;
      let searchFrom = 0;
      for (const nt of newToks) {
        for (let j = searchFrom; j < prevToks.length; j++) {
          if (tokenMatchFuzzy(nt.norm, prevToks[j].norm)) {
            matched++;
            searchFrom = j + 1;
            break;
          }
        }
      }
      if (matched / newToks.length >= 0.85 && newToks.length - matched <= 1) {
        return { text: "", stripped: true, isDuplicate: true };
      }
    }

    // Longest prefix of newToks matching a contiguous span or trailing suffix of prevToks
    const maxK = Math.min(prevToks.length, newToks.length - 3);
    for (let k = maxK; k >= 1; k--) {
      if (k <= bestMatchLen) break;
      const gap = text.slice(newToks[k - 1].end, newToks[k].start);
      const hasPunctBreak = /[,.;:!?？，。\-\n]/.test(gap);
      const nextWord = newToks[k].norm;
      const isPivot = pivotStartRe.test(nextWord);

      if (k === 1 && (!hasPunctBreak || newToks[0].norm.length < 5)) continue;

      let spanMatches = false;
      let isTrailingSuffix = false;
      const startMin = k === 1 ? Math.max(0, prevToks.length - 2) : 0;
      for (let s = prevToks.length - k; s >= startMin; s--) {
        let hits = 0;
        for (let j = 0; j < k; j++) {
          if (tokenMatchFuzzy(newToks[j].norm, prevToks[s + j].norm)) hits++;
        }
        const reqRatio = k <= 2 ? 1.0 : 0.8;
        if (hits / k >= reqRatio) {
          spanMatches = true;
          if (s + k === prevToks.length) isTrailingSuffix = true;
          break;
        }
      }
      if (!spanMatches) continue;
      if (!hasPunctBreak && !isPivot && !(isTrailingSuffix && k >= 3)) continue;

      const rem = text.slice(newToks[k - 1].end).replace(/^[\s,.;:!?？，。-]+/, "").trim();
      const remToks = tokenizeWithOffsets(rem);
      if (remToks.length < 3 || rem.length < 12) continue;
      if (depStartRe.test(rem)) continue;

      bestMatchLen = k;
      bestCutChar = text.length - rem.length;
      break;
    }
  }

  if (bestCutChar > 0) {
    const cleanedRem = text.slice(bestCutChar).replace(/^[\s,.;:!?？，。-]+/, "").trim();
    if (cleanedRem.length >= 10) {
      return { text: cleanedRem, stripped: true, isDuplicate: false };
    }
  }
  return { text, stripped: false, isDuplicate: false };
}
