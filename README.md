<!-- prettier-ignore -->
<div align="center">

# rulebookguard

[![npm version](https://img.shields.io/npm/v/rulebookguard?style=flat-square)](https://www.npmjs.com/package/rulebookguard)
[![CI](https://img.shields.io/github/actions/workflow/status/JuanCJR/rulebookguard/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/JuanCJR/rulebookguard/actions/workflows/ci.yml)
![Node version](https://img.shields.io/node/v/rulebookguard?style=flat-square)
[![TypeScript](https://img.shields.io/badge/TypeScript-blue?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![License](https://img.shields.io/badge/License-MIT-yellow?style=flat-square)](LICENSE)

**English** • [Español](README.es.md)

[Install](#install) • [Quick start](#quick-start) • [Writing rules](#writing-rules) • [Commands](#commands) • [Configuration](#configuration) • [CI](#ci-recipe) • [AI agents](#ai-agents) • [Upgrading](#upgrading)

</div>

Business rules drift apart from the code and tests that implement them. rulebookguard keeps each rule in a small Markdown file, links it to its code (**anchors**) and its tests (**`@rule` … `@endrule` regions**), and fails CI when they drift. It is language-agnostic, and it hands the rules of a file to AI agents before they edit it.

```text
docs/rules/clients/R-CLI-001.md   ── anchors ──▶  src/clients/**/*.ts
          ▲
          └── @rule R-CLI-001 … @endrule R-CLI-001  in  src/clients/create.test.ts
```

## Install

Requires Node.js 22 or later. Nothing in your code imports rulebookguard, so run it with `npx` and pin the version:

```sh
npx rulebookguard@0.20.0 lint
```

Each release locks its dependencies for npm and `npx` (`pnpm dlx` and others ignore that lock). To keep the version in your lockfile instead:

```sh
npm install --save-dev rulebookguard
```

## Quick start

1. `npx rulebookguard@0.20.0 init clients --ci` writes `rulebookguard.config.yaml`, the `clients` context and a CI workflow. Adjust `testGlobs` in the [config](#configuration).
2. `npx rulebookguard@0.20.0 new clients` creates `docs/rules/clients/R-CLI-001.md` as `proposed`.
3. Write the rule, add its `anchors`, and set `status: active`. Wrap the test that proves it with `@rule R-CLI-001` and `@endrule R-CLI-001`.
4. `npx rulebookguard@0.20.0 lint`. Then add it to CI with the [CI recipe](#ci-recipe).

## Writing rules

### Catalog layout

One directory per context, one file per rule:

```text
docs/rules/
  clients/
    _context.md       # the context: name, id prefix, summary
    R-CLI-001.md      # one rule per file, named after its id
  billing/
    _context.md
    R-BIL-001.md
```

`_context.md`:

```markdown
---
context: clients
prefix: CLI
summary: Customers that receive installation services.
---

The clients context owns customer identity and contact data.
```

`context` must match the directory name. Every rule id in the directory must start with `R-<prefix>-`.

#### Context model

`_context.md` can also describe what the context is made of. The [site](#site) draws it as a map of the domains and as a diagram on each context page. These fields are optional and the `rule-miner` and `rule-author` agents keep them up to date:

```yaml
kind: domain
entities:
  - name: Client
    description: A person or a company that hires the service.
  - name: Contact
    description: A person the company talks to.
    origin: extracted
    evidence:
      - 'src/clients/contact.entity.ts Contact'
relations:
  - from: Client
    to: Contact
    label: Has one or more; exactly one is the main contact
  - from: Client
    to: Order
    label: Requests orders
```

| Field       | Meaning                                                                                                                 |
| ----------- | ----------------------------------------------------------------------------------------------------------------------- |
| `kind`      | `domain` (the default) or `crosscutting`, for a context that applies to all the others, such as auditing                |
| `entities`  | the business concepts the context owns: a `name`, unique in the whole rulebook, and a one-line `description`            |
| `relations` | `from` an entity of this context, `to` an entity of any context, with a `label` in business words, cardinality included |

Entities and relations also take `origin` and `evidence`, as rules do: `origin: extracted` marks what an agent lifted from the code and no person has validated yet, and the site shows it as such. A relation to an entity of another context is what links two domains on the map.

### Rule file

````markdown
---
id: R-CLI-001
context: clients
entities: [Client]
status: active
supersedes: R-CLI-000
anchors:
  - 'src/clients/**/*.ts'
  - 'src/api/clients.controller.ts'
summary: A client document number is unique per country.
---

# Unique document number

Two clients in the same country cannot share a document number.
The check ignores letter case and leading zeros.

```gherkin
Scenario: Duplicate document in the same country
  Given a client with document "00123" in "VE"
  When another client is created with document "123" in "VE"
  Then the creation is rejected with "document already registered"
```
````

| Field           | Required | Meaning                                                            |
| --------------- | -------- | ------------------------------------------------------------------ |
| `id`            | yes      | `R-<PREFIX>-<NNN>`, three digits, unique, equal to the file name   |
| `context`       | yes      | the context directory the rule lives in                            |
| `entities`      | yes      | domain entities the rule talks about                               |
| `status`        | yes      | `proposed`, `active` or `deprecated`                               |
| `supersedes`    | no       | id of the rule this one replaces                                   |
| `dependsOn`     | no       | ids of the rules this one needs in force; no cycles                |
| `conflictsWith` | no       | ids of the rules that cannot be active together with this one      |
| `group`         | no       | one-line section the rule shows under on its context page          |
| `origin`        | no       | `authored` (written from intent) or `extracted` (lifted from code) |
| `evidence`      | no       | where the rule shows in code or tests, see [Evidence](#evidence)   |
| `anchors`       | yes      | repo-relative globs of the code that implements the rule           |
| `summary`       | yes      | one line; this is what `list` shows                                |

The body holds the full rule and its examples. Rules do not list their tests: the link lives only in the tests.

### Linking tests: `@rule` … `@endrule`

In a file matched by `testGlobs`, `@rule <ID>` opens a region and `@endrule <ID>` closes it. Both lines belong to the region.

```ts
// @rule R-CLI-001
it('rejects a duplicate document in the same country', () => {
  /* ... */
});
// @endrule R-CLI-001
```

> [!IMPORTANT]
> Every `@rule` needs its `@endrule`, or `lint` reports `unclosed-rule-tag`. An `@endrule` with no open `@rule` of the same id is `unmatched-endrule-tag`. `lint --base` needs a change **inside** a region of a changed rule, not anywhere in the test file.

- A marker counts only on a line that starts with a comment: `//`, `/*`, `*`, `#`, `--`, `;`, `<!--` or `%`, after any indentation.
- A marker in a test name, a string, or after code on the same line is not a link.
- Inside a `/* … */` block, start each marker line with `*`.
- Regions may nest if they close in order. One line can carry several markers.

<details>
<summary>Go and Java examples</summary>

Several markers on one line (Go):

```go
// @rule R-CLI-001 @rule R-BIL-001
func TestCreateClient(t *testing.T) {}
// @endrule R-BIL-001 @endrule R-CLI-001
```

Block comments (Java or Kotlin):

```java
/** @rule R-CLI-001 */
@Test
void rejectsDuplicateDocument() {}
/** @endrule R-CLI-001 */
```

</details>

### Marking enforcing code: `@implements` … `@endimplements`

Optional. Anchors say which files a rule governs; an `@implements <ID>` … `@endimplements <ID>` region says which lines enforce it. Same comment, nesting and pairing rules as `@rule`. Only files matched by some rule's `anchors` are scanned, and a region must sit in a file its own rule anchors.

```go
// @implements R-CLI-001
func validateDocument(country, number string) error {
	// ...
}
// @endimplements R-CLI-001
```

### Evidence

`evidence` links a rule to code without touching the code. Each entry is a path, optionally followed by what to find in it:

| entry                                                        | resolves to                                       |
| ------------------------------------------------------------ | ------------------------------------------------- |
| `src/clients/create.ts validateDocument`                     | the definition of `validateDocument`              |
| `src/clients/service.ts Clients.create`                      | `create` inside `Clients` (`::` and `#` work too) |
| `test/clients/create.test.ts "rejects a duplicate document"` | the test with that name                           |
| `src/clients/create.ts`                                      | the file                                          |

Lines are resolved when the rule is read, so the link follows the code. `lint` warns `dead-evidence` when the file or symbol is gone; deprecated rules are not checked. The evidence of [entities and relations](#context-model) is checked the same way. A legacy `path:line` or `path:line-endLine` entry still works, but only its file is checked.

By default a heuristic finds one line. For full ranges, install the optional package (uses [tree-sitter](https://tree-sitter.github.io/); JavaScript, TypeScript/TSX, Python, Go, Java, C#, Rust; ~11 MB, nothing to build):

```sh
npm install --save-dev rulebookguard @rulebookguard/symbols
```

Other languages, and files it fails to read, fall back to the heuristic.

### Reviewing rules before activation

A `proposed` rule is a claim about the business; it becomes `active` only after the user confirms it. Rules that `rule-miner` extracts end with a `## Questions for the business` list. The `rule-review` skill walks the user through it. Start it with no prompt: `/rulebookguard:rule-review clients` in Claude Code (without a context it asks which one), or `/rule-review` in Kiro. For a context with no rules yet, it offers to run `rule-miner` first and, on a yes, goes on to the review when the mining ends. `rule-miner` points to it when it finishes, and the rule impact protocol asks for it before any activation.

1. Questions whose answer changes the rule or the code come first, one at a time: what it decides, where the user sees it, an example with names and numbers, and options by their practical effect, the recommended one first.
2. Confirmations ("stays as today", "a technical value") come next, as one numbered batch split into "Stay as today" and "Change".
3. Each answer goes into the rule, under `## Decisions`: the user's words verbatim, the date, and what was decided. The question leaves the list; a rule that changes is rewritten and marked "Pending implementation." until the code does it. A later correction is a new decision that names the one it corrects.

```markdown
## Decisions

- **D1 (2026-03-03)** Is the limit of 3 attempts a business rule or a technical value? "It is business, but make it 5." Decided: a client gets 5 attempts. Pending implementation.
```

A rule is ready to activate when it has no open questions, the code already does what it says, and a test tags it. The agent asks once for the list of ready ids. `lint` warns `open-questions` on an active rule that still lists questions; it never fails on it.

### Implementing pending rules

What the review decided, the code may not do yet. `/rulebookguard:rule-implement clients` in Claude Code (or `/rule-implement` in Kiro) takes the rules with a decision that ends "Pending implementation." and the proposed rules no test tags yet. It shows the plan once, in dependency order, then works rule by rule: tests tagged with `@rule` that fail first, then the code, then `lint`. Each implemented decision is closed by a new one that names it and its tests (`implements D1`); the original is never edited. It sets no rule `active`: the done ones go back to `rule-review` for activation.

The full cycle is two commands: `/rulebookguard:rule-review <context>` (mines the context first if it has no rules, then the questions), then `/rulebookguard:rule-implement <context>`, and `rule-review` again to activate what is ready.

## Flows

A flow is the route, from start to end, that has to work for a feature to be done: who acts, on which screen, what they do, what they see, and which step comes next. Each step cites the rules that govern it and the stories that build it. A flow is **closed** when every step is ready and the E2E test that walks it passes. Flows are optional: a rulebook without `flowsDir` has none.

One Markdown file per flow in `flowsDir` (`docs/flows` by default), with any file name; `README.md` and files starting with `_` are skipped. The id prefix must be declared in [`flowPrefixes`](#configuration).

```yaml
---
id: F-AGE-001
title: Schedule an order with the client before dispatching it
epic: KAN-441
actors: [Coordinator, Desk operator]
preconditions:
  - id: P1
    description: The order type «Installation» requires scheduling
    rules: [R-AGE-001]
steps:
  - id: S1
    actor: Coordinator
    screen: Inbox › New order
    does: Creates an installation order and publishes it
    sees: The order is «Pending scheduling» with {attempts} attempts
    rules: [R-AGE-001]
    stories: [KAN-443]
    next: [S2, S5]
  # ...
---
Free prose about the flow.
```

| Field           | Required | Meaning                                                                                                                             |
| --------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `id`            | yes      | `F-<PREFIX>-<NNN>`, with a prefix declared in `flowPrefixes`                                                                        |
| `title`         | yes      | the goal of the user, in one line                                                                                                   |
| `actors`        | yes      | the roles that act, in business words                                                                                               |
| `steps`         | yes      | `id` (`S1`…), `actor`, `screen`, `does`, `sees` (required), `rules`, `stories`, `next` (the steps that can follow; none at the end) |
| `epic`          | no       | the epic key, as your tracker names it                                                                                              |
| `preconditions` | no       | `id` (`P1`…), `description`, `rules`: the configuration the flow needs before S1                                                    |
| `e2e`           | no       | a path or a list: the test files that walk the flow. They are read even outside `testGlobs`, and only regions in them count         |

Mark values that change on every run as `{placeholders}` in `sees`; the site highlights them. The steps live only in the frontmatter: the site draws the route and the table.

### Linking E2E tests: `@flow` … `@endflow` and `@step`

```ts
// @flow F-AGE-001
test('schedule after a failed attempt', async ({ browser }) => {
  // @step S1
  // ...
  // @step S2
  // ...
});
// @endflow F-AGE-001
```

A `@step` belongs to the innermost open `@flow` region. Markers follow the same comment rules as `@rule`. Until a flow has a region, `lint` warns `untested-flow` once; after that, each step without a `@step` is an `untested-step` error.

### State

| Step state       | When                                              |
| ---------------- | ------------------------------------------------- |
| `untested`       | no `@step` marks it inside a region of its flow   |
| `failed`         | with a report: the test around its `@step` failed |
| `skipped`        | with a report: that test was skipped              |
| `not-run`        | with a report: the report has no such test        |
| `invalid-rules`  | it cites an unknown or deprecated rule            |
| `proposed-rules` | it cites a proposed rule                          |
| `ready`          | none of the above                                 |

A flow is `closed` when every precondition and step is ready. Otherwise its state is the first of `failing-tests`, `pending-steps` (untested, skipped or not run) and `proposed-rules`.

The report is a [Playwright JSON report](https://playwright.dev/docs/test-reporters#json-reporter) (`--reporter=json`). The test of a step is the test in the same file that starts at or before its `@step`, inside its region; a test run in several projects counts its worst outcome, and a flaky one counts as passed. E2E tests usually run locally or nightly, so without a report the state still shows which steps have no test and which cite proposed rules. rulebookguard never runs the tests, and never reads your issue tracker: the `flow-map` and `flow-review` [skills](#claude-code-plugin) do that through the agent's connectors.

## Commands

`rulebookguard --help` lists them. Exit codes: `0` success, `1` failure (unknown id or context, missing config, lint errors, git errors), `2` usage error (unknown command or option, missing or extra argument). `lint` also exits 2 whenever it cannot run: a missing or invalid config, or a `--base` that cannot compare.

| Command                                            | What it does                                                       |
| -------------------------------------------------- | ------------------------------------------------------------------ |
| [`init <context>`](#init)                          | sets up the config, a first context and optionally CI              |
| [`contexts`](#contexts-list-show-search)           | the contexts map (L0)                                              |
| [`list`](#contexts-list-show-search)               | rule ids and summaries (L1)                                        |
| [`show <id>`](#contexts-list-show-search)          | the full rule (L2)                                                 |
| [`search <text>`](#contexts-list-show-search)      | rules holding every word of a text                                 |
| [`for <path>`](#for)                               | the active rules anchored to a file or a folder                    |
| [`for --changed <ref>`](#for)                      | the active rules anchored to the files changed since a ref         |
| [`impact <id>`](#impact)                           | the files and tests a rule touches                                 |
| [`affected`](#affected)                            | the rules a change touches, by file and by key word                |
| [`flows`](#flows-flow-show-flow-status)            | the flows with their state and ready steps                         |
| [`flow show <id>`](#flows-flow-show-flow-status)   | the full flow, with the markers of each step                       |
| [`flow status <id>`](#flows-flow-show-flow-status) | the state of each step, optionally from a test report              |
| [`new <context>`](#new)                            | scaffolds the next rule of a context                               |
| [`lint`](#lint)                                    | checks the whole catalog, and optionally changes since a ref       |
| [`export gherkin`](#export)                        | writes the rules' scenarios as Cucumber `.feature` files           |
| [`export cursor\|copilot\|kiro`](#export)          | writes the active rules as rule files of other AI tools            |
| [`export agents-md`](#export)                      | keeps an index of the active rules in `AGENTS.md`                  |
| [`export kiro-agents`](#export)                    | writes the `rule-author` and `rule-miner` agents for Kiro          |
| [`hook`](#hook)                                    | Claude Code hook that injects the rules of a file and the protocol |
| [`mcp`](#mcp)                                      | MCP server for AI agents                                           |
| [`site:generate`](#site)                           | builds a static site of the rulebook                               |
| [`site:run`](#site)                                | builds the site and serves it locally                              |

The read commands (`contexts`, `list`, `show`, `search`, `for`, `impact`, `affected`, `flows`, `flow show`, `flow status`) accept `--json`. With catalog problems they still run and print one warning on stderr pointing at `lint`.

### `init`

`init <context> [--prefix <P>] [--language <en|es>] [--ci]`

```sh
$ rulebookguard init clients --ci
rulebookguard.config.yaml
docs/rules/clients/_context.md
.github/workflows/rulebookguard.yml
```

- Writes `rulesDir: docs/rules` and `testGlobs` `**/*.test.*`, `**/*.spec.*`, `**/test_*.py`, `**/*_test.go`. Narrow them afterwards.
- `--prefix` works as in `new`. `--language` writes `language` into the config.
- `--ci` writes the [CI recipe](#ci-recipe) workflow, pinned to the running version.
- Exit 1, writing nothing: the config (or, with `--ci`, the workflow) already exists, or the context name or prefix is invalid. Exit 2: `--language` other than `en` or `es`.

### `contexts`, `list`, `show`, `search`

```sh
$ rulebookguard contexts
billing (BIL, 2 rules): Invoices and taxes charged to clients.
clients (CLI, 3 rules): Customers that receive installation services.

$ rulebookguard list --context clients --status active
R-CLI-001 [active] A client document number is unique per country.

$ rulebookguard search "document number"
R-CLI-001 [active] A client document number is unique per country.
```

| Command                                  | Notes                                                                                                                                                                                                                                                  |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `contexts`                               | Says so when the catalog has no context yet. `--json` also has each context's [model](#context-model): `kind` (`domain` when unset), `entities` and `relations` (or `[]`).                                                                             |
| `list [--context <c>] [--status <s>]`    | `No rules found.` when nothing matches. Exit 1: unknown context. Exit 2: invalid status.                                                                                                                                                               |
| `search <text> [--context <c>] [--json]` | Rules in any status whose id, summary, entities or text hold every word, ignoring case. Plain substring, no index. Output and `--json` (`{ "rules": [...] }`) like `list`; `No rules found.` on no match. Exit 2: empty text. Exit 1: unknown context. |
| `show <id>`                              | The full rule. Exit 1: unknown id.                                                                                                                                                                                                                     |

<details>
<summary><code>show</code> output and JSON shape</summary>

```sh
$ rulebookguard show R-CLI-001
R-CLI-001: A client document number is unique per country.
context: clients
status: active
entities: Client
anchors:
  src/clients/**/*.ts
  src/api/clients.controller.ts
supersedes: R-CLI-000
file: docs/rules/clients/R-CLI-001.md

# Unique document number
...
```

- `supersedes`, `dependsOn`, `conflictsWith`, `origin` and `evidence` lines appear only when set. `--json` always has `supersedes` and `origin` (or `null`), and `dependsOn`, `conflictsWith` and `evidence` (or `[]`).
- Each [evidence](#evidence) entry with a symbol is followed by `(lines a-b)`. `--json` keeps `evidence` as written and adds `evidenceLinks: [{ entry, file, line, endLine }]`, with `null` lines when unresolved (or `[]`).
- `implementations:` lists the rule's [`@implements` regions](#marking-enforcing-code-implements--endimplements) as `file:line-endLine`, read from the files its anchors match. `--json`: `implementations: [{ file, line, endLine }]` (or `[]`).

</details>

### `for`

`for <path>` lists the active rules anchored to a path (relative to the current directory). Ask it before touching a file.

```sh
$ rulebookguard for src/clients/create.ts
R-CLI-001 (clients): A client document number is unique per country. (lines 12-30)
```

Line ranges come from `@implements` regions and resolved [evidence](#evidence). `--json` rows carry `regions: [{ line, endLine }]` and `evidence: [{ entry, line, endLine }]` (`[]` when none). Exit 1: path outside the rulebook root.

Given a folder, `for` answers the active rules anchored to any file of the repository inside it, each with those files, so you can ask for an area before you know its files:

```sh
$ rulebookguard for src/dispatch
No active rules anchored to files under src/dispatch/.
```

Its `--json` is `{ path, folder: true, rules }`; each rule carries its own `files`.

`for --changed <ref>` lists the active rules anchored to the files changed since a ref, each with those files. Use it to see which rules a pull request touches.

```sh
$ rulebookguard for --changed origin/main
R-BIL-001 (billing): Every new client gets a zero-balance account.
  src/clients/create.ts
R-CLI-001 (clients): A client document number is unique per country.
  src/clients/create.ts
  src/clients/update.ts
```

- Compares the ref with the working tree, like `lint --base`: deleted files and non-ignored untracked files count. A renamed file counts under both paths.
- On a branch behind the ref, files changed on the ref since the branch point count too. In CI, compare against the pull request base on the merge commit (the default pull request checkout).
- `--json`: `{ base, files, rules }`; each rule carries its own `files`.
- None: `No active rules anchored to the files changed since <ref>.` Exit 1: unknown ref or outside a git work tree. Exit 2: both a path and `--changed`.

### `impact`

`impact <id>`: files matched by a rule's anchors, the tests tagging it, and the [flows](#flows) whose steps or preconditions cite it. Exit 1: unknown id.

```sh
$ rulebookguard impact R-CLI-001
R-CLI-001: A client document number is unique per country.
Files matched by anchors (2):
  src/clients/create.ts
  src/clients/update.ts
Tests tagging R-CLI-001 (1):
  src/clients/create.test.ts:12
Flows using R-CLI-001 (1):
  F-CLI-001 P1, S2
```

### `affected`

`affected [--path <p>]... [--search <text>]...`: the rules a change touches, in one call. For each `--path`, the active rules anchored to it, or to any file inside it when it is a folder (as `for`); for each `--search`, the rules in any status holding every word of it (as `search`); then the contexts of all of them. A path, a text or the context list with no rules prints `(none)`, so an empty answer is explicit. It needs at least one `--path` or `--search` (exit 2). Exit 1: a path outside the rulebook root.

```sh
$ rulebookguard affected --path src/clients/create.go --search "loyalty points"
src/clients/create.go
  R-BIL-001 (billing): Every new client gets a zero-balance account.
  R-CLI-001 (clients): A client document number is unique per country.
"loyalty points"
  (none)
Contexts: billing, clients
```

### `flows`, `flow show`, `flow status`

`flows [--epic <key>] [--actor <name>] [--status <state>] [--report <file>]`: every [flow](#flows) with its state, ready steps and epic. `--status` takes `closed`, `failing-tests`, `pending-steps` or `proposed-rules` and matches any flag of the flow.

```sh
$ rulebookguard flows
F-AGE-001 [pending steps, 4/5] Schedule an order with the client before dispatching it (KAN-441)
F-TKT-001 [closed, 5/5] Handle a remote case with a ticket (KAN-453)
```

`flow show <id>`: the flow with its preconditions, steps, rules with their status, stories, `next`, and the `@step` markers of each step. `flow status <id> [--report <file>]`: one line per precondition and step; with a report, the test of each step and its result.

```sh
$ rulebookguard flow status F-AGE-001 --report results.json
F-AGE-001: Schedule an order with the client before dispatching it
P1 ready
S1 ready e2e/scheduling.e2e.ts:5 "schedule after a failed attempt"
S2 failing e2e/scheduling.e2e.ts:5 "schedule after a failed attempt"
S3 ready e2e/scheduling.e2e.ts:16 "schedule on the first call"
S4 ready e2e/scheduling.e2e.ts:16 "schedule on the first call"
S5 untested
3 of 5 steps ready; 1 of 1 precondition
```

Exit 1: unknown flow id, or a report that cannot be read or is not a Playwright JSON report. Exit 2: an unknown `flow` subcommand, or `--report` on `flow show`.

### `new`

`new <context> [--prefix <P>]` scaffolds the next free id as a `proposed` rule and prints its path. A missing context gets its `_context.md` first.

```sh
$ rulebookguard new inventory
docs/rules/inventory/_context.md
docs/rules/inventory/R-INV-001.md
```

- Ids are never reused; existing files are never overwritten. Placeholder text follows `language`.
- The prefix defaults to the first three letters and digits of the name, upper-cased. `--prefix` sets another.
- Exit 1, writing nothing: no free id left; name not lowercase letters, digits, `-` or `_`; prefix invalid or used by another context; `--prefix` differs from an existing context's prefix.

### `lint`

`lint [--base <ref>] [--json]` checks the whole catalog. Exit 1 on any error; 0 with only warnings or nothing (`No issues found.`); 2 when lint cannot run (unknown option, missing or invalid config, or `--base` outside a git work tree, with an unknown ref, or when git fails).

```sh
$ rulebookguard lint
error untested-rule docs/rules/billing/R-BIL-002.md active rule R-BIL-002 has no test tagging it
  hint: wrap a test in a file matched by testGlobs with "@rule R-BIL-002" and "@endrule R-BIL-002", or set the rule's status to proposed
warning context-over-budget docs/rules/clients/_context.md context "clients" has 31 rules, more than the contextBudget of 30
  hint: split the context into smaller ones, or raise contextBudget in rulebookguard.config.yaml
1 error, 1 warning
```

Format: `<severity> <code> <file>[:line] <message>`, a `hint:` line, then a count. `--json`: `{ "findings": [{ "severity", "code", "file", "line"?, "message", "hint" }], "errors", "warnings" }`.

| Severity | Code                          | Meaning                                                                                     |
| -------- | ----------------------------- | ------------------------------------------------------------------------------------------- |
| error    | `untested-rule`               | an active rule has no test tagging it                                                       |
| error    | `unknown-rule-tag`            | a test tags a rule id that does not exist                                                   |
| error    | `deprecated-rule-tag`         | a test tags a deprecated rule                                                               |
| error    | `unclosed-rule-tag`           | a `@rule` has no matching `@endrule`                                                        |
| error    | `unmatched-endrule-tag`       | an `@endrule` has no open `@rule` of the same id                                            |
| error    | `unclosed-implements-tag`     | an `@implements` has no matching `@endimplements`                                           |
| error    | `unmatched-endimplements-tag` | an `@endimplements` has no open `@implements` of the same id                                |
| error    | `unknown-implements-tag`      | code is marked as implementing a rule id that does not exist                                |
| error    | `deprecated-implements-tag`   | code is marked as implementing a deprecated rule                                            |
| error    | `implements-outside-anchors`  | an `@implements` region sits in a file its rule does not anchor                             |
| error    | `unmatched-anchor`            | an anchor glob matches no file                                                              |
| error    | `schema`                      | a config, context, rule or flow file breaks the JSON Schema                                 |
| error    | `duplicate-id`                | two rule files, or two flow files, share an id                                              |
| error    | `file-name-mismatch`          | a rule file is not named `<id>.md`                                                          |
| error    | `id-prefix-mismatch`          | a rule id does not use its context prefix, or a flow id uses a prefix not in `flowPrefixes` |
| error    | `context-mismatch`            | a `context` field does not match its directory                                              |
| error    | `missing-context-file`        | a context directory has no `_context.md`                                                    |
| error    | `missing-rules-dir`           | `rulesDir` does not exist                                                                   |
| error    | `pending-implementation`      | with `--base`: an active rule changed, but none of its regions did                          |
| error    | `invalid-rule-reference`      | `dependsOn` or `conflictsWith` names an unknown rule or itself                              |
| error    | `dependency-cycle`            | `dependsOn` links form a cycle (reported once, at its lowest id)                            |
| error    | `active-rule-conflict`        | two active rules where one lists the other in `conflictsWith`                               |
| error    | `duplicate-entity`            | two `_context.md` files, or one twice, define the same entity name                          |
| error    | `unknown-relation-entity`     | a relation starts outside its context or ends at an undefined entity                        |
| warning  | `undefined-entity`            | a rule names an entity no context defines, when its own context defines entities            |
| warning  | `deprecated-rule-reference`   | a proposed or active rule's `dependsOn` or `conflictsWith` names a deprecated rule          |
| warning  | `misplaced-marker`            | a marker sits in a comment after code on the same line, so it does not count                |
| warning  | `context-over-budget`         | a context holds more proposed and active rules than `contextBudget`                         |
| warning  | `dead-evidence`               | an `evidence` entry names a file or a symbol that no longer exists                          |
| warning  | `open-questions`              | an active rule still lists [questions for the business](#reviewing-rules-before-activation) |
| error    | `unknown-rule-in-flow`        | a flow step or precondition cites a rule that does not exist                                |
| error    | `deprecated-rule-in-flow`     | a flow step or precondition cites a deprecated rule                                         |
| error    | `untested-step`               | a flow has a `@flow` region, but a step has no `@step` in it                                |
| error    | `bad-next`                    | a step's `next` names a step the flow does not have                                         |
| error    | `duplicate-step-id`           | a flow defines a step or precondition id twice                                              |
| error    | `bad-e2e`                     | an `e2e` path does not exist, or a region sits outside the `e2e` files of its flow          |
| error    | `unclosed-flow-tag`           | a `@flow` has no matching `@endflow`                                                        |
| error    | `unmatched-endflow-tag`       | an `@endflow` has no open `@flow` of the same id                                            |
| error    | `unknown-flow-tag`            | a test marks a flow id that does not exist                                                  |
| error    | `unknown-step-tag`            | a `@step` is outside any `@flow` region, or names a step its flow does not have             |
| error    | `flow-changed`                | with `--base`: a flow's steps or preconditions changed, but none of its regions did         |
| warning  | `untested-flow`               | a flow has no `@flow` region yet                                                            |
| warning  | `unknown-actor`               | a step is done by an actor the flow does not list                                           |

An invalid config is reported as `schema` findings, with exit 2. Deprecated rules are left out of the anchor check, the context budget and dependency cycles. Tags of a rule file that fails the schema are not reported again as `unknown-rule-tag`.

**`--base <ref>`** also checks what changed against `<ref>`: a changed rule file needs a change inside one of its `@rule` … `@endrule` regions, or it is `pending-implementation`. A rule whose only changes are in its `## Decisions` section, its `## Questions for the business` section or its `evidence`, or whose status only went from `proposed` to `active`, does not count as changed. A flow that has a region and whose steps or preconditions changed needs a change inside one of its `@flow` regions, or it is `flow-changed`; its stories, title, epic and body do not count.

```sh
$ rulebookguard lint --base origin/main
error pending-implementation docs/rules/clients/R-CLI-001.md rule R-CLI-001 changed since origin/main but none of the tests tagging it changed
  hint: update or add a test inside an "@rule R-CLI-001" … "@endrule R-CLI-001" region that covers the changed rule
1 error, 0 warnings
```

<details>
<summary>How <code>--base</code> decides what changed</summary>

- Changed files: `git diff --name-only <ref>` plus untracked files, so uncommitted work counts.
- Region changes: `git diff -U0 <ref>`. An untracked test file counts whole. A deletion counts when it falls strictly inside the region.
- A change elsewhere in the test file (another test, a blank line between regions) does not count.
- An active rule no test tags is reported only as `untested-rule`.
- Only rules `active` after the change are checked: new active rules yes, `proposed` and `deprecated` no.
- Exit 1 outside a git work tree, with a ref git cannot resolve, or when git fails listing changes.

</details>

### `export`

All `export` commands take `[--out <dir>]`, relative to the current directory. Generated files carry a "Generated by" line; edit the rule instead.

| Command                        | Writes                                                                                                                                 |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `export gherkin`               | the ` ```gherkin ` blocks of every non-deprecated rule as `<out>/<context>/<id>.feature` (default `features/rules`)                    |
| `export cursor\|copilot\|kiro` | one file per active rule with anchors, scoped to its anchors (table below)                                                             |
| `export agents-md`             | an index of the active rules in `AGENTS.md`                                                                                            |
| `export kiro-agents`           | `rule-author` and `rule-miner` as [Kiro custom agents](https://kiro.dev/docs/custom-agents/) in `.kiro/agents/rulebookguard-<name>.md` |

```sh
$ rulebookguard export gherkin
features/rules/clients/R-CLI-001.feature
$ cat features/rules/clients/R-CLI-001.feature
# Generated by "rulebookguard export gherkin" from docs/rules/clients/R-CLI-001.md; edit the rule instead.
@R-CLI-001
Feature: R-CLI-001 A client document number is unique per country.

  Scenario: Duplicate document in the same country
    Given a client with document "00123" in "VE"
    When another client is created with document "123" in "VE"
    Then the creation is rejected with "document already registered"
```

<details>
<summary>Export details</summary>

**`export gherkin`**

- Each file is tagged with the rule id: run or filter a rule's scenarios with Cucumber `--tags @R-CLI-001`. These are Cucumber tags, not `@rule` regions: link step definitions with `@rule` … `@endrule`.
- `# language:` lines in blocks are dropped. With `language: es` the file starts with `# language: es` and uses `Característica:`.
- Generated files are overwritten; nothing else in the output directory is touched. A feature of a rule that was deprecated or lost its scenarios stays until you delete it.
- Nothing to write: `No rule has Gherkin scenarios.`

**`export cursor|copilot|kiro`**: files go under the rulebook root, or directly in `--out`:

| Format    | File                                                      | Scoped with                                         |
| --------- | --------------------------------------------------------- | --------------------------------------------------- |
| `cursor`  | `.cursor/rules/rulebookguard-<id>.mdc`                    | `globs`, comma-separated, with `alwaysApply: false` |
| `copilot` | `.github/instructions/rulebookguard-<id>.instructions.md` | `applyTo`, comma-separated                          |
| `kiro`    | `.kiro/steering/rulebookguard-<id>.md`                    | `inclusion: fileMatch` and `fileMatchPattern`       |

```sh
$ rulebookguard export kiro
.kiro/steering/rulebookguard-R-CLI-001.md
$ cat .kiro/steering/rulebookguard-R-CLI-001.md
---
inclusion: fileMatch
fileMatchPattern: "src/clients/**/*.go"
---

<!-- Generated by "rulebookguard export kiro" from docs/rules/clients/R-CLI-001.md; edit the rule instead. -->

**R-CLI-001:** A client document number is unique per country.

# Unique document number
…
```

- Rerun after changing rules (in CI or before committing). It overwrites generated files and removes those of rules no longer active, printing `removed <path>`.
- Only a file named after a rule id, with the generated line right after its frontmatter, is removed. If an active rule's file lacks that line, the command exits 1 before writing or removing anything.
- An active rule without anchors is skipped with a warning on stderr.
- Nothing to write: `No active rule to export.` or `No active rule with anchors to export.`
- Brace anchors expand into one pattern per option. An anchor with a literal comma in a file name cannot be written in the comma-separated formats.

**`export agents-md`**

- Writes at the rulebook root or in `--out`. `AGENTS.md` is always read and has no path scoping, so it holds each rule's id, anchors (or `no anchors`), summary and rule file, not the full text.
- The index lives between `<!-- rulebookguard:start -->` and `<!-- rulebookguard:end -->`. The rest of the file is kept; the block is appended the first time and replaced after that.
- No active rule: the block is removed, and the file too if nothing else is left (`removed AGENTS.md`).
- Anything other than one start marker followed by one end marker, or neither, exits 1 and leaves the file untouched.

**`export kiro-agents`**

- Writes under the rulebook root or directly in `--out`. Each file carries its own MCP server, pinned to the CLI version that wrote it, and the rule writing guide, so it works without the [Kiro power](#kiro). Rerun after upgrading.
- Other files in the directory are left alone. If `rulebookguard-rule-author.md` or `rulebookguard-rule-miner.md` lacks the generated line, the command exits 1 before writing anything.

</details>

### `hook`

A Claude Code hook for `PreToolUse` and `PostToolUse` events of tools that take a `file_path`, and for `SessionStart`. The [Claude Code plugin](#claude-code-plugin) wires it up. For a tool event it prints the active rules anchored to the file as additional context, under the same `hookEventName`:

```sh
$ echo '{"hook_event_name":"PostToolUse","tool_name":"Read","tool_input":{"file_path":"/repo/src/billing/invoice.go"}}' | rulebookguard hook
{"hookSpecificOutput":{"hookEventName":"PostToolUse","additionalContext":"Business rules anchored to src/billing/invoice.go (rulebookguard). …"}}
```

On `SessionStart`, in a project with a valid `rulebookguard.config.yaml` (found from the event's `cwd` up), it prints the rule impact protocol: the steps the agent follows on every task, small or large, before it plans or changes behavior (explore the rules involved, classify each behavior, never change an active rule alone, implement rule → tests → code → `lint`, close with `lint --base`). It answers for every source (`startup`, `resume`, `clear`, `compact`), so the protocol survives a compaction.

> [!NOTE]
> The hook never blocks a tool and never answers the permission prompt: with no config, a path outside the rulebook root, no active rule, another event, unreadable input or any error, it prints nothing and exits 0.

<details>
<summary>Hook details</summary>

- Reads the event JSON on stdin and takes `tool_input.file_path` (relative paths resolve against the event's `cwd`). Finds `rulebookguard.config.yaml` by walking up from that file.
- A `PostToolUse` hook on `Read` delivers the rules with the file contents, before Claude writes a change (Claude Code requires reading a file before editing it).
- Before an `Edit` or a `MultiEdit` (a `PreToolUse` event with that `tool_name`) the read already carried the texts, so it only names the rules (id, context, summary, rule file and lines) and ends with a pointer to `rules_show`.
- Each rule comes with its id, context, summary, rule file, the lines of its `@implements` regions and evidence in that file, and full text. Above 10,000 characters only summaries are listed, with a pointer to `rulebookguard show <id>`.
- The header follows `language`.

</details>

### `mcp`

`mcp [--project <dir>]`: an [MCP](https://modelcontextprotocol.io) server over stdio with read-only tools. The rulebook is found from `--project` (default: the current directory). Without `--project`, when no `rulebookguard.config.yaml` is found from the current directory up, each tool call uses the first [root](https://modelcontextprotocol.io/specification/2025-06-18/client/roots) the client offers that has one, so a single global entry works for every project of a client that starts servers outside the workspace. Every tool also takes an optional `project`, the workspace folder, which wins over all of that: Kiro starts a power's server in the power's folder and offers no roots, so there the agent passes it. Without `project`, `rules_for` given an absolute path uses the rulebook that holds the file. When no rulebook is found and neither `project` nor `--project` was given, the error adds a line asking for `project`.

| Tool             | Input                                                  | Answers                                                        |
| ---------------- | ------------------------------------------------------ | -------------------------------------------------------------- |
| `rules_for`      | `path`: absolute, or relative to the project directory | what `rulebookguard for <path> --json` prints (file or folder) |
| `rules_show`     | `id`: a rule id                                        | what `rulebookguard show <id> --json` prints                   |
| `contexts`       | none                                                   | what `rulebookguard contexts --json` prints                    |
| `rules_list`     | `context`?, `status`?                                  | what `rulebookguard list --json` prints with those options     |
| `rules_search`   | `text`, `context`?                                     | what `rulebookguard search <text> --json` prints               |
| `rules_affected` | `paths`?, `searches`?: lists of files and texts        | what `rulebookguard affected --json` prints with those options |
| `flows_list`     | `epic`?, `actor`?, `status`?, `report`?                | what `rulebookguard flows --json` prints with those options    |
| `flows_show`     | `id`: a flow id                                        | what `rulebookguard flow show <id> --json` prints              |
| `flows_status`   | `id`, `report`?: a Playwright JSON report              | what `rulebookguard flow status <id> --json` prints            |
| `lint`           | `base`?: a git ref                                     | what `rulebookguard lint --json` prints, with `--base` if set  |

The server's `instructions` carry the same rule impact protocol as the `SessionStart` hook, for clients without hooks; they apply when the workspace has a `rulebookguard.config.yaml`.

Every tool takes `project`? besides the input above. A failing command answers a tool error with the CLI's message, for example `Unknown rule id "R-NOPE-001". Run "rulebookguard list" to list them.` Lint findings are data: `lint` fails only when lint cannot run.

### `site`

> [!IMPORTANT]
> The site commands need a separate package (Astro, Node.js 22.23.4 or later):
>
> ```sh
> npm install --save-dev rulebookguard @rulebookguard/site
> ```
>
> Without it they exit 1 with `The site commands need the @rulebookguard/site package. Install it next to rulebookguard: npm install --save-dev @rulebookguard/site`. One-off: `npx -p rulebookguard@0.20.0 -p @rulebookguard/site@0.20.0 rulebookguard site:run`.

| Command                                                                     | What it does                                                                                                               |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `site:generate [--out <dir>] [--base <path>] [--report <file>]` (or `site`) | builds a read-only [Astro Starlight](https://starlight.astro.build) site into `--out` (default `site`) and prints the path |
| `site:run [--out <dir>] [--base <path>] [--port <n>] [--report <file>]`     | builds, then serves `--out` on `127.0.0.1` (port 4321, or `--port`) until Ctrl+C                                           |

```sh
$ rulebookguard site:generate --out public/rules --base /rules
public/rules

$ rulebookguard site:run
site
Serving site at http://127.0.0.1:4321/ (Ctrl+C to stop)
```

- Open it from disk or publish it as is (for example GitHub Pages). Use `--base` when served from a sub-path.
- `site:run`: unknown paths get the 404 page; a taken port exits 1 before building.
- `--report`: a Playwright JSON report whose results the flow pages show, as `flow status --report` does.

> [!WARNING]
> `site` replaces `--out` only when it is empty or was written by an earlier `site`. Any other non-empty directory exits 1, untouched. Add the output directory to `.gitignore` unless you mean to commit it.

<details>
<summary>What the site shows</summary>

- **Home:** a diagram of the domain contexts, each with its summary and rule counts per status, linked by the [relations](#context-model) that cross from one domain to another; the crosscutting contexts in their own section; and the contexts table.
- **A page per context** with its description; a diagram of its entities, the entities of other contexts its relations touch (grey) and every relation from or to them, with an entity table; and its rules in sections by `group`, or by their first entity. What is `origin: extracted` is drawn dashed, as not validated yet. A page with a diagram has no table of contents, so the diagram gets the full width; in a narrow window it shrinks to fit, never scrolls.
- **All rules:** one table filterable by text, context and status.
- **A page per rule:** summary, status, entities, rule file, supersedes chain both ways, origin (an `extracted` rule still `proposed` is flagged as not validated by the business yet), evidence with `file:line-endLine`, text, anchors and matched files, tagging tests, and the rule file's git history.
- **All flows** (when there are [flows](#flows)): one table filterable by text, epic, actor and state.
- **A page per flow:** state, epic, actors, test regions and report; the route as a diagram, each step colored by its state and linked to its detail; the preconditions; and each step with its screen, action, what the user sees (placeholders highlighted), rules, stories, next steps, and its `@step` markers with the test result.
- Rule pages list the flows and steps that cite the rule.
- **Health:** the `lint` findings at build time.
- Full-text search (Pagefind).

The interface follows `language`. The site is a view: edit rules in their files, through pull requests.

</details>

## Configuration

`rulebookguard.config.yaml` at the repository root. Commands find it by walking up from the current directory; catalog paths are relative to its directory.

```yaml
schema: 1
testGlobs: ['src/**/*.test.ts', 'tests/**/test_*.py']
language: es
```

| Key             | Required | Default      | Meaning                                                                                       |
| --------------- | -------- | ------------ | --------------------------------------------------------------------------------------------- |
| `schema`        | yes      | —            | config schema version (`1`)                                                                   |
| `testGlobs`     | yes      | —            | files scanned for `@rule` tags; `[]` is valid but finds no tags                               |
| `rulesDir`      | no       | `docs/rules` | where the contexts live                                                                       |
| `contextBudget` | no       | `30`         | `lint` warns when a context holds more rules                                                  |
| `language`      | no       | `en`         | `en` or `es`: language of the text rulebookguard generates (0.1.1+; older versions reject it) |
| `flowsDir`      | no       | `docs/flows` | where the [flows](#flows) live (0.20+)                                                        |
| `flowPrefixes`  | no       | —            | the flow id prefixes allowed, each with a description: `{ AGE: Scheduling }` (0.20+)          |

Unknown fields are rejected. The JSON Schemas ship under `rulebookguard/schemas/v1/`.

<details>
<summary>What <code>language</code> covers</summary>

It covers the `new` template, the hook context, the site, and every message printed once the config is loaded (lint findings, errors, warnings, headers, and the `message` of `--json` output). Lint codes, JSON keys and values such as `active` stay in English. So do `--help`, argument errors and the findings of an invalid config file, which come before the config is read. Rule content is never checked for language.

</details>

<details>
<summary>How files are listed</summary>

- Inside a git work tree: `git ls-files --cached --others --exclude-standard`, so anything in `.gitignore` (`dist/`, `coverage/`, caches) is never matched. Files inside submodules are listed too.
- A submodule path that is a symlink, or resolves outside the rulebook root, is skipped. A symlinked test file is scanned only when its target is inside the rulebook root.
- A submodule that cannot be listed prints `warning: could not list files of submodule "<path>" (<reason>); skipping it.` and the rest is kept.
- Outside git, or when the rulebook root is git-ignored, the whole tree is walked, skipping `.git` and `node_modules`.
- If git fails (missing from `PATH`, dubious ownership), commands print one warning on stderr and walk the tree.

</details>

## CI recipe

`rulebookguard init --ci` writes this as `.github/workflows/rulebookguard.yml`. `fetch-depth: 0` makes the base branch available.

```yaml
name: rules
on: pull_request

jobs:
  rulebookguard:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7.0.1
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v6
        with:
          node-version: 22
      - run: npx --yes rulebookguard@0.20.0 lint --base origin/${{ github.base_ref }}
```

> [!TIP]
> Keep the version pinned, or run it from your lockfile, so a new release never changes CI results by itself.

## AI agents

### Claude Code plugin

```sh
claude plugin marketplace add JuanCJR/rulebookguard
claude plugin install rulebookguard@rulebookguard
```

Or, in Claude Code 2.1.275 or later: `/plugin install rulebookguard --marketplace JuanCJR/rulebookguard`.

The plugin in [`rulebookguard/`](rulebookguard) provides:

| Piece                                | What it does                                                                                                                                                                                                                                                        |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hooks                                | run `rulebookguard hook` at every session start (the rule impact protocol), after every `Read`, and before every `Write`, `Edit` and `MultiEdit` (an edit gets the rule names only)                                                                                 |
| MCP server                           | the [`mcp`](#mcp) tools, for files Claude has not opened and for working on the rulebook                                                                                                                                                                            |
| Skill `rulebookguard:rules`          | the rule impact protocol on every task: explore the rules involved, classify each behavior (covered, new `proposed` rule, not a rule), ask before changing an active rule, implement rule → tests → code → `lint`, close with `lint --base` and the rules touched   |
| Skill `rulebookguard:rule-writing`   | the shared writing guide: one verifiable behavior, a one-line business summary, Gherkin, `origin` and `evidence` for extracted rules, `## Decisions`                                                                                                                |
| Skill `rulebookguard:rule-implement` | [implements the rules the code does not do yet](#implementing-pending-rules): pending decisions and untested proposed rules, one at a time, tests → code → `lint`                                                                                                   |
| Skill `rulebookguard:rule-review`    | [reviews proposed rules with the user](#reviewing-rules-before-activation) before activation: one question at a time, confirmations in a batch, each answer kept verbatim under `## Decisions`                                                                      |
| Skill `rulebookguard:flow-map`       | maps a feature as a [flow](#flows): the steps from the epic, its stories and the rules, and how to mark the E2E test with `@flow` and `@step`, with what the pilot taught (a login per actor, selectors by role, idempotent steps, relative dates, a seed scenario) |
| Skill `rulebookguard:flow-review`    | reviews whether a flow is closed: its status with or without a report, each pending step in business words, and the seed scenario and test practices                                                                                                                |
| Agent `rulebookguard:rule-miner`     | lifts rules existing code enforces into `proposed` rules, one context at a time. Ask: "use rule-miner on the clients context"                                                                                                                                       |
| Agent `rulebookguard:rule-author`    | plans the rule changes a feature needs, stops for approval, then writes them. Ask: "use rule-author for this feature: …"                                                                                                                                            |

The plugin runs the project's own `node_modules/rulebookguard` (in the project directory or a parent) when its version is at least the plugin's; otherwise `npx rulebookguard@<plugin version>`, which needs Node.js and network the first time. In a rulebookguard checkout it runs the built `dist/cli.mjs` (from `vp pack`). Any hook failure, including a timeout, lets the tool go ahead without rules.

<details>
<summary>What the agents do and never do</summary>

**rule-miner** writes `proposed` rules with `origin: extracted`, evidence as `path symbol`, and questions for the business, through `rulebookguard new`. It traces every flow of the context from entry points to persistence first, and its report starts with those flows. It also describes the context's [model](#context-model) in `_context.md`: the entities and relations the code enforces, with `origin: extracted` and evidence, and `kind: crosscutting` for a context that serves all the others. It checks existing rules to avoid duplicates, stays within `contextBudget`, wraps tests that already verify a rule in `@rule` … `@endrule`, and finishes only when `lint` has no errors of its own. It never activates or edits existing rules, and does not edit production code: it suggests enforcing lines and adds `@implements` … `@endimplements` markers only when asked. A person reviews the diff and activates what holds.

**rule-author** writes nothing by default. It reads the rulebook by levels and returns a plan: new rules with Gherkin, changed rules as diffs, deprecations, the [context model](#context-model) changes, conflicts with active rules, test skeletons and open questions. Called again with the approved plan, it writes new rules as `proposed` through `rulebookguard new`, applies the approved diffs, and finishes when `lint` has no errors of its own. Tests and code come after, as the `rules` skill says.

</details>

### Kiro

Keep `rulebookguard.config.yaml` at the Kiro workspace root: Kiro reads `.kiro/` from there, and steering patterns are relative to the rulebook root.

| Piece                                      | What it gives Kiro                                                                                                   | How to get it                      |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| [Steering files](#export)                  | the active rules of the files it works on                                                                            | `rulebookguard export kiro`        |
| Power in [`rulebookguard/`](rulebookguard) | the `rules`, `rule-writing`, `rule-review`, `rule-implement`, `flow-map` and `flow-review` skills and the MCP server | import it from GitHub              |
| [Custom agents](#export)                   | `rule-author` and `rule-miner`                                                                                       | `rulebookguard export kiro-agents` |

To install the power: Powers panel → **Add Custom Power** → **Import power from GitHub**, with `https://github.com/JuanCJR/rulebookguard/tree/v0.20.0/rulebookguard`. Kiro names the power after the last segment of that URL, `rulebookguard`; **Import power from a folder** with a clone of the `rulebookguard` folder works too. Its MCP server runs `npx --yes rulebookguard@0.20.0 mcp` (needs Node.js and network the first time). Kiro starts it in the power's own folder and offers it no workspace roots, so each tool takes a `project` argument with the workspace folder, which the `rules` skill tells the agent to pass, and `rules_for` finds the rulebook of an absolute file path by itself. If the tools still answer `No rulebookguard.config.yaml in ...`, add the same entry, without `--project`, to the workspace `.kiro/settings/mcp.json`: Kiro starts workspace servers in the first workspace folder. There is no Kiro hook: steering files already deliver the rules.

> [!NOTE]
> Kiro CLI V1 and V2 do not load `fileMatch` steering files automatically; use `rulebookguard export agents-md` there. Powers are listed for CLI V3. A custom agent reads steering files only if its `resources` include `file://.kiro/steering/**/*.md`.

<details>
<summary>Example prompts</summary>

Prompts work in any language. Naming the agent (`rule-miner`, `rule-author`) hands the task to it.

**Adopting rulebookguard in an existing project** — map first, then one context at a time:

- "Map this repository into rulebookguard contexts: list the business domains under `src/`, propose a context name and id prefix for each, and run `rulebookguard init` for the first one. Do not write rules yet."
- "Use rule-miner on the clients context."
- "Use rule-miner on the billing context, and mark the code that enforces each rule with `@implements`."

Then say "review the questions of the clients rules with me": the agent asks them [one at a time](#reviewing-rules-before-activation), records each answer under `## Decisions`, and asks once which ready rules to set `active`.

**Before a change:**

- "Use rule-author for this feature: clients who register online can be created without a phone number."
- "Which business rules apply to `src/billing/invoice.ts`, and which of them have no test?"
- "List the rules my branch touches against origin/main, and tell me which ones changed without a change in their tests."
- "List the open questions for the business in the proposed rules of the clients context, grouped by rule."

**After the code moves** (`lint` reports `dead-evidence` and `unmatched-anchor`):

- "Run `rulebookguard lint` and fix every `dead-evidence` warning: find where each symbol moved or what it was renamed to, and update the evidence entry. Do not change the rule text."
- "We moved `src/clients` to `src/customers`. Update the anchors and the evidence of the clients rules, then run lint until no `unmatched-anchor` or `dead-evidence` is left."
- "Rewrite every evidence entry written as `path:line` in the rulebook as `path symbol`, naming the function, method or test at that line."
- "Replace the `@implements` markers in `src/` with evidence entries on their rules: for each region, add the enclosing symbol as `path symbol` to the rule's evidence, then remove both marker lines. Show me the diff before removing anything."

**Upgrading:**

- "Read the Upgrading notes of rulebookguard between our version and the latest one, and tell me what they change for this repository before touching anything."
- "Upgrade rulebookguard to the latest version following the Upgrading section of its README: bump every pinned version, apply the notes of each version in between, and run lint."

</details>

## Upgrading

1. **Read the notes** below for every version between yours and the new one.
2. **Bump every pinned version**: `rulebookguard@<version>` in `npx` commands in CI (`.github/workflows/rulebookguard.yml` when `init --ci` wrote it) and scripts, and the `rulebookguard`, `@rulebookguard/site` and `@rulebookguard/symbols` dev dependencies, which must share the version:

   ```sh
   npm install --save-dev rulebookguard@<version> @rulebookguard/symbols@<version>
   ```

3. **Update the agents.** Claude Code: `claude plugin marketplace update rulebookguard`, then `claude plugin update rulebookguard@rulebookguard`, and restart. The update covers one installation scope, the project's when run inside it: repeat it with `--scope user` or `--scope project` for every scope the plugin is installed in, or an older copy keeps loading. Kiro: remove the power and import it again from the URL of the new tag, and rerun `rulebookguard export kiro-agents`.
4. **Regenerate exported files** you commit (`export gherkin`, `export cursor|copilot|kiro`, `export agents-md`).
5. **Run `rulebookguard lint`** and fix what it reports. New warnings never change the exit code.

| Version | What to do                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0.20    | Nothing required. New: [flows](#flows) in `docs/flows`, the `flows`, `flow show` and `flow status` commands, the `flows_list`, `flows_show` and `flows_status` MCP tools, flow pages in the site (`--report`), flows in `impact`, and the `flow-map` and `flow-review` skills: update the Claude Code plugin and the Kiro power to get them. Move every rulebookguard you run (CLI, MCP, CI) to 0.20 before committing `flowsDir` or `flowPrefixes`: older versions reject those keys. A rulebook without flows lints as before.                                                               |
| 0.19    | Update the Claude Code plugin (each scope it is installed in: `claude plugin update rulebookguard@rulebookguard --scope <user\|project>`) and the Kiro power. New: the `rule-implement` skill [implements pending rules](#implementing-pending-rules). A decision is now closed by a later one that names it (`implements D1`).                                                                                                                                                                                                                                                                |
| 0.18    | Check CI scripts that read the exit code of `lint`: it now exits 2, not 1, when it cannot run (an invalid config, an unknown `--base` ref, `--base` outside a git work tree). Findings still exit 1. New warnings: `deprecated-rule-reference` and `misplaced-marker` (an `@rule` or `@implements` marker in a comment after code is ignored). Deprecated rules no longer need anchors and no longer count toward the anchor budget. `lint --base` ignores a rule change only to its `## Decisions`, its `## Questions for the business`, its evidence, or its status from proposed to active. |
| 0.17    | Update the Claude Code plugin and the Kiro power, and rerun `rulebookguard export kiro-agents`. New: the `rule-review` skill [reviews proposed rules with the user](#reviewing-rules-before-activation) and keeps each answer under `## Decisions`. Start it with `/rulebookguard:rule-review <context>`. The rule impact protocol now asks for this review before any activation. `lint` adds the `open-questions` warning on active rules that still list questions for the business; it never fails a run.                                                                                  |
| 0.16    | Update the Claude Code plugin and the Kiro power. Agents now get a rule impact protocol at the start of every session (a `SessionStart` hook) and in the MCP server instructions, and the `rules` skill runs it on every task. New: the `affected` command and the `rules_affected` MCP tool.                                                                                                                                                                                                                                                                                                  |
| 0.15.2  | Reinstall the Kiro power from GitHub: Powers panel → **Add Custom Power** → **Import power from GitHub**, with `https://github.com/JuanCJR/rulebookguard/tree/v0.15.2/rulebookguard`, and remove the power named `plugin` if you imported the old folder. The repository folder `plugin/` is now `rulebookguard/`, so Kiro names the power `rulebookguard`.                                                                                                                                                                                                                                    |
| 0.15.1  | Update the Kiro power. Its tools now find the rulebook: they take a `project` argument with the workspace folder, which the `rules` skill tells the agent to pass. The missing config error now reads `No rulebookguard.config.yaml in <dir> or any parent directory.` instead of `... not found in ...`: update anything that matches the old text.                                                                                                                                                                                                                                           |
| 0.15    | Nothing required. Optionally describe each context's [model](#context-model) in `_context.md`, or let `rule-miner` do it; the site then draws it. Move every rulebookguard you run (CLI, MCP, CI) to 0.15 before committing a `_context.md` that uses `kind`, `entities` or `relations`: older versions reject those fields. The site's home and context pages now show diagrams and list rules in sections.                                                                                                                                                                                   |
| 0.14    | Nothing required. Without `--project`, `mcp` also finds the rulebook in the client roots, so clients that start servers outside the workspace (Kiro) can drop a hardcoded `--project`.                                                                                                                                                                                                                                                                                                                                                                                                         |
| 0.13.1  | Skip 0.13.0 (published by hand by mistake, without provenance and locked dependencies): upgrade to 0.13.1.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 0.13    | Nothing required. [Evidence](#evidence) now resolves to lines and `lint` warns `dead-evidence`. Optionally install `@rulebookguard/symbols`, fix `dead-evidence`, and rewrite `path:line` entries as `path symbol`. `@implements` markers keep working.                                                                                                                                                                                                                                                                                                                                        |
| 0.9     | A `@rule` marker counts only on a line that starts with a comment. Move markers in test names, strings or after code to their own comment line, or those rules report `untested-rule`.                                                                                                                                                                                                                                                                                                                                                                                                         |
| 0.7     | Close each `@rule <ID>` with `@endrule <ID>` after the test that proves it; `lint --base` needs a change inside a region of each changed rule.                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 0.5     | Install `@rulebookguard/site` next to `rulebookguard` to keep using `site:generate` and `site:run`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

0.10, 0.11 and 0.12 need no action.
