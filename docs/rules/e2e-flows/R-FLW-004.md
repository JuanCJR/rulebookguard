---
id: R-FLW-004
context: e2e-flows
entities: [Flow, Rule]
status: proposed
anchors:
  - 'src/commands/read.ts'
  - 'src/catalog/flows.ts'
summary: impact lists the flows whose steps or preconditions cite the rule, with those step and precondition ids.
origin: authored
---

# impact lists the flows of a rule

`rulebookguard impact <rule>` ends with the flows that use the rule: each flow id followed by the preconditions and steps that cite it. It prints `(none)` when no flow does. The JSON has the same list under `flows`.

```gherkin
Scenario: A rule used by two steps
  Given steps S3 and S5 of F-TKT-001 cite R-TKT-003
  When "rulebookguard impact R-TKT-003" runs
  Then it prints "Flows using R-TKT-003 (1):" followed by "  F-TKT-001 S3, S5"
```
