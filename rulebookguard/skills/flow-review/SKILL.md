---
name: flow-review
description: How to review whether a rulebookguard flow is closed - read its status with or without a Playwright report, explain each pending step in business words, check the seed scenario and the test practices, and agree with the user on what is left. Use when the user asks whether a feature or epic is done, to review or close a flow, before closing an epic, or when lint reports untested-step or untested-flow.
---

# Reviewing a flow (rulebookguard)

A feature is done when its flow is closed: every precondition and step is ready, and the E2E test that walks the flow passes. This review tells the user, in their words, how far the flow is from that, and agrees on what is left. Run it in the conversation with the user.

Where a step below gives a `rulebookguard` command and no MCP tool does the same, run it from the shell as `rulebookguard.mjs <command>` (on PATH in Claude Code while the plugin is enabled); if that is not found, as `npx rulebookguard <command>`.

## 1. Pick the flow

- When the user names a flow id, review it. When they name an epic, find its flows with `rulebookguard flows --epic <KEY>` (or the `flows_list` tool).
- When they name nothing, list the flows that are not closed, with their state and ready steps, and ask which one to review.

## 2. Read the state

Run `rulebookguard flow status <id>` (or `flows_status`). If the user has a Playwright JSON report of a recent run, pass it with `--report`; ask for one when the flow looks ready but no run was given. Without a report the status still says which steps have no test and which cite proposed rules: E2E tests run locally or nightly, so do not block the review on a run.

Then run `rulebookguard lint` and keep the findings on this flow and its test files.

## 3. Explain each pending item

Report the flow state first (closed, failing tests, pending steps, proposed rules), then one line per item that is not ready, in this order:

1. **Failing tests:** the step, the test and what it checks in business words. Offer to look at the trace before touching the test.
2. **Steps without a test (untested):** the step and what is missing: the `@step` marker, or the test code for that step.
3. **Proposed rules:** the step, the rule id and its summary. They are activated with the `rule-review` skill, never here.
4. **Skipped or not run:** the step and its test, and ask whether that was on purpose.

Write what the user does and sees, not selectors or file names; give the file and line in parentheses.

## 4. Check what is easy to miss

- **Seed scenario:** the feature needs a scenario in the QA seed with a user per actor and the configuration of the preconditions. If there is none, say so as a pending item: without it nobody else can run the flow.
- **One login per actor:** each actor uses its own browser context and user; a shared session breaks when refresh tokens rotate.
- **Selectors by role and accessible name**, with the visible text.
- **Idempotent steps:** the test can run twice in a row on the same seed.
- **Dates relative to today** in the business time zone.
- **The `sees` of each step** matches what the test asserts, with `{placeholders}` for values that change on each run.

Report each one that fails as a pending item with a concrete fix.

## 5. Agree on what is left

Ask once whether the pending items are right and which ones to do now. Changing the route of the flow (adding, removing or reordering steps) is a product decision: confirm it with the user before editing the flow, and update its test in the same change. `lint --base <branch>` reports `flow-changed` when the steps or preconditions changed but no line of its `@flow` regions did.

When nothing is pending and the report shows every step passing, say the flow is closed. When the user tracks the epic in Jira and a connector is available, offer to comment the result there; rulebookguard itself never writes to Jira.
