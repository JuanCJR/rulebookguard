import { readFile, realpath, stat } from 'node:fs/promises';
import { join } from 'node:path';
import {
  findFlowMarkers,
  findMisplacedFlowMarkers,
  findMisplacedMarkers,
  findRuleRegions,
  findRuleTags,
  type FlowTagProblemCode,
  type ImplementsTagProblemCode,
  type MisplacedFlowMarker,
  type MisplacedMarker,
  type RuleTagProblemCode,
} from '../format/tag.ts';
import { expandGlobs, resolvesInside, type GitFallbackListener } from './files.ts';

export interface TagLocation {
  file: string;
  line: number;
}

export interface TagRegion extends TagLocation {
  endLine: number;
}

export interface TagProblem<Code extends string = RuleTagProblemCode> extends TagLocation {
  code: Code;
  id: string;
}

export type TagIndex = Map<string, TagLocation[]>;

export type RegionIndex = Map<string, TagRegion[]>;

export interface MisplacedLocation extends MisplacedMarker {
  file: string;
}

export interface MisplacedFlowLocation extends MisplacedFlowMarker {
  file: string;
}

export interface StepLocation extends TagLocation {
  /** The step id, such as `S1`. */
  id: string;
}

export interface FlowTagScan {
  /** `@flow` … `@endflow` regions by flow id. */
  regions: RegionIndex;
  /** `@step` markers by the flow whose region holds them. */
  steps: Map<string, StepLocation[]>;
  problems: TagProblem<FlowTagProblemCode>[];
  /** Flow markers in a comment after code, which do not count. */
  misplaced: MisplacedFlowLocation[];
}

export interface TagScan {
  tags: TagIndex;
  regions: RegionIndex;
  problems: TagProblem[];
  /** Markers in a comment after code, which do not count. */
  misplaced?: MisplacedLocation[];
  /** The flow markers of the same files. */
  flows?: FlowTagScan;
}

export async function scanTestTags(
  root: string,
  testGlobs: string[],
  onGitFallback?: GitFallbackListener,
): Promise<TagIndex> {
  return (await scanTestRegions(root, testGlobs, onGitFallback)).tags;
}

export async function scanTestRegions(
  root: string,
  testGlobs: string[],
  onGitFallback?: GitFallbackListener,
): Promise<TagScan> {
  const tags: TagIndex = new Map();
  const regions: RegionIndex = new Map();
  const problems: TagProblem[] = [];
  const misplaced: MisplacedLocation[] = [];
  const flows = emptyFlowScan();
  const realRoot = await realpath(root);
  for (const file of await expandGlobs(root, testGlobs, onGitFallback)) {
    const path = join(root, file);
    if (!(await resolvesInside(path, realRoot))) {
      continue;
    }
    const source = await readFile(path, 'utf8');
    addFlowMarkers(flows, file, source);
    for (const { id, line } of findRuleTags(source)) {
      push(tags, id, { file, line });
    }
    const found = findRuleRegions(source);
    for (const { id, line, endLine } of found.regions) {
      push(regions, id, { file, line, endLine });
    }
    problems.push(...found.problems.map((problem) => ({ ...problem, file })));
    misplaced.push(...findMisplacedMarkers(source).map((marker) => ({ ...marker, file })));
  }
  return {
    tags: sortById(tags),
    regions: sortById(regions),
    problems,
    misplaced,
    flows: sortFlowScan(flows),
  };
}

/**
 * The flow markers of a scan plus those of files outside testGlobs, such as the `e2e` files of a
 * flow. Files already scanned, missing, or outside the rulebook root are skipped; the scan is kept.
 */
export async function scanExtraFlowFiles(
  root: string,
  scan: TagScan,
  files: string[],
  scanned: (file: string) => boolean,
): Promise<FlowTagScan> {
  const given = scan.flows ?? emptyFlowScan();
  const flows: FlowTagScan = {
    regions: new Map([...given.regions].map(([id, list]) => [id, [...list]])),
    steps: new Map([...given.steps].map(([id, list]) => [id, [...list]])),
    problems: [...given.problems],
    misplaced: [...given.misplaced],
  };
  const realRoot = await realpath(root);
  for (const file of new Set(files)) {
    if (scanned(file)) {
      continue;
    }
    const path = join(root, file);
    if (!(await resolvesInside(path, realRoot)) || !(await isFile(path))) {
      continue;
    }
    addFlowMarkers(flows, file, await readFile(path, 'utf8'));
  }
  return sortFlowScan(flows);
}

function emptyFlowScan(): FlowTagScan {
  return { regions: new Map(), steps: new Map(), problems: [], misplaced: [] };
}

function addFlowMarkers(flows: FlowTagScan, file: string, source: string): void {
  const found = findFlowMarkers(source);
  for (const { id, line, endLine } of found.regions) {
    push(flows.regions, id, { file, line, endLine });
  }
  for (const { flow, id, line } of found.steps) {
    push(flows.steps, flow, { file, line, id });
  }
  flows.problems.push(...found.problems.map((problem) => ({ ...problem, file })));
  flows.misplaced.push(...findMisplacedFlowMarkers(source).map((marker) => ({ ...marker, file })));
}

function sortFlowScan(flows: FlowTagScan): FlowTagScan {
  flows.regions = sortById(flows.regions);
  flows.steps = sortById(flows.steps);
  return flows;
}

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

export interface ImplementationScan {
  regions: RegionIndex;
  problems: TagProblem<ImplementsTagProblemCode>[];
  /** Markers in a comment after code, which do not count. */
  misplaced?: MisplacedLocation[];
}

// A path that does not exist or is not a file has no regions, so a Write to a new file reads as empty.
export async function scanImplementations(
  root: string,
  files: string[],
): Promise<ImplementationScan> {
  const regions: RegionIndex = new Map();
  const problems: TagProblem<ImplementsTagProblemCode>[] = [];
  const misplaced: MisplacedLocation[] = [];
  const realRoot = await realpath(root);
  for (const file of files) {
    const path = join(root, file);
    if (!(await resolvesInside(path, realRoot))) {
      continue;
    }
    if (!(await stat(path)).isFile()) {
      continue;
    }
    const source = await readFile(path, 'utf8');
    const found = findRuleRegions(source, 'implements');
    for (const { id, line, endLine } of found.regions) {
      push(regions, id, { file, line, endLine });
    }
    problems.push(...found.problems.map((problem) => ({ ...problem, file })));
    misplaced.push(...findMisplacedMarkers(source).map((marker) => ({ ...marker, file })));
  }
  return { regions: sortById(regions), problems, misplaced };
}

function push<T>(index: Map<string, T[]>, id: string, value: T): void {
  const values = index.get(id) ?? [];
  values.push(value);
  index.set(id, values);
}

function sortById<T>(index: Map<string, T>): Map<string, T> {
  return new Map([...index].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}
