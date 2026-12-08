import type { RuleLanguage } from './format/types.ts';

/** The step and flow states, as JSON prints them. */
export type StepStateName =
  | 'ready'
  | 'untested'
  | 'failed'
  | 'skipped'
  | 'not-run'
  | 'invalid-rules'
  | 'proposed-rules';

export type FlowFlagName = 'failing-tests' | 'pending-steps' | 'proposed-rules';

export type FlowStateName = 'closed' | FlowFlagName;

/** The text rulebookguard prints about flows, in the configured language. */
export interface FlowMessages {
  flowPrefixMismatch: (prefixes: string[]) => string;
  flowPrefixMismatchHint: string;
  duplicateFlowIdHint: string;
  unknownFlow: (id: string) => string;
  noFlows: string;
  invalidFlowState: (state: string, allowed: string) => string;
  unknownFlowSubcommand: (subcommand: string) => string;
  reportUnreadable: (file: string, reason: string) => string;
  notAReport: (file: string) => string;
  stepState: (state: StepStateName, rules: string[]) => string;
  flowState: (state: FlowStateName) => string;
  epic: string;
  actors: string;
  file: string;
  e2e: string;
  tests: string;
  noTests: string;
  preconditions: string;
  steps: string;
  does: string;
  sees: string;
  rules: string;
  stories: string;
  next: string;
  end: string;
  stepMarkers: string;
  unknownRuleStatus: string;
  statusSummary: (ready: number, total: number, preReady: number, preTotal: number) => string;
  flowsUsing: (id: string, count: number) => string;
  /** Where a rule is cited: `step S2` or `precondition P1`. */
  place: (kind: 'step' | 'precondition', id: string) => string;
  unknownRuleInFlow: (flow: string, place: string, rule: string) => string;
  unknownRuleInFlowHint: (rule: string) => string;
  deprecatedRuleInFlow: (flow: string, place: string, rule: string) => string;
  deprecatedRuleInFlowHint: (rule: string, successor: string | undefined) => string;
  untestedStep: (flow: string, step: string) => string;
  untestedStepHint: (flow: string, step: string) => string;
  untestedFlow: (flow: string) => string;
  untestedFlowHint: (flow: string) => string;
  badNext: (flow: string, step: string, next: string) => string;
  badNextHint: string;
  duplicateStepId: (flow: string, id: string) => string;
  duplicateStepIdHint: string;
  unknownActor: (flow: string, step: string, actor: string) => string;
  unknownActorHint: string;
  badE2eMissing: (flow: string, path: string) => string;
  badE2eMissingHint: string;
  badE2eOutside: (flow: string, file: string) => string;
  badE2eOutsideHint: (flow: string) => string;
  unknownFlowTag: (id: string) => string;
  unknownFlowTagHint: string;
  unclosedFlowTag: (id: string) => string;
  unclosedFlowTagHint: (id: string) => string;
  unmatchedEndflowTag: (id: string) => string;
  unmatchedEndflowTagHint: (id: string) => string;
  unknownStepTag: (flow: string, step: string) => string;
  unknownStepTagHint: (flow: string) => string;
  stepOutsideFlow: (step: string) => string;
  stepOutsideFlowHint: string;
  flowChanged: (flow: string, base: string) => string;
  flowChangedHint: (flow: string) => string;
}

const EN: FlowMessages = {
  flowPrefixMismatch: (prefixes) =>
    prefixes.length === 0
      ? 'must use a prefix declared in flowPrefixes, which declares none'
      : `must use a prefix declared in flowPrefixes (${prefixes.join(', ')})`,
  flowPrefixMismatchHint:
    'declare the prefix under flowPrefixes in rulebookguard.config.yaml, or change the id',
  duplicateFlowIdHint: 'give one of the flows another id',
  unknownFlow: (id) => `Unknown flow id "${id}". Run "rulebookguard flows" to list them.`,
  noFlows: 'No flows found.',
  invalidFlowState: (state, allowed) => `Invalid status "${state}": expected one of ${allowed}.`,
  unknownFlowSubcommand: (subcommand) =>
    `Unknown flow subcommand "${subcommand}": expected show or status.`,
  reportUnreadable: (file, reason) => `Cannot read the report ${file}: ${reason}`,
  notAReport: (file) => `${file} is not a Playwright JSON report.`,
  stepState: (state, rules) => {
    switch (state) {
      case 'ready':
        return 'ready';
      case 'untested':
        return 'untested';
      case 'failed':
        return 'failing';
      case 'skipped':
        return 'skipped';
      case 'not-run':
        return 'not run';
      case 'invalid-rules':
        return `invalid rules: ${rules.join(', ')}`;
      case 'proposed-rules':
        return `proposed rules: ${rules.join(', ')}`;
    }
  },
  flowState: (state) => {
    switch (state) {
      case 'closed':
        return 'closed';
      case 'failing-tests':
        return 'failing tests';
      case 'pending-steps':
        return 'pending steps';
      case 'proposed-rules':
        return 'proposed rules';
    }
  },
  epic: 'epic',
  actors: 'actors',
  file: 'file',
  e2e: 'e2e',
  tests: 'tests',
  noTests: '(none)',
  preconditions: 'Preconditions:',
  steps: 'Steps:',
  does: 'does',
  sees: 'sees',
  rules: 'rules',
  stories: 'stories',
  next: 'next',
  end: '(end)',
  stepMarkers: '@step',
  unknownRuleStatus: 'unknown',
  statusSummary: (ready, total, preReady, preTotal) =>
    `${ready} of ${total} ${total === 1 ? 'step' : 'steps'} ready` +
    (preTotal === 0
      ? ''
      : `; ${preReady} of ${preTotal} ${preTotal === 1 ? 'precondition' : 'preconditions'}`),
  flowsUsing: (id, count) => `Flows using ${id} (${count}):`,
  place: (kind, id) => `${kind} ${id}`,
  unknownRuleInFlow: (flow, place, rule) =>
    `flow ${flow} ${place} cites rule ${rule}, which does not exist`,
  unknownRuleInFlowHint: (rule) =>
    `fix the id, or create ${rule} with "rulebookguard new <context>"`,
  deprecatedRuleInFlow: (flow, place, rule) =>
    `flow ${flow} ${place} cites rule ${rule}, which is deprecated`,
  deprecatedRuleInFlowHint: (rule, successor) =>
    successor === undefined
      ? `cite the rule that replaces ${rule}, or remove it`
      : `cite ${successor}, which supersedes ${rule}, instead`,
  untestedStep: (flow, step) => `step ${step} of flow ${flow} has no "@step ${step}" in its tests`,
  untestedStepHint: (flow, step) =>
    `add a "@step ${step}" comment before the test code of the step, inside the "@flow ${flow}" region`,
  untestedFlow: (flow) => `flow ${flow} has no test yet`,
  untestedFlowHint: (flow) =>
    `wrap the test that walks the flow in "@flow ${flow}" … "@endflow ${flow}", with a "@step" per step`,
  badNext: (flow, step, next) =>
    `step ${step} of flow ${flow} goes next to ${next}, which is not a step of the flow`,
  badNextHint: 'fix the step id in next, or add the step',
  duplicateStepId: (flow, id) => `flow ${flow} defines ${id} more than once`,
  duplicateStepIdHint: 'give each step and precondition its own id',
  unknownActor: (flow, step, actor) =>
    `step ${step} of flow ${flow} is done by "${actor}", who is not in actors`,
  unknownActorHint: 'add the actor to actors, or fix the name',
  badE2eMissing: (flow, path) => `e2e of flow ${flow} names ${path}, which does not exist`,
  badE2eMissingHint: 'fix the path, or remove it from e2e',
  badE2eOutside: (flow, file) =>
    `a "@flow ${flow}" region sits in ${file}, which is not in its e2e`,
  badE2eOutsideHint: (flow) => `add the file to the e2e of ${flow}, or move the region`,
  unknownFlowTag: (id) => `a test marks flow ${id}, which does not exist`,
  unknownFlowTagHint: 'fix the id in the marker, or create the flow it refers to',
  unclosedFlowTag: (id) => `"@flow ${id}" has no matching "@endflow ${id}"`,
  unclosedFlowTagHint: (id) =>
    `add "@endflow ${id}" after the last test of the flow, or close the inner regions first`,
  unmatchedEndflowTag: (id) => `"@endflow ${id}" has no open "@flow ${id}"`,
  unmatchedEndflowTagHint: (id) =>
    `add "@flow ${id}" before the tests, or remove the stray @endflow`,
  unknownStepTag: (flow, step) => `"@step ${step}" is not a step of flow ${flow}`,
  unknownStepTagHint: (flow) => `fix the step id, or add the step to ${flow}`,
  stepOutsideFlow: (step) => `"@step ${step}" is outside any "@flow" region`,
  stepOutsideFlowHint: 'move the marker inside the "@flow" … "@endflow" region of its flow',
  flowChanged: (flow, base) =>
    `flow ${flow} changed since ${base} but none of its "@flow" regions changed`,
  flowChangedHint: (flow) =>
    `update the test inside the "@flow ${flow}" … "@endflow ${flow}" region so it walks the changed steps`,
};

const ES: FlowMessages = {
  flowPrefixMismatch: (prefixes) =>
    prefixes.length === 0
      ? 'debe usar un prefijo declarado en flowPrefixes, que no declara ninguno'
      : `debe usar un prefijo declarado en flowPrefixes (${prefixes.join(', ')})`,
  flowPrefixMismatchHint:
    'declare el prefijo en flowPrefixes de rulebookguard.config.yaml, o cambie el id',
  duplicateFlowIdHint: 'dé otro id a uno de los flujos',
  unknownFlow: (id) =>
    `Id de flujo desconocido "${id}". Ejecute "rulebookguard flows" para listarlos.`,
  noFlows: 'No se encontraron flujos.',
  invalidFlowState: (state, allowed) =>
    `Estado inválido "${state}": se esperaba uno de ${allowed}.`,
  unknownFlowSubcommand: (subcommand) =>
    `Subcomando de flow desconocido "${subcommand}": se esperaba show o status.`,
  reportUnreadable: (file, reason) => `No se puede leer el reporte ${file}: ${reason}`,
  notAReport: (file) => `${file} no es un reporte JSON de Playwright.`,
  stepState: (state, rules) => {
    switch (state) {
      case 'ready':
        return 'listo';
      case 'untested':
        return 'sin test';
      case 'failed':
        return 'rojo';
      case 'skipped':
        return 'saltado';
      case 'not-run':
        return 'sin resultado';
      case 'invalid-rules':
        return `reglas con problemas: ${rules.join(', ')}`;
      case 'proposed-rules':
        return `reglas proposed: ${rules.join(', ')}`;
    }
  },
  flowState: (state) => {
    switch (state) {
      case 'closed':
        return 'cerrado';
      case 'failing-tests':
        return 'tests rojos';
      case 'pending-steps':
        return 'pasos pendientes';
      case 'proposed-rules':
        return 'reglas proposed';
    }
  },
  epic: 'épica',
  actors: 'actores',
  file: 'archivo',
  e2e: 'e2e',
  tests: 'tests',
  noTests: '(ninguno)',
  preconditions: 'Precondiciones:',
  steps: 'Pasos:',
  does: 'hace',
  sees: 've',
  rules: 'reglas',
  stories: 'historias',
  next: 'sigue',
  end: '(fin)',
  stepMarkers: '@step',
  unknownRuleStatus: 'desconocida',
  statusSummary: (ready, total, preReady, preTotal) =>
    `${ready} de ${total} ${total === 1 ? 'paso listo' : 'pasos listos'}` +
    (preTotal === 0
      ? ''
      : `; ${preReady} de ${preTotal} ${preTotal === 1 ? 'precondición' : 'precondiciones'}`),
  flowsUsing: (id, count) => `Flujos que usan ${id} (${count}):`,
  place: (kind, id) => `${kind === 'step' ? 'paso' : 'precondición'} ${id}`,
  unknownRuleInFlow: (flow, place, rule) =>
    `el flujo ${flow}, ${place}, cita la regla ${rule}, que no existe`,
  unknownRuleInFlowHint: (rule) =>
    `corrija el id, o cree ${rule} con "rulebookguard new <contexto>"`,
  deprecatedRuleInFlow: (flow, place, rule) =>
    `el flujo ${flow}, ${place}, cita la regla ${rule}, que está deprecated`,
  deprecatedRuleInFlowHint: (rule, successor) =>
    successor === undefined
      ? `cite la regla que reemplaza a ${rule}, o quítela`
      : `cite ${successor}, que reemplaza a ${rule}`,
  untestedStep: (flow, step) =>
    `el paso ${step} del flujo ${flow} no tiene "@step ${step}" en sus tests`,
  untestedStepHint: (flow, step) =>
    `agregue un comentario "@step ${step}" antes del código del paso, dentro de la región "@flow ${flow}"`,
  untestedFlow: (flow) => `el flujo ${flow} todavía no tiene test`,
  untestedFlowHint: (flow) =>
    `envuelva el test que recorre el flujo en "@flow ${flow}" … "@endflow ${flow}", con un "@step" por paso`,
  badNext: (flow, step, next) =>
    `el paso ${step} del flujo ${flow} sigue a ${next}, que no es un paso del flujo`,
  badNextHint: 'corrija el id del paso en next, o agregue el paso',
  duplicateStepId: (flow, id) => `el flujo ${flow} define ${id} más de una vez`,
  duplicateStepIdHint: 'dé a cada paso y precondición su propio id',
  unknownActor: (flow, step, actor) =>
    `el paso ${step} del flujo ${flow} lo hace "${actor}", que no está en actors`,
  unknownActorHint: 'agregue el actor a actors, o corrija el nombre',
  badE2eMissing: (flow, path) => `e2e del flujo ${flow} nombra ${path}, que no existe`,
  badE2eMissingHint: 'corrija la ruta, o quítela de e2e',
  badE2eOutside: (flow, file) =>
    `una región "@flow ${flow}" está en ${file}, que no está en su e2e`,
  badE2eOutsideHint: (flow) => `agregue el archivo al e2e de ${flow}, o mueva la región`,
  unknownFlowTag: (id) => `un test marca el flujo ${id}, que no existe`,
  unknownFlowTagHint: 'corrija el id de la marca, o cree el flujo al que se refiere',
  unclosedFlowTag: (id) => `"@flow ${id}" no tiene su "@endflow ${id}"`,
  unclosedFlowTagHint: (id) =>
    `agregue "@endflow ${id}" después del último test del flujo, o cierre antes las regiones internas`,
  unmatchedEndflowTag: (id) => `"@endflow ${id}" no tiene un "@flow ${id}" abierto`,
  unmatchedEndflowTagHint: (id) =>
    `agregue "@flow ${id}" antes de los tests, o quite el @endflow suelto`,
  unknownStepTag: (flow, step) => `"@step ${step}" no es un paso del flujo ${flow}`,
  unknownStepTagHint: (flow) => `corrija el id del paso, o agregue el paso a ${flow}`,
  stepOutsideFlow: (step) => `"@step ${step}" está fuera de toda región "@flow"`,
  stepOutsideFlowHint: 'mueva la marca dentro de la región "@flow" … "@endflow" de su flujo',
  flowChanged: (flow, base) =>
    `el flujo ${flow} cambió desde ${base} pero ninguna de sus regiones "@flow" cambió`,
  flowChangedHint: (flow) =>
    `actualice el test dentro de la región "@flow ${flow}" … "@endflow ${flow}" para que recorra los pasos que cambiaron`,
};

const FLOW_MESSAGES: Record<RuleLanguage, FlowMessages> = { en: EN, es: ES };

export function flowMessages(language: RuleLanguage | undefined): FlowMessages {
  return FLOW_MESSAGES[language ?? 'en'];
}
