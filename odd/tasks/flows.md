# rulebookguard — flows (end-to-end flows catalog)

Objective: a feature is done when its flow is closed. rulebookguard reads flows from `docs/flows`, links them to tests with `@flow` … `@endflow` and `@step`, gives each step and flow a state (optionally from a Playwright JSON report), lints them, and shows them in the CLI, MCP and site. Branch: `claude/project-thread-vhc2l6`. Target version 0.20.0. Plan: https://claude.ai/artifact/LoPbdP3Q4jcMMQAgSAKfZw. Pilot: Kuadra (`docs/flows/*.md`, `apps/web-e2e/check-flows.mjs`). Test runner: `pnpm exec vp test`.

## Specs

- **S1 — Format.** A Markdown file per flow with frontmatter `id` `F-<PREFIX>-NNN`, `title`, `epic`, `actors`, `e2e`, `preconditions`, `steps` (`id`, `actor`, `screen`, `does`, `sees`, `rules`, `stories`, `next`). Pilot changes: preconditions, no step table in the Markdown, `sees` with `{placeholders}`, prefix declared in config (`flowPrefixes`). R-FLW-001.
- **S2 — Markers.** `@flow` … `@endflow` regions and `@step Sn` in tests. R-LIN-025, R-LIN-026.
- **S3 — CLI.** `flows`, `flow show <id>`, `flow status <id> [--report playwright.json]`; `impact` lists the flows of a rule. R-FLW-002, R-FLW-003, R-FLW-004.
- **S4 — Lint.** unknown-rule-in-flow, deprecated-rule-in-flow, untested-step, bad-next, schema; flow-changed with `--base`. Added while building: duplicate-step-id, unknown-actor, untested-flow, bad-e2e, flow marker pairing codes. R-LIN-024..027.
- **S5 — Site.** Index with filters, a page per flow with a state-colored diagram, step detail, rule↔flow links, report results.
- **S6 — Skills.** `flow-map` and `flow-review` with the pilot lessons; Jira only in the skills, never in the CLI.
- Out of scope: running E2E tests, reading Jira from the CLI, migrating Kuadra (its own repo).

## Tasks

| ID | Specs | Route | Status | Commit |
|----|-------|-------|--------|--------|
| T1 | S1, S2, S3, S4 | inline | done | 1abeabd |
| T2 | S5 | inline | done | 13c860e |
| T3 | S1–S5 tests | inline | done | 5499687 |
| T4 | S6, docs, own rules | inline | done | see L4 |

## Log

- **L1 (2026-12-08, user, verbatim request):** "Implementar «flows» en rulebookguard" … "Antes de escribir código, propón el plan (archivos, esquema y salida de cada comando) y espera mi ok."
- **L2 (2026-12-08, user, verbatim):** "D1: Dejar opcional / D2: Libre / D2: lo recomendado / D4: lo recomendado". Read as: `e2e` optional (a path or a list; when set, only regions in those files count, and they are read even outside `testGlobs`); free file names; `untested-step` is an error only once the flow has a region, with an `untested-flow` warning before that; flat config keys `flowsDir` and `flowPrefixes`. The second "D2" was taken as D3.
- **L3 (2026-12-08, decision):** exported types are not widened (M-11 lesson): flow markers have their own `findFlowMarkers`, `MisplacedFlowLocation` and `FlowTagScan` instead of extending the rule ones. A rule context must not be named `flows`, because the site serves flow pages at `/flows/`; this repo's own context is `e2e-flows` (FLW). A step's test is the report spec in the same file with the greatest line at or before the `@step`, inside its region; ambiguous file matches count as not run.
- **L4 (2026-12-08, evidence):** `vp check` pass; `vp test` all green (554 tests before the skills, see the PR for the final count); dogfood `lint` clean. New rules R-FLW-001..004 and R-LIN-024..027 are `proposed` and tagged in tests; activation goes through rule-review. Site checked by screenshots of the flows fixture with `--report reports/red.json`. Not verified: the site on a real Kuadra flow set (migration is out of scope).
