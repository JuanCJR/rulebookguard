---
id: R-LIN-024
context: linting
entities: [Flow, Rule]
status: proposed
anchors:
  - 'src/commands/lint-flows.ts'
summary: Lint reports a flow step or precondition that cites an unknown or deprecated rule as an error.
origin: authored
---

# Flows cite rules that exist and are in force

A rule that a step or precondition cites must exist (`unknown-rule-in-flow`) and must not be deprecated (`deprecated-rule-in-flow`). Both are errors. When the deprecated rule has a successor, the hint names it.

```gherkin
Scenario: A deprecated rule in a precondition
  Given precondition P1 of F-TKT-001 cites the deprecated rule R-TKT-007
  When "rulebookguard lint" runs
  Then it reports deprecated-rule-in-flow on docs/flows/tickets.md
```
