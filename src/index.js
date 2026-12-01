import Resolver from '@forge/resolver';
import {
  checkText, storageToText, fixStorage, parseGlossaryCsv, adfToText, lookupTerm, normalizeTerm,
} from './core/termcheck.js';
import {
  listTerms, activeTerms, saveTerm, deleteTerm, importTerms, listAudit, audit,
} from './storage.js';
import { getPage, updatePageBody, spaceIdForKey, listSpacePages, getIssueText } from './atlassian.js';

// ---------------- UI resolvers ----------------

const resolver = new Resolver();

resolver.define('getGlossary', async () => ({ terms: await listTerms() }));

resolver.define('saveTerm', async ({ payload, context }) => ({ term: await saveTerm(payload.term, context.accountId) }));

resolver.define('deleteTerm', async ({ payload, context }) => {
  await deleteTerm(payload.id, context.accountId);
  return { ok: true };
});

resolver.define('approveTerm', async ({ payload, context }) => {
  const term = (await listTerms()).find((t) => t.id === payload.id);
  if (!term) throw new Error('Term not found');
  return { term: await saveTerm({ ...term, status: 'approved' }, context.accountId) };
});

resolver.define('previewImport', async ({ payload }) => parseGlossaryCsv(payload.csv));

resolver.define('importCsv', async ({ payload, context }) => {
  const { terms, errors } = parseGlossaryCsv(payload.csv);
  const imported = await importTerms(terms, context.accountId);
  return { imported, errors };
});

resolver.define('getAudit', async () => ({ entries: await listAudit(50) }));

function contentIdFrom(context) {
  return context.extension?.content?.id || context.extension?.contentId;
}

resolver.define('checkPage', async ({ context }) => {
  const pageId = contentIdFrom(context);
  const [page, terms] = await Promise.all([getPage(pageId), activeTerms()]);
  const result = checkText(storageToText(page.storage), terms);
  return { page: { id: page.id, title: page.title, version: page.version }, termCount: terms.length, ...result };
});

resolver.define('fixPage', async ({ payload, context }) => {
  const pageId = contentIdFrom(context);
  const [page, terms] = await Promise.all([getPage(pageId), activeTerms()]);
  const { storage, replacements } = fixStorage(page.storage, terms, { termIds: payload.termIds });
  if (!replacements.length) return { replacements: [] };
  const msg = `TermGuard: ${replacements.length} term(s) replaced with approved terminology`;
  const updated = await updatePageBody(page, storage, msg);
  await audit(context.accountId, 'page.fixed', {
    pageId: page.id, title: page.title, version: updated.version,
    changes: replacements.slice(0, 50).map((r) => `${r.from} → ${r.to}`),
  });
  return { replacements, version: updated.version };
});

resolver.define('spaceReport', async ({ context }) => {
  const space = context.extension?.space || {};
  const spaceId = space.id || (await spaceIdForKey(space.key));
  const [pages, terms] = await Promise.all([listSpacePages(spaceId), activeTerms()]);
  const rows = pages.map((p) => {
    const r = checkText(storageToText(p.storage), terms, { maxExamples: 0 });
    return { id: p.id, title: p.title, violations: r.violations, approvedUses: r.approvedUses, score: r.score, top: r.findings.slice(0, 3).map((f) => f.variant) };
  });
  const variantTotals = {};
  for (const p of pages) {
    for (const f of checkText(storageToText(p.storage), terms, { maxExamples: 0 }).findings) {
      variantTotals[`${f.variant} → ${f.approved}`] = (variantTotals[`${f.variant} → ${f.approved}`] || 0) + f.count;
    }
  }
  const violations = rows.reduce((s, r) => s + r.violations, 0);
  const approvedUses = rows.reduce((s, r) => s + r.approvedUses, 0);
  return {
    spaceKey: space.key,
    pagesChecked: rows.length,
    pagesWithIssues: rows.filter((r) => r.violations).length,
    violations,
    score: violations + approvedUses ? Math.round((approvedUses / (violations + approvedUses)) * 100) : 100,
    rows: rows.sort((a, b) => b.violations - a.violations),
    topVariants: Object.entries(variantTotals).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([label, count]) => ({ label, count })),
    termCount: terms.length,
  };
});

resolver.define('checkIssue', async ({ context }) => {
  const issueKey = context.extension?.issue?.key;
  const [issue, terms] = await Promise.all([getIssueText(issueKey), activeTerms()]);
  const text = `${issue.summary}\n${adfToText(issue.description)}`;
  return { issueKey, termCount: terms.length, ...checkText(text, terms) };
});

export const handler = resolver.getDefinitions();

// ---------------- Rovo actions ----------------

function contextPageId(payload) {
  return payload.pageId || payload.context?.confluence?.contentId;
}

function summarize(result, max = 15) {
  return {
    score: result.score,
    violations: result.violations,
    approvedUses: result.approvedUses,
    findings: result.findings.slice(0, max).map((f) => ({
      found: f.variant, use: f.approved, count: f.count, note: f.note || undefined,
      example: f.examples[0]?.context,
    })),
  };
}

export async function actionLookup(payload) {
  const terms = await listTerms();
  const hits = lookupTerm(payload.term, terms);
  if (!hits.length) return { found: false, message: `"${payload.term}" is not in the TermGuard glossary.` };
  return {
    found: true,
    results: hits.map((t) => ({
      source: t.source, approved: t.target, doNotUse: t.forbidden, status: t.status,
      domain: t.domain || undefined, note: t.note || undefined, matchedOn: t.matchedOn,
    })),
  };
}

export async function actionCheckText(payload) {
  const terms = await activeTerms();
  if (!terms.length) return { message: 'The glossary is empty. Add approved terms first.' };
  return summarize(checkText(String(payload.text || ''), terms));
}

export async function actionCheckPage(payload) {
  const pageId = contextPageId(payload);
  if (!pageId) return { message: 'Open a Confluence page or give me a page ID to check.' };
  const [page, terms] = await Promise.all([getPage(pageId), activeTerms()]);
  return { page: page.title, ...summarize(checkText(storageToText(page.storage), terms)) };
}

export async function actionFixPage(payload, context) {
  const pageId = contextPageId(payload);
  if (!pageId) return { message: 'Open a Confluence page or give me a page ID to fix.' };
  const [page, terms] = await Promise.all([getPage(pageId), activeTerms()]);
  const { storage, replacements } = fixStorage(page.storage, terms);
  if (!replacements.length) return { page: page.title, message: 'No unapproved terms found. Nothing changed.' };
  const updated = await updatePageBody(page, storage, `TermGuard (Rovo): ${replacements.length} term(s) replaced`);
  await audit(context?.accountId || payload.context?.accountId, 'page.fixed', {
    pageId: page.id, title: page.title, version: updated.version, via: 'rovo',
    changes: replacements.slice(0, 50).map((r) => `${r.from} → ${r.to}`),
  });
  return { page: page.title, newVersion: updated.version, replaced: replacements.length, changes: replacements.slice(0, 20) };
}

export async function actionProposeTerm(payload, context) {
  const accountId = context?.accountId || payload.context?.accountId;
  // Terms coming from the agent are only proposals; a person approves them in the glossary.
  const term = normalizeTerm({ source: payload.source, target: payload.approved, forbidden: payload.doNotUse, note: payload.note, status: 'proposed' });
  const saved = await saveTerm({ ...term, status: 'proposed' }, accountId);
  return { proposed: true, term: saved.target, message: 'Saved as a proposal. A glossary owner must approve it on the TermGuard glossary page before it is enforced.' };
}
