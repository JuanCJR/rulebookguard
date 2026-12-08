import { cp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vite-plus/test';
import { scratchDir } from '../scratch.ts';
import { fixtureRoot, runCli } from './run.ts';

const TICKETS = 'docs/flows/tickets.md';
const TICKETS_TEST = 'tests/flows/tickets.e2e.ts';
const AGENDA = 'docs/flows/agendamiento.md';
const UNTESTED_S5 =
  'error untested-step docs/flows/agendamiento.md step S5 of flow F-AGE-001 has no "@step S5" in its tests\n' +
  '  hint: add a "@step S5" comment before the test code of the step, inside the "@flow F-AGE-001" region\n';

async function flowsRepo(): Promise<string> {
  const dir = await scratchDir();
  await cp(fixtureRoot('flows'), dir, { recursive: true });
  return dir;
}

async function edit(repo: string, file: string, change: (source: string) => string): Promise<void> {
  const path = join(repo, file);
  const before = await readFile(path, 'utf8');
  const after = change(before);
  expect(after).not.toBe(before);
  await writeFile(path, after);
}

async function lint(repo: string): Promise<string> {
  const result = await runCli(['lint'], repo);
  return result.stdout;
}

describe('lint flows', () => {
  // @rule R-LIN-025
  it('reports a step without a test', async () => {
    expect(await runCli(['lint'], fixtureRoot('flows'))).toEqual({
      status: 1,
      stdout: `${UNTESTED_S5}1 error, 0 warnings\n`,
      stderr: '',
    });
  });
  // @endrule R-LIN-025

  // @rule R-LIN-024
  it('reports a rule a flow cites that does not exist', async () => {
    const repo = await flowsRepo();
    await edit(repo, TICKETS, (source) =>
      source.replace('rules: [R-TKT-001]', 'rules: [R-TKT-099]'),
    );

    expect(await lint(repo)).toBe(
      UNTESTED_S5 +
        'error unknown-rule-in-flow docs/flows/tickets.md flow F-TKT-001 step S1 cites rule R-TKT-099, which does not exist\n' +
        '  hint: fix the id, or create R-TKT-099 with "rulebookguard new <context>"\n' +
        '2 errors, 0 warnings\n',
    );
  });
  // @endrule R-LIN-024

  // @rule R-LIN-024
  it('reports a deprecated rule a precondition cites', async () => {
    const repo = await flowsRepo();
    await edit(repo, TICKETS, (source) =>
      source.replace('rules: [R-TKT-006]', 'rules: [R-TKT-007]'),
    );

    expect(await lint(repo)).toContain(
      'error deprecated-rule-in-flow docs/flows/tickets.md flow F-TKT-001 precondition P1 cites rule R-TKT-007, which is deprecated\n' +
        '  hint: cite the rule that replaces R-TKT-007, or remove it\n',
    );
  });
  // @endrule R-LIN-024

  // @rule R-LIN-026
  it('reports a next that is not a step of the flow', async () => {
    const repo = await flowsRepo();
    await edit(repo, TICKETS, (source) => source.replace('next: [S2]', 'next: [S9]'));

    expect(await lint(repo)).toContain(
      'error bad-next docs/flows/tickets.md step S1 of flow F-TKT-001 goes next to S9, which is not a step of the flow\n',
    );
  });
  // @endrule R-LIN-026

  // @rule R-LIN-026
  it('reports a step id used twice', async () => {
    const repo = await flowsRepo();
    await edit(repo, TICKETS, (source) => source.replace('  - id: S5\n', '  - id: S4\n'));

    expect(await lint(repo)).toContain(
      'error duplicate-step-id docs/flows/tickets.md flow F-TKT-001 defines S4 more than once\n',
    );
  });
  // @endrule R-LIN-026

  // @rule R-LIN-026
  it('warns about a step done by an actor the flow does not list', async () => {
    const repo = await flowsRepo();
    await edit(repo, TICKETS, (source) =>
      source.replace('actor: Atención al cliente', 'actor: Bodega'),
    );

    expect(await lint(repo)).toBe(
      UNTESTED_S5 +
        'warning unknown-actor docs/flows/tickets.md step S1 of flow F-TKT-001 is done by "Bodega", who is not in actors\n' +
        '  hint: add the actor to actors, or fix the name\n' +
        '1 error, 1 warning\n',
    );
  });
  // @endrule R-LIN-026

  // @rule R-LIN-026
  it('reports an e2e file that does not exist', async () => {
    const repo = await flowsRepo();
    await edit(repo, AGENDA, (source) =>
      source.replace('e2e: e2e/agendamiento.e2e.ts', 'e2e: e2e/missing.e2e.ts'),
    );

    expect(await lint(repo)).toBe(
      'error bad-e2e docs/flows/agendamiento.md e2e of flow F-AGE-001 names e2e/missing.e2e.ts, which does not exist\n' +
        '  hint: fix the path, or remove it from e2e\n' +
        'warning untested-flow docs/flows/agendamiento.md flow F-AGE-001 has no test yet\n' +
        '  hint: wrap the test that walks the flow in "@flow F-AGE-001" … "@endflow F-AGE-001", with a "@step" per step\n' +
        '1 error, 1 warning\n',
    );
  });
  // @endrule R-LIN-026

  // @rule R-LIN-026
  it('reports a region outside the e2e files of its flow', async () => {
    const repo = await flowsRepo();
    await edit(repo, TICKETS, (source) =>
      source.replace('epic: KAN-453\n', 'epic: KAN-453\ne2e: [e2e/agendamiento.e2e.ts]\n'),
    );

    expect(await lint(repo)).toContain(
      'error bad-e2e tests/flows/tickets.e2e.ts:3 a "@flow F-TKT-001" region sits in tests/flows/tickets.e2e.ts, which is not in its e2e\n',
    );
  });
  // @endrule R-LIN-026

  // @rule R-LIN-025
  it('warns about a flow without a test instead of reporting each step', async () => {
    const repo = await flowsRepo();
    await edit(repo, TICKETS_TEST, (source) =>
      source.replace(/^\s*\/\/ @(?:end)?flow F-TKT-001\n|^\s*\/\/ @step S\d\n/gm, ''),
    );

    expect(await lint(repo)).toBe(
      UNTESTED_S5 +
        'warning untested-flow docs/flows/tickets.md flow F-TKT-001 has no test yet\n' +
        '  hint: wrap the test that walks the flow in "@flow F-TKT-001" … "@endflow F-TKT-001", with a "@step" per step\n' +
        '1 error, 1 warning\n',
    );
  });
  // @endrule R-LIN-025

  // @rule R-LIN-026
  it('reports a step marker that is not a step of its flow', async () => {
    const repo = await flowsRepo();
    await edit(repo, TICKETS_TEST, (source) => source.replace('// @step S5', '// @step S9'));

    expect(await lint(repo)).toContain(
      'error unknown-step-tag tests/flows/tickets.e2e.ts:27 "@step S9" is not a step of flow F-TKT-001\n',
    );
  });
  // @endrule R-LIN-026

  // @rule R-LIN-026
  it('reports a step marker outside any flow region', async () => {
    const repo = await flowsRepo();
    await edit(repo, TICKETS_TEST, (source) =>
      source.replace("from '@playwright/test';\n", "from '@playwright/test';\n// @step S1\n"),
    );

    expect(await lint(repo)).toContain(
      'error unknown-step-tag tests/flows/tickets.e2e.ts:2 "@step S1" is outside any "@flow" region\n',
    );
  });
  // @endrule R-LIN-026

  // @rule R-LIN-026
  it('reports a region of a flow that does not exist', async () => {
    const repo = await flowsRepo();
    await edit(repo, TICKETS_TEST, (source) =>
      source.replace(
        '// @flow F-TKT-001\n',
        '// @flow F-TKT-001\n// @flow F-TKT-009\n// @endflow F-TKT-009\n',
      ),
    );

    expect(await lint(repo)).toContain(
      'error unknown-flow-tag tests/flows/tickets.e2e.ts:4 a test marks flow F-TKT-009, which does not exist\n',
    );
  });
  // @endrule R-LIN-026

  // @rule R-LIN-026
  it('reports unclosed and unmatched flow markers', async () => {
    const unclosed = await flowsRepo();
    await edit(unclosed, TICKETS_TEST, (source) => source.replace('// @endflow F-TKT-001\n', ''));
    const unmatched = await flowsRepo();
    await edit(unmatched, TICKETS_TEST, (source) => `${source}// @endflow F-TKT-001\n`);

    expect(await lint(unclosed)).toContain(
      'error unclosed-flow-tag tests/flows/tickets.e2e.ts:3 "@flow F-TKT-001" has no matching "@endflow F-TKT-001"\n',
    );
    expect(await lint(unmatched)).toContain(
      'error unmatched-endflow-tag tests/flows/tickets.e2e.ts:32 "@endflow F-TKT-001" has no open "@flow F-TKT-001"\n',
    );
  });
  // @endrule R-LIN-026

  // @rule R-LIN-026
  it('warns about a flow marker that follows code', async () => {
    const repo = await flowsRepo();
    await edit(repo, TICKETS_TEST, (source) =>
      source.replace(
        "    // @step S3\n    // @rule R-TKT-003\n    await Promise.resolve('comment');",
        "    // @rule R-TKT-003\n    await Promise.resolve('comment'); // @step S3",
      ),
    );

    expect(await lint(repo)).toContain(
      'warning misplaced-marker tests/flows/tickets.e2e.ts:17 @step S3 follows code on the same line, so it does not count\n',
    );
  });
  // @endrule R-LIN-026

  // @rule R-FLW-001
  it('reports a flow id whose prefix is not declared', async () => {
    const repo = await flowsRepo();
    await edit(repo, TICKETS, (source) => source.replace('id: F-TKT-001', 'id: F-ZZZ-001'));

    expect(await lint(repo)).toContain(
      'error id-prefix-mismatch docs/flows/tickets.md field "id" must use a prefix declared in flowPrefixes (TKT, AGE)\n' +
        '  hint: declare the prefix under flowPrefixes in rulebookguard.config.yaml, or change the id\n',
    );
  });
  // @endrule R-FLW-001

  // @rule R-FLW-001
  it('reports two flows with the same id', async () => {
    const repo = await flowsRepo();
    await edit(repo, AGENDA, (source) => source.replace('id: F-AGE-001', 'id: F-TKT-001'));

    expect(await lint(repo)).toContain(
      'error duplicate-id docs/flows/tickets.md field "id" duplicates the id of docs/flows/agendamiento.md\n' +
        '  hint: give one of the flows another id\n',
    );
  });
  // @endrule R-FLW-001

  it('reports a flow that breaks its schema', async () => {
    const repo = await flowsRepo();
    await edit(repo, TICKETS, (source) =>
      source.replace('actors: [Atención al cliente, Operador de mesa]', 'actors: []'),
    );

    expect(await lint(repo)).toContain(
      'error schema docs/flows/tickets.md field "actors" must NOT have fewer than 1 items\n',
    );
  });

  it('writes the messages in Spanish', async () => {
    const repo = await flowsRepo();
    await writeFile(
      join(repo, 'rulebookguard.config.yaml'),
      `${await readFile(join(repo, 'rulebookguard.config.yaml'), 'utf8')}language: es\n`,
    );

    const output = await lint(repo);

    expect(output).toMatch(/^error untested-step docs\/flows\/agendamiento\.md .*S5/);
    expect(output).toContain('  sugerencia: ');
    expect(output).toContain('1 error, 0 avisos\n');
  });
});
