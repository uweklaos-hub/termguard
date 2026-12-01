import React from 'react';
import { Lozenge, Text, Stack, Inline, Heading, Badge, ProgressBar } from '@forge/react';

export function scoreAppearance(score) {
  if (score >= 95) return 'success';
  if (score >= 75) return 'moved';
  return 'removed';
}

export function ScoreBlock({ score, violations, approvedUses, termCount }) {
  return (
    <Stack space="space.100">
      <Inline space="space.200" alignBlock="center">
        <Heading size="large">{score}%</Heading>
        <Lozenge appearance={scoreAppearance(score)} isBold>
          {violations ? `${violations} unapproved term${violations === 1 ? '' : 's'}` : 'Terminology compliant'}
        </Lozenge>
      </Inline>
      <ProgressBar value={score / 100} appearance={score >= 95 ? 'success' : 'default'} />
      <Inline space="space.200">
        <Text>Approved uses: <Badge appearance="added">{approvedUses}</Badge></Text>
        <Text>Violations: <Badge appearance={violations ? 'removed' : 'default'}>{violations}</Badge></Text>
        <Text>Glossary terms: <Badge>{termCount}</Badge></Text>
      </Inline>
    </Stack>
  );
}

export function errorText(e) {
  return e?.message || String(e);
}
