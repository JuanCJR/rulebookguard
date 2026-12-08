import {
  FLOW_STATES,
  flowStatus,
  scanFlowMarkers,
  sortFlows,
  stateRules,
  type FlowStateName,
  type FlowStatus,
  type RuleRef,
  type StepStateName,
} from '../catalog/flows.ts';
import type { Catalog } from '../catalog/load.ts';
import {
  readTestReport,
  ReportError,
  type TestOutcome,
  type TestReport,
} from '../catalog/playwright.ts';
import { flowMessages } from '../flow-messages.ts';
import { flowE2eFiles } from '../format/flow.ts';
import type { FlowDoc } from '../format/types.ts';
import {
  CliError,
  EXIT_USAGE,
  gitFallbackWarning,
  writeJson,
  writeLines,
  type CliIo,
} from './io.ts';

export interface FlowSummaryJson {
  id: string;
  title: string;
  epic: string | null;
  actors: string[];
  file: string;
  state: FlowStateName;
  flags: FlowStateName[];
  ready: number;
  total: number;
}

export interface FlowsJson {
  flows: FlowSummaryJson[];
}

export interface FlowShowJson {
  id: string;
  title: string;
  epic: string | null;
  actors: string[];
  e2e: string[];
  file: string;
  body: string;
  regions: { file: string; line: number; endLine: number }[];
  preconditions: { id: string; description: string; rules: RuleRef[] }[];
  steps: {
    id: string;
    actor: string;
    screen: string;
    does: string;
    sees: string;
    rules: RuleRef[];
    stories: string[];
    next: string[];
    tests: { file: string; line: number }[];
  }[];
}

export interface FlowStatusJson {
  id: string;
  title: string;
  report: string | null;
  state: FlowStateName;
  flags: FlowStateName[];
  ready: number;
  total: number;
  preconditions: { id: string; state: StepStateName; rules: RuleRef[] }[];
  steps: {
    id: string;
    state: StepStateName;
    rules: RuleRef[];
    tests: {
      file: string;
      line: number;
      test?: { title: string; line: number; outcome: TestOutcome; flaky: boolean } | null;
    }[];
  }[];
}

export interface FlowsOptions {
  epic?: string | undefined;
  actor?: string | undefined;
  status?: string | undefined;
  report?: string | undefined;
  json: boolean;
}

/** Every flow's status, sorted by id; reads the report when given. */
export async function flowStatuses(
  catalog: Catalog,
  io: CliIo,
  reportFile: string | undefined,
): Promise<{ statuses: FlowStatus[]; report: TestReport | undefined }> {
  const report = await loadReport(catalog, io, reportFile);
  const scan = await scanFlowMarkers(
    catalog,
    undefined,
    gitFallbackWarning(io, catalog.config.language),
  );
  const rulesById = new Map(catalog.rules.map((rule) => [rule.id, rule]));
  return {
    statuses: sortFlows(catalog.flows).map((flow) => flowStatus(flow, rulesById, scan, report)),
    report,
  };
}

export async function loadReport(
  catalog: Catalog,
  io: CliIo,
  file: string | undefined,
): Promise<TestReport | undefined> {
  if (file === undefined) {
    return undefined;
  }
  const text = flowMessages(catalog.config.language);
  try {
    return await readTestReport(catalog.root, io.cwd, file);
  } catch (error) {
    if (error instanceof ReportError) {
      throw new CliError(
        error.kind === 'unreadable'
          ? text.reportUnreadable(file, error.detail)
          : text.notAReport(file),
      );
    }
    throw error;
  }
}

export async function flowsCommand(
  catalog: Catalog,
  io: CliIo,
  options: FlowsOptions,
): Promise<void> {
  const text = flowMessages(catalog.config.language);
  const { epic, actor, status } = options;
  if (status !== undefined && !FLOW_STATES.includes(status as FlowStateName)) {
    throw new CliError(text.invalidFlowState(status, FLOW_STATES.join(', ')), EXIT_USAGE);
  }
  const { statuses } = await flowStatuses(catalog, io, options.report);
  const flows = statuses
    .filter(({ flow }) => epic === undefined || flow.epic === epic)
    .filter(({ flow }) => actor === undefined || flow.actors.includes(actor))
    .filter(
      (item) =>
        status === undefined || item.state === status || (item.flags as string[]).includes(status),
    )
    .map(toSummary);
  if (options.json) {
    writeJson(io, { flows } satisfies FlowsJson);
    return;
  }
  if (flows.length === 0) {
    writeLines(io, [text.noFlows]);
    return;
  }
  writeLines(
    io,
    flows.map(
      (flow) =>
        `${flow.id} [${text.flowState(flow.state)}, ${flow.ready}/${flow.total}] ${flow.title}${flow.epic === null ? '' : ` (${flow.epic})`}`,
    ),
  );
}

export function findFlow(catalog: Catalog, id: string): FlowDoc {
  const flow = catalog.flows.find((item) => item.id === id);
  if (flow === undefined) {
    throw new CliError(flowMessages(catalog.config.language).unknownFlow(id));
  }
  return flow;
}

export async function flowShowCommand(
  catalog: Catalog,
  io: CliIo,
  id: string,
  json: boolean,
): Promise<void> {
  const flow = findFlow(catalog, id);
  const text = flowMessages(catalog.config.language);
  const scan = await scanFlowMarkers(
    catalog,
    undefined,
    gitFallbackWarning(io, catalog.config.language),
  );
  const status = flowStatus(flow, new Map(catalog.rules.map((rule) => [rule.id, rule])), scan);
  const data: FlowShowJson = {
    id: flow.id,
    title: flow.title,
    epic: flow.epic ?? null,
    actors: flow.actors,
    e2e: flowE2eFiles(flow),
    file: flow.file,
    body: flow.body,
    regions: status.regions.map(({ file, line, endLine }) => ({ file, line, endLine })),
    preconditions: (flow.preconditions ?? []).map((precondition, index) => ({
      id: precondition.id,
      description: precondition.description,
      rules: status.preconditions[index]?.rules ?? [],
    })),
    steps: flow.steps.map((step, index) => ({
      id: step.id,
      actor: step.actor,
      screen: step.screen,
      does: step.does,
      sees: step.sees,
      rules: status.steps[index]?.rules ?? [],
      stories: step.stories ?? [],
      next: step.next ?? [],
      tests: (status.steps[index]?.markers ?? []).map(({ file, line }) => ({ file, line })),
    })),
  };
  if (json) {
    writeJson(io, data);
    return;
  }
  const rules = (refs: RuleRef[]) =>
    refs.map((rule) => `${rule.id} [${rule.status ?? text.unknownRuleStatus}]`).join(', ');
  const lines = [
    `${flow.id}: ${flow.title}`,
    ...(data.epic === null ? [] : [`${text.epic}: ${data.epic}`]),
    `${text.actors}: ${flow.actors.join(', ')}`,
    ...(data.e2e.length === 0 ? [] : [`${text.e2e}: ${data.e2e.join(', ')}`]),
    `${text.file}: ${flow.file}`,
    `${text.tests}: ${
      data.regions.length === 0
        ? text.noTests
        : data.regions.map((region) => `${region.file}:${region.line}-${region.endLine}`).join(', ')
    }`,
  ];
  if (data.preconditions.length > 0) {
    lines.push(text.preconditions);
    for (const precondition of data.preconditions) {
      lines.push(`  ${precondition.id} ${precondition.description}`);
      if (precondition.rules.length > 0) {
        lines.push(`     ${text.rules}: ${rules(precondition.rules)}`);
      }
    }
  }
  lines.push(text.steps);
  for (const step of data.steps) {
    lines.push(
      `  ${step.id} ${step.actor} · ${step.screen}`,
      `     ${text.does}: ${step.does}`,
      `     ${text.sees}: ${step.sees}`,
      ...(step.rules.length === 0 ? [] : [`     ${text.rules}: ${rules(step.rules)}`]),
      ...(step.stories.length === 0 ? [] : [`     ${text.stories}: ${step.stories.join(', ')}`]),
      `     ${text.next}: ${step.next.length === 0 ? text.end : step.next.join(', ')}`,
      ...(step.tests.length === 0
        ? []
        : [
            `     ${text.stepMarkers}: ${step.tests.map((test) => `${test.file}:${test.line}`).join(', ')}`,
          ]),
    );
  }
  if (flow.body.trim() !== '') {
    lines.push('', flow.body.trimEnd());
  }
  writeLines(io, lines);
}

export async function flowStatusCommand(
  catalog: Catalog,
  io: CliIo,
  id: string,
  options: { report?: string | undefined; json: boolean },
): Promise<void> {
  const flow = findFlow(catalog, id);
  const text = flowMessages(catalog.config.language);
  const report = await loadReport(catalog, io, options.report);
  const scan = await scanFlowMarkers(
    catalog,
    undefined,
    gitFallbackWarning(io, catalog.config.language),
  );
  const status = flowStatus(
    flow,
    new Map(catalog.rules.map((rule) => [rule.id, rule])),
    scan,
    report,
  );
  if (options.json) {
    writeJson(io, {
      id: flow.id,
      title: flow.title,
      report: options.report ?? null,
      state: status.state,
      flags: status.flags,
      ready: status.ready,
      total: status.total,
      preconditions: status.preconditions,
      steps: status.steps.map((step) => ({
        id: step.id,
        state: step.state,
        rules: step.rules,
        tests: step.markers,
      })),
    } satisfies FlowStatusJson);
    return;
  }
  writeLines(io, [
    `${flow.id}: ${flow.title}`,
    ...status.preconditions.map(
      (precondition) =>
        `${precondition.id} ${text.stepState(precondition.state, stateRules(precondition.state, precondition.rules))}`,
    ),
    ...status.steps.map((step) => {
      const state = text.stepState(step.state, stateRules(step.state, step.rules));
      return [`${step.id} ${state}`, ...testNote(step.markers, step.state)].join(' ');
    }),
    text.statusSummary(
      status.ready,
      status.total,
      status.preconditions.filter((precondition) => precondition.state === 'ready').length,
      status.preconditions.length,
    ),
  ]);
}

// With a report, a step names the test that holds it: the one that set its state.
function testNote(markers: FlowStatus['steps'][number]['markers'], state: StepStateName): string[] {
  const outcome = state === 'failed' ? 'failed' : state === 'skipped' ? 'skipped' : 'passed';
  const marker =
    markers.find((item) => item.test?.outcome === outcome) ??
    markers.find((item) => item.test != null);
  if (marker?.test == null) {
    return [];
  }
  return [`${marker.file}:${marker.test.line} ${JSON.stringify(marker.test.title)}`];
}

function toSummary(status: FlowStatus): FlowSummaryJson {
  const { flow } = status;
  return {
    id: flow.id,
    title: flow.title,
    epic: flow.epic ?? null,
    actors: flow.actors,
    file: flow.file,
    state: status.state,
    flags: status.flags,
    ready: status.ready,
    total: status.total,
  };
}
