# rulebookguard — rules on every edit, and rules of a whole folder

Objective: close the two gaps left after the rule impact protocol (0.16+), seen in a consuming Nx project: edits to an existing file did not run the hook, and `rules_for` could not answer for an area (a folder), so "this area has no rules" read like a wrong path. Branch: `claude/funny-archimedes-m67vxn` (from `origin/main` b55afcd). Test runner: `pnpm exec vp test`.

## Specs

- **S1 — Hook on edits (R-AGT-008).** The plugin runs the hook before `Write`, `Edit` and `MultiEdit`. Before an edit it names the active rules of the file (id, context, summary, rule file, lines) without their texts, which the read of the file already carried, and points to `rules_show`.
- **S2 — Folders (R-AGT-009).** `for <folder>` / `rules_for` and `affected --path <folder>` / `rules_affected` answer the active rules anchored to any repository file inside the folder; `for` lists those files per rule, marks the JSON with `folder: true`, and says "No active rules anchored to files under <folder>/." when there are none.

## Log

- **L1 (user, verbatim):** "trabajando con la ultima version si se gatilla el uso de las reglas y su revision. saquemos los de agent si ya no hace falta" — no `UserPromptSubmit` hook, no `agent:` config block, R-AGT-001 unchanged; build only S1 and S2.
- **L2 (decision):** summary-only on edits keeps the hook stateless and avoids repeating rule texts on every edit. The old test "answers for a directory as before, without reading it" only pinned a crash fix (implements-regions L4), not a product decision; it is replaced by the folder behavior. R-AGT-008 and R-AGT-009 stay `proposed` until the user activates them.
- **L3 (evidence):** RED: 9 failing (hook edit ×2, plugin matcher ×1, `for` folder ×4, `affected` folder ×1, MCP `rules_for` folder ×1). GREEN: 564 passed; `vp check` pass; `vp pack` pass; dogfood `lint` and `lint --base origin/main` clean.
