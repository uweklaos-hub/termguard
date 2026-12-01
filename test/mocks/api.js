export const pages = new Map();
export const calls = [];
export const route = (strings, ...vals) => strings.reduce((a, s, i) => a + s + (i < vals.length ? encodeURIComponent(vals[i]) : ''), '');
const res = (status, body) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
const handler = async (url, opts = {}) => {
  calls.push([opts.method || 'GET', url]);
  let m;
  if ((m = url.match(/^\/wiki\/api\/v2\/pages\/(\d+)/))) {
    const p = pages.get(m[1]);
    if (!p) return res(404, { message: 'nf' });
    if (opts.method === 'PUT') {
      const b = JSON.parse(opts.body);
      if (b.version.number !== p.version + 1) return res(409, { message: 'version conflict' });
      p.version = b.version.number; p.storage = b.body.value;
      return res(200, { id: p.id, version: { number: p.version } });
    }
    return res(200, { id: p.id, title: p.title, status: 'current', version: { number: p.version }, body: { storage: { value: p.storage } } });
  }
  if (url.startsWith('/wiki/api/v2/spaces?keys=')) return res(200, { results: [{ id: '99' }] });
  if (url.startsWith('/wiki/api/v2/spaces/99/pages')) return res(200, { results: [...pages.values()].map((p) => ({ id: p.id, title: p.title, body: { storage: { value: p.storage } } })), _links: {} });
  if ((m = url.match(/^\/rest\/api\/3\/issue\/([A-Z]+-\d+)/))) return res(200, { key: m[1], fields: { summary: 'Update Bedienungsanleitung', description: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'The Leitdraht section is outdated.' }] }] } } });
  return res(404, { url });
};
export default { asUser: () => ({ requestConfluence: handler, requestJira: handler }), asApp: () => ({ requestConfluence: handler, requestJira: handler }) };
