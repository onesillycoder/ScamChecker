/* Turns a message, or answers about a call, into warning signs and a verdict.
 * Nothing here touches the page or the network. */
(function () {
  "use strict";
  const R = window.ScamRules;
  const STRONG_SCORE = 4;

  /* ---------- Cleaning up the text ---------- */

  // Cyrillic and Greek letters that look like Latin ones. Always one-for-one,
  // so positions in the cleaned text still match the text on screen.
  const LOOKALIKES = {
    "а": "a", "е": "e", "о": "o", "р": "p", "с": "c", "у": "y", "х": "x", "і": "i", "ј": "j", "ѕ": "s", "ԁ": "d", "ӏ": "l",
    "А": "A", "В": "B", "Е": "E", "К": "K", "М": "M", "Н": "H", "О": "O", "Р": "P", "С": "C", "Т": "T", "Х": "X", "І": "I",
    "ο": "o", "α": "a", "ν": "v", "ι": "i", "Ο": "O", "Α": "A", "Ε": "E", "Ι": "I"
  };
  const FOREIGN = "[\\u0370-\\u03FF\\u0400-\\u052F]";
  const MIXED = new RegExp(`[A-Za-z]*(?:[A-Za-z]${FOREIGN}|${FOREIGN}[A-Za-z])(?:[A-Za-z]|${FOREIGN})*`, "g");
  const INVISIBLE = /[\u00AD\u200B\u200C\u2060\uFEFF]/g;

  function tidy(raw) {
    const hadInvisible = /[A-Za-z][\u00AD\u200B\u200C\u2060\uFEFF]+[A-Za-z]/.test(raw);
    const text = raw.replace(/\r\n?/g, "\n").normalize("NFKC").replace(INVISIBLE, "").trim();
    const plain = Array.from(text, (ch) => {
      if (ch === "\u2018" || ch === "\u2019") return "'";
      if (ch === "\u201C" || ch === "\u201D") return '"';
      return LOOKALIKES[ch] || ch;
    }).join("");
    return { text, plain, hadInvisible };
  }

  /* ---------- "Never share your PIN" is advice, not a request ---------- */

  const ACTION = "(?:ask|share|give|tell|send|disclose|reveal|request|enter|need|reply|forward|provide|pay|buy|call|text|confirm|verify|update|read|click|tap|follow|use|visit|install|download|allow|grant|move|transfer|lend)";
  const NEGATION = new RegExp(`\\b(?:never|not|don't|dont|won't|wouldn't|cannot|can't|nobody will)\\s+(?:[\\w']+\\s+){0,3}?${ACTION}\\b`, "gi");
  const NEW_COMMAND = new RegExp(`(?:[,;:-]|\\band\\b|\\bbut\\b|\\bjust\\b|\\binstead\\b|\\bthen\\b)\\s*(?:please\\s+|just\\s+|then\\s+|you must\\s+)*(?:send|reply|give|tell|share|text|buy|pay|call|move|transfer|provide|confirm|verify|click|tap|install|read|forward)\\b`, "i");

  function isNegated(plain, start, end) {
    const before = plain.slice(0, start);
    const breaks = [...before.matchAll(/[!?\n]|\.(?=\s)/g)];
    const from = breaks.length ? breaks[breaks.length - 1].index + 1 : 0;
    const sentence = plain.slice(from, end);
    return [...sentence.matchAll(NEGATION)].some((m) => {
      // "If you do not reply with your PIN..." is a threat, not advice.
      if (/\b(?:if|unless)\s+(?:you\s+|u\s+|we\s+)?(?:do\s+|did\s+|can\s+)?$/i.test(sentence.slice(0, m.index))) return false;
      // "Don't tell anyone, just send the code" is still a request.
      return !NEW_COMMAND.test(sentence.slice(m.index + m[0].length));
    });
  }

  /* ---------- Links ---------- */

  const HOST = "(?:[\\p{L}\\d](?:[\\p{L}\\d-]*[\\p{L}\\d])?\\.)+";
  const BARE_ENDINGS = "com|net|org|info|biz|co|io|xyz|top|icu|cfd|sbs|cyou|buzz|click|vip|loan|gov|edu|uk|ng|de|fr|ca|au|nz|ie|za|ke|gh|ru|cn|example";
  const LINK = new RegExp(
    `(?:h(?:tt|xx)ps?:\\/\\/|www\\.)[^\\s<>"]+` +
    `|(?<![\\p{L}\\d.-])${HOST}\\p{L}{2,}\\/[^\\s<>"]*` +
    `|(?<![\\p{L}\\d.-])${HOST}(?:${BARE_ENDINGS})(?![\\p{L}\\d-])`, "giu");

  function parseHost(link) {
    const rest = link.replace(/^h(?:tt|xx)ps?:\/\//i, "");
    const authority = rest.split(/[/?#\\]/)[0];
    const at = authority.lastIndexOf("@");
    return {
      host: authority.slice(at + 1).replace(/:\d+$/, "").toLowerCase().replace(/\.$/, ""),
      path: rest.slice(authority.length),
      hasAt: at !== -1
    };
  }

  // example.co.uk -> { site: "example.co.uk", label: "example" }
  function siteOf(host) {
    const parts = host.split(".");
    const twoPart = parts.length > 2 && parts[parts.length - 1].length === 2 &&
      ["co", "com", "org", "gov", "ac", "net"].includes(parts[parts.length - 2]);
    const keep = parts.slice(twoPart ? -3 : -2);
    return { site: keep.join("."), label: keep[0], ending: parts[parts.length - 1] };
  }

  const unleet = (s) => s.replace(/0/g, "o").replace(/1/g, "l").replace(/3/g, "e").replace(/5/g, "s").replace(/4/g, "a").replace(/rn/g, "m").replace(/vv/g, "w");

  // True when the words differ by one typed, missing, extra or swapped letter.
  function oneSlip(a, b) {
    if (a === b || Math.abs(a.length - b.length) > 1) return false;
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    if (a.length === b.length) {
      return a.slice(i + 1) === b.slice(i + 1) ||
        (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
    }
    return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  }

  function pretendsToBe(host) {
    const { site, label, ending } = siteOf(host);
    const oddEnding = R.ODD_ENDINGS.includes(ending);
    const tokens = host.split(/[.-]/);
    for (const brand of R.BRANDS) {
      if ((brand.also || []).includes(site)) return null;
      const ownEnding = ["com", "net", "org", "gov", "co"].includes(ending) || ending.length === 2;
      if (label === brand.name && ownEnding && !oddEnding) return null;
    }
    // Other people's sites that use a brand as a section name.
    if (["stackexchange.com", "gov.uk"].includes(site) || site.endsWith(".gov.uk")) return null;
    for (const brand of R.BRANDS) {
      const pool = brand.first ? [tokens[0] === "www" ? tokens[1] : tokens[0]] : tokens;
      for (const token of pool) {
        if (!token) continue;
        const plain = unleet(token);
        if (token === brand.name || plain === brand.name) return brand.name;
        if (brand.name.length >= 6 && !brand.first && (plain.includes(brand.name) || oneSlip(token, brand.name))) return brand.name;
      }
    }
    return null;
  }

  const BAIT = /^(?:secure|security|verify|verification|login|signin|update|account|accounts|support|billing|redelivery|claim|claims|refund|reward|rewards|prize|unlock|alert|alerts|confirm|payment|fee)$/;

  function linkSigns(text, plain) {
    const found = [];
    for (const m of text.matchAll(LINK)) {
      const link = m[0].replace(/[.,;:!?)\]}'"\u2019\u201D]+$/u, "");
      const start = m.index, end = start + link.length;
      const { host, path, hasAt } = parseHost(link);
      if (!host.includes(".")) continue;
      const add = (id) => found.push({ id, range: [start, end] });
      const plainHost = parseHost(plain.slice(start, end)).host;

      if (hasAt) add("link-at");
      if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) { add("link-ip"); continue; }
      if (plainHost !== host && /[a-z]/.test(host)) add("link-letters");
      if (/\.(?:apk|exe|scr|msi|bat|dmg)(?:$|[?#])/i.test(path)) add("link-file");

      const { site, ending } = siteOf(plainHost);
      if (R.SHORTENERS.includes(site)) { add("link-short"); continue; }
      if (pretendsToBe(plainHost)) add("link-brand");
      else if (site.includes("-") && site.split(/[.-]/).some((t) => BAIT.test(t))) add("link-words");
      if (R.ODD_ENDINGS.includes(ending)) add("link-ending");
    }
    return found;
  }

  /* ---------- Verdict ---------- */

  function judge(signs) {
    const kept = signs.length === 1 && signs[0].supportOnly ? [] : signs;
    kept.sort((a, b) => (b.serious ? 9 : b.weight) - (a.serious ? 9 : a.weight));
    const score = kept.reduce((sum, s) => sum + (s.serious ? STRONG_SCORE : s.weight), 0);
    const level = score >= STRONG_SCORE ? "strong" : kept.length ? "some" : "none";
    return { level, signs: kept };
  }

  const COMMON = /\b(?:the|you|your|to|and|is|for|of|in|we|has|have|this|it|on|a|i|me|my|be|are|with|please|hi|hello)\b/i;

  // The rules only know English, so say so instead of "nothing found".
  function looksForeign(text) {
    const letters = text.match(/\p{L}/gu) || [];
    if (!letters.length) return false;
    const latin = letters.filter((ch) => /\p{Script=Latin}/u.test(ch)).length;
    if (latin / letters.length < 0.6) return true;
    const words = text.replace(LINK, " ").match(/\p{L}+/gu) || [];
    return words.length >= 6 && !COMMON.test(text);
  }

  function checkMessage(raw) {
    const { text, plain, hadInvisible } = tidy(raw);
    const byId = new Map();
    const add = (rule, range) => {
      if (!byId.has(rule.id)) byId.set(rule.id, { ...rule, ranges: [] });
      if (range) byId.get(rule.id).ranges.push(range);
    };

    for (const rule of R.RULES) {
      for (const pattern of rule.patterns) {
        for (const m of plain.matchAll(pattern)) {
          const lead = m[0].length - m[0].trimStart().length;
          const start = m.index + lead, end = m.index + m[0].length;
          if (rule.negatable && isNegated(plain, start, end)) continue;
          add(rule, [start, end]);
        }
      }
    }
    if (byId.has("gift-pay")) byId.delete("gift");
    if (byId.has("invest-sure")) byId.delete("invest");

    for (const { id, range } of linkSigns(text, plain)) add({ id, ...R.LINK_SIGNS[id] }, range);

    if (!byId.has("link-letters")) {
      const mixed = [...text.matchAll(MIXED)];
      mixed.forEach((m) => add(R.HIDDEN_LETTERS, [m.index, m.index + m[0].length]));
      if (hadInvisible) add(R.HIDDEN_LETTERS, null);
    }

    const result = judge([...byId.values()]);
    if (result.level === "none" && looksForeign(text)) result.level = "unknown";
    return { ...result, text };
  }

  // answers: { questionId: "yes" | "no" | "unsure" }
  // Too many "not sure" answers must not read as "nothing found".
  function checkCall(answers) {
    const result = judge(R.CALL_QUESTIONS.filter((q) => answers[q.id] === "yes").map((q) => ({ ...q, ranges: [] })));
    if (result.level === "none" && R.CALL_QUESTIONS.some((q) => !q.supportOnly && answers[q.id] === "unsure")) result.level = "unknown";
    return result;
  }

  /* Splits the text into pieces for highlighting. Overlapping highlights are
   * joined, and each piece lists the numbers of the signs it belongs to. */
  function highlight(text, signs) {
    const ranges = signs.flatMap((s, i) => s.ranges.map(([start, end]) => ({ start, end, signs: [i + 1] })))
      .sort((a, b) => a.start - b.start || b.end - a.end);
    const joined = [];
    for (const r of ranges) {
      const last = joined[joined.length - 1];
      if (last && r.start < last.end) {
        last.end = Math.max(last.end, r.end);
        last.signs = [...new Set([...last.signs, ...r.signs])].sort((a, b) => a - b);
      } else joined.push({ ...r });
    }
    const pieces = [];
    let at = 0;
    for (const r of joined) {
      if (r.start > at) pieces.push({ text: text.slice(at, r.start), signs: [] });
      pieces.push({ text: text.slice(r.start, r.end), signs: r.signs });
      at = r.end;
    }
    if (at < text.length) pieces.push({ text: text.slice(at), signs: [] });
    return pieces;
  }

  window.ScamChecker = { checkMessage, checkCall, highlight };
})();
