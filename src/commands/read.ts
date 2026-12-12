import { stat } from 'node:fs/promises';
import { isAbsolute, relative, resolve } from 'node:path';
import { rulesForPath } from '../catalog/anchors.ts';
import { createEvidenceResolver, type EvidenceLink } from '../catalog/evidence.ts';
import { createGlobMatcher, expandGlobs, listRepoFiles, toRepoPath } from '../catalog/files.ts';
import { flowsUsingRule } from '../catalog/flows.ts';
import type { Catalog } from '../catalog/load.ts';
import {
  scanImplementations,
  scanTestTags,
  type TagLocation,
  type TagRegion,
} from '../catalog/tags.ts';
import { parseEvidence } from '../format/evidence.ts';
import type {
  ContextEntity,
  ContextKind,
  ContextRelation,
  RuleDoc,
  RuleOrigin,
  RuleStatus,
} from '../format/types.ts';
import { flowMessages } from '../flow-messages.ts';
import { messages } from '../messages.ts';
import {
  CliError,
  EXIT_USAGE,
  findRule,
  gitFallbackWarning,
  type CliIo,
  writeJson,
  writeLines,
} from './io.ts';
import { changedFiles } from './lint.ts';

export const RULE_STATUSES: RuleStatus[] = ['proposed', 'active', 'deprecated'];

export interface ContextsJson {
  contexts: {
    context: string;
    prefix: string;
    summary: string;
    kind: ContextKind;
    entities: ContextEntity[];
    relations: ContextRelation[];
    rules: number;
    file: string;
  }[];
}

export interface RuleSummaryJson {
  id: string;
  context: string;
  status: RuleStatus;
  summary: string;
}

export interface ListJson {
  rules: RuleSummaryJson[];
}

export interface ShowJson {
  rule: RuleSummaryJson & {
    entities: string[];
    anchors: string[];
    supersedes: string | null;
    dependsOn: string[];
    conflictsWith: string[];
    origin: RuleOrigin | null;
    evidence: string[];
    /** Each evidence entry with the lines it resolves to, or null lines when it does not. */
    evidenceLinks: EvidenceLinkJson[];
    implementations: TagRegion[];
    file: string;
    body: string;
  };
}

export interface ForJson {
  path: string;
  rules: (RuleSummaryJson & {
    file: string;
    regions: LineSpanJson[];
    evidence: EvidenceSpanJson[];
  })[];
}

export interface EvidenceLinkJson {
  entry: string;
  file: string;
  line: number | null;
  endLine: number | null;
}

export interface EvidenceSpanJson extends LineSpanJson {
  entry: string;
}

export interface ForChangedJson {
  base: string;
  files: string[];
  rules: (RuleSummaryJson & { file: string; files: string[] })[];
}

export interface LineSpanJson {
  line: number;
  endLine: number;
}

export interface ImpactJson {
  id: string;
  files: string[];
  tests: TagLocation[];
  /** The flows whose steps or preconditions cite the rule. */
  flows: { id: string; title: string; preconditions: string[]; steps: string[] }[];
}

/** `for` given a folder: the active rules anchored to any file in it, each with those files. */
export interface ForFolderJson {
  path: string;
  folder: true;
  rules: (RuleSummaryJson & { file: string; files: string[] })[];
}

export interface AffectedJson {
  paths: { path: string; rules: (RuleSummaryJson & { file: string })[] }[];
  searches: { text: string; rules: RuleSummaryJson[] }[];
  contexts: string[];
}

export function contextsCommand(catalog: Catalog, io: CliIo, json: boolean): void {
  const contexts = [...catalog.contexts]
    .sort((a, b) => compare(a.context, b.context))
    .map(({ context, prefix, summary, kind, entities, relations, file }) => ({
      context,
      prefix,
      summary,
      kind: kind ?? 'domain',
      entities: entities ?? [],
      relations: relations ?? [],
      rules: catalog.rules.filter((rule) => rule.context === context).length,
      file,
    }));
  if (json) {
    writeJson(io, { contexts } satisfies ContextsJson);
    return;
  }
  if (contexts.length === 0) {
    writeLines(io, [messages(catalog.config.language).noContexts]);
    return;
  }
  writeLines(
    io,
    contexts.map(
      (item) =>
        `${item.context} (${item.prefix}, ${messages(catalog.config.language).ruleCount(item.rules)}): ${item.summary}`,
    ),
  );
}

export function listCommand(
  catalog: Catalog,
  io: CliIo,
  options: { context?: string | undefined; status?: string | undefined; json: boolean },
): void {
  const { context, status } = options;
  const text = messages(catalog.config.language);
  if (status !== undefined && !RULE_STATUSES.includes(status as RuleStatus)) {
    throw new CliError(text.invalidStatus(status, RULE_STATUSES.join(', ')), EXIT_USAGE);
  }
  if (context !== undefined && !catalog.contexts.some((item) => item.context === context)) {
    throw new CliError(text.unknownContext(context));
  }
  const rules = sortById(catalog.rules)
    .filter((rule) => context === undefined || rule.context === context)
    .filter((rule) => status === undefined || rule.status === status)
    .map(toSummary);
  if (options.json) {
    writeJson(io, { rules } satisfies ListJson);
    return;
  }
  if (rules.length === 0) {
    writeLines(io, [text.noRules]);
    return;
  }
  writeLines(
    io,
    rules.map((rule) => `${rule.id} [${rule.status}] ${rule.summary}`),
  );
}

export function searchCommand(
  catalog: Catalog,
  io: CliIo,
  query: string,
  options: { context?: string | undefined; json: boolean },
): void {
  const { context } = options;
  const text = messages(catalog.config.language);
  if (context !== undefined && !catalog.contexts.some((item) => item.context === context)) {
    throw new CliError(text.unknownContext(context));
  }
  const rules = matching(catalog.rules, query)
    .filter((rule) => context === undefined || rule.context === context)
    .map(toSummary);
  if (options.json) {
    writeJson(io, { rules } satisfies ListJson);
    return;
  }
  writeLines(
    io,
    rules.length === 0
      ? [text.noRules]
      : rules.map((rule) => `${rule.id} [${rule.status}] ${rule.summary}`),
  );
}

export async function showCommand(
  catalog: Catalog,
  io: CliIo,
  id: string,
  json: boolean,
): Promise<void> {
  const rule = findRule(catalog, id);
  const files = await expandGlobs(
    catalog.root,
    rule.anchors,
    gitFallbackWarning(io, catalog.config.language),
  );
  const implementations =
    (await scanImplementations(catalog.root, files)).regions.get(rule.id) ?? [];
  const links = await resolveEvidence(catalog, rule.evidence ?? []);
  if (json) {
    writeJson(io, {
      rule: {
        ...toSummary(rule),
        entities: rule.entities,
        anchors: rule.anchors,
        supersedes: rule.supersedes ?? null,
        dependsOn: rule.dependsOn ?? [],
        conflictsWith: rule.conflictsWith ?? [],
        origin: rule.origin ?? null,
        evidence: rule.evidence ?? [],
        evidenceLinks: links.map(({ entry, file, line, endLine }) => ({
          entry,
          file,
          line,
          endLine,
        })),
        implementations,
        file: rule.file,
        body: rule.body,
      },
    } satisfies ShowJson);
    return;
  }
  const text = messages(catalog.config.language);
  const none = text.none;
  const header = [
    `${rule.id}: ${rule.summary}`,
    `context: ${rule.context}`,
    `status: ${rule.status}`,
    `entities: ${rule.entities.length === 0 ? none : rule.entities.join(', ')}`,
    'anchors:',
    ...indent(rule.anchors, none),
    ...(rule.supersedes === undefined ? [] : [`supersedes: ${rule.supersedes}`]),
    ...(rule.dependsOn?.length ? [`dependsOn: ${rule.dependsOn.join(', ')}`] : []),
    ...(rule.conflictsWith?.length ? [`conflictsWith: ${rule.conflictsWith.join(', ')}`] : []),
    ...(rule.origin === undefined ? [] : [`origin: ${rule.origin}`]),
    ...(links.length
      ? [
          'evidence:',
          ...indent(
            links.map((link) => withLines(link, text.lines)),
            none,
          ),
        ]
      : []),
    ...(implementations.length
      ? [
          'implementations:',
          ...indent(
            implementations.map((region) => `${region.file}:${region.line}-${region.endLine}`),
            none,
          ),
        ]
      : []),
    `file: ${rule.file}`,
  ];
  io.stdout(`${header.join('\n')}\n\n${rule.body}`);
}

// Case-insensitive: every word of the query appears in the id, summary, entities or body.
function matching(rules: RuleDoc[], query: string): RuleDoc[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  return sortById(rules).filter((rule) => {
    const haystack = [rule.id, rule.summary, ...rule.entities, rule.body].join('\n').toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}

// @implements R-AGT-007
// One call for the exploration step of the rule impact protocol: an empty section says "none"
// instead of disappearing, so an agent cannot mistake it for nothing to check.
export async function affectedCommand(
  catalog: Catalog,
  io: CliIo,
  options: { paths: string[]; searches: string[]; json: boolean },
): Promise<void> {
  const text = messages(catalog.config.language);
  const folders = folderReader(catalog, io);
  const paths = [];
  for (const input of options.paths) {
    const absolute = resolve(io.cwd, input);
    const path = toRootPath(catalog, absolute, input);
    const folder = await folders(absolute, path);
    const rules = (
      folder === undefined
        ? rulesForPath(catalog.rules, path).filter((rule) => rule.status === 'active')
        : folder.map(({ rule }) => rule)
    ).map((rule) => ({ ...toSummary(rule), file: rule.file }));
    paths.push({ path, rules });
  }
  const searches = options.searches.map((query) => ({
    text: query,
    rules: matching(catalog.rules, query).map(toSummary),
  }));
  const contexts = [
    ...new Set([...paths, ...searches].flatMap(({ rules }) => rules.map((rule) => rule.context))),
  ].sort(compare);
  if (options.json) {
    writeJson(io, { paths, searches, contexts } satisfies AffectedJson);
    return;
  }
  writeLines(io, [
    ...paths.flatMap(({ path, rules }) => [
      path,
      ...indent(
        rules.map((rule) => `${rule.id} (${rule.context}): ${rule.summary}`),
        text.none,
      ),
    ]),
    ...searches.flatMap(({ text: query, rules }) => [
      JSON.stringify(query),
      ...indent(
        rules.map((rule) => `${rule.id} [${rule.status}] ${rule.summary}`),
        text.none,
      ),
    ]),
    text.contextsInvolved(contexts.length === 0 ? text.none : contexts.join(', ')),
  ]);
}
// @endimplements R-AGT-007

export async function forCommand(
  catalog: Catalog,
  io: CliIo,
  input: string,
  json: boolean,
): Promise<void> {
  const text = messages(catalog.config.language);
  const absolute = resolve(io.cwd, input);
  const path = toRootPath(catalog, absolute, input);
  const folder = await folderReader(catalog, io)(absolute, path);
  if (folder !== undefined) {
    forFolder(io, path, folder, json, text);
    return;
  }
  const regions = await regionsIn(catalog.root, path);
  const evidence = await evidenceIn(catalog, path);
  const rules = rulesForPath(catalog.rules, path)
    .filter((rule) => rule.status === 'active')
    .map((rule) => ({
      ...toSummary(rule),
      file: rule.file,
      regions: regions(rule.id),
      evidence: evidence(rule.id),
    }));
  if (json) {
    writeJson(io, { path, rules } satisfies ForJson);
    return;
  }
  if (rules.length === 0) {
    writeLines(io, [text.noActiveRulesFor(path)]);
    return;
  }
  writeLines(
    io,
    rules.map(
      (rule) =>
        `${rule.id} (${rule.context}): ${rule.summary}${linesNote(mergeSpans(rule.regions, rule.evidence), text.lines)}`,
    ),
  );
}

// @implements R-AGT-009
interface FolderRule {
  rule: RuleDoc;
  files: string[];
}

// Reads a folder as every file of the repository inside it; a path that is not a folder gives undefined.
function folderReader(
  catalog: Catalog,
  io: CliIo,
): (absolute: string, path: string) => Promise<FolderRule[] | undefined> {
  let listed: Promise<string[]> | undefined;
  return async (absolute, path) => {
    const info = await stat(absolute).catch(() => undefined);
    if (info === undefined || !info.isDirectory()) {
      return undefined;
    }
    listed ??= listRepoFiles(catalog.root, gitFallbackWarning(io, catalog.config.language));
    const prefix = `${path}/`;
    const files = (await listed).filter((file) => file.startsWith(prefix));
    return sortById(catalog.rules.filter((rule) => rule.status === 'active')).flatMap((rule) => {
      const ruleFiles = files.filter(createGlobMatcher(rule.anchors));
      return ruleFiles.length === 0 ? [] : [{ rule, files: ruleFiles }];
    });
  };
}

function forFolder(
  io: CliIo,
  path: string,
  folder: FolderRule[],
  json: boolean,
  text: ReturnType<typeof messages>,
): void {
  const rules = folder.map(({ rule, files }) => ({ ...toSummary(rule), file: rule.file, files }));
  if (json) {
    writeJson(io, { path, folder: true, rules } satisfies ForFolderJson);
    return;
  }
  if (rules.length === 0) {
    writeLines(io, [text.noActiveRulesUnder(path)]);
    return;
  }
  writeLines(
    io,
    rules.flatMap((rule) => [
      `${rule.id} (${rule.context}): ${rule.summary}`,
      ...indent(rule.files, text.none),
    ]),
  );
}
// @endimplements R-AGT-009

export async function forChangedCommand(
  catalog: Catalog,
  io: CliIo,
  base: string,
  json: boolean,
): Promise<void> {
  const text = messages(catalog.config.language);
  // A file moved away from its anchors still touches their rules, so its old path counts too.
  const { files } = await changedFiles(catalog.root, base, text, 'for --changed', {
    bothRenamePaths: true,
  });
  const touched = new Map<string, string[]>();
  for (const file of files) {
    for (const rule of rulesForPath(catalog.rules, file)) {
      touched.set(rule.id, [...(touched.get(rule.id) ?? []), file]);
    }
  }
  const rules = sortById(catalog.rules.filter((rule) => rule.status === 'active')).flatMap(
    (rule) => {
      const ruleFiles = touched.get(rule.id);
      return ruleFiles === undefined
        ? []
        : [{ ...toSummary(rule), file: rule.file, files: ruleFiles }];
    },
  );
  if (json) {
    writeJson(io, { base, files, rules } satisfies ForChangedJson);
    return;
  }
  if (rules.length === 0) {
    writeLines(io, [text.noActiveRulesForChanged(base)]);
    return;
  }
  writeLines(
    io,
    rules.flatMap((rule) => [
      `${rule.id} (${rule.context}): ${rule.summary}`,
      ...indent(rule.files, text.none),
    ]),
  );
}

export async function regionsIn(
  root: string,
  path: string,
): Promise<(id: string) => LineSpanJson[]> {
  const found = (await scanImplementations(root, [path])).regions;
  return (id) => (found.get(id) ?? []).map(({ line, endLine }) => ({ line, endLine }));
}

async function resolveEvidence(catalog: Catalog, entries: string[]): Promise<EvidenceLink[]> {
  if (entries.length === 0) {
    return [];
  }
  const resolveEntry = await createEvidenceResolver(catalog.root);
  return Promise.all(entries.map(resolveEntry));
}

/** The resolved evidence lines each rule has in `path`, by rule id. */
export async function evidenceIn(
  catalog: Catalog,
  path: string,
): Promise<(id: string) => EvidenceSpanJson[]> {
  const found = new Map<string, EvidenceSpanJson[]>();
  const inPath = catalog.rules
    .map((rule) => ({
      id: rule.id,
      entries: (rule.evidence ?? []).filter((entry) => parseEvidence(entry).file === path),
    }))
    .filter(({ entries }) => entries.length > 0);
  if (inPath.length === 0) {
    return () => [];
  }
  const resolveEntry = await createEvidenceResolver(catalog.root);
  for (const { id, entries } of inPath) {
    const spans: EvidenceSpanJson[] = [];
    for (const { entry, line, endLine } of await Promise.all(entries.map(resolveEntry))) {
      if (line !== null && endLine !== null) {
        spans.push({ entry, line, endLine });
      }
    }
    if (spans.length > 0) {
      found.set(id, spans);
    }
  }
  return (id) => found.get(id) ?? [];
}

/** Region and evidence lines together, in order and without repeats. */
export function mergeSpans(...groups: LineSpanJson[][]): LineSpanJson[] {
  const seen = new Set<string>();
  return groups
    .flat()
    .map(({ line, endLine }) => ({ line, endLine }))
    .sort((a, b) => a.line - b.line || a.endLine - b.endLine)
    .filter(({ line, endLine }) => {
      const key = `${line}-${endLine}`;
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
}

function linesNote(spans: LineSpanJson[], lines: (spans: string) => string): string {
  return spans.length === 0 ? '' : ` (${lines(formatSpans(spans))})`;
}

// An older `path:line` entry already says its lines, so they are not repeated.
function withLines(link: EvidenceLink, lines: (spans: string) => string): string {
  if (
    link.line === null ||
    link.endLine === null ||
    parseEvidence(link.entry).lines !== undefined
  ) {
    return link.entry;
  }
  return `${link.entry}${linesNote([{ line: link.line, endLine: link.endLine }], lines)}`;
}

export function formatSpans(spans: LineSpanJson[]): string {
  return spans.map(({ line, endLine }) => `${line}-${endLine}`).join(', ');
}

export async function impactCommand(
  catalog: Catalog,
  io: CliIo,
  id: string,
  json: boolean,
): Promise<void> {
  const rule = findRule(catalog, id);
  const text = messages(catalog.config.language);
  const warn = gitFallbackWarning(io, catalog.config.language);
  const files = await expandGlobs(catalog.root, rule.anchors, warn);
  const tests = (await scanTestTags(catalog.root, catalog.config.testGlobs, warn)).get(id) ?? [];
  const uses = flowsUsingRule(catalog.flows, id);
  if (json) {
    const flows = uses.map((use) => ({
      id: use.flow.id,
      title: use.flow.title,
      preconditions: use.preconditions,
      steps: use.steps,
    }));
    writeJson(io, { id, files, tests, flows } satisfies ImpactJson);
    return;
  }
  const flowText = flowMessages(catalog.config.language);
  writeLines(io, [
    `${rule.id}: ${rule.summary}`,
    text.filesMatched(files.length),
    ...indent(files, text.none),
    text.testsTagging(rule.id, tests.length),
    ...indent(
      tests.map((test) => `${test.file}:${test.line}`),
      text.none,
    ),
    flowText.flowsUsing(rule.id, uses.length),
    ...indent(
      uses.map((use) => `${use.flow.id} ${[...use.preconditions, ...use.steps].join(', ')}`),
      text.none,
    ),
  ]);
}

function toRootPath(catalog: Catalog, absolute: string, input: string): string {
  const path = toRepoPath(relative(catalog.root, absolute));
  if (path === '' || path === '..' || path.startsWith('../') || isAbsolute(path)) {
    throw new CliError(messages(catalog.config.language).outsideRoot(input, catalog.root));
  }
  return path;
}

function toSummary(rule: RuleDoc): RuleSummaryJson {
  return { id: rule.id, context: rule.context, status: rule.status, summary: rule.summary };
}

function indent(lines: string[], none: string): string[] {
  return lines.length === 0 ? [`  ${none}`] : lines.map((line) => `  ${line}`);
}

function sortById(rules: RuleDoc[]): RuleDoc[] {
  return [...rules].sort((a, b) => compare(a.id, b.id));
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
