import { cp, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vite-plus/test';
import {
  flowStatus,
  flowsUsingRule,
  loadCatalog,
  readTestReport,
  scanFlowMarkers,
  testAt,
  type Catalog,
  type TestReport,
} from '../../src/index.ts';
import { scratchDir } from '../scratch.ts';
import { fixtureRoot } from './helpers.ts';

const FLOWS = fixtureRoot('flows');

async function statusOf(catalog: Catalog, id: string, report?: TestReport) {
  const flow = catalog.flows.find((item) => item.id === id);
  if (flow === undefined) {
    throw new Error(`no flow ${id}`);
  }
  const scan = await scanFlowMarkers(catalog);
  return flowStatus(flow, new Map(catalog.rules.map((rule) => [rule.id, rule])), scan, report);
}

function states(status: Awaited<ReturnType<typeof statusOf>>) {
  return Object.fromEntries(status.steps.map((step) => [step.id, step.state]));
}

describe('loading flows', () => {
  it('loads the flows of flowsDir, with any file name', async () => {
    const catalog = await loadCatalog(FLOWS);

    expect(catalog.issues).toEqual([]);
    expect(catalog.flows.map(({ id, file }) => ({ id, file }))).toEqual([
      { id: 'F-AGE-001', file: 'docs/flows/agendamiento.md' },
      { id: 'F-TKT-001', file: 'docs/flows/tickets.md' },
    ]);
  });

  it('has no flows and no issue when flowsDir does not exist', async () => {
    const catalog = await loadCatalog(fixtureRoot('repo'));

    expect(catalog.flows).toEqual([]);
    expect(catalog.issues).toEqual([]);
  });

  it('reports a prefix flowPrefixes does not declare, a duplicate id and a schema error', async () => {
    const dir = await scratchDir();
    await cp(FLOWS, dir, { recursive: true });
    const flows = join(dir, 'docs/flows');
    await writeFile(join(flows, 'README.md'), '# Flujos\n');
    await writeFile(
      join(flows, 'otro.md'),
      '---\nid: F-ZZZ-001\ntitle: T\nactors: [A]\nsteps:\n  - {id: S1, actor: A, screen: P, does: D, sees: V}\n---\n',
    );
    await mkdir(join(flows, 'nested'));
    await writeFile(
      join(flows, 'nested/copy.md'),
      '---\nid: F-TKT-001\ntitle: T\nactors: [A]\nsteps:\n  - {id: S1, actor: A, screen: P, does: D, sees: V}\n---\n',
    );
    await writeFile(join(flows, 'broken.md'), '---\nid: F-TKT-002\ntitle: T\n---\n');

    const catalog = await loadCatalog(dir);

    expect(catalog.issues).toEqual([
      { code: 'schema', file: 'docs/flows/broken.md', field: 'actors', message: 'is required' },
      { code: 'schema', file: 'docs/flows/broken.md', field: 'steps', message: 'is required' },
      {
        code: 'id-prefix-mismatch',
        file: 'docs/flows/otro.md',
        field: 'id',
        message: 'must use a prefix declared in flowPrefixes (TKT, AGE)',
      },
      {
        code: 'duplicate-id',
        file: 'docs/flows/tickets.md',
        field: 'id',
        message: 'duplicates the id of docs/flows/nested/copy.md',
      },
    ]);
    expect(catalog.invalidFlowIds).toEqual(['F-TKT-002']);
  });
});

describe('flowStatus', () => {
  // @rule R-FLW-002
  it('without a report, a step is ready when it has a @step and only active rules', async () => {
    const catalog = await loadCatalog(FLOWS);
    const tickets = await statusOf(catalog, 'F-TKT-001');

    expect(states(tickets)).toEqual({
      S1: 'ready',
      S2: 'ready',
      S3: 'ready',
      S4: 'proposed-rules',
      S5: 'ready',
    });
    expect(tickets.preconditions).toEqual([
      { id: 'P1', state: 'ready', rules: [{ id: 'R-TKT-006', status: 'active' }] },
    ]);
    expect([tickets.state, tickets.flags, tickets.ready, tickets.total]).toEqual([
      'proposed-rules',
      ['proposed-rules'],
      4,
      5,
    ]);
    expect(tickets.steps[0]?.markers).toEqual([{ file: 'tests/flows/tickets.e2e.ts', line: 6 }]);
  });
  // @endrule R-FLW-002

  it('reads the markers of an e2e file outside testGlobs, and marks a step without @step untested', async () => {
    const catalog = await loadCatalog(FLOWS);
    const scheduling = await statusOf(catalog, 'F-AGE-001');

    expect(scheduling.regions).toEqual([{ file: 'e2e/agendamiento.e2e.ts', line: 3, endLine: 23 }]);
    expect(states(scheduling)).toEqual({
      S1: 'ready',
      S2: 'ready',
      S3: 'ready',
      S4: 'ready',
      S5: 'untested',
    });
    expect(scheduling.flags).toEqual(['pending-steps', 'proposed-rules']);
    expect(scheduling.steps[3]?.markers.map((marker) => marker.line)).toEqual([12, 19]);
  });

  // @rule R-FLW-002
  it('with a green report, a step is ready when the test holding it passed', async () => {
    const catalog = await loadCatalog(FLOWS);
    const report = await readTestReport(FLOWS, FLOWS, 'reports/green.json');
    const tickets = await statusOf(catalog, 'F-TKT-001', report);

    expect(states(tickets)).toEqual({
      S1: 'ready',
      S2: 'ready',
      S3: 'ready',
      S4: 'proposed-rules',
      S5: 'ready',
    });
    expect(tickets.steps[4]?.markers).toEqual([
      {
        file: 'tests/flows/tickets.e2e.ts',
        line: 27,
        test: { title: 'resolver a distancia', line: 26, outcome: 'passed', flaky: false },
      },
    ]);
  });
  // @endrule R-FLW-002

  // @rule R-FLW-002
  it('shows a red test as failed and a skipped one as skipped', async () => {
    const catalog = await loadCatalog(FLOWS);
    const report = await readTestReport(FLOWS, FLOWS, 'reports/red.json');
    const tickets = await statusOf(catalog, 'F-TKT-001', report);

    expect(states(tickets)).toEqual({
      S1: 'failed',
      S2: 'failed',
      S3: 'failed',
      S4: 'failed',
      S5: 'skipped',
    });
    expect([tickets.state, tickets.flags]).toEqual([
      'failing-tests',
      ['failing-tests', 'pending-steps', 'proposed-rules'],
    ]);
  });
  // @endrule R-FLW-002

  // @rule R-FLW-002
  it('counts a test that passed only on a retry as passed, and a missing test as not run', async () => {
    const catalog = await loadCatalog(FLOWS);
    const red = await readTestReport(FLOWS, FLOWS, 'reports/red.json');
    const scheduling = await statusOf(catalog, 'F-AGE-001', red);
    expect(scheduling.steps[0]?.markers[0]?.test).toEqual({
      title: 'agendar después de un intento fallido',
      line: 5,
      outcome: 'passed',
      flaky: false,
    });

    const partial = await readTestReport(FLOWS, FLOWS, 'reports/partial.json');
    expect(states(await statusOf(catalog, 'F-AGE-001', partial))).toEqual({
      S1: 'not-run',
      S2: 'not-run',
      S3: 'not-run',
      S4: 'not-run',
      S5: 'untested',
    });
  });
  // @endrule R-FLW-002

  // @rule R-FLW-002
  it('flags a step that cites an unknown or deprecated rule', async () => {
    const catalog = await loadCatalog(FLOWS);
    const flow = catalog.flows.find((item) => item.id === 'F-TKT-001');
    if (flow === undefined) {
      throw new Error('no flow');
    }
    const steps = flow.steps.map((step, index) =>
      index === 0 ? { ...step, rules: ['R-TKT-007', 'R-TKT-404'] } : step,
    );
    const status = flowStatus(
      { ...flow, steps },
      new Map(catalog.rules.map((rule) => [rule.id, rule])),
      await scanFlowMarkers(catalog),
    );

    expect(status.steps[0]?.state).toBe('invalid-rules');
    expect(status.steps[0]?.rules).toEqual([
      { id: 'R-TKT-007', status: 'deprecated' },
      { id: 'R-TKT-404', status: null },
    ]);
  });
  // @endrule R-FLW-002
});

describe('reading a Playwright report', () => {
  it('matches report files by suffix when rootDir is outside the rulebook', async () => {
    const report = await readTestReport(FLOWS, FLOWS, 'reports/green.json');

    expect(report.rootDir).toBeUndefined();
    expect(testAt(report, 'tests/flows/tickets.e2e.ts', 20, 3)?.title).toBe(
      'crear, tomar, comentar y derivar a orden',
    );
    expect(testAt(report, 'other/tests/flows/tickets.e2e.ts', 20, 3)?.line).toBe(5);
    expect(testAt(report, 'tests/flows/tickets.e2e.ts', 4, 3)).toBeUndefined();
    expect(testAt(report, 'tests/flows/tickets.e2e.ts', 30, 27)).toBeUndefined();
  });

  it('joins file and rootDir when rootDir is inside the rulebook', async () => {
    const dir = await scratchDir();
    await writeFile(
      join(dir, 'report.json'),
      JSON.stringify({
        config: { rootDir: join(dir, 'apps/web-e2e/flows') },
        suites: [
          {
            title: 'tickets.e2e.ts',
            file: 'tickets.e2e.ts',
            line: 0,
            specs: [
              {
                title: 'crear',
                file: 'tickets.e2e.ts',
                line: 4,
                tests: [{ status: 'expected' }, { status: 'unexpected' }],
              },
            ],
          },
        ],
      }),
    );
    const report = await readTestReport(dir, dir, 'report.json');

    expect(report.rootDir).toBe('apps/web-e2e/flows');
    expect(testAt(report, 'apps/web-e2e/flows/tickets.e2e.ts', 9, 1)?.outcome).toBe('failed');
    expect(testAt(report, 'other/tickets.e2e.ts', 9, 1)).toBeUndefined();
  });

  it('rejects a file that is not a Playwright JSON report', async () => {
    const dir = await scratchDir();
    await writeFile(join(dir, 'junit.xml'), '<testsuites/>');
    await writeFile(join(dir, 'other.json'), '{"results": []}');

    await expect(readTestReport(dir, dir, 'junit.xml')).rejects.toMatchObject({
      kind: 'not-a-report',
    });
    await expect(readTestReport(dir, dir, 'other.json')).rejects.toMatchObject({
      kind: 'not-a-report',
    });
    await expect(readTestReport(dir, dir, 'missing.json')).rejects.toMatchObject({
      kind: 'unreadable',
    });
  });
});

describe('flowsUsingRule', () => {
  // @rule R-FLW-004
  it('lists the steps and preconditions of each flow that cite a rule', async () => {
    const catalog = await loadCatalog(FLOWS);

    expect(
      flowsUsingRule(catalog.flows, 'R-AGE-001').map(({ flow, preconditions, steps }) => ({
        id: flow.id,
        preconditions,
        steps,
      })),
    ).toEqual([{ id: 'F-AGE-001', preconditions: ['P1'], steps: ['S1', 'S4'] }]);
    expect(flowsUsingRule(catalog.flows, 'R-CLI-001')).toEqual([]);
  });
  // @endrule R-FLW-004
});
