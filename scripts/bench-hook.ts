// Times `rulebookguard hook` on a generated rulebook of 560 rules, the way Claude Code runs it:
// through the plugin launcher, one process per event. Run from the repository root after
// `vp pack`, once on each checkout to compare, on the same machine:
//   node scripts/bench-hook.ts [--runs 10] [--rulebookguard <checkout>] [--keep <dir>]
// The first run of each event is reported apart: it is the closest to a cold start.

import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const CONTEXTS = 20;
const RULES_PER_CONTEXT = 28;

const { values } = parseArgs({
  options: {
    runs: { type: 'string', default: '10' },
    rulebookguard: { type: 'string', default: process.cwd() },
    keep: { type: 'string' },
  },
});
const runs = Number(values.runs);
const checkout = resolve(values.rulebookguard);
const root =
  values.keep === undefined ? mkdtempSync(join(tmpdir(), 'rbg-bench-')) : resolve(values.keep);

try {
  writeFixture(root, checkout);
  const launcher = join(checkout, 'rulebookguard/bin/rulebookguard.mjs');
  const events: Record<string, object> = {
    SessionStart: {
      hook_event_name: 'SessionStart',
      session_id: 's',
      source: 'startup',
      cwd: root,
    },
    'PostToolUse:Read': toolEvent(
      'PostToolUse',
      'Read',
      'apps/api/src/modules/ctx03/ctx03.service.ts',
    ),
    'PreToolUse:Write': toolEvent('PreToolUse', 'Write', 'apps/web/src/app/ctx05/page-3/view.ts'),
    'PreToolUse:Write, no rules': toolEvent('PreToolUse', 'Write', 'misc/file1.txt'),
  };
  console.log(
    `rulebookguard ${checkout}, ${runs} runs, node ${process.version}, ${process.platform}`,
  );
  console.log('| Event | First run (ms) | Median (ms) | Min (ms) | Max (ms) | Output (chars) |');
  console.log('|---|---|---|---|---|---|');
  for (const [name, event] of Object.entries(events)) {
    const input = JSON.stringify(event);
    const times: number[] = [];
    let output = '';
    for (let i = 0; i <= runs; i += 1) {
      const start = process.hrtime.bigint();
      const result = spawnSync(process.execPath, [launcher, 'hook'], {
        input,
        cwd: root,
        env: { ...process.env, CLAUDE_PROJECT_DIR: root },
      });
      times.push(Number(process.hrtime.bigint() - start) / 1e6);
      output = result.stdout.toString();
    }
    const [first = 0, ...rest] = times;
    const sorted = rest.slice().sort((a, b) => a - b);
    const ms = (value: number | undefined) => Math.round(value ?? 0);
    console.log(
      `| ${name} | ${ms(first)} | ${ms(sorted[Math.floor(sorted.length / 2)])} | ${ms(sorted[0])} | ${ms(sorted.at(-1))} | ${output.length} |`,
    );
  }
} finally {
  if (values.keep === undefined) {
    rmSync(root, { recursive: true, force: true });
  }
}

function toolEvent(name: string, tool: string, file: string): object {
  return {
    hook_event_name: name,
    tool_name: tool,
    cwd: root,
    tool_input: { file_path: join(root, file) },
  };
}

// 20 contexts of 28 rules, each with three anchors, two evidence entries and an @implements
// region, and about 6,800 versioned files.
function writeFixture(dir: string, rulebookguard: string): void {
  rmSync(dir, { recursive: true, force: true });
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  };
  write(
    'rulebookguard.config.yaml',
    "schema: 1\nrulesDir: docs/rules\nlanguage: es\ntestGlobs:\n  - 'apps/**/*.spec.ts'\n",
  );
  write('package.json', '{ "name": "bench", "private": true }\n');
  write('.gitignore', 'node_modules\n');
  for (let c = 0; c < CONTEXTS; c += 1) {
    const context = `ctx${String(c).padStart(2, '0')}`;
    const prefix = `C${String.fromCharCode(65 + c)}X`;
    const id = (r: number) => `R-${prefix}-${String(r).padStart(3, '0')}`;
    write(
      `docs/rules/${context}/_context.md`,
      `---\ncontext: ${context}\nprefix: ${prefix}\nsummary: Contexto ${context} de prueba.\n---\n\n# ${context}\n`,
    );
    let service = '';
    for (let r = 1; r <= RULES_PER_CONTEXT; r += 1) {
      service += `  // @implements ${id(r)}\n  async method${r - 1}(input: Input): Promise<void> {\n    await this.repo.save(input);\n  }\n  // @endimplements ${id(r)}\n\n`;
      write(
        `docs/rules/${context}/${id(r)}.md`,
        [
          '---',
          `id: ${id(r)}`,
          `context: ${context}`,
          `entities: [Entidad${r}, Otra]`,
          `status: ${r % 5 === 0 ? 'proposed' : 'active'}`,
          'anchors:',
          `  - 'apps/api/src/modules/${context}/**/*.ts'`,
          `  - 'apps/web/src/app/${context}/page-${r % 7}/**'`,
          `  - 'libs/shared/${context}/*.ts'`,
          'evidence:',
          `  - 'apps/api/src/modules/${context}/${context}.service.ts Service.method${r - 1}'`,
          `  - 'apps/web/src/app/${context}/page-${r % 7}/view.ts'`,
          `summary: Regla ${r} del contexto ${context} que describe un comportamiento de negocio.`,
          '---',
          '',
          `# Regla ${id(r)}`,
          '',
          'Cuando el usuario realiza la acción, el sistema valida los datos y registra el evento. '.repeat(
            6,
          ),
          '',
          '```gherkin',
          `Scenario: Caso ${r}`,
          '  Given un estado inicial',
          `  When ocurre la acción ${r}`,
          '  Then el sistema responde correctamente',
          '```',
          '',
        ].join('\n'),
      );
    }
    write(
      `apps/api/src/modules/${context}/${context}.service.ts`,
      `export class Service {\n${service}}\n`,
    );
    for (let p = 0; p < 7; p += 1) {
      for (let f = 0; f < 30; f += 1) {
        write(
          `apps/web/src/app/${context}/page-${p}/${f === 0 ? 'view' : `f${f}`}.ts`,
          `export const v = ${f};\n`,
        );
      }
    }
    for (let f = 0; f < 70; f += 1) {
      write(`apps/api/src/modules/${context}/sub/f${f}.ts`, `export const v = ${f};\n`);
    }
  }
  for (let f = 0; f < 600; f += 1) {
    write(`misc/file${f}.txt`, 'x\n');
  }
  // The launcher runs the project's own rulebookguard: point it at the checkout under test.
  mkdirSync(join(dir, 'node_modules'), { recursive: true });
  symlinkSync(rulebookguard, join(dir, 'node_modules/rulebookguard'), 'junction');
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'ignore' });
  git('init', '-q');
  git('add', '-A');
  git('-c', 'user.email=bench@example.com', '-c', 'user.name=bench', 'commit', '-qm', 'bench');
}
