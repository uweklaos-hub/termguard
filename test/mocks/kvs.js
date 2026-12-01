export const store = new Map();
export const WhereConditions = { beginsWith: (v) => ({ condition: 'BEGINS_WITH', value: v }) };
function query() {
  let prefix = ''; let lim = 100; let cur = 0;
  const q = {
    where: (_k, c) => { prefix = c.value; return q; },
    limit: (n) => { lim = n; return q; },
    cursor: (c) => { cur = Number(c); return q; },
    getMany: async () => {
      const keys = [...store.keys()].filter((k) => k.startsWith(prefix)).sort();
      const slice = keys.slice(cur, cur + lim);
      return { results: slice.map((k) => ({ key: k, value: structuredClone(store.get(k)) })), nextCursor: cur + lim < keys.length ? String(cur + lim) : undefined };
    },
  };
  return q;
}
export const kvs = {
  get: async (k) => structuredClone(store.get(k)),
  set: async (k, v) => { store.set(k, structuredClone(v)); },
  delete: async (k) => { store.delete(k); },
  batchSet: async (items) => { items.forEach((i) => store.set(i.key, structuredClone(i.value))); return {}; },
  query,
};
