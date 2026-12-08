import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { toRepoPath } from '../catalog/files.ts';
import { flowMarkers, scanFlowMarkers } from '../catalog/flows.ts';
import {
  changedLines,
  fileAtRef,
  gitFailureReason,
  type ChangeSet,
  type LineSpan,
} from '../catalog/git.ts';
import type { Catalog } from '../catalog/load.ts';
import type { FlowTagScan, TagScan } from '../catalog/tags.ts';
import { flowMessages, type FlowMessages } from '../flow-messages.ts';
import { flowE2eFiles } from '../format/flow.ts';
import { splitFrontmatter } from '../format/frontmatter.ts';
import type { FlowDoc } from '../format/types.ts';
import { messages } from '../messages.ts';
import { CliError } from './io.ts';
import type { LintFinding } from './lint.ts';

/** The lint findings about flows and their markers. */
export async function flowFindings(
  catalog: Catalog,
  testScan: TagScan,
  successors: Map<string, string>,
): Promise<{ findings: LintFinding[]; scan: FlowTagScan }> {
  const scan = await scanFlowMarkers(catalog, testScan);
  const text = flowMessages(catalog.config.language);
  const findings: LintFinding[] = [];
  for (const { code, id, file, line } of scan.problems) {
    switch (code) {
      case 'unclosed-flow-tag':
        findings.push({
          ...error(code, file, text.unclosedFlowTag(id), text.unclosedFlowTagHint(id)),
          line,
        });
        break;
      case 'unmatched-endflow-tag':
        findings.push({
          ...error(code, file, text.unmatchedEndflowTag(id), text.unmatchedEndflowTagHint(id)),
          line,
        });
        break;
      case 'step-outside-flow':
        findings.push({
          ...error('unknown-step-tag', file, text.stepOutsideFlow(id), text.stepOutsideFlowHint),
          line,
        });
        break;
    }
  }
  const known = new Set([...catalog.flows.map((flow) => flow.id), ...catalog.invalidFlowIds]);
  for (const [id, regions] of scan.regions) {
    if (known.has(id)) {
      continue;
    }
    for (const { file, line } of regions) {
      findings.push({
        ...error('unknown-flow-tag', file, text.unknownFlowTag(id), text.unknownFlowTagHint),
        line,
      });
    }
  }
  const status = new Map(catalog.rules.map((rule) => [rule.id, rule.status]));
  for (const flow of catalog.flows) {
    findings.push(...ruleFindings(flow, status, successors, text));
    findings.push(...structureFindings(flow, text));
    findings.push(...(await e2eFindings(catalog, flow, scan, text)));
    findings.push(...markerFindings(flow, scan, text));
  }
  const misplacedText = messages(catalog.config.language);
  for (const { file, line, marker, id } of scan.misplaced) {
    findings.push({
      severity: 'warning',
      code: 'misplaced-marker',
      file,
      line,
      message: misplacedText.misplacedMarker(marker, id),
      hint: misplacedText.misplacedMarkerHint,
    });
  }
  return { findings, scan };
}

function ruleFindings(
  flow: FlowDoc,
  status: Map<string, string>,
  successors: Map<string, string>,
  text: FlowMessages,
): LintFinding[] {
  const findings: LintFinding[] = [];
  const places = [
    ...(flow.preconditions ?? []).map((item) => ({
      place: text.place('precondition', item.id),
      rules: item.rules,
    })),
    ...flow.steps.map((item) => ({ place: text.place('step', item.id), rules: item.rules })),
  ];
  for (const { place, rules } of places) {
    for (const rule of rules ?? []) {
      const ruleStatus = status.get(rule);
      if (ruleStatus === undefined) {
        findings.push(
          error(
            'unknown-rule-in-flow',
            flow.file,
            text.unknownRuleInFlow(flow.id, place, rule),
            text.unknownRuleInFlowHint(rule),
          ),
        );
      } else if (ruleStatus === 'deprecated') {
        findings.push(
          error(
            'deprecated-rule-in-flow',
            flow.file,
            text.deprecatedRuleInFlow(flow.id, place, rule),
            text.deprecatedRuleInFlowHint(rule, successors.get(rule)),
          ),
        );
      }
    }
  }
  return findings;
}

function structureFindings(flow: FlowDoc, text: FlowMessages): LintFinding[] {
  const findings: LintFinding[] = [];
  const seen = new Set<string>();
  for (const { id } of [...(flow.preconditions ?? []), ...flow.steps]) {
    if (seen.has(id)) {
      findings.push(
        error(
          'duplicate-step-id',
          flow.file,
          text.duplicateStepId(flow.id, id),
          text.duplicateStepIdHint,
        ),
      );
    }
    seen.add(id);
  }
  const steps = new Set(flow.steps.map((step) => step.id));
  for (const step of flow.steps) {
    for (const next of step.next ?? []) {
      if (!steps.has(next)) {
        findings.push(
          error('bad-next', flow.file, text.badNext(flow.id, step.id, next), text.badNextHint),
        );
      }
    }
    if (!flow.actors.includes(step.actor)) {
      findings.push({
        severity: 'warning',
        code: 'unknown-actor',
        file: flow.file,
        message: text.unknownActor(flow.id, step.id, step.actor),
        hint: text.unknownActorHint,
      });
    }
  }
  return findings;
}

async function e2eFindings(
  catalog: Catalog,
  flow: FlowDoc,
  scan: FlowTagScan,
  text: FlowMessages,
): Promise<LintFinding[]> {
  const e2e = flowE2eFiles(flow).map(toRepoPath);
  if (e2e.length === 0) {
    return [];
  }
  const findings: LintFinding[] = [];
  for (const path of e2e) {
    if (!(await isFile(join(catalog.root, path)))) {
      findings.push(
        error('bad-e2e', flow.file, text.badE2eMissing(flow.id, path), text.badE2eMissingHint),
      );
    }
  }
  for (const { file, line } of scan.regions.get(flow.id) ?? []) {
    if (!e2e.includes(file)) {
      findings.push({
        ...error(
          'bad-e2e',
          file,
          text.badE2eOutside(flow.id, file),
          text.badE2eOutsideHint(flow.id),
        ),
        line,
      });
    }
  }
  return findings;
}

function markerFindings(flow: FlowDoc, scan: FlowTagScan, text: FlowMessages): LintFinding[] {
  const { regions, steps } = flowMarkers(flow, scan);
  if (regions.length === 0) {
    return [
      {
        severity: 'warning',
        code: 'untested-flow',
        file: flow.file,
        message: text.untestedFlow(flow.id),
        hint: text.untestedFlowHint(flow.id),
      },
    ];
  }
  const findings: LintFinding[] = [];
  const ids = new Set(flow.steps.map((step) => step.id));
  for (const { file, line, id } of steps) {
    if (!ids.has(id)) {
      findings.push({
        ...error(
          'unknown-step-tag',
          file,
          text.unknownStepTag(flow.id, id),
          text.unknownStepTagHint(flow.id),
        ),
        line,
      });
    }
  }
  const marked = new Set(steps.map((step) => step.id));
  for (const step of flow.steps) {
    if (!marked.has(step.id)) {
      findings.push(
        error(
          'untested-step',
          flow.file,
          text.untestedStep(flow.id, step.id),
          text.untestedStepHint(flow.id, step.id),
        ),
      );
    }
  }
  return findings;
}

/**
 * With `--base`: a flow whose steps or preconditions changed needs a changed line inside one of
 * its `@flow` regions. New flows and flows with no test yet are left to untested-flow.
 */
export async function flowChanged(
  catalog: Catalog,
  scan: FlowTagScan,
  base: string,
  changed: ChangeSet,
): Promise<LintFinding[]> {
  const text = flowMessages(catalog.config.language);
  const changedSet = new Set(changed.files);
  const findings: LintFinding[] = [];
  const lines = new Map<string, LineSpan[]>();
  for (const flow of catalog.flows) {
    if (!changedSet.has(flow.file) || changed.untracked.has(flow.file)) {
      continue;
    }
    const { regions } = flowMarkers(flow, scan);
    if (regions.length === 0) {
      continue;
    }
    const before = await fileAtRef(catalog.root, base, flow.file);
    if (
      before === undefined ||
      (await walkedPart(join(catalog.root, flow.file))) === walkedSource(before, flow.file)
    ) {
      continue;
    }
    let touched = false;
    for (const region of regions) {
      if (!lines.has(region.file)) {
        lines.set(region.file, await regionLines(catalog, base, changed, changedSet, region.file));
      }
      if (
        (lines.get(region.file) ?? []).some(
          ([start, end]) => start <= region.endLine && end >= region.line,
        )
      ) {
        touched = true;
        break;
      }
    }
    if (!touched) {
      findings.push(
        error(
          'flow-changed',
          flow.file,
          text.flowChanged(flow.id, base),
          text.flowChangedHint(flow.id),
        ),
      );
    }
  }
  return findings;
}

async function regionLines(
  catalog: Catalog,
  base: string,
  changed: ChangeSet,
  changedSet: Set<string>,
  file: string,
): Promise<LineSpan[]> {
  if (!changedSet.has(file)) {
    return [];
  }
  if (changed.untracked.has(file)) {
    return [[1, Number.POSITIVE_INFINITY]];
  }
  try {
    return await changedLines(catalog.root, base, file);
  } catch (failure) {
    throw new CliError(
      messages(catalog.config.language).cannotListChanged(base, gitFailureReason(failure)),
    );
  }
}

async function walkedPart(path: string): Promise<string | undefined> {
  try {
    return walkedSource(await readFile(path, 'utf8'), path);
  } catch {
    return undefined;
  }
}

// What a test walks: the steps without their stories, and the preconditions.
function walkedSource(source: string, file: string): string | undefined {
  let data: { steps?: unknown; preconditions?: unknown };
  try {
    data = (splitFrontmatter(source.replace(/\r\n/g, '\n'), file).data ?? {}) as typeof data;
  } catch {
    return undefined;
  }
  const steps = Array.isArray(data.steps)
    ? data.steps.map((step: unknown) => {
        if (step === null || typeof step !== 'object') {
          return step;
        }
        const { stories: _stories, ...rest } = step as Record<string, unknown>;
        return sorted(rest);
      })
    : data.steps;
  const preconditions = Array.isArray(data.preconditions)
    ? data.preconditions.map((item: unknown) =>
        item !== null && typeof item === 'object' ? sorted(item as Record<string, unknown>) : item,
      )
    : data.preconditions;
  return JSON.stringify({ steps, preconditions });
}

function sorted(data: Record<string, unknown>): [string, unknown][] {
  return Object.keys(data)
    .sort()
    .map((key) => [key, data[key]]);
}

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

function error(code: string, file: string, message: string, hint: string): LintFinding {
  return { severity: 'error', code, file, message, hint };
}
