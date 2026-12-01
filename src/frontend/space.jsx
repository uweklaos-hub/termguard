import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Stack, Inline, Text, Heading, Button, DynamicTable, SectionMessage, Spinner, Lozenge, BarChart, Link,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { ScoreBlock, scoreAppearance, errorText } from './common';

function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const load = async () => {
    setData(null);
    setError(null);
    try { setData(await invoke('spaceReport')); } catch (e) { setError(errorText(e)); }
  };
  useEffect(() => { load(); }, []);

  if (error) return <SectionMessage appearance="error" title="Report failed"><Text>{error}</Text></SectionMessage>;
  if (!data) return <Spinner label="Checking all pages in this space" />;

  return (
    <Stack space="space.300">
      <Heading size="large">Terminology report · space {data.spaceKey}</Heading>
      <Text>{data.pagesChecked} pages checked · {data.pagesWithIssues} with unapproved terms</Text>
      <ScoreBlock score={data.score} violations={data.violations} approvedUses={data.rows.reduce((s, r) => s + r.approvedUses, 0)} termCount={data.termCount} />
      {data.topVariants.length > 0 && (
        <BarChart
          title="Most frequent unapproved terms"
          data={data.topVariants}
          xAccessor="label"
          yAccessor="count"
          height={280}
        />
      )}
      <DynamicTable
        head={{ cells: [
          { key: 'title', content: 'Page', isSortable: true },
          { key: 'violations', content: 'Unapproved', isSortable: true },
          { key: 'score', content: 'Score', isSortable: true },
          { key: 'top', content: 'Main offenders' },
        ] }}
        rows={data.rows.map((r) => ({
          key: r.id,
          cells: [
            { key: 'title', content: <Link href={`/wiki/pages/viewpage.action?pageId=${r.id}`}>{r.title}</Link> },
            { key: 'violations', content: String(r.violations) },
            { key: 'score', content: <Lozenge appearance={scoreAppearance(r.score)}>{r.score}%</Lozenge> },
            { key: 'top', content: r.top.join(', ') },
          ],
        }))}
        rowsPerPage={20}
        emptyView="This space has no pages yet."
      />
      <Inline space="space.100">
        <Button onClick={load}>Refresh</Button>
      </Inline>
      <Text>Tip: open a page and choose ••• → "Check terminology (TermGuard)" to fix it in one click.</Text>
    </Stack>
  );
}

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
