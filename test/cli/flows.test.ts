import { appendFile, cp } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vite-plus/test';
import { scratchDir } from '../scratch.ts';
import { fixtureRoot, runCli } from './run.ts';

const FLOWS = fixtureRoot('flows');
const AGE =
  'F-AGE-001 [pending steps, 4/5] Agendar una orden con el cliente antes de despacharla (KAN-441)';
const TKT = 'F-TKT-001 [proposed rules, 4/5] Atender un caso a distancia con un ticket (KAN-453)';
const FLOW_USAGE =
  'Usage: rulebookguard flow show <id> [--json] | rulebookguard flow status <id> [--report <file>] [--json]';

async function spanishCopy(): Promise<string> {
  const dir = await scratchDir();
  await cp(FLOWS, dir, { recursive: true });
  await appendFile(join(dir, 'rulebookguard.config.yaml'), 'language: es\n');
  return dir;
}

describe('flows', () => {
  // @rule R-FLW-003
  it('lists every flow with its state and ready steps', async () => {
    expect(await runCli(['flows'], FLOWS)).toEqual({
      status: 0,
      stdout: `${AGE}\n${TKT}\n`,
      stderr: '',
    });
  });
  // @endrule R-FLW-003

  // @rule R-FLW-002
  it('takes the state of each step from a Playwright report', async () => {
    const result = await runCli(['flows', '--report', 'reports/red.json'], FLOWS);

    expect(result.stdout).toBe(
      `${AGE}\nF-TKT-001 [failing tests, 0/5] Atender un caso a distancia con un ticket (KAN-453)\n`,
    );
  });
  // @endrule R-FLW-002

  it('filters by epic, actor and state', async () => {
    expect((await runCli(['flows', '--epic', 'KAN-453'], FLOWS)).stdout).toBe(`${TKT}\n`);
    expect((await runCli(['flows', '--actor', 'Coordinador'], FLOWS)).stdout).toBe(`${AGE}\n`);
    expect((await runCli(['flows', '--status', 'pending-steps'], FLOWS)).stdout).toBe(`${AGE}\n`);
  });

  it('rejects an unknown state', async () => {
    expect(await runCli(['flows', '--status', 'nope'], FLOWS)).toEqual({
      status: 2,
      stdout: '',
      stderr:
        'Invalid status "nope": expected one of closed, failing-tests, pending-steps, proposed-rules.\n',
    });
  });

  it('prints JSON', async () => {
    const result = await runCli(['flows', '--json'], FLOWS);
    const json = JSON.parse(result.stdout);

    expect(json.flows.map((flow: { id: string }) => flow.id)).toEqual(['F-AGE-001', 'F-TKT-001']);
    expect(json.flows[0]).toMatchObject({
      file: 'docs/flows/agendamiento.md',
      state: 'pending-steps',
      flags: ['pending-steps', 'proposed-rules'],
      ready: 4,
      total: 5,
    });
  });
});

describe('flow show', () => {
  it('prints the flow with its preconditions, steps and markers', async () => {
    const result = await runCli(['flow', 'show', 'F-TKT-001'], FLOWS);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain(
      'F-TKT-001: Atender un caso a distancia con un ticket\nepic: KAN-453\n',
    );
    expect(result.stdout).toContain('tests: tests/flows/tickets.e2e.ts:3-31\n');
    expect(result.stdout).toContain(
      '  P1 El tipo de servicio «REPARACION» está marcado de mesa de control\n',
    );
    expect(result.stdout).toContain(
      '  S4 Operador de mesa · Ticket › Derivar a orden\n' +
        '     does: Deriva el ticket a una orden precargada y la publica\n' +
        '     sees: La orden precargada; después, el ticket «Derivado a orden» con {número de orden}\n' +
        '     rules: R-TKT-004 [proposed], R-TKT-005 [active]\n' +
        '     stories: KAN-458\n' +
        '     next: (end)\n' +
        '     @step: tests/flows/tickets.e2e.ts:20\n',
    );
    expect(result.stdout).toContain('# Atender un caso a distancia con un ticket\n');
  });

  it('fails on an unknown flow id', async () => {
    expect(await runCli(['flow', 'show', 'F-XXX-001'], FLOWS)).toEqual({
      status: 1,
      stdout: '',
      stderr: 'Unknown flow id "F-XXX-001". Run "rulebookguard flows" to list them.\n',
    });
  });

  it('takes no report', async () => {
    expect(await runCli(['flow', 'show', 'F-TKT-001', '--report', 'x'], FLOWS)).toEqual({
      status: 2,
      stdout: '',
      stderr: `flow show takes no --report. ${FLOW_USAGE}\n`,
    });
  });

  it('rejects a missing or unknown subcommand', async () => {
    expect(await runCli(['flow'], FLOWS)).toEqual({
      status: 2,
      stdout: '',
      stderr: `Missing argument <show|status>. ${FLOW_USAGE}\n`,
    });
    expect(await runCli(['flow', 'bogus', 'F-TKT-001'], FLOWS)).toEqual({
      status: 2,
      stdout: '',
      stderr: `Unknown flow subcommand "bogus": expected show or status. ${FLOW_USAGE}\n`,
    });
  });
});

describe('flow status', () => {
  // @rule R-FLW-002
  it('prints the state of each step without a report', async () => {
    expect(await runCli(['flow', 'status', 'F-TKT-001'], FLOWS)).toEqual({
      status: 0,
      stdout:
        'F-TKT-001: Atender un caso a distancia con un ticket\n' +
        'P1 ready\nS1 ready\nS2 ready\nS3 ready\nS4 proposed rules: R-TKT-004\nS5 ready\n' +
        '4 of 5 steps ready; 1 of 1 precondition\n',
      stderr: '',
    });
  });
  // @endrule R-FLW-002

  // @rule R-FLW-002
  it('prints the test of each step from a report', async () => {
    const result = await runCli(
      ['flow', 'status', 'F-TKT-001', '--report', 'reports/red.json'],
      FLOWS,
    );

    expect(result.stdout).toContain(
      'S4 failing tests/flows/tickets.e2e.ts:5 "crear, tomar, comentar y derivar a orden"\n' +
        'S5 skipped tests/flows/tickets.e2e.ts:26 "resolver a distancia"\n' +
        '0 of 5 steps ready; 1 of 1 precondition\n',
    );
  });
  // @endrule R-FLW-002

  // @rule R-FLW-002
  it('marks a step without a test as untested', async () => {
    const result = await runCli(
      ['flow', 'status', 'F-AGE-001', '--report', 'reports/red.json'],
      FLOWS,
    );

    expect(result.stdout).toContain(
      'S4 ready e2e/agendamiento.e2e.ts:5 "agendar después de un intento fallido"\nS5 untested\n',
    );
  });
  // @endrule R-FLW-002

  it('fails on a report it cannot read', async () => {
    const result = await runCli(['flow', 'status', 'F-TKT-001', '--report', 'nope.json'], FLOWS);

    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/^Cannot read the report nope\.json: /);
  });

  it('prints JSON', async () => {
    const result = await runCli(['flow', 'status', 'F-AGE-001', '--json'], FLOWS);
    const json = JSON.parse(result.stdout);

    expect(json.state).toBe('pending-steps');
    expect(json.steps.at(-1)).toMatchObject({ id: 'S5', state: 'untested' });
  });

  it('speaks Spanish when the config asks for it', async () => {
    const repo = await spanishCopy();

    const result = await runCli(
      ['flow', 'status', 'F-TKT-001', '--report', 'reports/red.json'],
      repo,
    );

    expect(result.stdout).toContain(
      'S5 saltado tests/flows/tickets.e2e.ts:26 "resolver a distancia"\n',
    );
    expect((await runCli(['flows'], repo)).stdout).toContain('F-TKT-001 [reglas proposed, 4/5]');
  });
});

describe('impact', () => {
  // @rule R-FLW-004
  it('lists the flows that use a rule', async () => {
    const result = await runCli(['impact', 'R-TKT-003'], FLOWS);

    expect(result.stdout).toContain('Flows using R-TKT-003 (1):\n  F-TKT-001 S3, S5\n');
  });
  // @endrule R-FLW-004
});
