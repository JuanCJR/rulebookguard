---
id: R-FLW-003
context: e2e-flows
entities: [Flow]
status: proposed
anchors:
  - 'src/catalog/flows.ts'
  - 'src/commands/flows.ts'
summary: A flow is closed only when every precondition and step is ready; otherwise its state is its first flag of failing tests, pending steps and proposed rules.
origin: authored
---

# When a flow is closed

A flow is closed when all its preconditions and steps are ready. Otherwise it carries one flag per kind of problem: `failing-tests` (a step failed), `pending-steps` (a step is untested, skipped or not run), and `proposed-rules` (a step or precondition cites a rule that is not active). Its state is the first flag in that order, so the most urgent problem shows.

```gherkin
Scenario: A flow whose only problem is a proposed rule
  Given every step of F-TKT-001 has a test and S4 cites the proposed rule R-TKT-004
  When "rulebookguard flows" runs
  Then it prints "F-TKT-001 [proposed rules, 4/5] Atender un caso a distancia con un ticket (KAN-453)"
```
