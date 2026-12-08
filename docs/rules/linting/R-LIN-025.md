---
id: R-LIN-025
context: linting
entities: [Flow, Step, Test]
status: proposed
anchors:
  - 'src/commands/lint-flows.ts'
summary: Once a flow has a @flow region, each of its steps without a @step marker is an error; a flow without any region is only a warning.
origin: authored
---

# Steps need a test once the flow has one

A flow can be written before its test: while no test has a `@flow` region for it, lint gives one `untested-flow` warning. Once a region exists, every step without a `@step` marker inside a region of the flow is an `untested-step` error.

```gherkin
Scenario: A step left out of the test
  Given F-AGE-001 has a region in e2e/agendamiento.e2e.ts with @step markers for S1 to S4
  When "rulebookguard lint" runs
  Then it reports untested-step for step S5 of F-AGE-001
```
