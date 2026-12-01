// TermGuard core: pure functions, no Forge dependencies (unit-tested with node --test).

const WORD = '[\\p{L}\\p{N}]';
const SUFFIX = '(?:es|en|er|ern|s|n|e)?';

export function isAutoFix(term) {
  return term.autoFix === undefined ? !/\s/.test(term.target || '') : term.autoFix !== false;
}

export function slugify(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

function splitList(v) {
  if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean);
  return String(v || '')
    .split(/[|\n]/)
    .map((x) => x.trim())
    .filter(Boolean);
}

export function normalizeTerm(raw = {}) {
  const source = String(raw.source || '').trim();
  const target = String(raw.target || '').trim();
  if (!target) throw new Error('Approved term (target) is required');
  const key = (s) => s.toLowerCase().split(/[\s \-‐‑]+/).filter(Boolean).join(' ');
  const seen = new Set([key(target)]);
  const forbidden = splitList(raw.forbidden).filter((f) => {
    const k = key(f);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const status = ['approved', 'proposed', 'deprecated'].includes(raw.status) ? raw.status : 'approved';
  return {
    id: raw.id || slugify(target) || slugify(source) || `term-${Date.now()}`,
    source,
    target,
    forbidden,
    domain: String(raw.domain || '').trim(),
    note: String(raw.note || '').trim(),
    status,
    // Multi-word replacements usually need grammar changes (articles, gender, adjective
    // endings), so by default they are flagged for manual review instead of auto-replaced.
    autoFix: raw.autoFix === undefined || raw.autoFix === '' ? !/\s/.test(target) : raw.autoFix === true || raw.autoFix === 'true' || raw.autoFix === 'yes',
    updatedAt: raw.updatedAt || new Date().toISOString(),
    updatedBy: raw.updatedBy || '',
  };
}

// ---------- CSV ----------

function detectDelimiter(line) {
  const counts = [';', '\t', ','].map((d) => [d, line.split(d).length]);
  counts.sort((a, b) => b[1] - a[1]);
  return counts[0][1] > 1 ? counts[0][0] : ';';
}

function parseCsvLine(line, d) {
  const out = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === d) { out.push(cur); cur = ''; }
    else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

const HEADER_ALIASES = {
  source: ['source', 'en', 'english', 'quelle', 'ausgangsbegriff', 'term'],
  target: ['target', 'de', 'german', 'deutsch', 'approved', 'ziel', 'zielbegriff', 'freigegeben'],
  forbidden: ['forbidden', 'variants', 'do not use', 'verboten', 'nicht verwenden', 'avoid'],
  domain: ['domain', 'fachgebiet', 'category', 'kategorie'],
  note: ['note', 'notes', 'comment', 'kommentar', 'hinweis'],
};

export function parseGlossaryCsv(text) {
  const lines = String(text || '').replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return { terms: [], errors: [] };
  const d = detectDelimiter(lines[0]);
  let cols = ['source', 'target', 'forbidden', 'domain', 'note'];
  const first = parseCsvLine(lines[0], d).map((h) => h.toLowerCase());
  const mapped = first.map((h) => Object.keys(HEADER_ALIASES).find((k) => HEADER_ALIASES[k].includes(h)));
  let start = 0;
  if (mapped.filter(Boolean).length >= 2) { cols = mapped; start = 1; }
  const terms = [];
  const errors = [];
  for (let i = start; i < lines.length; i++) {
    const cells = parseCsvLine(lines[i], d);
    const raw = {};
    cols.forEach((c, j) => { if (c && cells[j] !== undefined) raw[c] = cells[j]; });
    try { terms.push(normalizeTerm(raw)); }
    catch (e) { errors.push({ line: i + 1, message: e.message }); }
  }
  return { terms, errors };
}

// ---------- matching ----------

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function variantPattern(variant) {
  // "Stent Graft" also matches "Stent-Graft" / "Stent Graft" (any space or hyphen),
  // but never the closed compound "Stentgraft", which is a different spelling.
  const parts = variant.trim().split(/[\s \-‐‑]+/).filter(Boolean);
  const body = parts.map(escapeRe).join('[\\s\\u00a0\\-\\u2010\\u2011]+');
  // German (and English plural) inflection endings on the last word:
  // Applikationssystem-s, Leitdraht-es, Hülse-n, Katheter-n …
  return `(?<!${WORD})${body}(?<suffix>${SUFFIX})(?!${WORD})`;
}

export function compileTerms(terms) {
  return terms
    .filter((t) => t.status !== 'deprecated')
    .map((t) => ({
      term: t,
      approved: new RegExp(variantPattern(t.target), 'giu'),
      forbidden: t.forbidden.map((f) => ({ variant: f, re: new RegExp(variantPattern(f), 'giu') })),
    }));
}

export function matchCase(found, replacement, { sentenceStart = true } = {}) {
  if (found.length > 1 && found === found.toUpperCase() && found !== found.toLowerCase()) {
    return replacement.toUpperCase();
  }
  // Keep the glossary spelling (German nouns are already capitalised) unless the
  // replaced word starts a sentence.
  if (!sentenceStart) return replacement;
  const f0 = found[0];
  const r0 = replacement[0];
  if (f0 && r0 && f0 === f0.toUpperCase() && f0 !== f0.toLowerCase() && r0 === r0.toLowerCase()) {
    return r0.toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

function snippet(text, index, len) {
  const a = Math.max(0, index - 40);
  const b = Math.min(text.length, index + len + 40);
  return (a > 0 ? '…' : '') + text.slice(a, b).replace(/\s+/g, ' ').trim() + (b < text.length ? '…' : '');
}

export function checkText(text, terms, { maxExamples = 3 } = {}) {
  const compiled = Array.isArray(terms) && terms[0]?.re ? terms : compileTerms(terms || []);
  const findings = [];
  let approvedHits = 0;
  let violationHits = 0;
  for (const c of compiled) {
    const approvedCount = (String(text).match(c.approved) || []).length;
    approvedHits += approvedCount;
    for (const f of c.forbidden) {
      f.re.lastIndex = 0;
      const examples = [];
      let count = 0;
      let m;
      while ((m = f.re.exec(text))) {
        count++;
        if (examples.length < maxExamples) {
          examples.push({ found: m[0], context: snippet(text, m.index, m[0].length) });
        }
        if (m[0].length === 0) f.re.lastIndex++;
      }
      if (count) {
        violationHits += count;
        findings.push({
          termId: c.term.id,
          source: c.term.source,
          approved: c.term.target,
          variant: f.variant,
          count,
          examples,
          note: c.term.note,
          domain: c.term.domain,
          status: c.term.status,
          autoFix: isAutoFix(c.term),
        });
      }
    }
  }
  findings.sort((a, b) => b.count - a.count);
  const total = approvedHits + violationHits;
  return {
    findings,
    violations: violationHits,
    approvedUses: approvedHits,
    score: total ? Math.round((approvedHits / total) * 100) : 100,
  };
}

// ---------- Confluence storage format ----------

const ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß',
  eacute: 'é', egrave: 'è', agrave: 'à', ccedil: 'ç', ndash: '–', mdash: '—',
  hellip: '…', laquo: '«', raquo: '»', bdquo: '„', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’',
  deg: '°', micro: 'µ', plusmn: '±', times: '×', reg: '®', copy: '©', trade: '™',
};

export function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const cp = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : m;
    }
    return ENTITIES[e] ?? m;
  });
}

function encodeText(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Elements whose text must never be checked or changed (code, macro params, links' targets).
const SKIP_ELEMENTS = new Set(['ac:plain-text-body', 'ac:parameter', 'code', 'pre', 'ri:attachment', 'ri:page', 'ri:url']);

// Splits storage XHTML into tokens; text tokens are marked editable unless inside a skipped element.
export function tokenizeStorage(storage) {
  const tokens = [];
  const re = /<!\[CDATA\[[\s\S]*?\]\]>|<!--[\s\S]*?-->|<\/?[a-zA-Z][^>]*>|[^<]+/g;
  const stack = [];
  let m;
  while ((m = re.exec(storage || ''))) {
    const t = m[0];
    if (t[0] !== '<') {
      tokens.push({ type: 'text', raw: t, editable: !stack.some((n) => SKIP_ELEMENTS.has(n)) });
      continue;
    }
    if (t.startsWith('<![CDATA[') || t.startsWith('<!--')) {
      tokens.push({ type: 'tag', raw: t });
      continue;
    }
    const name = (t.match(/^<\/?\s*([^\s/>]+)/) || [])[1]?.toLowerCase();
    if (t.startsWith('</')) {
      const idx = stack.lastIndexOf(name);
      if (idx >= 0) stack.length = idx;
    } else if (!t.endsWith('/>')) {
      stack.push(name);
    }
    tokens.push({ type: 'tag', raw: t });
  }
  return tokens;
}

const BLOCK_TAGS = /^<\/?(p|div|h[1-6]|li|tr|td|th|br|table|ul|ol|blockquote|ac:task)\b/i;

export function storageToText(storage) {
  return tokenizeStorage(storage)
    .map((t) => {
      if (t.type === 'text') return t.editable ? decodeEntities(t.raw) : '';
      return BLOCK_TAGS.test(t.raw) ? '\n' : '';
    })
    .join('')
    .replace(/[ \t ]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Replaces forbidden variants with the approved term inside editable text nodes only.
export function fixStorage(storage, terms, { termIds } = {}) {
  const compiled = compileTerms(terms)
    .filter((c) => isAutoFix(c.term))
    .filter((c) => !termIds || termIds.includes(c.term.id));
  const replacements = [];
  const tokens = tokenizeStorage(storage);
  const out = tokens.map((t) => {
    if (t.type !== 'text' || !t.editable) return t.raw;
    let text = decodeEntities(t.raw);
    let changed = false;
    for (const c of compiled) {
      for (const f of c.forbidden) {
        text = text.replace(f.re, (...args) => {
          const found = args[0];
          const groups = args[args.length - 1];
          const offset = args[args.length - 3];
          const whole = args[args.length - 2];
          const before = whole.slice(0, offset).replace(/[\s\u00a0]+$/, '');
          const sentenceStart = offset === 0 || before === '' || /[.!?:]$/.test(before);
          const suffix = (groups && groups.suffix) || '';
          changed = true;
          const base = found.slice(0, found.length - suffix.length);
          const rep = matchCase(base, c.term.target, { sentenceStart }) + (base === base.toUpperCase() && base !== base.toLowerCase() ? suffix.toUpperCase() : suffix);
          replacements.push({ termId: c.term.id, from: found, to: rep });
          return rep;
        });
      }
    }
    return changed ? encodeText(text) : t.raw;
  });
  return { storage: out.join(''), replacements };
}

// ---------- Jira ADF ----------

export function adfToText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (node.type === 'text') return node.text || '';
  if (node.type === 'codeBlock' || node.type === 'inlineCard') return '';
  const inner = (node.content || []).map(adfToText).join('');
  return ['paragraph', 'heading', 'listItem', 'tableCell', 'tableHeader', 'blockquote'].includes(node.type)
    ? inner + '\n'
    : inner;
}

// ---------- lookup ----------

function lev(a, b) {
  if (Math.abs(a.length - b.length) > 3) return 99;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return dp[a.length][b.length];
}

export function lookupTerm(query, terms, limit = 5) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return [];
  const scored = terms.map((t) => {
    const fields = [
      [t.source, 'source'],
      [t.target, 'approved'],
      ...t.forbidden.map((f) => [f, 'forbidden variant']),
    ].filter(([v]) => v);
    let best = { score: 0, matchedOn: '' };
    for (const [v, kind] of fields) {
      const s = v.toLowerCase();
      let score = 0;
      if (s === q) score = 100;
      else if (s.startsWith(q) || q.startsWith(s)) score = 70;
      else if (s.includes(q) || q.includes(s)) score = 50;
      else if (lev(s, q) <= Math.max(1, Math.floor(q.length / 6))) score = 40;
      if (score > best.score) best = { score, matchedOn: kind };
    }
    return { term: t, ...best };
  });
  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ term, score, matchedOn }) => ({ ...term, score, matchedOn }));
}
