import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeTerm, parseGlossaryCsv, checkText, storageToText, fixStorage,
  adfToText, lookupTerm, matchCase, tokenizeStorage,
} from '../src/core/termcheck.js';

const terms = [
  normalizeTerm({ source: 'delivery system', target: 'Einführsystem', forbidden: 'Applikationssystem|Freisetzungssystem|Einführungssystem', domain: 'Stents' }),
  normalizeTerm({ source: 'instructions for use', target: 'Gebrauchsanweisung', forbidden: 'Bedienungsanleitung|Benutzerhandbuch' }),
  normalizeTerm({ source: 'stent graft', target: 'Stentgraft', forbidden: 'Stent Graft' }),
  normalizeTerm({ source: 'old', target: 'Alt', forbidden: 'Veraltet', status: 'deprecated' }),
];

test('normalizeTerm requires target, dedupes variants incl. spelling of target', () => {
  assert.throws(() => normalizeTerm({ source: 'x' }));
  const t = normalizeTerm({ target: 'Stent-Graft', forbidden: 'Stent Graft|stent graft|Stentprothese|Stentprothese' });
  assert.deepEqual(t.forbidden, ['Stentprothese']);
  assert.equal(t.id, 'stent-graft');
});

test('CSV import with header aliases, ; delimiter, quotes, errors', () => {
  const csv = '﻿EN;DE;Verboten;Hinweis\n"delivery system";Einführsystem;"Applikationssystem|Freisetzungssystem";MDR\n;;x;\nsheath;Schleuse;Hülse;';
  const { terms: t, errors } = parseGlossaryCsv(csv);
  assert.equal(t.length, 2);
  assert.equal(t[0].target, 'Einführsystem');
  assert.deepEqual(t[0].forbidden, ['Applikationssystem', 'Freisetzungssystem']);
  assert.equal(t[0].note, 'MDR');
  assert.equal(errors.length, 1);
  assert.equal(errors[0].line, 3);
});

test('CSV without header, comma delimiter', () => {
  const { terms: t } = parseGlossaryCsv('guidewire,Führungsdraht,Leitdraht\ncatheter,Katheter,Catheter');
  assert.equal(t.length, 2);
  assert.deepEqual(t[1].forbidden, ['Catheter']);
});

test('checkText finds variants with word boundaries and umlauts, counts approved uses', () => {
  const text = 'Das Applikationssystem vorsichtig zurückziehen. Siehe Bedienungsanleitung. '
    + 'Das Einführsystem ist steril. Applikationssystemteil zählt nicht. Der Stent-Graft und der Stentgraft.';
  const r = checkText(text, terms);
  const byVariant = Object.fromEntries(r.findings.map((f) => [f.variant, f.count]));
  assert.equal(byVariant.Applikationssystem, 1);
  assert.equal(byVariant.Bedienungsanleitung, 1);
  assert.equal(byVariant['Stent Graft'], 1);
  assert.equal(r.violations, 3);
  assert.equal(r.approvedUses, 2);
  assert.equal(r.score, 40);
  assert.match(r.findings[0].examples[0].context, /Applikationssystem|Bedienungsanleitung|Stent-Graft/);
});

test('deprecated terms are ignored, empty text scores 100', () => {
  assert.equal(checkText('Veraltet', terms).violations, 0);
  assert.equal(checkText('', terms).score, 100);
});

test('matchCase', () => {
  assert.equal(matchCase('APPLIKATIONSSYSTEM', 'Einführsystem'), 'EINFÜHRSYSTEM');
  assert.equal(matchCase('Sheath', 'schleuse'), 'Schleuse');
  assert.equal(matchCase('sheath', 'Schleuse'), 'Schleuse');
});

test('storageToText skips code macros and decodes entities', () => {
  const s = '<h1>Gebrauchsanweisung</h1><p>Das Applikationssystem &amp; die F&uuml;hrung</p>'
    + '<ac:structured-macro ac:name="code"><ac:parameter ac:name="title">Bedienungsanleitung</ac:parameter>'
    + '<ac:plain-text-body><![CDATA[Applikationssystem]]></ac:plain-text-body></ac:structured-macro>';
  const t = storageToText(s);
  assert.match(t, /Das Applikationssystem & die Führung/);
  assert.doesNotMatch(t, /Bedienungsanleitung/);
  assert.equal(checkText(t, terms).violations, 1);
});

test('fixStorage replaces only editable text, keeps markup, links and code', () => {
  const s = '<p>Das <strong>APPLIKATIONSSYSTEM</strong> &amp; die Bedienungsanleitung.</p>'
    + '<p><a href="https://x/Bedienungsanleitung">Link</a></p>'
    + '<ac:structured-macro ac:name="code"><ac:plain-text-body><![CDATA[Applikationssystem]]></ac:plain-text-body></ac:structured-macro>';
  const { storage, replacements } = fixStorage(s, terms);
  assert.equal(replacements.length, 2);
  assert.match(storage, /<strong>EINFÜHRSYSTEM<\/strong> &amp; die Gebrauchsanweisung\./);
  assert.match(storage, /href="https:\/\/x\/Bedienungsanleitung"/);
  assert.match(storage, /CDATA\[Applikationssystem\]/);
});

test('fixStorage honours termIds filter', () => {
  const { replacements } = fixStorage('<p>Applikationssystem Bedienungsanleitung</p>', terms, { termIds: ['gebrauchsanweisung'] });
  assert.deepEqual(replacements.map((r) => r.to), ['Gebrauchsanweisung']);
});

test('tokenizer handles self-closing tags and nesting', () => {
  const toks = tokenizeStorage('<p>a<br/>b<ac:parameter>c</ac:parameter>d</p>');
  assert.deepEqual(toks.filter((t) => t.type === 'text').map((t) => [t.raw, t.editable]), [['a', true], ['b', true], ['c', false], ['d', true]]);
});

test('adfToText', () => {
  const adf = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Siehe ' }, { type: 'text', text: 'Bedienungsanleitung' }] }, { type: 'codeBlock', content: [{ type: 'text', text: 'Applikationssystem' }] }] };
  const t = adfToText(adf);
  assert.equal(checkText(t, terms).violations, 1);
});

test('lookupTerm by source, approved, forbidden, fuzzy', () => {
  assert.equal(lookupTerm('delivery system', terms)[0].target, 'Einführsystem');
  assert.equal(lookupTerm('Bedienungsanleitung', terms)[0].matchedOn, 'forbidden variant');
  assert.equal(lookupTerm('instructions for usee', terms)[0].target, 'Gebrauchsanweisung');
  assert.deepEqual(lookupTerm('zzzz', terms), []);
});

test('German inflection endings are matched and preserved on replace', () => {
  const r = checkText('Die Verpackung des Applikationssystems und des Leitdrahtes prüfen. Mehrere Hülsen.', [
    ...terms, normalizeTerm({ target: 'Schleuse', forbidden: 'Hülse' }), normalizeTerm({ target: 'Führungsdraht', forbidden: 'Leitdraht' }),
  ]);
  assert.equal(r.violations, 3);
  const { storage } = fixStorage('<p>des Applikationssystems und des LEITDRAHTES, zwei Hülsen</p>', [
    ...terms, normalizeTerm({ target: 'Schleuse', forbidden: 'Hülse' }), normalizeTerm({ target: 'Führungsdraht', forbidden: 'Leitdraht' }),
  ]);
  assert.equal(storage, '<p>des Einführsystems und des FÜHRUNGSDRAHTES, zwei Schleusen</p>');
  assert.equal(checkText('des Einführsystems', terms).approvedUses, 1);
  // a longer compound is still not a match
  assert.equal(checkText('Applikationssystemteil', terms).violations, 0);
});

test('multi-word targets are flagged, not auto-replaced; casing only at sentence start', () => {
  const t = [
    normalizeTerm({ target: 'unerwünschtes Ereignis', forbidden: 'Nebenwirkung' }),
    normalizeTerm({ target: 'Einführsystem', forbidden: 'Applikationssystem' }),
    { id: 'legacy', target: 'gute Sache', forbidden: ['Schlechtes'], status: 'approved' },
  ];
  assert.equal(t[0].autoFix, false);
  const r = checkText('Jede Nebenwirkung melden. Schlechtes', t);
  assert.equal(r.findings.find((f) => f.variant === 'Nebenwirkung').autoFix, false);
  assert.equal(r.findings.find((f) => f.variant === 'Schlechtes').autoFix, false);
  const { storage, replacements } = fixStorage('<p>Jede Nebenwirkung des Applikationssystems melden.</p>', t);
  assert.equal(replacements.length, 1);
  assert.equal(storage, '<p>Jede Nebenwirkung des Einführsystems melden.</p>');
  const lower = [normalizeTerm({ target: 'unerwünschtes Ereignis', forbidden: 'Nebenwirkung', autoFix: true })];
  assert.equal(fixStorage('<p>Jede Nebenwirkung. Nebenwirkung</p>', lower).storage, '<p>Jede unerwünschtes Ereignis. Unerwünschtes Ereignis</p>');
});
