# rulebookguard — hook performance with many rules

Objective: `rulebookguard hook` blocked Claude Code for seconds on every Read and Write in a rulebook of 563 rules on Windows 11 (medians 7-23 s, timeouts at 60 s). Make each event cheap without changing its output. Branch: `claude/project-thread-2vq5ch`. No version bump or publish.

## Specs

- **S1 — Same output.** For the same event and files, the hook prints the same bytes: rule order, lines, the 10,000-character limit and the language. It never blocks: on any failure, no output and exit 0.
- **S2 — SessionStart reads only the config.** The protocol depends on the language alone. An invalid config still prints nothing (R-AGT-005). Rule R-AGT-008 (active).
- **S3 — Tool events read rules in parallel, never flows.** The order of `catalog.rules` and `catalog.issues` never depends on which read finishes first, since `lint` and the other commands share the loader.
- **S4 — Fixed cost per process.** Commands are imported when they run, and each Ajv schema compiles on first use.

## Measurements

`scripts/bench-hook.ts` builds a rulebook of 20 contexts × 28 rules (560 rules, 448 active, ~6,800 versioned files) and runs each event through the plugin launcher, one process per event, as Claude Code does. Linux container, 4 cores, Node 22.23. Medians in ms.

Phase breakdown before the change (Read event, warm, in process): Ajv compiling 4 schemas ~80, importing every command (MCP server, zod) ~110, reading 580 files one by one ~90-130, YAML parse of 580 frontmatters ~90, glob matching ~20, evidence with tree-sitter ~90. strace per event: ~950 files opened (600 rule files, 265 modules) and ~3,700 stats.

| Event | Warm before | Warm after | Cold before | Cold after | Slow open before | Slow open after |
|---|---|---|---|---|---|---|
| SessionStart | 491 | 165 | 626 | 254 | 5,707 | 1,435 |
| PostToolUse:Read | 663 | 526 | 823 | 685 | 5,891 | 1,992 |
| PreToolUse:Write | 540 | 407 | 630 | 496 | 5,716 | 1,811 |
| PreToolUse:Write, no rules | 535 | 411 | 631 | 463 | 5,661 | 1,748 |

Cold: page cache dropped before each run. Slow open: an `LD_PRELOAD` shim adds 5 ms to every `open`, a stand-in for an antivirus scanning each file as on Windows; it reproduces the Kuadra symptom (5-6 s with every event alike). Output was byte-identical before and after for every event.

## Tasks

| ID | Specs | Status |
|----|-------|--------|
| T1 | S2 | done: `sessionContext` uses `loadConfig` |
| T2 | S3 | done: `readAll` with 16 reads in flight, handled in name order; `loadCatalog(root, { flows: false })` for the hook; `UV_THREADPOOL_SIZE` 16 unless set |
| T3 | S4 | done: lazy command imports in `run.ts`, lazy Ajv compile in `validate.ts` |

## Log

- **L1 (2026-12-10, decision):** reading only the frontmatter first was dropped: rule files are 1-2 KB, so the body comes in the same read, and YAML must parse every frontmatter anyway to get the anchors.
- **L2 (2026-12-10, decision):** no cache yet. Linux is under 1 s per event; the remaining cost on a slow file system is module loading (~150 `ajv` and `yaml` files) and the second Node process of the launcher. Bundling `yaml` and `ajv` into `dist` cut the slow-open run a further ~450 ms per event in a trial build; it changes packaging, so it waits for the maintainer.
- **L3 (2026-12-10, decision):** the 60 s hook timeout stays until the change is measured on Windows.
