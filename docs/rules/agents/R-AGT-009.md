---
id: R-AGT-009
context: agents
entities: [McpTool]
status: proposed
anchors:
  - 'src/commands/read.ts'
  - 'src/mcp/server.ts'
summary: Given a folder, for and affected answer the active rules anchored to any file in it, and say so when there are none.
origin: authored
---

# Rules of a whole area

An agent that explores a requirement often knows the folder it will change before it knows the files. When the path given to `for` (and so the `rules_for` tool) or to `affected --path` (and so `rules_affected`) is a folder, the answer covers every file of the repository inside it, at any depth: the active rules anchored to at least one of those files. `for` lists, under each rule, the files of the folder it is anchored to, and its JSON marks the answer as a folder. When no active rule is anchored to any file of the folder, `for` says so in words that name the folder, so an area without rules reads as a finding, not as a wrong path.

```gherkin
Scenario: A folder with rules
  Given the active rule R-CLI-001 is anchored to "src/clients/**/*.go"
  And the folder "src/clients" holds "create.go", "legacy/import.go" and "update.go"
  When I run "rulebookguard for src/clients"
  Then it prints R-CLI-001 with "src/clients/create.go", "src/clients/legacy/import.go" and "src/clients/update.go" below it

Scenario: A folder without rules
  Given no active rule is anchored to a file of the folder "tests"
  When I run "rulebookguard for tests"
  Then it prints "No active rules anchored to files under tests/."

Scenario: A folder in affected
  When I run "rulebookguard affected --path src/billing"
  Then it lists under "src/billing" the active rules anchored to "src/billing/invoice.go" and "src/billing/tax.go"
```
