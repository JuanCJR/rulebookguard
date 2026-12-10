---
id: R-AGT-008
context: agents
entities: [Hook]
status: proposed
anchors:
  - 'src/commands/hook.ts'
summary: The hook reads only what its event needs, the config on SessionStart and the config and rule files on a tool event.
origin: authored
---

# The hook reads only what its event needs

The hook runs on every session start and on every Read and Write, so in a rulebook with hundreds of rules its cost is paid many times a session. On a SessionStart event it reads only `rulebookguard.config.yaml`: the protocol depends on the config language alone, so a rules directory it cannot list does not stop it. On a PreToolUse or PostToolUse event it reads the config and the rule files, never the flows, so a flows directory it cannot list does not stop it either. Its answer for the same event and the same files stays the same as a full catalog load would give: the same rules, in the same order, with the same lines.

```gherkin
Scenario: SessionStart reads only the config
  Given a valid rulebookguard.config.yaml whose rulesDir cannot be listed
  When the hook receives a SessionStart event whose cwd is that folder
  Then it answers the rule impact protocol

Scenario: A tool event does not read the flows
  Given a valid rulebookguard.config.yaml whose flowsDir cannot be listed
  And an active rule anchored to "src/clients/create.go"
  When the hook receives a PreToolUse event for "src/clients/create.go"
  Then it answers that rule
```
