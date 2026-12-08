import { describe, expect, it } from 'vite-plus/test';
import { loadCatalog } from '../../src/catalog/load.ts';
import { readTestReport } from '../../src/catalog/playwright.ts';
import { siteData } from '../../src/site/data.ts';
import { sitePages } from '../../src/site/pages.ts';
import { fixtureRoot } from '../cli/run.ts';

const ROOT = fixtureRoot('flows');

async function pages(options: { language?: 'en' | 'es'; base?: string; report?: string } = {}) {
  const report =
    options.report === undefined ? undefined : await readTestReport(ROOT, ROOT, options.report);
  const data = await siteData(await loadCatalog(ROOT), undefined, report);
  return sitePages(data, { language: options.language ?? 'en', base: options.base ?? '/' });
}

async function page(path: string, options: Parameters<typeof pages>[0] = {}): Promise<string> {
  return (await pages(options)).get(path) ?? '';
}

describe('flow pages', () => {
  it('writes a page per flow and the flow index', async () => {
    const files = [...(await pages()).keys()];

    expect(files).toContain('src/content/docs/flows/f-age-001.md');
    expect(files).toContain('src/content/docs/flows/f-tkt-001.md');
    expect(files).toContain('src/pages/flows.astro');
  });

  it('keeps a catalog without flows free of flow pages', async () => {
    const data = await siteData(await loadCatalog(fixtureRoot('repo')));
    const files = [...sitePages(data, { language: 'en', base: '/' }).keys()];

    expect(files.filter((file) => file.includes('flows'))).toEqual([]);
  });

  it('gives a flow page its state, metadata and test regions', async () => {
    const flow = await page('src/content/docs/flows/f-tkt-001.md');

    expect(flow).toContain('title: "F-TKT-001: Atender un caso a distancia con un ticket"');
    expect(flow).toContain('| State | proposed rules (4/5 steps ready) |');
    expect(flow).toContain('| Epic | KAN-453 |');
    expect(flow).toContain('| Tests | `tests/flows/tickets.e2e.ts:3-31` |');
    expect(flow).toContain('| Test report | none: states without test results |');
  });

  it('colors each step of the route by its state and links it to its detail', async () => {
    const flow = await page('src/content/docs/flows/f-age-001.md');

    expect(flow).toContain('## Route');
    expect(flow).toMatch(/<g class="rbg-node rbg-state-ready" [^>]*><a href="#s1">/);
    expect(flow).toMatch(/<g class="rbg-node rbg-state-untested" [^>]*><a href="#s5">/);
    expect(flow).toContain('<style>h3:target{');
  });

  it('takes the state of each step from the report', async () => {
    const flow = await page('src/content/docs/flows/f-tkt-001.md', { report: 'reports/red.json' });

    expect(flow).toContain('| State | failing tests (0/5 steps ready) |');
    expect(flow).toContain('| Test report | `reports/red.json` |');
    expect(flow).toMatch(/<g class="rbg-node rbg-state-failed" [^>]*><a href="#s1">/);
    expect(flow).toMatch(/<g class="rbg-node rbg-state-skipped" [^>]*><a href="#s5">/);
    expect(flow).toContain(
      '- @step in the tests: `tests/flows/tickets.e2e.ts:27` — Test "resolver a distancia": **skipped**',
    );
  });

  it('lists the preconditions and steps, marking the placeholders', async () => {
    const flow = await page('src/content/docs/flows/f-tkt-001.md');

    expect(flow).toContain(
      '| P1 | El tipo de servicio «REPARACION» está marcado de mesa de control | [R-TKT-006](/tickets/r-tkt-006/) (active) | ready |',
    );
    expect(flow).toContain('«Ticket <mark>{número}</mark> asignado a <mark>{operador}</mark>»');
    expect(flow).toContain('### S3\n');
    expect(flow).toContain('- Next: [S4](#s4), [S5](#s5)');
    expect(flow).toContain(
      '- Rules: [R-TKT-004](/tickets/r-tkt-004/) (proposed), [R-TKT-005](/tickets/r-tkt-005/) (active)',
    );
  });

  it('lists the flows in a filterable index', async () => {
    const index = await page('src/pages/flows.astro', { report: 'reports/red.json' });

    expect(index).toContain('<option value="KAN-441">KAN-441</option>');
    expect(index).toContain('<option value="Coordinador">Coordinador</option>');
    expect(index).toContain('data-states="failing-tests pending-steps proposed-rules"');
    expect(index).toContain('<td class="rbg-id"><a href="/flows/f-tkt-001/">F-TKT-001</a></td>');
    expect(index).toContain('Test report: <code>reports/red.json</code>');
  });

  it('links a rule page to the flow steps that cite it', async () => {
    const rule = await page('src/content/docs/tickets/r-tkt-003.md');

    expect(rule).toContain(
      '- [F-TKT-001](/flows/f-tkt-001/) Atender un caso a distancia con un ticket: [S3](/flows/f-tkt-001/#s3), [S5](/flows/f-tkt-001/#s5)',
    );
  });

  it('prefixes the flow links with the base path', async () => {
    const files = await pages({ base: 'docs' });

    expect(files.get('src/pages/flows.astro')).toContain('href="/docs/flows/f-tkt-001/"');
    expect(files.get('src/content/docs/tickets/r-tkt-003.md')).toContain(
      '[F-TKT-001](/docs/flows/f-tkt-001/)',
    );
  });

  it('writes the flow texts in Spanish', async () => {
    const flow = await page('src/content/docs/flows/f-age-001.md', { language: 'es' });

    expect(flow).toContain('## Recorrido');
    expect(flow).toContain('sin test');
  });
});
