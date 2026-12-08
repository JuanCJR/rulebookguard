import type { FlowStatus, RuleRef, StepMarker } from '../catalog/flows.ts';
import { stateRules } from '../catalog/flows.ts';
import { flowMessages, type FlowStateName, type StepStateName } from '../flow-messages.ts';
import { flowE2eFiles } from '../format/flow.ts';
import type { RuleLanguage } from '../format/types.ts';
import type { SiteData } from './data.ts';
import { diagram } from './diagram.ts';

const TEXT = {
  en: {
    flows: 'Flows',
    allFlows: 'All flows',
    flow: 'Flow',
    title: 'Title',
    epic: 'Epic',
    actors: 'Actors',
    actor: 'Actor',
    state: 'State',
    ready: 'Ready',
    flowFile: 'Flow file',
    tests: 'Tests',
    report: 'Test report',
    noReport: 'none: states without test results',
    route: 'Route',
    legend:
      'Green: ready. Red: its test failed. Orange, dashed: no @step in a test. Purple: cites proposed, unknown or deprecated rules. Grey, dotted: its test was skipped or not in the report. Choose a step to see its detail.',
    preconditions: 'Preconditions',
    description: 'Description',
    rules: 'Rules',
    steps: 'Steps',
    step: 'Step',
    screen: 'Screen',
    does: 'Does',
    sees: 'Sees',
    stories: 'Stories',
    next: 'Next',
    end: 'end of the flow',
    markers: '@step in the tests',
    testResult: 'Test',
    notInReport: 'not in the report',
    outcome: { passed: 'passed', failed: 'failed', skipped: 'skipped' },
    flaky: 'passed on a retry',
    stepDetail: 'Step detail',
    none: 'None.',
    search: 'Search flows',
    anyEpic: 'Any epic',
    anyActor: 'Any actor',
    anyState: 'Any state',
    noMatch: 'No flow matches the filters.',
    stateFilter: {
      closed: 'closed',
      'pending-steps': 'with pending steps',
      'proposed-rules': 'with proposed rules',
      'failing-tests': 'with failing tests',
    } satisfies Record<FlowStateName, string>,
    usedBy: 'Flows',
    usedByIntro: 'The flows whose steps or preconditions cite this rule.',
    readyCount: (ready: number, total: number) => `${ready}/${total} steps ready`,
    flowsIntro:
      'End-to-end flows: the definition of done of each feature. A flow is closed when every step is ready.',
  },
  es: {
    flows: 'Flujos',
    allFlows: 'Todos los flujos',
    flow: 'Flujo',
    title: 'Título',
    epic: 'Épica',
    actors: 'Actores',
    actor: 'Actor',
    state: 'Estado',
    ready: 'Listos',
    flowFile: 'Archivo del flujo',
    tests: 'Tests',
    report: 'Reporte de tests',
    noReport: 'ninguno: estados sin resultado de tests',
    route: 'Recorrido',
    legend:
      'Verde: listo. Rojo: su test falló. Naranja punteado: sin @step en un test. Morado: cita reglas proposed, desconocidas o deprecated. Gris: su test se saltó o no está en el reporte. Elige un paso para ver su detalle.',
    preconditions: 'Precondiciones',
    description: 'Descripción',
    rules: 'Reglas',
    steps: 'Pasos',
    step: 'Paso',
    screen: 'Pantalla',
    does: 'Qué hace',
    sees: 'Qué ve',
    stories: 'Historias',
    next: 'Sigue',
    end: 'fin del flujo',
    markers: '@step en los tests',
    testResult: 'Test',
    notInReport: 'no está en el reporte',
    outcome: { passed: 'en verde', failed: 'rojo', skipped: 'saltado' },
    flaky: 'pasó en un reintento',
    stepDetail: 'Detalle de los pasos',
    none: 'Ninguno.',
    search: 'Buscar flujos',
    anyEpic: 'Cualquier épica',
    anyActor: 'Cualquier actor',
    anyState: 'Cualquier estado',
    noMatch: 'Ningún flujo coincide con los filtros.',
    stateFilter: {
      closed: 'cerrado',
      'pending-steps': 'con pasos pendientes',
      'proposed-rules': 'con reglas proposed',
      'failing-tests': 'con tests rojos',
    } satisfies Record<FlowStateName, string>,
    usedBy: 'Flujos',
    usedByIntro: 'Los flujos cuyos pasos o precondiciones citan esta regla.',
    readyCount: (ready: number, total: number) => `${ready}/${total} pasos listos`,
    flowsIntro:
      'Flujos de punta a punta: la definición de terminado de cada funcionalidad. Un flujo está cerrado cuando todos sus pasos están listos.',
  },
} satisfies Record<RuleLanguage, unknown>;

export type FlowText = (typeof TEXT)['en'];

export function flowText(language: RuleLanguage): FlowText {
  return TEXT[language];
}

export function flowPath(base: string, id: string): string {
  return `${base}flows/${id.toLowerCase()}/`;
}

export interface FlowPageContext {
  language: RuleLanguage;
  base: string;
  ruleLink: (id: string) => string;
  page: (title: string, description: string, lines: string[]) => string;
  cell: (text: string) => string;
  html: (text: string) => string;
  demote: (markdown: string) => string;
  report: string | undefined;
}

/** The pages of the flows: one per flow under `src/content/docs/flows/`, and the index. */
export function flowPages(data: SiteData, context: FlowPageContext): Map<string, string> {
  const files = new Map<string, string>();
  if (data.flows.length === 0) {
    return files;
  }
  for (const status of data.flows) {
    files.set(
      `src/content/docs/flows/${status.flow.id.toLowerCase()}.md`,
      flowPage(status, context),
    );
  }
  files.set('src/pages/flows.astro', flowsIndex(data, context));
  return files;
}

function stateLabel(language: RuleLanguage, state: StepStateName, rules: RuleRef[]): string {
  return flowMessages(language).stepState(state, stateRules(state, rules));
}

function flowPage(status: FlowStatus, context: FlowPageContext): string {
  const { flow } = status;
  const { language, ruleLink, cell, demote } = context;
  const text = TEXT[language];
  const messages = flowMessages(language);
  const rules = (refs: RuleRef[]) =>
    refs.length === 0
      ? '—'
      : refs
          .map((rule) => `${ruleLink(rule.id)} (${rule.status ?? messages.unknownRuleStatus})`)
          .join(', ');
  const anchor = (id: string) => `[${id}](#${id.toLowerCase()})`;
  const rows: [string, string][] = [
    [
      text.state,
      `${messages.flowState(status.state)} (${text.readyCount(status.ready, status.total)})`,
    ],
    ...(flow.epic === undefined ? [] : [[text.epic, cell(flow.epic)] as [string, string]]),
    [text.actors, flow.actors.map(cell).join(', ')],
    [text.flowFile, `\`${flow.file}\``],
    ...(flowE2eFiles(flow).length === 0
      ? []
      : [
          [
            'e2e',
            flowE2eFiles(flow)
              .map((file) => `\`${file}\``)
              .join(', '),
          ] as [string, string],
        ]),
    [
      text.tests,
      status.regions.length === 0
        ? text.none
        : status.regions
            .map((region) => `\`${region.file}:${region.line}-${region.endLine}\``)
            .join(', '),
    ],
    [text.report, context.report === undefined ? text.noReport : `\`${context.report}\``],
  ];
  const nodes = flow.steps.map((step, index) => {
    const state = status.steps[index]?.state ?? 'untested';
    return {
      id: step.id,
      title: `${step.id} · ${step.actor}`,
      lines: [step.does],
      badge: stateLabel(language, state, status.steps[index]?.rules ?? []),
      href: `#${step.id.toLowerCase()}`,
      state,
    };
  });
  const edges = flow.steps.flatMap((step) =>
    (step.next ?? []).map((next) => ({ from: step.id, to: next, label: '' })),
  );
  const lines = [
    `**${cell(flow.title)}**`,
    '',
    '| | |',
    '| --- | --- |',
    ...rows.map(([label, value]) => `| ${label} | ${value} |`),
    '',
    demote(flow.body.trim()),
    '',
    `## ${text.route}`,
    '',
    diagram(nodes, edges, `${flow.id}: ${flow.title}`),
    '',
    text.legend,
    '',
    FLOW_STEP_TARGET_STYLE,
    '',
  ];
  if (status.preconditions.length > 0) {
    lines.push(
      `## ${text.preconditions}`,
      '',
      `| | ${text.description} | ${text.rules} | ${text.state} |`,
      '| --- | --- | --- | --- |',
      ...(flow.preconditions ?? []).map((precondition, index) => {
        const item = status.preconditions[index];
        return `| ${precondition.id} | ${cell(precondition.description)} | ${rules(item?.rules ?? [])} | ${item === undefined ? '' : stateLabel(language, item.state, item.rules)} |`;
      }),
      '',
    );
  }
  lines.push(
    `## ${text.steps}`,
    '',
    `| ${text.step} | ${text.actor} | ${text.screen} | ${text.does} | ${text.sees} | ${text.state} |`,
    '| --- | --- | --- | --- | --- | --- |',
    ...flow.steps.map((step, index) => {
      const item = status.steps[index];
      return `| ${anchor(step.id)} | ${cell(step.actor)} | ${cell(step.screen)} | ${cell(step.does)} | ${sees(step.sees, cell)} | ${item === undefined ? '' : stateLabel(language, item.state, item.rules)} |`;
    }),
    '',
    `## ${text.stepDetail}`,
    '',
  );
  flow.steps.forEach((step, index) => {
    const item = status.steps[index];
    lines.push(
      `### ${step.id}`,
      '',
      `**${cell(step.actor)}** · ${cell(step.screen)} · ${item === undefined ? '' : stateLabel(language, item.state, item.rules)}`,
      '',
      `- ${text.does}: ${cell(step.does)}`,
      `- ${text.sees}: ${sees(step.sees, cell)}`,
      `- ${text.rules}: ${rules(item?.rules ?? [])}`,
      `- ${text.stories}: ${(step.stories ?? []).length === 0 ? '—' : (step.stories ?? []).map(cell).join(', ')}`,
      `- ${text.next}: ${(step.next ?? []).length === 0 ? text.end : (step.next ?? []).map(anchor).join(', ')}`,
      `- ${text.markers}: ${(item?.markers ?? []).length === 0 ? '—' : (item?.markers ?? []).map((marker) => markerItem(marker, text)).join('; ')}`,
      '',
    );
  });
  return context.page(`${flow.id}: ${flow.title}`, flow.title, lines);
}

function markerItem(marker: StepMarker, text: FlowText): string {
  const location = `\`${marker.file}:${marker.line}\``;
  if (marker.test === undefined) {
    return location;
  }
  if (marker.test === null) {
    return `${location} (${text.notInReport})`;
  }
  const outcome = marker.test.flaky ? text.flaky : text.outcome[marker.test.outcome];
  return `${location} — ${text.testResult} "${marker.test.title.replaceAll('|', '\\|')}": **${outcome}**`;
}

// The `{placeholders}` of a step's `sees` stand out, since a concrete value goes there.
function sees(value: string, cell: (text: string) => string): string {
  return cell(value).replace(/\{[^{}]+\}/g, (placeholder) => `<mark>${placeholder}</mark>`);
}

/** The section of a rule page that lists the flows citing the rule. */
export function ruleFlowsSection(
  uses: { flow: { id: string; title: string }; preconditions: string[]; steps: string[] }[],
  language: RuleLanguage,
  base: string,
  cell: (text: string) => string,
): string[] {
  if (uses.length === 0) {
    return [];
  }
  const text = TEXT[language];
  return [
    `## ${text.usedBy} (${uses.length})`,
    '',
    text.usedByIntro,
    '',
    ...uses.map(({ flow, preconditions, steps }) => {
      const path = flowPath(base, flow.id);
      const places = [
        ...preconditions.map((id) => `[${id}](${path})`),
        ...steps.map((id) => `[${id}](${path}#${id.toLowerCase()})`),
      ];
      return `- [${flow.id}](${path}) ${cell(flow.title)}: ${places.join(', ')}`;
    }),
    '',
  ];
}

function flowsIndex(data: SiteData, context: FlowPageContext): string {
  const { language, base, html } = context;
  const text = TEXT[language];
  const messages = flowMessages(language);
  const epics = [
    ...new Set(data.flows.flatMap(({ flow }) => (flow.epic === undefined ? [] : [flow.epic]))),
  ].sort();
  const actors = [...new Set(data.flows.flatMap(({ flow }) => flow.actors))].sort();
  const rows = data.flows.map((status) => {
    const { flow } = status;
    const search = [flow.id, flow.title, flow.epic ?? '', ...flow.actors].join(' ').toLowerCase();
    const states = status.flags.length === 0 ? ['closed'] : status.flags;
    return `      <tr data-epic="${html(flow.epic ?? '')}" data-actors="${html(`|${flow.actors.join('|')}|`)}" data-states="${states.join(' ')}" data-search="${html(search)}">
        <td class="rbg-id"><a href="${flowPath(base, flow.id)}">${flow.id}</a></td>
        <td>${html(flow.title)}</td>
        <td>${html(flow.epic ?? '')}</td>
        <td>${html(flow.actors.join(', '))}</td>
        <td>${html(messages.flowState(status.state))}</td>
        <td>${status.ready}/${status.total}</td>
      </tr>`;
  });
  return `---
import StarlightPage from "@astrojs/starlight/components/StarlightPage.astro";
---

<StarlightPage frontmatter={{ title: ${JSON.stringify(text.allFlows)}, tableOfContents: false }}>
  <p>${html(text.flowsIntro)}${context.report === undefined ? '' : ` ${html(text.report)}: <code>${html(context.report)}</code>.`}</p>
  <div class="rbg-filters">
    <input type="search" data-filter="search" placeholder="${html(text.search)}" aria-label="${html(text.search)}" />
    <select data-filter="epic" aria-label="${html(text.epic)}">
      <option value="">${html(text.anyEpic)}</option>
${epics.map((epic) => `      <option value="${html(epic)}">${html(epic)}</option>`).join('\n')}
    </select>
    <select data-filter="actor" aria-label="${html(text.actor)}">
      <option value="">${html(text.anyActor)}</option>
${actors.map((actor) => `      <option value="${html(actor)}">${html(actor)}</option>`).join('\n')}
    </select>
    <select data-filter="state" aria-label="${html(text.state)}">
      <option value="">${html(text.anyState)}</option>
${(Object.entries(text.stateFilter) as [string, string][]).map(([state, label]) => `      <option value="${state}">${html(label)}</option>`).join('\n')}
    </select>
  </div>
  <div class="rbg-table">
  <table class="rbg-flows">
    <thead>
      <tr><th>${html(text.flow)}</th><th>${html(text.title)}</th><th>${html(text.epic)}</th><th>${html(text.actors)}</th><th>${html(text.state)}</th><th>${html(text.ready)}</th></tr>
    </thead>
    <tbody>
${rows.join('\n')}
    </tbody>
  </table>
  </div>
  <p class="rbg-empty" hidden>${html(text.noMatch)}</p>
</StarlightPage>

<style>
  .rbg-filters { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; margin-bottom: 1rem; }
  .rbg-filters > * { margin: 0; }
  .rbg-filters :is(input, select) {
    border: 1px solid var(--sl-color-gray-5);
    border-radius: 0.5rem;
    background-color: var(--sl-color-bg);
    color: var(--sl-color-white);
    font: inherit;
    font-size: var(--sl-text-sm);
    padding: 0.5rem 0.75rem;
    height: 2.5rem;
    box-sizing: border-box;
  }
  .rbg-filters input { flex: 1 1 16rem; }
  .rbg-filters select { flex: 1 1 10rem; cursor: pointer; }
  .rbg-filters :is(input, select):focus-visible { outline: 2px solid var(--sl-color-accent); outline-offset: 1px; }
  .rbg-id { white-space: nowrap; }
  .rbg-table { overflow-x: auto; }
  .rbg-table table { margin: 0; }
  .rbg-flows td:nth-child(3) { white-space: nowrap; }
</style>

<script>
  const value = (name: string) =>
    (document.querySelector<HTMLInputElement | HTMLSelectElement>(\`[data-filter="\${name}"]\`)?.value ?? '').trim();
  const apply = () => {
    const search = value('search').toLowerCase();
    const epic = value('epic');
    const actor = value('actor');
    const state = value('state');
    let shown = 0;
    for (const row of document.querySelectorAll<HTMLTableRowElement>('.rbg-flows tbody tr')) {
      const visible =
        (search === '' || (row.dataset.search ?? '').includes(search)) &&
        (epic === '' || row.dataset.epic === epic) &&
        (actor === '' || (row.dataset.actors ?? '').includes(\`|\${actor}|\`)) &&
        (state === '' || (row.dataset.states ?? '').split(' ').includes(state));
      row.hidden = !visible;
      if (visible) shown += 1;
    }
    const empty = document.querySelector<HTMLElement>('.rbg-empty');
    if (empty) empty.hidden = shown > 0;
  };
  for (const control of document.querySelectorAll('[data-filter]')) {
    control.addEventListener('input', apply);
  }
</script>
`;
}

/** CSS for flow pages: the chosen step's heading stands out. */
export const FLOW_STEP_TARGET_STYLE =
  '<style>h3:target{background:var(--sl-color-accent-low);border-radius:0.25rem;padding:0 0.25rem}</style>';
