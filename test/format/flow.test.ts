import { describe, expect, it } from 'vite-plus/test';
import { flowE2eFiles, flowPrefix, isFlowId, parseFlow } from '../../src/index.ts';
import { captureIssues } from './helpers.ts';

const FILE = 'docs/flows/tickets.md';

const VALID = `id: F-TKT-001
title: Atender un caso a distancia con un ticket
epic: KAN-453
actors: [Atención al cliente, Operador de mesa]
e2e: apps/web-e2e/flows/tickets.e2e.ts
preconditions:
  - id: P1
    description: El tipo de servicio está marcado de mesa de control
    rules: [R-TKT-006]
steps:
  - id: S1
    actor: Atención al cliente
    screen: Tickets › Nuevo ticket
    does: Crea el ticket
    sees: «Ticket {número} creado»
    rules: [R-TKT-001]
    stories: [KAN-455]
    next: [S2, S3]
  - id: S2
    actor: Operador de mesa
    screen: Ticket › Resolver
    does: Resuelve el caso
    sees: El ticket resuelto
  - id: S3
    actor: Operador de mesa
    screen: Ticket › Derivar
    does: Deriva a una orden
    sees: La orden {número de orden}`;

function flow(frontmatter: string, body = 'Contexto del flujo.\n'): string {
  return `---\n${frontmatter}\n---\n\n${body}`;
}

describe('parseFlow', () => {
  it('parses a flow with preconditions, branches and placeholders', () => {
    const parsed = parseFlow(flow(VALID), FILE);

    expect(parsed.id).toBe('F-TKT-001');
    expect(parsed.preconditions).toEqual([
      {
        id: 'P1',
        description: 'El tipo de servicio está marcado de mesa de control',
        rules: ['R-TKT-006'],
      },
    ]);
    expect(parsed.steps.map((step) => [step.id, step.next ?? []])).toEqual([
      ['S1', ['S2', 'S3']],
      ['S2', []],
      ['S3', []],
    ]);
    expect(parsed.steps[0]?.sees).toBe('«Ticket {número} creado»');
    expect(parsed.body).toBe('Contexto del flujo.\n');
    expect(parsed.file).toBe(FILE);
  });

  it('takes e2e as one path or a list', () => {
    expect(flowE2eFiles(parseFlow(flow(VALID), FILE))).toEqual([
      'apps/web-e2e/flows/tickets.e2e.ts',
    ]);
    const list = VALID.replace(
      'e2e: apps/web-e2e/flows/tickets.e2e.ts',
      'e2e: [a.e2e.ts, b.e2e.ts]',
    );
    expect(flowE2eFiles(parseFlow(flow(list), FILE))).toEqual(['a.e2e.ts', 'b.e2e.ts']);
    expect(flowE2eFiles(parseFlow(flow(VALID.replace(/^e2e:.*\n/m, '')), FILE))).toEqual([]);
  });

  it('needs id, title, actors and at least one step with its business fields', () => {
    const issues = captureIssues(() =>
      parseFlow(flow('id: F-TKT-001\nsteps:\n  - id: S1\n    actor: Operador'), FILE),
    );

    expect(issues).toEqual([
      { file: FILE, field: 'title', message: 'is required' },
      { file: FILE, field: 'actors', message: 'is required' },
      { file: FILE, field: 'steps[0].screen', message: 'is required' },
      { file: FILE, field: 'steps[0].does', message: 'is required' },
      { file: FILE, field: 'steps[0].sees', message: 'is required' },
    ]);
  });

  it('rejects bad ids, unknown fields and an empty list of steps', () => {
    const issues = captureIssues(() =>
      parseFlow(
        flow(
          'id: F-tkt-1\ntitle: T\nactors: [A]\nsteps: []\npreconditions:\n  - id: X1\n    description: D\n    extra: true',
        ),
        FILE,
      ),
    );

    expect(issues.map((issue) => issue.field)).toEqual([
      'id',
      'preconditions[0].extra',
      'preconditions[0].id',
      'steps',
    ]);
  });

  it('reports the issues in Spanish when the language is es', () => {
    const issues = captureIssues(() =>
      parseFlow(flow('id: F-TKT-001\ntitle: T\nactors: []\nsteps: []'), FILE, { language: 'es' }),
    );

    expect(issues).toEqual([
      { file: FILE, field: 'actors', message: 'no puede estar vacía' },
      { file: FILE, field: 'steps', message: 'no puede estar vacía' },
    ]);
  });

  it('reports invalid YAML', () => {
    const issues = captureIssues(() => parseFlow(flow('id: [F-TKT-001'), FILE));

    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toMatch(/^invalid YAML: /);
  });
});

describe('flow ids', () => {
  it('recognizes F-<PREFIX>-<NNN> and takes its prefix', () => {
    expect(isFlowId('F-TKT-001')).toBe(true);
    expect(isFlowId('F-A1-123')).toBe(true);
    expect(isFlowId('R-TKT-001')).toBe(false);
    expect(isFlowId('F-TKT-01')).toBe(false);
    expect(flowPrefix('F-AUS-002')).toBe('AUS');
  });
});
