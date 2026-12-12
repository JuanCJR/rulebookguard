import type { CatalogIssueCode } from './catalog/load.ts';
import type { RuleLanguage } from './format/types.ts';

export interface Messages {
  field: (name: string) => string;
  missingFrontmatter: string;
  unclosedFrontmatter: string;
  invalidYaml: (detail: string) => string;
  required: string;
  notAllowed: string;
  oneOf: (values: string) => string;
  equalTo: (value: string) => string;
  singleLine: string;
  ofType: (type: string) => string | undefined;
  minLength: (limit: number) => string | undefined;
  minimum: (limit: number) => string | undefined;
  minItems: (limit: number) => string | undefined;
  pattern: (pattern: string) => string | undefined;
  missingRulesDir: string;
  missingContextFile: string;
  contextMismatch: (name: string) => string;
  fileNameMismatch: (baseName: string) => string;
  idPrefixMismatch: (prefix: string) => string;
  duplicateId: (first: string) => string;
  catalogWarning: (count: number) => string;
  unknownRule: (id: string) => string;
  unknownContext: (name: string) => string;
  invalidStatus: (status: string, allowed: string) => string;
  outsideRoot: (input: string, root: string) => string;
  gitFallback: (reason: string) => string;
  submoduleSkipped: (submodule: string, reason: string) => string;
  ruleCount: (count: number) => string;
  noContexts: string;
  noRules: string;
  noActiveRulesFor: (path: string) => string;
  noActiveRulesUnder: (path: string) => string;
  noActiveRulesForChanged: (ref: string) => string;
  lines: (spans: string) => string;
  filesMatched: (count: number) => string;
  testsTagging: (id: string, count: number) => string;
  none: string;
  contextsInvolved: (contexts: string) => string;
  noFreeId: (context: string, lastId: string) => string;
  alreadyExists: (file: string) => string;
  invalidContextName: (name: string) => string;
  invalidPrefix: (prefix: string) => string;
  prefixTaken: (prefix: string, context: string) => string;
  prefixMismatch: (context: string, prefix: string, given: string) => string;
  contextTemplateSummary: string;
  contextTemplateBody: string;
  untestedRule: (id: string) => string;
  unmatchedAnchor: (anchor: string) => string;
  unknownRuleTag: (id: string) => string;
  deprecatedRuleTag: (id: string) => string;
  unclosedRuleTag: (id: string) => string;
  unmatchedEndruleTag: (id: string) => string;
  unknownImplementsTag: (id: string) => string;
  deprecatedImplementsTag: (id: string) => string;
  unclosedImplementsTag: (id: string) => string;
  unmatchedEndimplementsTag: (id: string) => string;
  implementsOutsideAnchors: (id: string) => string;
  contextOverBudget: (context: string, count: number, budget: number) => string;
  openQuestions: (id: string, count: number) => string;
  deadEvidenceFile: (id: string, entry: string, file: string) => string;
  deadEvidenceSymbol: (id: string, entry: string, symbol: string, file: string) => string;
  entityOwner: (name: string) => string;
  relationOwner: (from: string, to: string) => string;
  duplicateEntity: (name: string, file: string) => string;
  relationFromOutside: (from: string, to: string, context: string) => string;
  relationToUnknown: (from: string, to: string) => string;
  undefinedEntity: (id: string, name: string) => string;
  pendingImplementation: (id: string, base: string) => string;
  unknownRuleReference: (field: string, id: string) => string;
  selfRuleReference: (field: string) => string;
  ruleReferenceHint: (field: string) => string;
  deprecatedRuleReference: (field: string, id: string) => string;
  deprecatedRuleReferenceHint: (field: string, id: string, successor: string | undefined) => string;
  misplacedMarker: (marker: string, id: string) => string;
  misplacedMarkerHint: string;
  dependencyCycle: (cycle: string[]) => string;
  dependencyCycleHint: string;
  activeRuleConflict: (a: string, b: string) => string;
  activeRuleConflictHint: string;
  noGherkinScenarios: string;
  generatedFeature: (file: string) => string;
  featureKeyword: string;
  noActiveRules: string;
  removedExport: (path: string) => string;
  handWrittenExport: (path: string, format: string) => string;
  generatedRule: (format: string, file: string) => string;
  generatedKiroAgent: (format: string, version: string) => string;
  generatedAgentsMd: string;
  agentsMdHeading: string;
  agentsMdIntro: string;
  agentsMdSeeFile: (file: string) => string;
  agentsMdNoAnchors: string;
  noAnchoredRules: string;
  unanchoredRuleSkipped: (id: string) => string;
  invalidAgentsMdMarkers: (file: string, start: string, end: string) => string;
  noIssues: string;
  hintLabel: string;
  catalogHints: Record<CatalogIssueCode, string>;
  untestedRuleHint: (id: string) => string;
  unmatchedAnchorHint: string;
  unknownRuleTagHint: string;
  deprecatedRuleTagHint: (id: string, successor: string | undefined) => string;
  unclosedRuleTagHint: (id: string) => string;
  unmatchedEndruleTagHint: (id: string) => string;
  unknownImplementsTagHint: string;
  deprecatedImplementsTagHint: (id: string, successor: string | undefined) => string;
  unclosedImplementsTagHint: (id: string) => string;
  unmatchedEndimplementsTagHint: (id: string) => string;
  implementsOutsideAnchorsHint: (id: string) => string;
  contextOverBudgetHint: string;
  openQuestionsHint: string;
  deadEvidenceHint: string;
  duplicateEntityHint: string;
  unknownRelationEntityHint: string;
  undefinedEntityHint: string;
  pendingImplementationHint: (id: string) => string;
  lintSummary: (errors: number, warnings: number) => string;
  needsWorkTree: (command: string, root: string) => string;
  unknownRef: (ref: string) => string;
  cannotListChanged: (ref: string, reason: string) => string;
}

const EN: Messages = {
  field: (name) => `field "${name}"`,
  missingFrontmatter: 'missing YAML frontmatter delimited by "---" lines',
  unclosedFrontmatter: 'frontmatter is not closed by a "---" line',
  invalidYaml: (detail) => `invalid YAML: ${detail}`,
  required: 'is required',
  notAllowed: 'is not allowed',
  oneOf: (values) => `must be one of: ${values}`,
  equalTo: (value) => `must be equal to ${value}`,
  singleLine: 'must be a single line',
  // undefined keeps Ajv's own English message, so English output stays as it was.
  ofType: () => undefined,
  minLength: () => undefined,
  minimum: () => undefined,
  minItems: () => undefined,
  pattern: () => undefined,
  missingRulesDir: 'directory does not exist',
  missingContextFile: 'has no _context.md',
  contextMismatch: (name) => `must match its directory name "${name}"`,
  fileNameMismatch: (baseName) => `must match the file name "${baseName}"`,
  idPrefixMismatch: (prefix) => `must use the context prefix "${prefix}"`,
  duplicateId: (first) => `duplicates the id of ${first}`,
  catalogWarning: (count) =>
    `warning: the catalog has ${count} format ${count === 1 ? 'issue' : 'issues'}; run "rulebookguard lint" to see them and to check anchors and test tags.`,
  unknownRule: (id) => `Unknown rule id "${id}". Run "rulebookguard list" to list them.`,
  unknownContext: (name) => `Unknown context "${name}". Run "rulebookguard contexts" to list them.`,
  invalidStatus: (status, allowed) => `Invalid status "${status}": expected one of ${allowed}.`,
  outsideRoot: (input, root) => `Path "${input}" is outside the rulebook root ${root}.`,
  gitFallback: (reason) =>
    `warning: git could not list files (${reason}); walking the directory instead.`,
  submoduleSkipped: (submodule, reason) =>
    `warning: could not list files of submodule "${submodule}" (${reason}); skipping it.`,
  ruleCount: (count) => `${count} ${count === 1 ? 'rule' : 'rules'}`,
  noContexts: 'No contexts found. Create one with "rulebookguard new <context>".',
  noRules: 'No rules found.',
  noActiveRulesFor: (path) => `No active rules anchored to ${path}.`,
  noActiveRulesUnder: (path) => `No active rules anchored to files under ${path}/.`,
  noActiveRulesForChanged: (ref) => `No active rules anchored to the files changed since ${ref}.`,
  lines: (spans) => `lines ${spans}`,
  filesMatched: (count) => `Files matched by anchors (${count}):`,
  testsTagging: (id, count) => `Tests tagging ${id} (${count}):`,
  none: '(none)',
  contextsInvolved: (contexts) => `Contexts: ${contexts}`,
  noFreeId: (context, lastId) =>
    `No free rule id left in context "${context}" (${lastId} is taken).`,
  alreadyExists: (file) => `${file} already exists; nothing was written.`,
  invalidContextName: (name) =>
    `Invalid context name "${name}": use lowercase letters, digits, "-" or "_", starting with a letter or digit.`,
  invalidPrefix: (prefix) =>
    `Invalid prefix "${prefix}": use uppercase letters and digits, starting with a letter. Pass one with --prefix.`,
  prefixTaken: (prefix, context) =>
    `Prefix "${prefix}" is already used by context "${context}". Pass another one with --prefix.`,
  prefixMismatch: (context, prefix, given) =>
    `Context "${context}" already exists with prefix "${prefix}", not "${given}".`,
  contextTemplateSummary: 'TODO: one-line summary of the context.',
  contextTemplateBody: 'TODO: describe what this context covers and what it leaves out.',
  untestedRule: (id) => `active rule ${id} has no test tagging it`,
  unmatchedAnchor: (anchor) => `anchor "${anchor}" matches no file`,
  unknownRuleTag: (id) => `tags ${id}, which does not exist`,
  deprecatedRuleTag: (id) => `tags ${id}, which is deprecated`,
  unclosedRuleTag: (id) => `@rule ${id} has no matching @endrule ${id}`,
  unmatchedEndruleTag: (id) => `@endrule ${id} has no open @rule ${id} before it`,
  unknownImplementsTag: (id) => `marks code as implementing ${id}, which does not exist`,
  deprecatedImplementsTag: (id) => `marks code as implementing ${id}, which is deprecated`,
  unclosedImplementsTag: (id) => `@implements ${id} has no matching @endimplements ${id}`,
  unmatchedEndimplementsTag: (id) => `@endimplements ${id} has no open @implements ${id} before it`,
  implementsOutsideAnchors: (id) =>
    `marks code as implementing ${id}, but no anchor of ${id} matches this file`,
  contextOverBudget: (context, count, budget) =>
    `context "${context}" has ${count} rules, more than the contextBudget of ${budget}`,
  openQuestions: (id, count) =>
    `active rule ${id} still has ${count} open ${count === 1 ? 'question' : 'questions'} for the business`,
  deadEvidenceFile: (id, entry, file) => `evidence "${entry}" of ${id}: ${file} does not exist`,
  deadEvidenceSymbol: (id, entry, symbol, file) =>
    `evidence "${entry}" of ${id}: "${symbol}" is not found in ${file}`,
  entityOwner: (name) => `entity ${name}`,
  relationOwner: (from, to) => `relation ${from} → ${to}`,
  duplicateEntity: (name, file) => `entity "${name}" is already defined in ${file}`,
  relationFromOutside: (from, to, context) =>
    `relation ${from} → ${to}: "${from}" is not an entity of context "${context}"`,
  relationToUnknown: (from, to) => `relation ${from} → ${to}: no context defines "${to}"`,
  undefinedEntity: (id, name) => `rule ${id} names entity "${name}", which no context defines`,
  pendingImplementation: (id, base) =>
    `rule ${id} changed since ${base} but none of the tests tagging it changed`,
  unknownRuleReference: (field, id) => `${field} names ${id}, which does not exist`,
  selfRuleReference: (field) => `${field} names the rule itself`,
  ruleReferenceHint: (field) => `fix the id, or remove it from ${field}`,
  deprecatedRuleReference: (field, id) => `${field} names ${id}, which is deprecated`,
  deprecatedRuleReferenceHint: (field, id, successor) =>
    successor === undefined
      ? `name the rule that replaces ${id}, or remove it from ${field}`
      : `name ${successor}, which supersedes ${id}, instead`,
  misplacedMarker: (marker, id) =>
    `${marker} ${id} follows code on the same line, so it does not count`,
  misplacedMarkerHint: 'move the marker to a line of its own that starts with a comment',
  dependencyCycle: (cycle) => `dependsOn forms a cycle: ${cycle.join(' → ')}`,
  dependencyCycleHint: 'remove one dependsOn link of the cycle',
  activeRuleConflict: (a, b) => `active rules ${a} and ${b} conflict`,
  activeRuleConflictHint:
    'deprecate one of them or set it to proposed, or remove the conflictsWith entry',
  noGherkinScenarios: 'No rule has Gherkin scenarios.',
  generatedFeature: (file) =>
    `Generated by "rulebookguard export gherkin" from ${file}; edit the rule instead.`,
  featureKeyword: 'Feature',
  noActiveRules: 'No active rule to export.',
  removedExport: (path) => `removed ${path}`,
  handWrittenExport: (path, format) =>
    `${path} was not generated by "rulebookguard export ${format}"; move it away and run the export again.`,
  generatedRule: (format, file) =>
    `Generated by "rulebookguard export ${format}" from ${file}; edit the rule instead.`,
  generatedKiroAgent: (format, version) =>
    `Generated by "rulebookguard export ${format}" from rulebookguard ${version}; run it again to update.`,
  generatedAgentsMd: 'Generated by "rulebookguard export agents-md"; edit the rules instead.',
  agentsMdHeading: 'Business rules',
  agentsMdIntro: 'Before changing a file, follow the active rules anchored to it:',
  agentsMdSeeFile: (file) => `See \`${file}\`.`,
  agentsMdNoAnchors: 'no anchors',
  noAnchoredRules: 'No active rule with anchors to export.',
  unanchoredRuleSkipped: (id) => `${id} is active but has no anchors, so it was not exported.`,
  invalidAgentsMdMarkers: (file, start, end) =>
    `${file} must have one "${start}" followed by one "${end}", or neither; fix it and run the export again.`,
  noIssues: 'No issues found.',
  hintLabel: 'hint',
  catalogHints: {
    schema:
      'fix the file as the message says; the JSON Schemas ship under rulebookguard/schemas/v1/',
    'missing-rules-dir': 'create the directory, or set rulesDir in rulebookguard.config.yaml',
    'missing-context-file': 'add a _context.md with context, prefix and summary',
    'context-mismatch':
      'make the context field equal to the directory name, or move the file to the matching directory',
    'file-name-mismatch': 'rename the file after the id, or change the id',
    'id-prefix-mismatch':
      'change the id to use the context prefix, or move the rule to the context that owns its prefix',
    'duplicate-id':
      'give one of the rules another id; "rulebookguard new <context>" picks the next free one',
  },
  untestedRuleHint: (id) =>
    `wrap a test in a file matched by testGlobs with "@rule ${id}" and "@endrule ${id}", or set the rule's status to proposed`,
  unmatchedAnchorHint: 'fix the glob so it matches the files that implement the rule, or remove it',
  unknownRuleTagHint: 'fix the id in the tag, or create the rule it refers to',
  deprecatedRuleTagHint: (id, successor) =>
    successor === undefined
      ? `tag the rule that replaces ${id}, or remove the tag`
      : `tag ${successor}, which supersedes ${id}, instead`,
  unclosedRuleTagHint: (id) =>
    `add "@endrule ${id}" after the last line of the test, or close the inner regions first`,
  unmatchedEndruleTagHint: (id) =>
    `add "@rule ${id}" before the test, or remove the stray @endrule`,
  unknownImplementsTagHint: 'fix the id in the marker, or create the rule it refers to',
  deprecatedImplementsTagHint: (id, successor) =>
    successor === undefined
      ? `mark the code with the rule that replaces ${id}, or remove the region`
      : `mark the code with ${successor}, which supersedes ${id}, instead`,
  unclosedImplementsTagHint: (id) =>
    `add "@endimplements ${id}" after the last line of the code that enforces the rule, or close the inner regions first`,
  unmatchedEndimplementsTagHint: (id) =>
    `add "@implements ${id}" before the code that enforces the rule, or remove the stray @endimplements`,
  implementsOutsideAnchorsHint: (id) =>
    `add an anchor to ${id} that matches this file, or move the region to a file it anchors`,
  contextOverBudgetHint:
    'split the context into smaller ones, or raise contextBudget in rulebookguard.config.yaml',
  openQuestionsHint:
    'review them with the user (the rule-review skill) and record each answer under "## Decisions", or set the rule\'s status to proposed',
  deadEvidenceHint:
    'point the entry at the file and symbol that show the rule now ("path symbol"), or remove it',
  duplicateEntityHint:
    'define each entity once, in the context that owns it, and rename or remove the other',
  unknownRelationEntityHint:
    'declare the relation in the context that owns its "from" entity, define the entities it names, or fix the names',
  undefinedEntityHint:
    'add the entity to the _context.md of the context that owns it, or fix the name in entities',
  pendingImplementationHint: (id) =>
    `update or add a test inside an "@rule ${id}" … "@endrule ${id}" region that covers the changed rule`,
  lintSummary: (errors, warnings) =>
    `${errors} ${errors === 1 ? 'error' : 'errors'}, ${warnings} ${warnings === 1 ? 'warning' : 'warnings'}`,
  needsWorkTree: (command, root) =>
    `${command} needs a git work tree, but ${root} is not inside one.`,
  unknownRef: (ref) => `Unknown git ref "${ref}".`,
  cannotListChanged: (ref, reason) => `Cannot list the files changed since "${ref}": ${reason}`,
};

const ES: Messages = {
  field: (name) => `el campo "${name}"`,
  missingFrontmatter: 'falta el frontmatter YAML delimitado por líneas "---"',
  unclosedFrontmatter: 'el frontmatter no se cierra con una línea "---"',
  invalidYaml: (detail) => `YAML inválido: ${detail}`,
  required: 'es obligatorio',
  notAllowed: 'no está permitido',
  oneOf: (values) => `debe ser uno de: ${values}`,
  equalTo: (value) => `debe ser igual a ${value}`,
  singleLine: 'debe ocupar una sola línea',
  ofType: (type) => `debe ser de tipo ${type}`,
  minLength: (limit) =>
    limit === 1 ? 'no puede estar vacío' : `debe tener al menos ${limit} caracteres`,
  minimum: (limit) => `debe ser mayor o igual que ${limit}`,
  minItems: (limit) =>
    limit === 1 ? 'no puede estar vacía' : `debe tener al menos ${limit} elementos`,
  pattern: (pattern) => `debe cumplir el patrón "${pattern}"`,
  missingRulesDir: 'el directorio no existe',
  missingContextFile: 'no tiene _context.md',
  contextMismatch: (name) => `debe coincidir con el nombre de su directorio "${name}"`,
  fileNameMismatch: (baseName) => `debe coincidir con el nombre del archivo "${baseName}"`,
  idPrefixMismatch: (prefix) => `debe usar el prefijo del contexto "${prefix}"`,
  duplicateId: (first) => `repite el id de ${first}`,
  catalogWarning: (count) =>
    `aviso: el catálogo tiene ${count} ${count === 1 ? 'problema' : 'problemas'} de formato; ejecuta "rulebookguard lint" para verlos y para revisar anchors y etiquetas de test.`,
  unknownRule: (id) =>
    `No existe la regla "${id}". Ejecuta "rulebookguard list" para ver las reglas.`,
  unknownContext: (name) =>
    `No existe el contexto "${name}". Ejecuta "rulebookguard contexts" para ver los contextos.`,
  invalidStatus: (status, allowed) => `Estado "${status}" inválido: debe ser uno de ${allowed}.`,
  outsideRoot: (input, root) => `La ruta "${input}" está fuera de la raíz del rulebook ${root}.`,
  gitFallback: (reason) =>
    `aviso: git no pudo listar los archivos (${reason}); se recorre el directorio en su lugar.`,
  submoduleSkipped: (submodule, reason) =>
    `aviso: no se pudieron listar los archivos del submódulo "${submodule}" (${reason}); se omite.`,
  ruleCount: (count) => `${count} ${count === 1 ? 'regla' : 'reglas'}`,
  noContexts: 'No se encontraron contextos. Crea uno con "rulebookguard new <contexto>".',
  noRules: 'No se encontraron reglas.',
  noActiveRulesFor: (path) => `No hay reglas activas ancladas a ${path}.`,
  noActiveRulesUnder: (path) => `No hay reglas activas ancladas a archivos bajo ${path}/.`,
  noActiveRulesForChanged: (ref) =>
    `No hay reglas activas ancladas a los archivos cambiados desde ${ref}.`,
  lines: (spans) => `líneas ${spans}`,
  filesMatched: (count) => `Archivos que cubren los anchors (${count}):`,
  testsTagging: (id, count) => `Tests que etiquetan ${id} (${count}):`,
  none: '(ninguno)',
  contextsInvolved: (contexts) => `Contextos: ${contexts}`,
  noFreeId: (context, lastId) =>
    `No quedan ids libres en el contexto "${context}" (${lastId} ya existe).`,
  alreadyExists: (file) => `${file} ya existe; no se escribió nada.`,
  invalidContextName: (name) =>
    `Nombre de contexto "${name}" inválido: usa minúsculas, dígitos, "-" o "_", empezando por una letra o un dígito.`,
  invalidPrefix: (prefix) =>
    `Prefijo "${prefix}" inválido: usa mayúsculas y dígitos, empezando por una letra. Indica uno con --prefix.`,
  prefixTaken: (prefix, context) =>
    `El prefijo "${prefix}" ya lo usa el contexto "${context}". Indica otro con --prefix.`,
  prefixMismatch: (context, prefix, given) =>
    `El contexto "${context}" ya existe con el prefijo "${prefix}", no "${given}".`,
  contextTemplateSummary: 'TODO: resumen del contexto en una línea.',
  contextTemplateBody: 'TODO: describe qué cubre este contexto y qué queda fuera.',
  untestedRule: (id) => `la regla activa ${id} no tiene ningún test que la etiquete`,
  unmatchedAnchor: (anchor) => `el anchor "${anchor}" no coincide con ningún archivo`,
  unknownRuleTag: (id) => `etiqueta ${id}, que no existe`,
  deprecatedRuleTag: (id) => `etiqueta ${id}, que está deprecada`,
  unclosedRuleTag: (id) => `@rule ${id} no tiene su @endrule ${id}`,
  unmatchedEndruleTag: (id) => `@endrule ${id} no tiene un @rule ${id} abierto antes`,
  unknownImplementsTag: (id) => `marca código como implementación de ${id}, que no existe`,
  deprecatedImplementsTag: (id) => `marca código como implementación de ${id}, que está deprecada`,
  unclosedImplementsTag: (id) => `@implements ${id} no tiene su @endimplements ${id}`,
  unmatchedEndimplementsTag: (id) =>
    `@endimplements ${id} no tiene un @implements ${id} abierto antes`,
  implementsOutsideAnchors: (id) =>
    `marca código como implementación de ${id}, pero ningún anchor de ${id} coincide con este archivo`,
  contextOverBudget: (context, count, budget) =>
    `el contexto "${context}" tiene ${count} reglas, más que el contextBudget de ${budget}`,
  openQuestions: (id, count) =>
    `la regla activa ${id} todavía tiene ${count} ${count === 1 ? 'pregunta abierta' : 'preguntas abiertas'} para el negocio`,
  deadEvidenceFile: (id, entry, file) => `la evidencia "${entry}" de ${id}: ${file} no existe`,
  deadEvidenceSymbol: (id, entry, symbol, file) =>
    `la evidencia "${entry}" de ${id}: "${symbol}" no aparece en ${file}`,
  entityOwner: (name) => `la entidad ${name}`,
  relationOwner: (from, to) => `la relación ${from} → ${to}`,
  duplicateEntity: (name, file) => `la entidad "${name}" ya está definida en ${file}`,
  relationFromOutside: (from, to, context) =>
    `la relación ${from} → ${to}: "${from}" no es una entidad del contexto "${context}"`,
  relationToUnknown: (from, to) => `la relación ${from} → ${to}: ningún contexto define "${to}"`,
  undefinedEntity: (id, name) =>
    `la regla ${id} nombra la entidad "${name}", que ningún contexto define`,
  pendingImplementation: (id, base) =>
    `la regla ${id} cambió desde ${base} pero no cambió ninguno de los tests que la etiquetan`,
  unknownRuleReference: (field, id) => `${field} nombra a ${id}, que no existe`,
  selfRuleReference: (field) => `${field} nombra a la propia regla`,
  ruleReferenceHint: (field) => `corrige el id o quítalo de ${field}`,
  deprecatedRuleReference: (field, id) => `${field} nombra a ${id}, que está deprecada`,
  deprecatedRuleReferenceHint: (field, id, successor) =>
    successor === undefined
      ? `nombra la regla que reemplaza a ${id} o quítala de ${field}`
      : `nombra ${successor}, que reemplaza a ${id}`,
  misplacedMarker: (marker, id) =>
    `${marker} ${id} va después de código en la misma línea, así que no cuenta`,
  misplacedMarkerHint: 'mueve el marcador a una línea propia que empiece con un comentario',
  dependencyCycle: (cycle) => `dependsOn forma un ciclo: ${cycle.join(' → ')}`,
  dependencyCycleHint: 'quita un vínculo dependsOn del ciclo',
  activeRuleConflict: (a, b) => `las reglas activas ${a} y ${b} están en conflicto`,
  activeRuleConflictHint:
    'depreca una de ellas o déjala en proposed, o quita la entrada de conflictsWith',
  noGherkinScenarios: 'Ninguna regla tiene escenarios Gherkin.',
  generatedFeature: (file) =>
    `Generado por "rulebookguard export gherkin" desde ${file}; edita la regla en su lugar.`,
  featureKeyword: 'Característica',
  noActiveRules: 'Ninguna regla activa para exportar.',
  removedExport: (path) => `eliminado ${path}`,
  handWrittenExport: (path, format) =>
    `${path} no fue generado por "rulebookguard export ${format}"; muévelo y vuelve a exportar.`,
  generatedRule: (format, file) =>
    `Generado por "rulebookguard export ${format}" desde ${file}; edita la regla en su lugar.`,
  generatedKiroAgent: (format, version) =>
    `Generado por "rulebookguard export ${format}" desde rulebookguard ${version}; vuelve a ejecutarlo para actualizar.`,
  generatedAgentsMd: 'Generado por "rulebookguard export agents-md"; edita las reglas en su lugar.',
  agentsMdHeading: 'Reglas de negocio',
  agentsMdIntro: 'Antes de cambiar un archivo, sigue las reglas activas ancladas a él:',
  agentsMdSeeFile: (file) => `Ver \`${file}\`.`,
  agentsMdNoAnchors: 'sin anchors',
  noAnchoredRules: 'Ninguna regla activa con anchors para exportar.',
  unanchoredRuleSkipped: (id) => `${id} está activa pero no tiene anchors, así que no se exportó.`,
  invalidAgentsMdMarkers: (file, start, end) =>
    `${file} debe tener un "${start}" seguido de un "${end}", o ninguno; corrígelo y vuelve a exportar.`,
  noIssues: 'No se encontraron problemas.',
  hintLabel: 'sugerencia',
  catalogHints: {
    schema:
      'corrige el archivo según el mensaje; los JSON Schemas vienen en rulebookguard/schemas/v1/',
    'missing-rules-dir': 'crea el directorio o cambia rulesDir en rulebookguard.config.yaml',
    'missing-context-file': 'agrega un _context.md con context, prefix y summary',
    'context-mismatch':
      'iguala el campo context al nombre del directorio o mueve el archivo al directorio que corresponde',
    'file-name-mismatch': 'renombra el archivo según el id o cambia el id',
    'id-prefix-mismatch':
      'cambia el id para usar el prefijo del contexto o mueve la regla al contexto dueño de ese prefijo',
    'duplicate-id':
      'dale otro id a una de las reglas; "rulebookguard new <contexto>" elige el siguiente libre',
  },
  untestedRuleHint: (id) =>
    `envuelve un test de un archivo que coincida con testGlobs con "@rule ${id}" y "@endrule ${id}", o cambia el estado de la regla a proposed`,
  unmatchedAnchorHint:
    'corrige el glob para que coincida con los archivos que implementan la regla, o quítalo',
  unknownRuleTagHint: 'corrige el id de la etiqueta o crea la regla a la que se refiere',
  deprecatedRuleTagHint: (id, successor) =>
    successor === undefined
      ? `etiqueta la regla que reemplaza a ${id} o quita la etiqueta`
      : `etiqueta ${successor}, que reemplaza a ${id}`,
  unclosedRuleTagHint: (id) =>
    `agrega "@endrule ${id}" después de la última línea del test, o cierra antes las regiones internas`,
  unmatchedEndruleTagHint: (id) =>
    `agrega "@rule ${id}" antes del test, o quita el @endrule que sobra`,
  unknownImplementsTagHint: 'corrige el id del marcador o crea la regla a la que se refiere',
  deprecatedImplementsTagHint: (id, successor) =>
    successor === undefined
      ? `marca el código con la regla que reemplaza a ${id} o quita la región`
      : `marca el código con ${successor}, que reemplaza a ${id}`,
  unclosedImplementsTagHint: (id) =>
    `agrega "@endimplements ${id}" después de la última línea del código que cumple la regla, o cierra antes las regiones internas`,
  unmatchedEndimplementsTagHint: (id) =>
    `agrega "@implements ${id}" antes del código que cumple la regla, o quita el @endimplements que sobra`,
  implementsOutsideAnchorsHint: (id) =>
    `agrega a ${id} un anchor que coincida con este archivo, o mueve la región a un archivo que ancle`,
  contextOverBudgetHint:
    'divide el contexto en otros más chicos o sube contextBudget en rulebookguard.config.yaml',
  openQuestionsHint:
    'revísalas con el usuario (la skill rule-review) y registra cada respuesta en "## Decisions", o pasa la regla a proposed',
  deadEvidenceHint:
    'apunta la entrada al archivo y al símbolo que muestran la regla hoy ("ruta símbolo"), o quítala',
  duplicateEntityHint:
    'define cada entidad una sola vez, en el contexto dueño, y renombra o quita la otra',
  unknownRelationEntityHint:
    'declara la relación en el contexto dueño de su entidad "from", define las entidades que nombra o corrige los nombres',
  undefinedEntityHint:
    'agrega la entidad al _context.md del contexto dueño, o corrige el nombre en entities',
  pendingImplementationHint: (id) =>
    `actualiza o agrega un test dentro de una región "@rule ${id}" … "@endrule ${id}" que cubra el cambio de la regla`,
  lintSummary: (errors, warnings) =>
    `${errors} ${errors === 1 ? 'error' : 'errores'}, ${warnings} ${warnings === 1 ? 'aviso' : 'avisos'}`,
  needsWorkTree: (command, root) =>
    `${command} necesita un work tree de git, pero ${root} no está en uno.`,
  unknownRef: (ref) => `La referencia de git "${ref}" no existe.`,
  cannotListChanged: (ref, reason) =>
    `No se pudieron listar los archivos cambiados desde "${ref}": ${reason}`,
};

const MESSAGES: Record<RuleLanguage, Messages> = { en: EN, es: ES };

export function messages(language: RuleLanguage | undefined): Messages {
  return MESSAGES[language ?? 'en'];
}
