---
id: R-LIN-026
context: linting
entities: [Flow, Step, Test]
status: proposed
anchors:
  - 'src/commands/lint-flows.ts'
  - 'src/format/tag.ts'
summary: Lint reports flow markers that do not pair, name an unknown flow or step, or sit outside the e2e files of the flow, and flow files whose next, steps or actors do not hold together.
origin: authored
---

# Flow markers and flow files hold together

Errors: a `@flow` without its `@endflow` (`unclosed-flow-tag`) or the reverse (`unmatched-endflow-tag`); a region of a flow that does not exist (`unknown-flow-tag`); a `@step` outside any region or naming a step its flow does not have (`unknown-step-tag`); an `e2e` path that does not exist, or a region outside the `e2e` files of its flow (`bad-e2e`); a `next` that is not a step of the flow (`bad-next`); a step id used twice (`duplicate-step-id`). A step done by an actor missing from `actors` is a warning (`unknown-actor`). A flow marker after code on the same line is a `misplaced-marker` warning and does not count.

```gherkin
Scenario: A step marker outside a region
  Given tests/flows/tickets.e2e.ts has "// @step S1" before its "@flow F-TKT-001" line
  When "rulebookguard lint" runs
  Then it reports unknown-step-tag, saying the marker is outside any "@flow" region
```
