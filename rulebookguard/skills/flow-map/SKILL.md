---
name: flow-map
description: How to map a feature as a rulebookguard flow - the end-to-end route a user walks for the feature to count as done, with the actor, screen, action, visible result, rules and stories of each step - and how to mark its E2E test with @flow and @step. Use when the user asks to map, write or update a flow, to define when a feature is done, or to start the E2E test of a feature or an epic.
---

# Mapping a flow (rulebookguard)

A flow is the route, from start to end, that has to work for a feature to be done: who acts, on which screen, what they do, what they see, and which step comes next. Each step cites the rules that govern it and the stories that build it. A flow is **closed** when its E2E test walks every step and passes.

Flows live in `flowsDir` (`docs/flows` by default), one Markdown file per flow, with any file name. Run `rulebookguard flows` to list them.

Where a step below gives a `rulebookguard` command and no MCP tool does the same, run it from the shell as `rulebookguard.mjs <command>` (on PATH in Claude Code while the plugin is enabled); if that is not found, as `npx rulebookguard <command>`.

## 1. Gather the feature

- The goal of the user, in one line: it becomes the `title`.
- The epic and its stories. When a Jira connector is available, read the epic and its child stories there; otherwise ask the user for them. Jira is only read here: rulebookguard never calls it.
- The rules: `rules_affected` with the screens and key words of the feature, then `rules_show` on each. A step that needs a rule that does not exist yet gets one proposed with the `rules` skill, not invented in the flow.
- The actors, in business words ("Coordinator", "Desk operator"), never role codes.

## 2. Write the flow file

Start from a free file name such as `docs/flows/scheduling.md`. The id is `F-<PREFIX>-<NNN>`, and the prefix must be one declared in `flowPrefixes` in `rulebookguard.config.yaml`; when it is missing, ask the user to add it, usually the prefix of the main rule context.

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
    sees: The order is «Pending scheduling», out of the «To assign» queue
    rules: [R-AGE-001]
    stories: [KAN-443]
    next: [S2, S5]
---
```

- `preconditions` is the configuration the flow needs before S1 (a setting, a catalog entry). It is checked by rules, not by steps.
- `does` is one action in the words of the user. `sees` is what the screen shows after it, with the text the user reads; mark values that change on every run as `{placeholders}` (`«Ticket {number} created»`).
- `next` lists the steps that can follow, so branches are allowed. Leave it out on the last step.
- `e2e` is optional: a path or a list of the test files that walk the flow. Set it only when those files are outside `testGlobs`, or to say that only those files count.
- The body is free prose about the flow. Do not repeat the steps in a table: the site draws the route and the table from the frontmatter.

Run `rulebookguard lint` until it reports no error in the flow: unknown or deprecated rules, a `next` that is not a step, duplicated step ids and actors outside `actors` are reported there.

## 3. Mark the E2E test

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

- One `@flow` … `@endflow` region per flow, around the tests that walk it, with a `@step Sn` comment before the code of each step. A step that two tests walk can be marked in both.
- `lint` reports an `untested-step` error for a step with no `@step` once the flow has a region, and only an `untested-flow` warning before that, so the flow can be written before its test.

Write these tests so that anyone can run them, as many times as needed:

- **One browser context per actor**, each logging in with its own user. A session shared across actors breaks when refresh tokens rotate: the second actor logs the first out.
- **Selectors by role and accessible name**, with the text the user sees (`getByRole('button', { name: 'Assign to me' })`). Read the accessibility tree of the screen and write the test from it, rather than with Playwright's planner and generator, whose tests are less steady.
- **Idempotent steps**: the test must pass twice in a row on the same seed. Create what it needs with unique names, and never depend on what a previous run left.
- **Dates relative to today**, in the time zone of the business, never fixed dates.
- **A seed scenario per feature**: the data the flow starts from (users per actor, the configuration of the preconditions) lives in the QA seed, so anyone can run the flow locally.

## 4. Check the state

`rulebookguard flow status <id>` prints each precondition and step as ready, untested, or citing proposed rules. With a Playwright JSON report (`--report results.json`, from `--reporter=json`), it adds whether the test of each step passed, failed, was skipped or did not run. E2E tests usually run locally or nightly, so the status without a report is the everyday view. When the flow is ready to close, review it with the `flow-review` skill.
