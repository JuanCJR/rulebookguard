---
id: R-AGT-008
context: agents
entities: [Hook]
status: proposed
anchors:
  - 'src/commands/hook.ts'
  - 'rulebookguard/hooks/hooks.json'
summary: Before an edit to an existing file, the hook names the active rules anchored to it, without their texts.
origin: authored
---

# Edits name the rules of the file

The plugin runs the hook before every Edit and MultiEdit, not only before a Write. Claude Code asks to read a file before editing it, and the hook already handed over the full rule texts on that read, so before an edit it answers a short list instead: for each active rule anchored to the file, its id, context, summary, rule file and the lines of the file it names. The list ends by saying to read a rule in full with the `rules_show` tool (or `rulebookguard show <id>`) when the edit touches it. An edit to a file no active rule anchors gets nothing, and the hook never blocks the edit, as R-AGT-001 says.

```gherkin
Scenario: Editing a file with rules
  Given the active rules R-BIL-001 and R-CLI-001 are anchored to "src/clients/create.go"
  When the hook receives a PreToolUse event of the tool "Edit" for "src/clients/create.go"
  Then it answers additional context that names R-BIL-001 and R-CLI-001 with their summaries and rule files
  And that context holds no rule text
  And it says to read a rule with "rules_show" before an edit that touches it

Scenario: Writing a file
  Given the active rule R-BIL-002 is anchored to "src/billing/invoice.go"
  When the hook receives a PreToolUse event of the tool "Write" for "src/billing/invoice.go"
  Then it answers the full text of R-BIL-002
```
