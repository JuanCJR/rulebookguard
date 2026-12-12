import { describe, expect, it, vi } from 'vite-plus/test';
import { loadCatalog, READ_CONCURRENCY } from '../../src/catalog/load.ts';
import { fixtureRoot } from './helpers.ts';

// Reads finish in reverse order: the later a file comes by name, the sooner its read resolves.
const reads = vi.hoisted(() => ({
  delayed: false,
  started: [] as string[],
  inFlight: 0,
  maxInFlight: 0,
}));
vi.mock('../../src/format/read.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/format/read.ts')>();
  return {
    readSource: async (path: string) => {
      reads.started.push(path);
      if (!reads.delayed) {
        return actual.readSource(path);
      }
      reads.inFlight += 1;
      reads.maxInFlight = Math.max(reads.maxInFlight, reads.inFlight);
      const wait = Math.max(0, 40 - reads.started.length * 4);
      await new Promise((resolve) => setTimeout(resolve, wait));
      reads.inFlight -= 1;
      return actual.readSource(path);
    },
  };
});

describe('loadCatalog reading files in parallel', () => {
  it('keeps the order of rules and issues whatever read finishes first', async () => {
    reads.delayed = false;
    const sequential = await loadCatalog(fixtureRoot('catalog-issues'));
    reads.delayed = true;
    reads.started = [];

    const parallel = await loadCatalog(fixtureRoot('catalog-issues'));

    expect(parallel.rules.map((rule) => rule.file)).toEqual(
      sequential.rules.map((rule) => rule.file),
    );
    expect(parallel.issues).toEqual(sequential.issues);
    expect(parallel.contexts).toEqual(sequential.contexts);
    expect(parallel.invalidRuleIds).toEqual(sequential.invalidRuleIds);
    const files = parallel.rules.map((rule) => rule.file);
    expect(files).toEqual(files.slice().sort());
  });

  it('reads several rule files at once, never more than READ_CONCURRENCY', async () => {
    reads.delayed = true;
    reads.started = [];
    reads.maxInFlight = 0;

    const catalog = await loadCatalog(fixtureRoot('repo'), { flows: false });

    // The config, then the seven files of both contexts.
    expect(reads.started).toHaveLength(8);
    expect(reads.maxInFlight).toBe(7);
    expect(reads.maxInFlight).toBeLessThanOrEqual(READ_CONCURRENCY);
    expect(catalog.rules.map((rule) => rule.id)).toEqual([
      'R-BIL-001',
      'R-BIL-002',
      'R-CLI-001',
      'R-CLI-002',
      'R-CLI-003',
    ]);
  });
});
