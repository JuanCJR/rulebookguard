import { access, readdir } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { CONFIG_FILE_NAME, loadConfig } from '../format/config.ts';
import { CONTEXT_FILE_NAME, parseContext } from '../format/context.ts';
import { FormatError, type FormatIssue } from '../format/errors.ts';
import { flowPrefix, isFlowId, parseFlow } from '../format/flow.ts';
import { splitFrontmatter } from '../format/frontmatter.ts';
import { readSource } from '../format/read.ts';
import { isRuleId, parseRule } from '../format/rule.ts';
import type {
  ContextDoc,
  FlowDoc,
  ParseOptions,
  RuleDoc,
  RuleLanguage,
  RulebookConfig,
} from '../format/types.ts';
import { flowMessages } from '../flow-messages.ts';
import { messages } from '../messages.ts';
import { toRepoPath } from './files.ts';

export type CatalogIssueCode =
  | 'schema'
  | 'missing-rules-dir'
  | 'missing-context-file'
  | 'context-mismatch'
  | 'id-prefix-mismatch'
  | 'file-name-mismatch'
  | 'duplicate-id';

export interface CatalogIssue extends FormatIssue {
  code: CatalogIssueCode;
}

export interface Catalog {
  root: string;
  config: RulebookConfig;
  contexts: ContextDoc[];
  rules: RuleDoc[];
  invalidRuleIds: string[];
  issues: CatalogIssue[];
  /** The flows of `flowsDir`; empty when it does not exist. */
  flows: FlowDoc[];
  /** Ids of flow files that fail the schema, so their markers are not reported as unknown. */
  invalidFlowIds: string[];
}

export const DEFAULT_FLOWS_DIR = 'docs/flows';

export interface LoadCatalogOptions {
  /** Load the flows of `flowsDir` too (default: true). */
  flows?: boolean;
}

/** How many rulebook files are read at once. */
export const READ_CONCURRENCY = 16;

export async function findRulebookRoot(start: string): Promise<string | undefined> {
  let directory = resolve(start);
  for (;;) {
    if (await exists(join(directory, CONFIG_FILE_NAME))) {
      return directory;
    }
    const parent = dirname(directory);
    if (parent === directory) {
      return undefined;
    }
    directory = parent;
  }
}

export async function loadCatalog(
  root: string,
  { flows = true }: LoadCatalogOptions = {},
): Promise<Catalog> {
  const config = await loadConfig(join(root, CONFIG_FILE_NAME));
  const catalog: Catalog = {
    root,
    config,
    contexts: [],
    rules: [],
    invalidRuleIds: [],
    issues: [],
    flows: [],
    invalidFlowIds: [],
  };
  await loadRules(catalog);
  if (flows) {
    await loadFlows(catalog);
  }
  return catalog;
}

async function loadRules(catalog: Catalog): Promise<void> {
  const { config, root } = catalog;
  const rulesDir = toRepoPath(config.rulesDir).replace(/\/+$/, '');
  const directories = await listEntries(join(root, rulesDir));
  if (directories === undefined) {
    catalog.issues.push({
      code: 'missing-rules-dir',
      file: rulesDir,
      message: messages(config.language).missingRulesDir,
    });
    return;
  }
  // Files are read in parallel but handled one by one in name order, so the order of rules and
  // issues never depends on which read finishes first.
  const contexts = await Promise.all(
    directories
      .filter((item) => item.isDirectory())
      .map(async (entry) => {
        const dir = `${rulesDir}/${entry.name}`;
        const files = ((await listEntries(join(root, dir))) ?? [])
          .filter((file) => file.isFile() && file.name.endsWith('.md'))
          .map((file) => file.name);
        return { dir, name: entry.name, files };
      }),
  );
  const sources = readAll(
    root,
    contexts.flatMap(({ dir, files }) => files.map((file) => `${dir}/${file}`)),
  );
  for (const { dir, name, files } of contexts) {
    await loadContextDirectory(catalog, sources, dir, name, files);
  }
  catalog.issues.push(...findDuplicateIds(catalog.rules, config.language));
}

// Flow files may have any name; README.md and files starting with "_" are not flows.
async function loadFlows(catalog: Catalog): Promise<void> {
  const { config } = catalog;
  const flowsDir = toRepoPath(config.flowsDir ?? DEFAULT_FLOWS_DIR).replace(/\/+$/, '');
  const prefixes = Object.keys(config.flowPrefixes ?? {});
  const text = flowMessages(config.language);
  const files = await listMarkdown(catalog.root, flowsDir);
  const sources = readAll(catalog.root, files);
  for (const file of files) {
    const flow = await load(catalog, file, sources, parseFlow);
    if (flow === undefined) {
      const id = await rawId(join(catalog.root, file));
      if (id !== undefined && isFlowId(id)) {
        catalog.invalidFlowIds.push(id);
      }
      continue;
    }
    catalog.flows.push(flow);
    if (!prefixes.includes(flowPrefix(flow.id))) {
      catalog.issues.push({
        code: 'id-prefix-mismatch',
        file: flow.file,
        field: 'id',
        message: text.flowPrefixMismatch(prefixes),
      });
    }
  }
  catalog.issues.push(...findDuplicateIds(catalog.flows, config.language));
}

async function listMarkdown(root: string, dir: string): Promise<string[]> {
  const files: string[] = [];
  for (const entry of (await listEntries(join(root, dir))) ?? []) {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      files.push(...(await listMarkdown(root, path)));
    } else if (
      entry.isFile() &&
      entry.name.endsWith('.md') &&
      entry.name.toLowerCase() !== 'readme.md' &&
      !entry.name.startsWith('_')
    ) {
      files.push(path);
    }
  }
  return files;
}

async function rawId(path: string): Promise<string | undefined> {
  try {
    const { data } = splitFrontmatter(await readSource(path), path);
    const id = (data as { id?: unknown } | null)?.id;
    return typeof id === 'string' ? id : undefined;
  } catch {
    return undefined;
  }
}

async function loadContextDirectory(
  catalog: Catalog,
  sources: Sources,
  dir: string,
  name: string,
  files: string[],
): Promise<void> {
  let context: ContextDoc | undefined;
  if (files.includes(CONTEXT_FILE_NAME)) {
    context = await load(catalog, `${dir}/${CONTEXT_FILE_NAME}`, sources, parseContext);
    if (context !== undefined) {
      catalog.contexts.push(context);
      checkContextName(catalog, context, name);
    }
  } else {
    catalog.issues.push({
      code: 'missing-context-file',
      file: dir,
      message: messages(catalog.config.language).missingContextFile,
    });
  }
  for (const file of files.filter((item) => item !== CONTEXT_FILE_NAME)) {
    const rule = await load(catalog, `${dir}/${file}`, sources, parseRule);
    const baseName = file.slice(0, -'.md'.length);
    if (rule === undefined && isRuleId(baseName)) {
      catalog.invalidRuleIds.push(baseName);
    }
    if (rule !== undefined) {
      catalog.rules.push(rule);
      checkRule(catalog, rule, name, baseName, context);
    }
  }
}

type Sources = Map<string, Promise<string>>;

// Reads every file with at most READ_CONCURRENCY reads in flight; each promise settles with its file.
function readAll(root: string, files: string[]): Sources {
  const settle = new Map<
    string,
    { resolve: (text: string) => void; reject: (e: unknown) => void }
  >();
  const sources: Sources = new Map();
  for (const file of files) {
    const source = new Promise<string>((resolve, reject) => settle.set(file, { resolve, reject }));
    // A failed read is reported where the file is handled; until then it must not count as unhandled.
    source.catch(() => undefined);
    sources.set(file, source);
  }
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < files.length) {
      const file = files[next] as string;
      next += 1;
      const { resolve, reject } = settle.get(file) as {
        resolve: (text: string) => void;
        reject: (e: unknown) => void;
      };
      await readSource(join(root, file)).then(resolve, reject);
    }
  };
  for (let i = 0; i < Math.min(READ_CONCURRENCY, files.length); i += 1) {
    void worker();
  }
  return sources;
}

async function load<T extends { file: string }>(
  catalog: Catalog,
  file: string,
  sources: Sources,
  parser: (source: string, path: string, options: ParseOptions) => T,
): Promise<T | undefined> {
  try {
    const path = join(catalog.root, file);
    const source = await (sources.get(file) ?? readSource(path));
    return { ...parser(source, path, { language: catalog.config.language }), file };
  } catch (error) {
    if (!(error instanceof FormatError)) {
      throw error;
    }
    for (const issue of error.issues) {
      catalog.issues.push({ code: 'schema', ...issue, file });
    }
    return undefined;
  }
}

function checkContextName(catalog: Catalog, doc: { file: string; context: string }, name: string) {
  if (doc.context !== name) {
    catalog.issues.push({
      code: 'context-mismatch',
      file: doc.file,
      field: 'context',
      message: messages(catalog.config.language).contextMismatch(name),
    });
  }
}

function checkRule(
  catalog: Catalog,
  rule: RuleDoc,
  directory: string,
  baseName: string,
  context: ContextDoc | undefined,
): void {
  if (rule.id !== baseName) {
    catalog.issues.push({
      code: 'file-name-mismatch',
      file: rule.file,
      field: 'id',
      message: messages(catalog.config.language).fileNameMismatch(baseName),
    });
  }
  if (context !== undefined && !rule.id.startsWith(`R-${context.prefix}-`)) {
    catalog.issues.push({
      code: 'id-prefix-mismatch',
      file: rule.file,
      field: 'id',
      message: messages(catalog.config.language).idPrefixMismatch(context.prefix),
    });
  }
  checkContextName(catalog, rule, directory);
}

function findDuplicateIds(
  rules: { id: string; file: string }[],
  language: RuleLanguage | undefined,
): CatalogIssue[] {
  const firstFile = new Map<string, string>();
  const issues: CatalogIssue[] = [];
  for (const rule of rules) {
    const first = firstFile.get(rule.id);
    if (first === undefined) {
      firstFile.set(rule.id, rule.file);
    } else {
      issues.push({
        code: 'duplicate-id',
        file: rule.file,
        field: 'id',
        message: messages(language).duplicateId(first),
      });
    }
  }
  return issues;
}

async function listEntries(path: string) {
  try {
    return (await readdir(path, { withFileTypes: true })).sort((a, b) =>
      a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return undefined;
    }
    throw error;
  }
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

export function relativeToRoot(root: string, path: string): string {
  return toRepoPath(relative(root, path));
}
