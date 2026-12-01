import api, { route } from '@forge/api';

async function json(res, what) {
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`${what} failed (${res.status}): ${body.slice(0, 300)}`);
  }
  return res.json();
}

export async function getPage(pageId) {
  const res = await api.asUser().requestConfluence(route`/wiki/api/v2/pages/${pageId}?body-format=storage`);
  const p = await json(res, 'Reading page');
  return { id: p.id, title: p.title, status: p.status, version: p.version?.number, storage: p.body?.storage?.value || '' };
}

export async function updatePageBody(page, storage, message) {
  const res = await api.asUser().requestConfluence(route`/wiki/api/v2/pages/${page.id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      id: page.id,
      status: 'current',
      title: page.title,
      body: { representation: 'storage', value: storage },
      version: { number: page.version + 1, message },
    }),
  });
  const p = await json(res, 'Updating page');
  return { id: p.id, version: p.version?.number };
}

export async function spaceIdForKey(spaceKey) {
  const res = await api.asUser().requestConfluence(route`/wiki/api/v2/spaces?keys=${spaceKey}`);
  const j = await json(res, 'Reading space');
  return j.results?.[0]?.id;
}

export async function listSpacePages(spaceId, max = 150) {
  const pages = [];
  let cursor;
  do {
    const r = cursor
      ? route`/wiki/api/v2/spaces/${spaceId}/pages?limit=50&body-format=storage&status=current&cursor=${cursor}`
      : route`/wiki/api/v2/spaces/${spaceId}/pages?limit=50&body-format=storage&status=current`;
    const j = await json(await api.asUser().requestConfluence(r), 'Listing pages');
    for (const p of j.results || []) {
      pages.push({ id: p.id, title: p.title, storage: p.body?.storage?.value || '' });
    }
    const next = j._links?.next;
    cursor = next ? new URLSearchParams(next.split('?')[1]).get('cursor') : null;
  } while (cursor && pages.length < max);
  return pages;
}

export async function getIssueText(issueKey) {
  const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}?fields=summary,description`);
  const j = await json(res, 'Reading issue');
  return { key: j.key, summary: j.fields?.summary || '', description: j.fields?.description || null };
}
