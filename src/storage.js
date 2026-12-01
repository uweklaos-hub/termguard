import { kvs, WhereConditions } from '@forge/kvs';
import { normalizeTerm } from './core/termcheck.js';

const TERM = 'term:';
const AUDIT = 'audit:';

async function listByPrefix(prefix, max = 2000) {
  const out = [];
  let cursor;
  do {
    let q = kvs.query().where('key', WhereConditions.beginsWith(prefix)).limit(100);
    if (cursor) q = q.cursor(cursor);
    const res = await q.getMany();
    out.push(...res.results.map((r) => r.value));
    cursor = res.nextCursor;
  } while (cursor && out.length < max);
  return out;
}

export async function listTerms() {
  const terms = await listByPrefix(TERM);
  return terms.sort((a, b) => a.target.localeCompare(b.target, 'de'));
}

export async function activeTerms() {
  return (await listTerms()).filter((t) => t.status === 'approved');
}

export async function saveTerm(raw, accountId) {
  const term = normalizeTerm({ ...raw, updatedAt: new Date().toISOString(), updatedBy: accountId || '' });
  const existing = await kvs.get(TERM + term.id);
  await kvs.set(TERM + term.id, term);
  await audit(accountId, existing ? 'term.updated' : 'term.created', { id: term.id, target: term.target });
  return term;
}

export async function deleteTerm(id, accountId) {
  const existing = await kvs.get(TERM + id);
  await kvs.delete(TERM + id);
  if (existing) await audit(accountId, 'term.deleted', { id, target: existing.target });
}

export async function importTerms(terms, accountId) {
  for (let i = 0; i < terms.length; i += 20) {
    const batch = terms.slice(i, i + 20).map((t) => ({
      key: TERM + t.id,
      value: { ...t, updatedAt: new Date().toISOString(), updatedBy: accountId || '' },
    }));
    await kvs.batchSet(batch);
  }
  await audit(accountId, 'glossary.imported', { count: terms.length });
  return terms.length;
}

export async function audit(accountId, action, details = {}) {
  const ts = new Date().toISOString();
  // reverse-sortable key so the newest entries come first
  const rev = String(9999999999999 - Date.now()).padStart(13, '0');
  await kvs.set(`${AUDIT}${rev}:${Math.random().toString(36).slice(2, 8)}`, { ts, accountId: accountId || '', action, details });
}

export async function listAudit(limit = 50) {
  const res = await kvs.query().where('key', WhereConditions.beginsWith(AUDIT)).limit(limit).getMany();
  return res.results.map((r) => r.value);
}
