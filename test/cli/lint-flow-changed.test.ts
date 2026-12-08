import { cp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vite-plus/test';
import { git, initRepo } from '../git.ts';
import { scratchDir } from '../scratch.ts';
import { fixtureRoot, runCli } from './run.ts';

const TICKETS = 'docs/flows/tickets.md';
const TICKETS_TEST = 'tests/flows/tickets.e2e.ts';
const FLOW_CHANGED =
  'error flow-changed docs/flows/tickets.md flow F-TKT-001 changed since HEAD but none of its "@flow" regions changed\n' +
  '  hint: update the test inside the "@flow F-TKT-001" … "@endflow F-TKT-001" region so it walks the changed steps\n';

async function committedRepo(): Promise<string> {
  const dir = await scratchDir();
  await cp(fixtureRoot('flows'), dir, { recursive: true });
  initRepo(dir);
  return dir;
}

async function edit(repo: string, file: string, change: (source: string) => string): Promise<void> {
  const path = join(repo, file);
  const before = await readFile(path, 'utf8');
  const after = change(before);
  expect(after).not.toBe(before);
  await writeFile(path, after);
}

async function flowChanged(repo: string): Promise<boolean> {
  const result = await runCli(['lint', '--base', 'HEAD'], repo);
  return result.stdout.includes('error flow-changed ');
}

describe('lint --base with flows', () => {
  // @rule R-LIN-027
  it('reports a changed step without a change in the flow regions', async () => {
    const repo = await committedRepo();
    await edit(repo, TICKETS, (source) =>
      source.replace(
        'does: Comenta lo que intentó a distancia',
        'does: Comenta y adjunta una foto',
      ),
    );

    expect((await runCli(['lint', '--base', 'HEAD'], repo)).stdout).toContain(FLOW_CHANGED);
  });
  // @endrule R-LIN-027

  // @rule R-LIN-027
  it('reports a changed precondition', async () => {
    const repo = await committedRepo();
    await edit(repo, TICKETS, (source) =>
      source.replace('rules: [R-TKT-006]', 'rules: [R-TKT-001]'),
    );

    expect(await flowChanged(repo)).toBe(true);
  });
  // @endrule R-LIN-027

  // @rule R-LIN-027
  it('passes when a line inside a flow region changed too', async () => {
    const repo = await committedRepo();
    await edit(repo, TICKETS, (source) =>
      source.replace(
        'does: Comenta lo que intentó a distancia',
        'does: Comenta y adjunta una foto',
      ),
    );
    await edit(repo, TICKETS_TEST, (source) =>
      source.replace("Promise.resolve('comment')", "Promise.resolve('comment with a photo')"),
    );

    expect(await flowChanged(repo)).toBe(false);
  });
  // @endrule R-LIN-027

  // @rule R-LIN-027
  it('ignores a change to the stories, the title or the body', async () => {
    const repo = await committedRepo();
    await edit(repo, TICKETS, (source) =>
      source
        .replace('stories: [KAN-480]', 'stories: [KAN-480, KAN-481]')
        .replace('title: Atender', 'title: Resolver')
        .replace('Un caso que', 'Cada caso que'),
    );

    expect(await flowChanged(repo)).toBe(false);
  });
  // @endrule R-LIN-027

  // @rule R-LIN-027
  it('ignores a new flow and a flow without a test', async () => {
    const repo = await committedRepo();
    await edit(repo, TICKETS_TEST, (source) =>
      source.replace(/^\s*\/\/ @(?:end)?flow F-TKT-001\n|^\s*\/\/ @step S\d\n/gm, ''),
    );
    git(repo, 'commit', '-qam', 'drop the flow markers');
    await edit(repo, TICKETS, (source) =>
      source.replace(
        'does: Comenta lo que intentó a distancia',
        'does: Comenta y adjunta una foto',
      ),
    );
    const copy = (await readFile(join(repo, TICKETS), 'utf8')).replace('F-TKT-001', 'F-TKT-002');
    await writeFile(join(repo, 'docs/flows/tickets-2.md'), copy);

    expect(await flowChanged(repo)).toBe(false);
  });
  // @endrule R-LIN-027
});
