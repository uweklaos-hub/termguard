import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as app from '../dist-test/index.js';
import { pages, calls } from './mocks/api.js';
import { store } from './mocks/kvs.js';

const csv = `EN;DE;Verboten;Fachgebiet;Hinweis
delivery system;Einführsystem;Applikationssystem|Freisetzungssystem;Stents;Hersteller-Freigabe
instructions for use;Gebrauchsanweisung;Bedienungsanleitung|Benutzerhandbuch;MDR;MDR Anhang I
guidewire;Führungsdraht;Leitdraht;Kardiologie;`;

const ctx = (ext = {}) => ({ accountId: 'acc-1', extension: ext });
const call = (name, payload, context) => app.handler(name, { payload, context });

pages.set('101', { id: '101', title: 'IFU Stent X', version: 3, storage: '<h1>Bedienungsanleitung</h1><p>Das Applikationssystem langsam zur&uuml;ckziehen. Den <strong>Leitdraht</strong> entfernen.</p><ac:structured-macro ac:name="code"><ac:plain-text-body><![CDATA[Applikationssystem]]></ac:plain-text-body></ac:structured-macro>' });
pages.set('102', { id: '102', title: 'Clean page', version: 1, storage: '<p>Die Gebrauchsanweisung beachten.</p>' });

test('import, check, fix, report, jira, rovo', async () => {
  const prev = await call('previewImport', { csv });
  assert.equal(prev.terms.length, 3);
  const imp = await call('importCsv', { csv }, ctx());
  assert.equal(imp.imported, 3);
  assert.equal((await call('getGlossary', {}, ctx())).terms.length, 3);

  const chk = await call('checkPage', {}, ctx({ content: { id: '101' } }));
  assert.equal(chk.violations, 3);
  assert.equal(chk.page.title, 'IFU Stent X');

  const fix = await call('fixPage', { termIds: ['einfuhrsystem', 'gebrauchsanweisung'] }, ctx({ content: { id: '101' } }));
  assert.equal(fix.replacements.length, 2);
  assert.equal(fix.version, 4);
  assert.match(pages.get('101').storage, /<h1>Gebrauchsanweisung<\/h1>/);
  assert.match(pages.get('101').storage, /CDATA\[Applikationssystem\]/);
  assert.match(pages.get('101').storage, /<strong>Leitdraht<\/strong>/);

  const rep = await call('spaceReport', {}, ctx({ space: { key: 'IFU' } }));
  assert.equal(rep.pagesChecked, 2);
  assert.equal(rep.violations, 1);
  assert.equal(rep.rows[0].title, 'IFU Stent X');

  const jira = await call('checkIssue', {}, ctx({ issue: { key: 'DOC-7' } }));
  assert.equal(jira.violations, 2);

  const audit = (await call('getAudit', {}, ctx())).entries;
  assert.equal(audit[0].action, 'page.fixed');
  assert.equal(audit[1].action, 'glossary.imported');

  const look = await app.actionLookup({ term: 'Bedienungsanleitung' });
  assert.equal(look.results[0].approved, 'Gebrauchsanweisung');
  assert.equal((await app.actionLookup({ term: 'xyzzy' })).found, false);

  const txt = await app.actionCheckText({ text: 'Den Leitdraht und das Freisetzungssystem.' });
  assert.equal(txt.violations, 2);

  const pg = await app.actionCheckPage({ context: { confluence: { contentId: '101' } } });
  assert.equal(pg.violations, 1);
  const fx = await app.actionFixPage({ context: { confluence: { contentId: '101' } } }, { accountId: 'acc-2' });
  assert.equal(fx.replaced, 1);
  assert.equal(fx.newVersion, 5);

  const prop = await app.actionProposeTerm({ approved: 'Schleuse', source: 'sheath', doNotUse: 'Hülse' }, { accountId: 'acc-2' });
  assert.equal(prop.proposed, true);
  const terms = (await call('getGlossary', {}, ctx())).terms;
  assert.equal(terms.find((t) => t.id === 'schleuse').status, 'proposed');
  // proposals are not enforced
  assert.equal((await app.actionCheckText({ text: 'Die Hülse' })).violations, 0);
  await call('approveTerm', { id: 'schleuse' }, ctx());
  assert.equal((await app.actionCheckText({ text: 'Die Hülse' })).violations, 1);

  await call('deleteTerm', { id: 'schleuse' }, ctx());
  assert.equal((await call('getGlossary', {}, ctx())).terms.length, 3);
  assert.ok(calls.some(([m]) => m === 'PUT'));
});
