---
id: R-LIN-027
context: linting
entities: [Flow, Test]
status: proposed
anchors:
  - 'src/commands/lint-flows.ts'
  - 'src/commands/lint.ts'
summary: Lint with --base reports flow-changed when the steps or preconditions of a tested flow changed but no line of its @flow regions did.
origin: authored
---

# A changed route needs a changed test

With `--base <ref>`, a flow that existed at the ref, has a test region, and whose steps or preconditions changed since then is an error (`flow-changed`) unless a line inside one of its `@flow` regions changed too. Stories, the title, the epic and the body do not count as a change of the route.

```gherkin
Scenario: A step changed without its test
  Given step S3 of F-TKT-001 now says "Comenta y adjunta una foto"
  And tests/flows/tickets.e2e.ts did not change
  When "rulebookguard lint --base HEAD" runs
  Then it reports flow-changed on docs/flows/tickets.md
```
