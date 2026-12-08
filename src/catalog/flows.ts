import type { FlowFlagName, FlowStateName, StepStateName } from '../flow-messages.ts';
import { flowE2eFiles } from '../format/flow.ts';
import type { FlowDoc, RuleDoc, RuleStatus } from '../format/types.ts';
import { createGlobMatcher, toRepoPath, type GitFallbackListener } from './files.ts';
import type { Catalog } from './load.ts';
import { testAt, type TestOutcome, type TestReport } from './playwright.ts';
import {
  scanExtraFlowFiles,
  scanTestRegions,
  type FlowTagScan,
  type StepLocation,
  type TagRegion,
  type TagScan,
} from './tags.ts';

export type { FlowFlagName, FlowStateName, StepStateName } from '../flow-messages.ts';

export const FLOW_FLAGS: FlowFlagName[] = ['failing-tests', 'pending-steps', 'proposed-rules'];

export const FLOW_STATES: FlowStateName[] = ['closed', ...FLOW_FLAGS];

/** A rule a step or precondition cites, with its status; `null` when no rule has that id. */
export interface RuleRef {
  id: string;
  status: RuleStatus | null;
}

/** The test of a `@step` marker in a report. */
export interface StepTestResult {
  title: string;
  line: number;
  outcome: TestOutcome;
  flaky: boolean;
}

/** A `@step` marker of a step; `test` is set only with a report, `null` when no test holds it. */
export interface StepMarker {
  file: string;
  line: number;
  test?: StepTestResult | null;
}

export interface StepStatus {
  id: string;
  state: StepStateName;
  rules: RuleRef[];
  markers: StepMarker[];
}

export interface PreconditionStatus {
  id: string;
  state: Extract<StepStateName, 'ready' | 'invalid-rules' | 'proposed-rules'>;
  rules: RuleRef[];
}

export interface FlowStatus {
  flow: FlowDoc;
  /** The flow's `@flow` regions that count: those in its `e2e` files when it names any. */
  regions: TagRegion[];
  state: FlowStateName;
  flags: FlowFlagName[];
  /** Steps that are `ready`, and all of them. */
  ready: number;
  total: number;
  preconditions: PreconditionStatus[];
  steps: StepStatus[];
}

/**
 * The flow markers of the test files, plus the `e2e` files of the flows that testGlobs leaves out.
 * Reuses a scan of the test files when one is given.
 */
export async function scanFlowMarkers(
  catalog: Catalog,
  scan?: TagScan,
  onGitFallback?: GitFallbackListener,
): Promise<FlowTagScan> {
  const tests =
    scan ?? (await scanTestRegions(catalog.root, catalog.config.testGlobs, onGitFallback));
  const e2e = catalog.flows.flatMap((flow) => flowE2eFiles(flow).map(toRepoPath));
  return scanExtraFlowFiles(catalog.root, tests, e2e, createGlobMatcher(catalog.config.testGlobs));
}

/** The regions and step markers of a flow that count, by its `e2e` files when it names any. */
export function flowMarkers(
  flow: FlowDoc,
  scan: FlowTagScan | undefined,
): { regions: TagRegion[]; steps: StepLocation[] } {
  const e2e = flowE2eFiles(flow).map(toRepoPath);
  const counts = (file: string) => e2e.length === 0 || e2e.includes(file);
  return {
    regions: (scan?.regions.get(flow.id) ?? []).filter((region) => counts(region.file)),
    steps: (scan?.steps.get(flow.id) ?? []).filter((step) => counts(step.file)),
  };
}

export function flowStatus(
  flow: FlowDoc,
  rulesById: Map<string, RuleDoc>,
  scan: FlowTagScan | undefined,
  report?: TestReport,
): FlowStatus {
  const { regions, steps: markers } = flowMarkers(flow, scan);
  const refs = (ids: string[] | undefined): RuleRef[] =>
    (ids ?? []).map((id) => ({ id, status: rulesById.get(id)?.status ?? null }));
  const preconditions = (flow.preconditions ?? []).map((precondition): PreconditionStatus => {
    const rules = refs(precondition.rules);
    return { id: precondition.id, state: ruleState(rules) ?? 'ready', rules };
  });
  const steps = flow.steps.map((step): StepStatus => {
    const rules = refs(step.rules);
    const found = markers
      .filter((marker) => marker.id === step.id)
      .map((marker): StepMarker => {
        if (report === undefined) {
          return { file: marker.file, line: marker.line };
        }
        const test = testAt(report, marker.file, marker.line, regionStart(regions, marker));
        return {
          file: marker.file,
          line: marker.line,
          test:
            test === undefined
              ? null
              : { title: test.title, line: test.line, outcome: test.outcome, flaky: test.flaky },
        };
      });
    return {
      id: step.id,
      state: stepState(found, rules, report !== undefined),
      rules,
      markers: found,
    };
  });
  const flags = FLOW_FLAGS.filter((flag) => {
    switch (flag) {
      case 'failing-tests':
        return steps.some((step) => step.state === 'failed');
      case 'pending-steps':
        return steps.some((step) => ['untested', 'skipped', 'not-run'].includes(step.state));
      case 'proposed-rules':
        return [...steps, ...preconditions].some((item) => ruleState(item.rules) !== undefined);
    }
  });
  return {
    flow,
    regions,
    state: flags[0] ?? 'closed',
    flags,
    ready: steps.filter((step) => step.state === 'ready').length,
    total: steps.length,
    preconditions,
    steps,
  };
}

function stepState(markers: StepMarker[], rules: RuleRef[], withReport: boolean): StepStateName {
  if (markers.length === 0) {
    return 'untested';
  }
  if (withReport) {
    const outcomes = markers.map((marker) => marker.test?.outcome);
    if (outcomes.includes('failed')) {
      return 'failed';
    }
    if (outcomes.includes('skipped')) {
      return 'skipped';
    }
    if (outcomes.includes(undefined)) {
      return 'not-run';
    }
  }
  return ruleState(rules) ?? 'ready';
}

function ruleState(rules: RuleRef[]): 'invalid-rules' | 'proposed-rules' | undefined {
  if (rules.some((rule) => rule.status === null || rule.status === 'deprecated')) {
    return 'invalid-rules';
  }
  return rules.some((rule) => rule.status === 'proposed') ? 'proposed-rules' : undefined;
}

/** The rules a step state names: the invalid ones, or the proposed ones. */
export function stateRules(state: StepStateName, rules: RuleRef[]): string[] {
  if (state === 'invalid-rules') {
    return rules
      .filter((rule) => rule.status === null || rule.status === 'deprecated')
      .map((rule) => rule.id);
  }
  if (state === 'proposed-rules') {
    return rules.filter((rule) => rule.status === 'proposed').map((rule) => rule.id);
  }
  return [];
}

// The innermost region of the flow around the marker; line 1 when it sits in none (unclosed).
function regionStart(regions: TagRegion[], marker: StepLocation): number {
  let start = 1;
  for (const region of regions) {
    if (
      region.file === marker.file &&
      region.line <= marker.line &&
      marker.line <= region.endLine
    ) {
      start = Math.max(start, region.line);
    }
  }
  return start;
}

export interface FlowUse {
  flow: FlowDoc;
  preconditions: string[];
  steps: string[];
}

/** The flows whose steps or preconditions cite a rule, sorted by id. */
export function flowsUsingRule(flows: FlowDoc[], id: string): FlowUse[] {
  return sortFlows(flows)
    .map((flow) => ({
      flow,
      preconditions: (flow.preconditions ?? [])
        .filter((precondition) => precondition.rules?.includes(id))
        .map((precondition) => precondition.id),
      steps: flow.steps.filter((step) => step.rules?.includes(id)).map((step) => step.id),
    }))
    .filter((use) => use.preconditions.length > 0 || use.steps.length > 0);
}

export function sortFlows(flows: FlowDoc[]): FlowDoc[] {
  return [...flows].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
