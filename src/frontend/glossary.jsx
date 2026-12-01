import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Stack, Inline, Text, Heading, Button, DynamicTable, SectionMessage, Spinner, Lozenge,
  Tabs, TabList, Tab, TabPanel, Textfield, TextArea, Label, Modal, ModalTransition, ModalHeader,
  ModalTitle, ModalBody, ModalFooter, Select, User, Checkbox,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { errorText } from './common';

const EMPTY = { source: '', target: '', forbidden: '', domain: '', note: '', status: 'approved', autoFix: undefined };

const SAMPLE_CSV = `EN;DE;Verboten;Fachgebiet;Hinweis
delivery system;Einführsystem;Applikationssystem|Freisetzungssystem;Stents;Hersteller-Freigabe 2026
instructions for use;Gebrauchsanweisung;Bedienungsanleitung|Benutzerhandbuch;MDR;MDR Anhang I, 23.4
guidewire;Führungsdraht;Leitdraht|Guidewire;Kardiologie;
sheath;Schleuse;Hülse|Sheath;Kardiologie;
adverse event;unerwünschtes Ereignis;Nebenwirkung|Zwischenfall;Vigilanz;Nebenwirkung nur für Arzneimittel`;

const STATUS_LOZENGE = { approved: 'success', proposed: 'new', deprecated: 'default' };

function TermModal({ term, onClose, onSaved }) {
  const [t, setT] = useState({
    ...EMPTY, ...term,
    forbidden: (term?.forbidden || []).join(' | '),
    autoFix: term?.autoFix === undefined ? !/\s/.test(term?.target || '') : term.autoFix,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const field = (k) => ({ value: t[k], onChange: (e) => setT({ ...t, [k]: e.target.value }) });
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await invoke('saveTerm', { term: t });
      onSaved();
    } catch (e) { setError(errorText(e)); setBusy(false); }
  };
  return (
    <Modal onClose={onClose}>
      <ModalHeader><ModalTitle>{term?.id ? 'Edit term' : 'Add term'}</ModalTitle></ModalHeader>
      <ModalBody>
        <Stack space="space.150">
          {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
          <Label labelFor="src">Source term (e.g. English)</Label>
          <Textfield id="src" {...field('source')} />
          <Label labelFor="tgt">Approved term *</Label>
          <Textfield id="tgt" {...field('target')} />
          <Label labelFor="fb">Do not use (separate variants with |)</Label>
          <Textfield id="fb" {...field('forbidden')} />
          <Label labelFor="dom">Domain</Label>
          <Textfield id="dom" {...field('domain')} />
          <Label labelFor="note">Note / reference</Label>
          <Textfield id="note" {...field('note')} />
          <Checkbox
            isChecked={!!t.autoFix}
            onChange={(e) => setT({ ...t, autoFix: e.target.checked })}
            label="Allow one-click replacement (turn off when the replacement needs grammar changes, e.g. a different article)"
          />
          <Label labelFor="st">Status</Label>
          <Select
            inputId="st"
            value={{ label: t.status, value: t.status }}
            options={['approved', 'proposed', 'deprecated'].map((s) => ({ label: s, value: s }))}
            onChange={(o) => setT({ ...t, status: o.value })}
          />
        </Stack>
      </ModalBody>
      <ModalFooter>
        <Button appearance="subtle" onClick={onClose}>Cancel</Button>
        <Button appearance="primary" onClick={save} isDisabled={busy || !t.target.trim()}>Save</Button>
      </ModalFooter>
    </Modal>
  );
}

function GlossaryTab({ version }) {
  const [terms, setTerms] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null);
  const [filter, setFilter] = useState('');

  const load = async () => {
    try { setTerms((await invoke('getGlossary')).terms); } catch (e) { setError(errorText(e)); }
  };
  useEffect(() => { load(); }, [version]);

  if (error) return <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>;
  if (!terms) return <Spinner label="Loading glossary" />;

  const q = filter.trim().toLowerCase();
  const shown = q
    ? terms.filter((t) => [t.source, t.target, t.domain, ...t.forbidden].join(' ').toLowerCase().includes(q))
    : terms;
  const proposed = terms.filter((t) => t.status === 'proposed').length;

  const rows = shown.map((t) => ({
    key: t.id,
    cells: [
      { key: 'source', content: <Stack space="space.0"><Text>{t.source}</Text>{t.domain ? <Text size="small" color="color.text.subtlest">{t.domain}</Text> : null}</Stack> },
      { key: 'target', content: <Lozenge appearance="success">{t.target}</Lozenge> },
      { key: 'forbidden', content: <Inline space="space.050" shouldWrap>{t.forbidden.map((f) => <Lozenge key={f} appearance="removed">{f}</Lozenge>)}</Inline> },
      { key: 'status', content: (
        <Stack space="space.050">
          <Lozenge appearance={STATUS_LOZENGE[t.status]}>{t.status}</Lozenge>
          {(t.autoFix === undefined ? /\s/.test(t.target) : t.autoFix === false) ? <Lozenge appearance="moved">review only</Lozenge> : null}
        </Stack>
      ) },
      {
        key: 'actions',
        content: (
          <Inline space="space.050">
            {t.status === 'proposed' && (
              <Button spacing="compact" appearance="primary" onClick={async () => { await invoke('approveTerm', { id: t.id }); load(); }}>Approve</Button>
            )}
            <Button spacing="compact" onClick={() => setEditing(t)}>Edit</Button>
            <Button spacing="compact" appearance="subtle" onClick={async () => { await invoke('deleteTerm', { id: t.id }); load(); }}>Delete</Button>
          </Inline>
        ),
      },
    ],
  }));

  return (
    <Stack space="space.200">
      {proposed > 0 && (
        <SectionMessage appearance="discovery" title={`${proposed} term proposal${proposed === 1 ? '' : 's'} waiting for approval`}>
          <Text>Proposals come from the TermGuard Rovo agent or colleagues. They are not enforced until approved.</Text>
        </SectionMessage>
      )}
      <Inline space="space.100" alignBlock="center" spread="space-between">
        <Textfield placeholder="Filter terms…" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <Button appearance="primary" onClick={() => setEditing({})}>Add term</Button>
      </Inline>
      <DynamicTable
        head={{ cells: [
          { key: 'source', content: 'Source / domain', isSortable: true },
          { key: 'target', content: 'Approved term', isSortable: true },
          { key: 'forbidden', content: 'Do not use' },
          { key: 'status', content: 'Status' },
          { key: 'actions', content: '' },
        ] }}
        rows={rows}
        rowsPerPage={25}
        emptyView="No terms yet. Add a term or import a CSV glossary."
      />
      <ModalTransition>
        {editing && <TermModal term={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
      </ModalTransition>
    </Stack>
  );
}

function ImportTab({ onImported }) {
  const [csv, setCsv] = useState('');
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const doPreview = async (text) => {
    setResult(null);
    setError(null);
    try { setPreview(await invoke('previewImport', { csv: text })); } catch (e) { setError(errorText(e)); }
  };
  const doImport = async () => {
    try { setResult(await invoke('importCsv', { csv })); setPreview(null); onImported(); } catch (e) { setError(errorText(e)); }
  };

  return (
    <Stack space="space.200">
      <Text>
        Paste a glossary exported from Excel, Trados MultiTerm, memoQ or any termbase as CSV.
        Columns: source; approved term; do-not-use variants (separated by |); domain; note.
        A header row is detected automatically (EN/DE, Source/Target, Verboten …). Existing terms with the same approved term are updated.
      </Text>
      <TextArea value={csv} onChange={(e) => setCsv(e.target.value)} placeholder="EN;DE;Verboten;Fachgebiet;Hinweis" minimumRows={8} />
      <Inline space="space.100">
        <Button onClick={() => doPreview(csv)} isDisabled={!csv.trim()}>Preview</Button>
        <Button appearance="primary" onClick={doImport} isDisabled={!preview || !preview.terms.length}>
          {preview ? `Import ${preview.terms.length} term${preview.terms.length === 1 ? '' : 's'}` : 'Import'}
        </Button>
        <Button appearance="subtle" onClick={() => { setCsv(SAMPLE_CSV); doPreview(SAMPLE_CSV); }}>Load medical-device sample</Button>
      </Inline>
      {error && <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>}
      {result && (
        <SectionMessage appearance="success" title={`${result.imported} terms imported`}>
          <Text>{result.errors.length ? `${result.errors.length} line(s) skipped.` : 'All lines imported.'}</Text>
        </SectionMessage>
      )}
      {preview && (
        <Stack space="space.100">
          {preview.errors.length > 0 && (
            <SectionMessage appearance="warning" title={`${preview.errors.length} line(s) will be skipped`}>
              <Text>{preview.errors.map((e) => `Line ${e.line}: ${e.message}`).join(' · ')}</Text>
            </SectionMessage>
          )}
          <DynamicTable
            head={{ cells: [{ key: 's', content: 'Source' }, { key: 't', content: 'Approved' }, { key: 'f', content: 'Do not use' }, { key: 'd', content: 'Domain' }] }}
            rows={preview.terms.slice(0, 50).map((t) => ({
              key: t.id,
              cells: [{ key: 's', content: t.source }, { key: 't', content: t.target }, { key: 'f', content: t.forbidden.join(', ') }, { key: 'd', content: t.domain }],
            }))}
          />
        </Stack>
      )}
    </Stack>
  );
}

const ACTION_LABEL = {
  'term.created': 'Term created', 'term.updated': 'Term updated', 'term.deleted': 'Term deleted',
  'glossary.imported': 'Glossary imported', 'page.fixed': 'Page corrected',
};

function AuditTab({ version }) {
  const [entries, setEntries] = useState(null);
  useEffect(() => { invoke('getAudit').then((r) => setEntries(r.entries)); }, [version]);
  if (!entries) return <Spinner label="Loading audit log" />;
  return (
    <Stack space="space.200">
      <Text>Every glossary change and every automatic page correction is logged, so terminology decisions stay traceable for audits (e.g. ISO 13485, MDR technical documentation).</Text>
      <DynamicTable
        head={{ cells: [{ key: 'ts', content: 'When' }, { key: 'who', content: 'Who' }, { key: 'what', content: 'What' }, { key: 'details', content: 'Details' }] }}
        rows={entries.map((e, i) => ({
          key: `${e.ts}-${i}`,
          cells: [
            { key: 'ts', content: e.ts.replace('T', ' ').slice(0, 16) },
            { key: 'who', content: e.accountId ? <User accountId={e.accountId} /> : 'App' },
            { key: 'what', content: <Lozenge>{ACTION_LABEL[e.action] || e.action}</Lozenge> },
            { key: 'details', content: e.details?.changes ? `${e.details.title} (v${e.details.version}): ${e.details.changes.join(', ')}` : (e.details?.target || (e.details?.count != null ? `${e.details.count} terms` : '')) },
          ],
        }))}
        rowsPerPage={20}
        emptyView="No activity yet."
      />
    </Stack>
  );
}

function App() {
  const [version, setVersion] = useState(0);
  return (
    <Stack space="space.200">
      <Heading size="large">TermGuard Glossary</Heading>
      <Text>One approved terminology for every page and issue. Pages are checked against approved terms only; proposals and deprecated terms are ignored.</Text>
      <Tabs id="termguard-tabs">
        <TabList>
          <Tab>Glossary</Tab>
          <Tab>Import CSV</Tab>
          <Tab>Audit log</Tab>
        </TabList>
        <TabPanel><GlossaryTab version={version} /></TabPanel>
        <TabPanel><ImportTab onImported={() => setVersion((v) => v + 1)} /></TabPanel>
        <TabPanel><AuditTab version={version} /></TabPanel>
      </Tabs>
    </Stack>
  );
}

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
