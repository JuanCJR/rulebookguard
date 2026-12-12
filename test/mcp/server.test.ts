import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { describe, expect, it } from 'vite-plus/test';
import { createRulesServer } from '../../src/mcp/server.ts';
import { runCli, fixtureRoot } from '../cli/run.ts';
import { scratchDir } from '../scratch.ts';

async function connect(
  projectDir: string,
  { roots, clientRoots = true }: { roots?: string[]; clientRoots?: boolean } = {},
): Promise<Client> {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await createRulesServer(projectDir, { clientRoots }).connect(serverTransport);
  const client = new Client(
    { name: 'test', version: '0.0.0' },
    roots === undefined ? {} : { capabilities: { roots: {} } },
  );
  if (roots !== undefined) {
    client.setRequestHandler('roots/list', () => ({
      roots: roots.map((dir) => ({ uri: pathToFileURL(dir).href })),
    }));
  }
  await client.connect(clientTransport);
  return client;
}

function text(result: Awaited<ReturnType<Client['callTool']>>): string {
  const content = result.content as { type: string; text: string }[];
  expect(content).toHaveLength(1);
  expect(content[0]?.type).toBe('text');
  return content[0]?.text ?? '';
}

const repo = fixtureRoot('repo');
const HINT =
  'If the server runs outside the project, call the tool again with project set to the absolute path of the workspace folder.';

describe('mcp server', () => {
  it('identifies itself with the package version and lists its tools', async () => {
    const client = await connect(repo);
    const { version } = JSON.parse(
      await readFile(new URL('../../package.json', import.meta.url), 'utf8'),
    ) as { version: string };

    expect(client.getServerVersion()).toMatchObject({ name: 'rulebookguard', version });
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual([
      'rules_for',
      'rules_show',
      'contexts',
      'rules_list',
      'rules_search',
      'rules_affected',
      'flows_list',
      'flows_show',
      'flows_status',
      'lint',
    ]);
    expect(tools.map((tool) => Object.keys(tool.inputSchema.properties ?? {}))).toEqual([
      ['path', 'project'],
      ['id', 'project'],
      ['project'],
      ['context', 'status', 'project'],
      ['text', 'context', 'project'],
      ['paths', 'searches', 'project'],
      ['epic', 'actor', 'status', 'report', 'project'],
      ['id', 'project'],
      ['id', 'report', 'project'],
      ['base', 'project'],
    ]);
  });

  it('rules_for answers what for --json answers', async () => {
    const client = await connect(repo);

    const result = await client.callTool({
      name: 'rules_for',
      arguments: { path: 'src/clients/create.go' },
    });

    expect(result.isError).toBeFalsy();
    expect(text(result)).toBe(
      (await runCli(['for', 'src/clients/create.go', '--json'], repo)).stdout,
    );
  });

  // @rule R-AGT-009
  it('rules_for answers for a folder, also from an absolute path', async () => {
    const client = await connect(await scratchDir());

    const result = await client.callTool({
      name: 'rules_for',
      arguments: { path: join(repo, 'src/clients') },
    });

    expect(result.isError).toBeFalsy();
    expect(JSON.parse(text(result))).toMatchObject({ path: 'src/clients', folder: true });
    expect(text(result)).toBe((await runCli(['for', 'src/clients', '--json'], repo)).stdout);
  });
  // @endrule R-AGT-009

  it('rules_show answers what show --json answers', async () => {
    const client = await connect(repo);

    const result = await client.callTool({ name: 'rules_show', arguments: { id: 'R-CLI-001' } });

    expect(result.isError).toBeFalsy();
    expect(text(result)).toBe((await runCli(['show', 'R-CLI-001', '--json'], repo)).stdout);
  });

  it('contexts, rules_list and rules_search answer what their --json commands answer', async () => {
    const client = await connect(repo);
    const calls: [string, Record<string, string>, string[]][] = [
      ['contexts', {}, ['contexts']],
      ['rules_list', {}, ['list']],
      [
        'rules_list',
        { context: 'clients', status: 'active' },
        ['list', '--context', 'clients', '--status', 'active'],
      ],
      ['rules_search', { text: 'invoice' }, ['search', 'invoice']],
      [
        'rules_search',
        { text: 'client', context: 'billing' },
        ['search', 'client', '--context', 'billing'],
      ],
    ];

    for (const [name, args, cli] of calls) {
      const result = await client.callTool({ name, arguments: args });
      expect(result.isError).toBeFalsy();
      expect(text(result)).toBe((await runCli([...cli, '--json'], repo)).stdout);
    }
  });

  it('flows_list, flows_show and flows_status answer what their --json commands answer', async () => {
    const flows = fixtureRoot('flows');
    const client = await connect(flows);
    const calls: [string, Record<string, string>, string[]][] = [
      ['flows_list', {}, ['flows']],
      [
        'flows_list',
        { report: 'reports/red.json', epic: 'KAN-453' },
        ['flows', '--report', 'reports/red.json', '--epic', 'KAN-453'],
      ],
      ['flows_show', { id: 'F-TKT-001' }, ['flow', 'show', 'F-TKT-001']],
      [
        'flows_status',
        { id: 'F-AGE-001', report: 'reports/red.json' },
        ['flow', 'status', 'F-AGE-001', '--report', 'reports/red.json'],
      ],
    ];

    for (const [name, args, cli] of calls) {
      const result = await client.callTool({ name, arguments: args });
      expect(result.isError).toBeFalsy();
      expect(text(result)).toBe((await runCli([...cli, '--json'], flows)).stdout);
    }
  });

  it('reports an unknown flow as a tool error with the CLI message', async () => {
    const client = await connect(fixtureRoot('flows'));

    const result = await client.callTool({ name: 'flows_show', arguments: { id: 'F-XXX-001' } });

    expect(result.isError).toBe(true);
    expect(text(result)).toContain('Unknown flow id "F-XXX-001".');
  });

  // @rule R-AGT-006
  it('sends the rule impact protocol as its instructions', async () => {
    const client = await connect(repo);

    const instructions = client.getInstructions() ?? '';

    expect(instructions.split('\n')[0]).toBe(
      'When the workspace has a rulebookguard.config.yaml, it keeps its business rules in a rulebookguard rulebook. On every task, small or large, run a rule impact analysis before you plan or change behavior:',
    );
    for (const step of [
      '1. Explore:',
      '2. Classify',
      '3. Never change an active rule',
      '6. Before a pull request',
    ]) {
      expect(instructions).toContain(step);
    }
  });
  // @endrule R-AGT-006

  // @rule R-AGT-007
  it('rules_affected answers what affected --json answers', async () => {
    const client = await connect(repo);

    const result = await client.callTool({
      name: 'rules_affected',
      arguments: {
        paths: ['src/clients/create.go', 'README.md'],
        searches: ['invoice', 'loyalty points'],
      },
    });

    expect(result.isError).toBeFalsy();
    expect(text(result)).toBe(
      (
        await runCli(
          [
            'affected',
            '--path',
            'src/clients/create.go',
            '--path',
            'README.md',
            '--search',
            'invoice',
            '--search',
            'loyalty points',
            '--json',
          ],
          repo,
        )
      ).stdout,
    );
  });

  it('rules_affected with nothing to look for is a tool error with the CLI message', async () => {
    const client = await connect(repo);

    const result = await client.callTool({ name: 'rules_affected', arguments: {} });

    expect(result.isError).toBe(true);
    expect(text(result)).toBe((await runCli(['affected'], repo)).stderr.trim());
  });
  // @endrule R-AGT-007

  it('lint answers the lint JSON as data even when lint finds errors', async () => {
    const client = await connect(repo);
    const expected = await runCli(['lint', '--json'], repo);
    expect(expected.status).toBe(1);

    const result = await client.callTool({ name: 'lint', arguments: {} });

    expect(result.isError).toBeFalsy();
    expect(text(result)).toBe(expected.stdout);
  });

  // @rule R-AGT-002
  it('reports a lint that cannot run as a tool error with the CLI message', async () => {
    const project = await scratchDir();
    const client = await connect(project);

    const result = await client.callTool({ name: 'lint', arguments: { base: 'main' } });

    expect(result.isError).toBe(true);
    expect(text(result)).toBe(
      `No rulebookguard.config.yaml in ${project} or any parent directory.\n${HINT}`,
    );
  });
  // @endrule R-AGT-002

  // @rule R-AGT-002
  it('reports an unknown rule as a tool error with the CLI message', async () => {
    const client = await connect(repo);

    const result = await client.callTool({ name: 'rules_show', arguments: { id: 'R-NOPE-001' } });

    expect(result.isError).toBe(true);
    expect(text(result)).toBe(
      'Unknown rule id "R-NOPE-001". Run "rulebookguard list" to list them.',
    );
  });
  // @endrule R-AGT-002

  // @rule R-AGT-002
  it('reports a project without a rulebook as a tool error', async () => {
    const project = await scratchDir();
    const client = await connect(project);

    const result = await client.callTool({ name: 'rules_for', arguments: { path: 'a.go' } });

    expect(result.isError).toBe(true);
    expect(text(result)).toBe(
      `No rulebookguard.config.yaml in ${project} or any parent directory.\n${HINT}`,
    );
  });
  // @endrule R-AGT-002

  // @rule R-AGT-003
  it('runs in the first client root that has a rulebook when the start directory has none', async () => {
    const start = await scratchDir();
    const other = await scratchDir();
    const client = await connect(start, { roots: [other, repo] });

    const contexts = await client.callTool({ name: 'contexts', arguments: {} });
    const rules = await client.callTool({
      name: 'rules_for',
      arguments: { path: 'src/clients/create.go' },
    });

    expect(contexts.isError).toBeFalsy();
    expect(text(contexts)).toBe((await runCli(['contexts', '--json'], repo)).stdout);
    expect(text(rules)).toBe(
      (await runCli(['for', 'src/clients/create.go', '--json'], repo)).stdout,
    );
  });
  // @endrule R-AGT-003

  // @rule R-AGT-003
  it('keeps the start directory when it has a rulebook, whatever the client roots', async () => {
    const client = await connect(repo, { roots: [fixtureRoot('lint')] });

    const result = await client.callTool({ name: 'contexts', arguments: {} });

    expect(text(result)).toBe((await runCli(['contexts', '--json'], repo)).stdout);
  });
  // @endrule R-AGT-003

  // @rule R-AGT-003
  it('ignores the client roots with an explicit project', async () => {
    const project = await scratchDir();
    const client = await connect(project, { roots: [repo], clientRoots: false });

    const result = await client.callTool({ name: 'contexts', arguments: {} });

    expect(result.isError).toBe(true);
    expect(text(result)).toBe(
      `No rulebookguard.config.yaml in ${project} or any parent directory.`,
    );
  });
  // @endrule R-AGT-003

  // @rule R-AGT-003
  it('answers the start directory error when no client root has a rulebook', async () => {
    const start = await scratchDir();
    const client = await connect(start, { roots: [await scratchDir()] });

    const result = await client.callTool({ name: 'contexts', arguments: {} });

    expect(result.isError).toBe(true);
    expect(text(result)).toBe(
      `No rulebookguard.config.yaml in ${start} or any parent directory.\n${HINT}`,
    );
  });
  // @endrule R-AGT-003

  // @rule R-AGT-004
  it('runs in the project argument of the call, whatever the start directory', async () => {
    const start = await scratchDir();
    const client = await connect(start);

    const contexts = await client.callTool({ name: 'contexts', arguments: { project: repo } });
    const rules = await client.callTool({
      name: 'rules_for',
      arguments: { path: 'src/clients/create.go', project: repo },
    });

    expect(contexts.isError).toBeFalsy();
    expect(text(contexts)).toBe((await runCli(['contexts', '--json'], repo)).stdout);
    expect(text(rules)).toBe(
      (await runCli(['for', 'src/clients/create.go', '--json'], repo)).stdout,
    );
  });
  // @endrule R-AGT-004

  // @rule R-AGT-004
  it('finds the rulebook of an absolute rules_for path when the start directory has none', async () => {
    const start = await scratchDir();
    const client = await connect(start);
    const file = join(repo, 'src/clients/create.go');

    const result = await client.callTool({ name: 'rules_for', arguments: { path: file } });

    expect(result.isError).toBeFalsy();
    expect(text(result)).toBe((await runCli(['for', file, '--json'], repo)).stdout);
  });
  // @endrule R-AGT-004

  // @rule R-AGT-004
  it('answers the error of the project argument without the hint', async () => {
    const start = await scratchDir();
    const project = await scratchDir();
    const client = await connect(start);

    const result = await client.callTool({ name: 'contexts', arguments: { project } });

    expect(result.isError).toBe(true);
    expect(text(result)).toBe(
      `No rulebookguard.config.yaml in ${project} or any parent directory.`,
    );
  });
  // @endrule R-AGT-004
});
