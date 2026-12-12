import { cp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vite-plus/test';
import { runCli as run } from '../../src/commands/run.ts';
import { scratchDir } from '../scratch.ts';
import { fixtureRoot } from './run.ts';

async function scratchRepo(): Promise<string> {
  const dir = await scratchDir();
  await cp(fixtureRoot('repo'), dir, { recursive: true });
  return dir;
}

async function hook(input: string, cwd: string) {
  let stdout = '';
  let stderr = '';
  const status = await run(['hook'], {
    cwd,
    stdout: (text) => {
      stdout += text;
    },
    stderr: (text) => {
      stderr += text;
    },
    stdin: async () => input,
  });
  return { status, stdout, stderr };
}

function event(filePath: string, extra: Record<string, unknown> = {}): string {
  return JSON.stringify({
    hook_event_name: 'PreToolUse',
    tool_name: 'Write',
    tool_input: { file_path: filePath, content: 'package x\n' },
    ...extra,
  });
}

function editEvent(filePath: string, toolName = 'Edit'): string {
  return JSON.stringify({
    hook_event_name: 'PreToolUse',
    tool_name: toolName,
    tool_input: { file_path: filePath, old_string: 'a', new_string: 'b' },
  });
}

function sessionStart(cwd: string, source = 'startup'): string {
  return JSON.stringify({ hook_event_name: 'SessionStart', session_id: 's', source, cwd });
}

function context(stdout: string, eventName = 'PreToolUse'): string {
  const output = JSON.parse(stdout) as {
    hookSpecificOutput: { hookEventName: string; additionalContext: string };
  };
  expect(Object.keys(output)).toEqual(['hookSpecificOutput']);
  expect(Object.keys(output.hookSpecificOutput)).toEqual(['hookEventName', 'additionalContext']);
  expect(output.hookSpecificOutput.hookEventName).toBe(eventName);
  return output.hookSpecificOutput.additionalContext;
}

describe('hook', () => {
  it('injects the active rules anchored to the edited file, found from the file itself', async () => {
    const repo = await scratchRepo();
    const elsewhere = await scratchDir();

    const result = await hook(event(join(repo, 'src/clients/create.go')), elsewhere);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    expect(context(result.stdout)).toBe(
      [
        'Business rules anchored to src/clients/create.go (rulebookguard). They are the source of truth: keep any change to this file consistent with them, and change the rule first if a change alters its behavior.',
        '',
        '## R-BIL-001 (billing): Every new client gets a zero-balance account.',
        'Rule file: docs/rules/billing/R-BIL-001.md',
        '',
        (await body(repo, 'docs/rules/billing/R-BIL-001.md')).trim(),
        '',
        '## R-CLI-001 (clients): A client document number is unique per country.',
        'Rule file: docs/rules/clients/R-CLI-001.md',
        '',
        '# Unique document number',
        '',
        'Two clients in the same country cannot share a document number.',
      ].join('\n'),
    );
  });

  it('tells which lines of the file implement each rule, in the configured language', async () => {
    const repo = await scratchRepo();
    await writeFile(
      join(repo, 'src/clients/create.go'),
      'package clients\n\n// @implements R-CLI-001\nfunc Create() {}\n// @endimplements R-CLI-001\n',
    );

    const english = context((await hook(event(join(repo, 'src/clients/create.go')), repo)).stdout);
    await writeFile(
      join(repo, 'rulebookguard.config.yaml'),
      `${await readFile(join(repo, 'rulebookguard.config.yaml'), 'utf8')}language: es\n`,
    );
    const spanish = context((await hook(event(join(repo, 'src/clients/create.go')), repo)).stdout);

    expect(english).toContain('Rule file: docs/rules/billing/R-BIL-001.md\n\n');
    expect(english).toContain('Rule file: docs/rules/clients/R-CLI-001.md\nLines: 3-5\n\n');
    expect(spanish).toContain(
      'Archivo de la regla: docs/rules/clients/R-CLI-001.md\nLíneas: 3-5\n\n',
    );
  });

  it('adds the lines of the rule evidence in the file', async () => {
    const repo = await scratchRepo();
    const rule = join(repo, 'docs/rules/clients/R-CLI-001.md');
    await writeFile(
      rule,
      (await readFile(rule, 'utf8')).replace(
        /^id: .*$/m,
        "$&\norigin: extracted\nevidence: ['src/clients/create.go Create']",
      ),
    );

    const text = context((await hook(event(join(repo, 'src/clients/create.go')), repo)).stdout);

    expect(text).toContain('Rule file: docs/rules/clients/R-CLI-001.md\nLines: 3-3\n\n');
  });

  it('answers a PostToolUse event of Read, so the rules arrive with the file contents', async () => {
    const repo = await scratchRepo();
    const input = JSON.stringify({
      hook_event_name: 'PostToolUse',
      tool_name: 'Read',
      tool_input: { file_path: join(repo, 'src/billing/invoice.go') },
      tool_response: { type: 'text' },
    });

    const result = await hook(input, repo);

    expect(context(result.stdout, 'PostToolUse')).toContain('## R-BIL-001 (billing)');
  });

  it('prints nothing for an event other than PreToolUse or PostToolUse', async () => {
    const repo = await scratchRepo();

    const result = await hook(
      event(join(repo, 'src/billing/invoice.go'), { hook_event_name: 'UserPromptSubmit' }),
      repo,
    );

    expect(result).toEqual({ status: 0, stdout: '', stderr: '' });
  });

  it('writes the header in the configured language', async () => {
    const repo = await scratchRepo();
    const config = join(repo, 'rulebookguard.config.yaml');
    await writeFile(config, `${await readFile(config, 'utf8')}language: es\n`);

    const result = await hook(event(join(repo, 'src/billing/invoice.go')), repo);

    expect(context(result.stdout).split('\n').slice(0, 3)).toEqual([
      'Reglas de negocio ancladas a src/billing/invoice.go (rulebookguard). Son la fuente de verdad: mantén cualquier cambio a este archivo coherente con ellas y, si un cambio altera su comportamiento, cambia primero la regla.',
      '',
      '## R-BIL-001 (billing): Every new client gets a zero-balance account.',
    ]);
    expect(context(result.stdout)).toContain(
      'Archivo de la regla: docs/rules/billing/R-BIL-001.md',
    );
  });

  it('resolves a relative file path against the cwd of the event', async () => {
    const repo = await scratchRepo();

    const result = await hook(event('src/billing/invoice.go', { cwd: repo }), await scratchDir());

    expect(context(result.stdout)).toContain('## R-BIL-001 (billing)');
  });

  it('covers a Write to a file in a directory that does not exist yet', async () => {
    const repo = await scratchRepo();
    const input = JSON.stringify({
      hook_event_name: 'PreToolUse',
      tool_name: 'Write',
      tool_input: { file_path: join(repo, 'src/clients/new/merge.go'), content: 'package clients' },
    });

    const result = await hook(input, repo);

    expect(context(result.stdout)).toContain('## R-CLI-001 (clients)');
  });

  it('lists summaries only when the rule bodies are too long', async () => {
    const repo = await scratchRepo();
    const file = join(repo, 'docs/rules/clients/R-CLI-001.md');
    await writeFile(file, `${await readFile(file, 'utf8')}\n${'x'.repeat(10_001)}\n`);

    const text = context((await hook(event(join(repo, 'src/clients/create.go')), repo)).stdout);

    expect(text).not.toContain('xxxx');
    expect(text).not.toContain('# Unique document number');
    expect(text.split('\n').slice(2)).toEqual([
      '## R-BIL-001 (billing): Every new client gets a zero-balance account.',
      'Rule file: docs/rules/billing/R-BIL-001.md',
      '',
      '## R-CLI-001 (clients): A client document number is unique per country.',
      'Rule file: docs/rules/clients/R-CLI-001.md',
      '',
      'Rule texts omitted (over 10000 characters); run `rulebookguard show <id>` for the full text.',
    ]);
  });

  // @rule R-AGT-001
  it.each([
    ['a file no active rule is anchored to', (repo: string) => event(join(repo, 'README.md'))],
    ['a file outside any rulebook', (_repo: string) => event('/nonexistent/rulebookguard/x.go')],
    ['input that is not JSON', (_repo: string) => 'not json'],
    [
      'an event without a name',
      (repo: string) =>
        JSON.stringify({
          tool_name: 'Edit',
          tool_input: { file_path: join(repo, 'src/billing/invoice.go') },
        }),
    ],
    [
      'an event without a file path',
      (_repo: string) => JSON.stringify({ tool_name: 'Edit', tool_input: {} }),
    ],
  ])('prints nothing and exits 0 for %s', async (_name, input) => {
    const repo = await scratchRepo();

    expect(await hook(input(repo), repo)).toEqual({ status: 0, stdout: '', stderr: '' });
  });

  it('never blocks the edit when the config is invalid', async () => {
    const repo = await scratchRepo();
    await writeFile(join(repo, 'rulebookguard.config.yaml'), 'schema: 2\n');

    const result = await hook(event(join(repo, 'src/clients/create.go')), repo);

    expect(result.status).toBe(0);
    expect(result.stdout).toBe('');
  });
  // @endrule R-AGT-001

  // @rule R-AGT-005
  it.each(['startup', 'resume', 'clear', 'compact'])(
    'hands over the rule impact protocol on a SessionStart from %s, found from the cwd of the event',
    async (source) => {
      const repo = await scratchRepo();
      const elsewhere = await scratchDir();

      const result = await hook(sessionStart(join(repo, 'src/clients'), source), elsewhere);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe('');
      const text = context(result.stdout, 'SessionStart');
      expect(text.split('\n')[0]).toBe(
        'This project keeps its business rules in a rulebookguard rulebook. On every task, small or large, run a rule impact analysis before you plan or change behavior:',
      );
      for (const step of [
        '1. Explore:',
        '2. Classify',
        '3. Never change an active rule on your own',
        '4. In a plan or spec',
        'review its questions for the business with the user, one at a time, and record each answer under `## Decisions` (the `rule-review` skill)',
        '5. Implement in this order: rule file, then tests tagged `@rule <ID>`, then code, then `lint`.',
        '6. Before a pull request, run `rulebookguard lint --base <the branch the pull request targets>`',
      ]) {
        expect(text).toContain(step);
      }
    },
  );
  // @endrule R-AGT-005

  // @rule R-AGT-005
  it('hands over the protocol in the configured language', async () => {
    const repo = await scratchRepo();
    const config = join(repo, 'rulebookguard.config.yaml');
    await writeFile(config, `${await readFile(config, 'utf8')}language: es\n`);

    const result = await hook(sessionStart(repo), repo);

    expect(context(result.stdout, 'SessionStart').split('\n')[0]).toBe(
      'Este proyecto guarda sus reglas de negocio en un rulebook de rulebookguard. En cada tarea, pequeña o grande, haz un análisis de impacto sobre las reglas antes de planificar o cambiar comportamiento:',
    );
    expect(context(result.stdout, 'SessionStart')).toContain(
      'revisa con el usuario sus preguntas para el negocio, una a la vez, y registra cada respuesta en `## Decisions` (la skill `rule-review`)',
    );
  });
  // @endrule R-AGT-005

  // @rule R-AGT-005
  it.each([
    ['a folder without a rulebook', async () => await scratchDir()],
    [
      'an invalid config',
      async () => {
        const repo = await scratchRepo();
        await writeFile(join(repo, 'rulebookguard.config.yaml'), 'schema: 2\n');
        return repo;
      },
    ],
  ])('prints nothing and exits 0 on a SessionStart in %s', async (_name, folder) => {
    const cwd = await folder();

    expect(await hook(sessionStart(cwd), cwd)).toEqual({ status: 0, stdout: '', stderr: '' });
  });
  // @endrule R-AGT-005

  // @rule R-AGT-008
  it('names the rules of a file before an edit, without their texts', async () => {
    const repo = await scratchRepo();

    const result = await hook(editEvent(join(repo, 'src/clients/create.go')), repo);

    expect(result.status).toBe(0);
    expect(context(result.stdout)).toBe(
      [
        'Business rules anchored to src/clients/create.go (rulebookguard). They are the source of truth: keep any change to this file consistent with them, and change the rule first if a change alters its behavior.',
        '',
        '## R-BIL-001 (billing): Every new client gets a zero-balance account.',
        'Rule file: docs/rules/billing/R-BIL-001.md',
        '',
        '## R-CLI-001 (clients): A client document number is unique per country.',
        'Rule file: docs/rules/clients/R-CLI-001.md',
        '',
        'Rule texts are not repeated on an edit; read a rule in full with the `rules_show` tool (or `rulebookguard show <id>`) before an edit that touches it.',
      ].join('\n'),
    );
  });

  it('names the rules before a MultiEdit too, in the configured language', async () => {
    const repo = await scratchRepo();
    const config = join(repo, 'rulebookguard.config.yaml');
    await writeFile(config, `${await readFile(config, 'utf8')}language: es\n`);

    const text = context(
      (await hook(editEvent(join(repo, 'src/billing/invoice.go'), 'MultiEdit'), repo)).stdout,
    );

    expect(text).toContain('## R-BIL-002 (billing): Invoices are numbered without gaps.');
    expect(text).not.toContain('Invoice numbers');
    expect(text.split('\n').at(-1)).toBe(
      'En una edición no se repite el texto de las reglas; lee una regla completa con la herramienta `rules_show` (o `rulebookguard show <id>`) antes de una edición que la toque.',
    );
  });

  it('still hands over the full texts before a Write', async () => {
    const repo = await scratchRepo();

    const text = context((await hook(event(join(repo, 'src/billing/invoice.go')), repo)).stdout);

    expect(text).toContain((await body(repo, 'docs/rules/billing/R-BIL-002.md')).trim());
  });

  it('gives an edit of a file no active rule anchors nothing', async () => {
    const repo = await scratchRepo();

    expect(await hook(editEvent(join(repo, 'README.md')), repo)).toEqual({
      status: 0,
      stdout: '',
      stderr: '',
    });
  });
  // @endrule R-AGT-008

  it('is listed in the usage', async () => {
    let usage = '';
    await run(['--help'], { cwd: '/', stdout: (t) => (usage += t), stderr: () => {} });
    expect(usage).toContain('  hook  ');
    expect(usage).toMatch(/hook .*PreToolUse and PostToolUse/);
    expect(usage).toContain('SessionStart');
  });
});

async function body(repo: string, file: string): Promise<string> {
  const source = await readFile(join(repo, file), 'utf8');
  return source.slice(source.indexOf('---', 3) + 3);
}
