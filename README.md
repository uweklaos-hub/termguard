# TermGuard

**Approved terminology for regulated documentation – enforced where the writing happens: Confluence, Jira and Rovo.**

Built for Codegeist 2026 · Category: *Apps for Specialized Industries* · Bonus: *Best Agents (Rovo)*

## The problem

In medical devices, pharma and other regulated industries, one concept must have exactly one name.
An instructions-for-use document that says *Einführsystem* on page 2 and *Applikationssystem* on page 9
is a finding in an MDR/ISO 13485 audit, a translation cost multiplier and – worst case – a patient-safety risk.

Today, terminology lives in a spreadsheet or termbase that writers rarely open. Inconsistencies are found
late, by translators or auditors, when fixing them is expensive.

## What TermGuard does

| Where | What |
|---|---|
| **Confluence → Apps → TermGuard Glossary** | Maintain the approved glossary: source term, approved term, do-not-use variants, domain, note. Import CSV from Excel, Trados MultiTerm, memoQ. Approve proposals. Full audit log. |
| **Confluence page → ••• → Check terminology** | Compliance score, every unapproved term with context, one-click replacement saved as a new page version. Code blocks, macro parameters and links are never touched. |
| **Confluence space → TermGuard report** | Scans every page of a space: score, pages with issues, most frequent offenders (chart). |
| **Jira issue → TermGuard panel** | Checks summary and description of requirements/doc tickets. |
| **Rovo → TermGuard agent** | "What is the approved term for *delivery system*?", "Check this page", "Fix it", "Propose a new term". Agent proposals are never enforced until a person approves them. |

## How it works

* **Forge-native**, no external servers. Glossary and audit log are stored in Forge KVS (data stays in Atlassian).
* **Matching engine** (`src/core/termcheck.js`): Unicode-aware word boundaries (umlauts, ß), spacing/hyphen
  variants (`Stent Graft` = `Stent-Graft`), case preservation on replace (`APPLIKATIONSSYSTEM` → `EINFÜHRSYSTEM`).
* **Safe editing**: Confluence storage XHTML is tokenised; only text nodes outside code, macro parameters and
  resource identifiers are changed. Every change is a normal page version plus an audit entry.
* **Grammar-aware**: German inflection endings are matched and kept (*Applikationssystems* → *Einführsystems*). Replacements that need grammar changes (different article or gender, multi-word terms) are flagged for human review instead of being auto-replaced.
* **Governance**: statuses *approved / proposed / deprecated*; only approved terms are enforced.
* Rovo actions: `termguard-lookup`, `termguard-check-text`, `termguard-check-page`, `termguard-fix-page` (UPDATE, only after explicit confirmation), `termguard-propose-term` (CREATE → proposal).

## Install & try (judges)

1. Open the installation link from the Devpost submission and install TermGuard on your Confluence (and optionally Jira) site.
2. Confluence → **Apps → TermGuard Glossary → Import CSV → Load medical-device sample → Import**.
3. Create a page with this text and publish it:
   > Bedienungsanleitung: Das Applikationssystem langsam zurückziehen und den Leitdraht entfernen. Siehe Gebrauchsanweisung.
4. On the page: **••• → Check terminology (TermGuard)** → score, findings → **Replace selected terms**.
5. Space sidebar → **TermGuard report** for the whole space.
6. Rovo (if enabled on your site): open Chat → agent **TermGuard** → *"Check this page for unapproved terminology"*.
7. Glossary → **Audit log** shows every change.

## Development

```bash
npm install
npm test            # unit + integration tests (mocked Forge APIs)
forge register      # once (a new app id; this repo uses the registered TermGuard app)
forge deploy
forge install       # choose Confluence, then Jira
```

## License

MIT © Uwe Klaos
