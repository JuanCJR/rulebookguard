import { readFile } from 'node:fs/promises';
import { isAbsolute, relative, resolve } from 'node:path';
import { toRepoPath } from './files.ts';

/** What happened to a test in the run: `passed` includes tests that passed on a retry. */
export type TestOutcome = 'passed' | 'failed' | 'skipped';

/** One test of a Playwright JSON report. */
export interface ReportTest {
  /** As the report writes it: relative to Playwright's rootDir. */
  file: string;
  line: number;
  title: string;
  outcome: TestOutcome;
  /** True when it passed only on a retry. */
  flaky: boolean;
}

export interface TestReport {
  /** The report file, as given. */
  file: string;
  /** Playwright's rootDir relative to the rulebook root, when it lies inside it. */
  rootDir: string | undefined;
  tests: ReportTest[];
}

export class ReportError extends Error {
  readonly kind: 'unreadable' | 'not-a-report';
  readonly detail: string;

  constructor(kind: 'unreadable' | 'not-a-report', detail: string) {
    super(detail);
    this.name = 'ReportError';
    this.kind = kind;
    this.detail = detail;
  }
}

interface JsonSpec {
  title?: unknown;
  file?: unknown;
  line?: unknown;
  tests?: { status?: unknown }[];
}

interface JsonSuite {
  specs?: JsonSpec[];
  suites?: JsonSuite[];
}

/** Reads the report of Playwright's `json` reporter; only its suites, specs and outcomes. */
export async function readTestReport(root: string, cwd: string, file: string): Promise<TestReport> {
  let source: string;
  try {
    source = await readFile(resolve(cwd, file), 'utf8');
  } catch (error) {
    throw new ReportError('unreadable', (error as Error).message);
  }
  let data: unknown;
  try {
    data = JSON.parse(source);
  } catch {
    throw new ReportError('not-a-report', file);
  }
  const report = data as { suites?: unknown; config?: { rootDir?: unknown } } | null;
  if (report === null || typeof report !== 'object' || !Array.isArray(report.suites)) {
    throw new ReportError('not-a-report', file);
  }
  const tests: ReportTest[] = [];
  collect(report.suites as JsonSuite[], tests);
  const rootDir = report.config?.rootDir;
  return { file, rootDir: typeof rootDir === 'string' ? inside(root, rootDir) : undefined, tests };
}

function collect(suites: JsonSuite[], tests: ReportTest[]): void {
  for (const suite of suites) {
    for (const spec of suite.specs ?? []) {
      if (typeof spec.file !== 'string' || typeof spec.line !== 'number') {
        continue;
      }
      const statuses = (spec.tests ?? []).map((test) => test.status);
      const failed = statuses.includes('unexpected');
      const passed = statuses.some((status) => status === 'expected' || status === 'flaky');
      tests.push({
        file: toRepoPath(spec.file),
        line: spec.line,
        title: typeof spec.title === 'string' ? spec.title : '',
        outcome: failed ? 'failed' : passed ? 'passed' : 'skipped',
        flaky: !failed && statuses.includes('flaky') && !statuses.includes('expected'),
      });
    }
    collect(suite.suites ?? [], tests);
  }
}

function inside(root: string, rootDir: string): string | undefined {
  if (!isAbsolute(rootDir)) {
    return undefined;
  }
  const path = relative(resolve(root), rootDir);
  return path.startsWith('..') || isAbsolute(path) ? undefined : toRepoPath(path);
}

/**
 * The repo files a report file may be. With a rootDir inside the rulebook, only the joined path;
 * otherwise every candidate whose path ends with the report's.
 */
export function reportFileMatches(report: TestReport, reportFile: string, file: string): boolean {
  if (report.rootDir !== undefined) {
    return (report.rootDir === '' ? reportFile : `${report.rootDir}/${reportFile}`) === file;
  }
  return file === reportFile || file.endsWith(`/${reportFile}`);
}

/**
 * The test that holds a marker: the test of the same file with the last start line at or before
 * the marker, and not before `from` (the opening of its region). Undefined when there is none,
 * or when the marker's file matches report files of two different paths.
 */
export function testAt(
  report: TestReport,
  file: string,
  line: number,
  from: number,
): ReportTest | undefined {
  const candidates = report.tests.filter((test) => reportFileMatches(report, test.file, file));
  if (new Set(candidates.map((test) => test.file)).size > 1) {
    return undefined;
  }
  const before = candidates.filter((test) => test.line <= line && test.line >= from);
  if (before.length === 0) {
    return undefined;
  }
  const last = Math.max(...before.map((test) => test.line));
  // A test run by several projects can show up once per project: the worst outcome wins.
  const runs = before.filter((test) => test.line === last);
  const outcome: TestOutcome = runs.some((test) => test.outcome === 'failed')
    ? 'failed'
    : runs.some((test) => test.outcome === 'passed')
      ? 'passed'
      : 'skipped';
  return {
    ...(runs[0] as ReportTest),
    outcome,
    flaky: outcome === 'passed' && runs.some((test) => test.flaky),
  };
}
