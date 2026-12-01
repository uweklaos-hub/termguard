import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Stack, Inline, Text, Heading, Button, Checkbox, DynamicTable, SectionMessage, Spinner, Lozenge,
} from '@forge/react';
import { invoke, view } from '@forge/bridge';
import { ScoreBlock, errorText } from './common';

function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState({});
  const [fixing, setFixing] = useState(false);
  const [fixed, setFixed] = useState(null);

  const load = async () => {
    setData(null);
    setError(null);
    try {
      const r = await invoke('checkPage');
      setData(r);
      const sel = {};
      r.findings.forEach((f) => { if (f.autoFix) sel[f.termId] = true; });
      setSelected(sel);
    } catch (e) { setError(errorText(e)); }
  };

  useEffect(() => { load(); }, []);

  const fix = async () => {
    setFixing(true);
    setError(null);
    try {
      const termIds = Object.keys(selected).filter((k) => selected[k]);
      const r = await invoke('fixPage', { termIds });
      setFixed(r);
      await load();
    } catch (e) { setError(errorText(e)); }
    setFixing(false);
  };

  if (error) {
    return (
      <SectionMessage appearance="error" title="TermGuard could not check this page">
        <Text>{error}</Text>
      </SectionMessage>
    );
  }
  if (!data) return <Spinner label="Checking terminology" />;

  const selectedCount = Object.values(selected).filter(Boolean).length;
  const rows = data.findings.map((f) => ({
    key: `${f.termId}-${f.variant}`,
    cells: [
      { key: 'sel', content: f.autoFix
        ? <Checkbox isChecked={!!selected[f.termId]} onChange={(e) => setSelected({ ...selected, [f.termId]: e.target.checked })} label="" />
        : <Lozenge appearance="moved">Review</Lozenge> },
      { key: 'found', content: <Lozenge appearance="removed">{f.variant}</Lozenge> },
      { key: 'use', content: <Stack space="space.050"><Lozenge appearance="success">{f.approved}</Lozenge>{f.note ? <Text size="small">{f.note}</Text> : null}</Stack> },
      { key: 'count', content: String(f.count) },
      { key: 'ctx', content: <Text>{f.examples[0]?.context || ''}</Text> },
    ],
  }));

  return (
    <Stack space="space.200">
      <Heading size="medium">Terminology check: {data.page.title}</Heading>
      {data.termCount === 0 && (
        <SectionMessage appearance="warning" title="Your glossary is empty">
          <Text>Open Apps → TermGuard Glossary and add or import approved terms first.</Text>
        </SectionMessage>
      )}
      <ScoreBlock {...data} />
      {fixed && fixed.replacements.length > 0 && (
        <SectionMessage appearance="success" title={`${fixed.replacements.length} replacement(s) saved as page version ${fixed.version}`}>
          <Text>The change is recorded in the page history and in the TermGuard audit log.</Text>
        </SectionMessage>
      )}
      {data.findings.length > 0 ? (
        <>
          <DynamicTable
            head={{ cells: [
              { key: 'sel', content: '' },
              { key: 'found', content: 'Found' },
              { key: 'use', content: 'Use instead' },
              { key: 'count', content: '#' },
              { key: 'ctx', content: 'Context' },
            ] }}
            rows={rows}
          />
          <Inline space="space.100">
            <Button appearance="primary" onClick={fix} isDisabled={fixing || !selectedCount}>
              {fixing ? 'Replacing…' : `Replace ${selectedCount} selected term${selectedCount === 1 ? '' : 's'}`}
            </Button>
            <Button onClick={load}>Re-check</Button>
            <Button appearance="subtle" onClick={() => view.close()}>Close</Button>
          </Inline>
          <Text>Only body text is changed. Code blocks, macro parameters and links stay untouched. Terms marked "Review" need grammar changes (article, gender) and are left for a person to fix.</Text>
        </>
      ) : (
        <Inline space="space.100">
          <Button onClick={load}>Re-check</Button>
          <Button appearance="subtle" onClick={() => view.close()}>Close</Button>
        </Inline>
      )}
    </Stack>
  );
}

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
