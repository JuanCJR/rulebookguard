import { splitFrontmatter } from './frontmatter.ts';
import { readSource } from './read.ts';
import type { FlowDoc, FlowFrontmatter, ParseOptions } from './types.ts';
import { validate, validators } from './validate.ts';

const FLOW_ID = /^F-[A-Z][A-Z0-9]*-[0-9]{3}$/;

/** Where a concrete value goes in the business words of a step's `sees`. */
export const FLOW_PLACEHOLDER_PATTERN: RegExp = /\{[^{}\r\n]+\}/g;

export function isFlowId(value: string): boolean {
  return FLOW_ID.test(value);
}

/** The prefix of a flow id: `TKT` for `F-TKT-001`. */
export function flowPrefix(id: string): string {
  return id.slice(2, id.lastIndexOf('-'));
}

/** The test files a flow names in `e2e`, as a list. */
export function flowE2eFiles(flow: Pick<FlowFrontmatter, 'e2e'>): string[] {
  return flow.e2e === undefined ? [] : typeof flow.e2e === 'string' ? [flow.e2e] : flow.e2e;
}

export function parseFlow(source: string, file: string, { language }: ParseOptions = {}): FlowDoc {
  const { data, body } = splitFrontmatter(source, file, { language });
  return { file, ...validate(validators.flow, data, file, { language }), body };
}

export async function loadFlow(path: string, options?: ParseOptions): Promise<FlowDoc> {
  return parseFlow(await readSource(path), path, options);
}
