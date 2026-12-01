import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Stack, Inline, Text, Button, SectionMessage, Spinner, Lozenge, List, ListItem,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { scoreAppearance, errorText } from './common';

function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const load = async () => {
    setData(null);
    setError(null);
    try { setData(await invoke('checkIssue')); } catch (e) { setError(errorText(e)); }
  };
  useEffect(() => { load(); }, []);

  if (error) return <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>;
  if (!data) return <Spinner label="Checking terminology" />;

  if (data.termCount === 0) {
    return (
      <SectionMessage appearance="warning" title="TermGuard glossary is empty in Jira">
        <Text>Open Apps → TermGuard Glossary in Jira and import your glossary (CSV) to check issues.</Text>
      </SectionMessage>
    );
  }

  return (
    <Stack space="space.150">
      <Inline space="space.100" alignBlock="center">
        <Lozenge appearance={scoreAppearance(data.score)} isBold>{data.score}% terminology</Lozenge>
        <Text>{data.violations ? `${data.violations} unapproved term(s) in summary/description` : 'All terms approved'}</Text>
      </Inline>
      {data.findings.length > 0 && (
        <List type="unordered">
          {data.findings.map((f) => (
            <ListItem key={f.variant}>
              <Lozenge appearance="removed">{f.variant}</Lozenge> → <Lozenge appearance="success">{f.approved}</Lozenge> ({f.count}×){f.note ? ` – ${f.note}` : ''}
            </ListItem>
          ))}
        </List>
      )}
      <Button spacing="compact" onClick={load}>Re-check</Button>
    </Stack>
  );
}

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
