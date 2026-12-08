---
id: R-FLW-001
context: e2e-flows
entities: [Flow]
status: proposed
anchors:
  - 'src/catalog/load.ts'
  - 'src/format/flow.ts'
summary: A flow id is F-<PREFIX>-<NNN> with a prefix declared in flowPrefixes, and no two flows share an id.
origin: authored
---

# Flow ids use a declared prefix and are unique

Every flow file in `flowsDir` has an id `F-<PREFIX>-<NNN>`. The prefix must be a key of `flowPrefixes` in the config, so the team decides which families of flows exist. Two flow files with the same id are an error on the second one. The file name is free.

```gherkin
Scenario: An undeclared prefix
  Given flowPrefixes declares TKT and AGE
  And docs/flows/tickets.md has the id F-ZZZ-001
  When "rulebookguard lint" runs
  Then it reports id-prefix-mismatch on docs/flows/tickets.md, naming TKT and AGE
```
