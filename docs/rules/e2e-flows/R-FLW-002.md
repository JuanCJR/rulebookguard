---
id: R-FLW-002
context: e2e-flows
entities: [Flow, Step, TestReport]
status: proposed
anchors:
  - 'src/catalog/flows.ts'
  - 'src/catalog/playwright.ts'
summary: A step is ready when a test marks it and its rules are active; with a Playwright report, it also needs the test around its @step to have passed.
origin: authored
---

# The state of a step

Without a report, a step is `untested` when no `@step` marks it inside a region of its flow, `invalid-rules` when it cites an unknown or deprecated rule, `proposed-rules` when it cites a proposed rule, and `ready` otherwise. A precondition is ready when its rules are active.

With a Playwright JSON report, the test of a step is the test in the same file that starts at or before its `@step` line, inside its `@flow` region. The step is `failed` when that test failed, `skipped` when it was skipped, and `not-run` when the report has no such test. When a test ran in several projects, the worst outcome counts. A flaky test counts as passed.

```gherkin
Scenario: A step whose test failed
  Given step S1 of F-TKT-001 is marked in tests/flows/tickets.e2e.ts at line 6, inside the test that starts at line 5
  And the report says that test was unexpected
  When "rulebookguard flow status F-TKT-001 --report reports/red.json" runs
  Then it prints 'S1 failing tests/flows/tickets.e2e.ts:5 "crear, tomar, comentar y derivar a orden"'
```
