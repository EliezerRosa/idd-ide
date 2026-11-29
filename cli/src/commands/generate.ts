// src/commands/generate.ts
import * as fs     from 'node:fs';
import * as path   from 'node:path';
import * as crypto from 'node:crypto';
import yaml        from 'js-yaml';
import { parseContract, type Acceptance, type Constraint, type IntentContract } from '@idd/core';
import { header, success, error, info, warn, row, spinner, footer, BOLD, RESET, PURPLE, GRAY } from '../lib/ui.ts';
import { Store, findProjectRoot } from '../lib/store.ts';
import { resolveContext, formatContextForPrompt } from '../lib/context.ts';
import { validateIntent, checkRateLimit, recordCall, loadDotEnv } from '../lib/security.ts';
import { getCurrentGitIdentity, getCurrentCommit } from '../lib/git.ts';
import { getLangConfig, autoDetectLanguage, buildLangPrompt, Language } from '../lib/lang.ts';
import {
  escolherProvedor, AguardandoRespostaManual, resolverModelo, type LlmProvider,
} from '../lib/llm/index.ts';

export type ConstraintInput =
  | string
  | Constraint
  | { id?: string; type?: string; severity?: string; description?: string };

export type AcceptanceInput =
  | string
  | Acceptance
  | { id?: string; given?: string; when?: string; then?: string };

export interface GenerationResult {
  code:   string;
  tests:  string;
  docs:   string;
  model:  string;
}

export const GENERATION_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    code:  { type: 'string', description: 'Implementação completa e funcional' },
    tests: { type: 'string', description: 'Testes unitários cobrindo todos os critérios de aceite' },
    docs:  { type: 'string', description: 'Documentação técnica em markdown' },
  },
  required: ['code', 'tests', 'docs'],
  additionalProperties: false,
};

interface PromptNormalizedContract {
  version: '1.0' | '2.0';
  intent: string;
  module: string;
  targetClass?: string;
  targetMethod?: string;
  visibility?: string;
  allowedFields: string[];
  readOnlyFields: string[];
  hasBehavioralSection: boolean;
  constraints: ConstraintInput[];
  acceptance: AcceptanceInput[];
  language?: string;
  framework?: string;
}

// ── Serialização canônica de contratos v1 e v2 ───────────────────

export function formatConstraint(c: ConstraintInput): string {
  if (typeof c === 'string') return c;
  if (c && typeof c === 'object') {
    const id       = typeof c.id === 'string' ? c.id.trim() : '';
    const type     = typeof c.type === 'string' ? c.type.trim() : '';
    const severity = typeof c.severity === 'string' ? c.severity.trim() : '';
    const desc     = typeof c.description === 'string' ? c.description.trim() : '';
    const meta     = [type, severity].filter(Boolean).join(', ');

    if (id && meta) return `[${id}] (${meta}): ${desc}`;
    if (id)         return `[${id}]: ${desc}`;
    if (meta)       return `(${meta}): ${desc}`;
    return desc || JSON.stringify(c);
  }
  return String(c ?? '');
}

export function formatAcceptance(a: AcceptanceInput): string {
  if (typeof a === 'string') return a;
  if (a && typeof a === 'object') {
    const id    = typeof a.id === 'string' ? a.id.trim() : '';
    const given = typeof a.given === 'string' ? a.given.trim() : '';
    const when  = typeof a.when === 'string' ? a.when.trim() : '';
    const then  = typeof a.then === 'string' ? a.then.trim() : '';

    if (given || when) {
      const parts: string[] = [];
      if (given) parts.push(`DADO ${given}`);
      if (when)  parts.push(`QUANDO ${when}`);
      if (then)  parts.push(`ENTÃO ${then}`);
      const body = parts.join(' | ');
      return id ? `[${id}] ${body}` : body;
    }

    if (then) return id ? `[${id}] ${then}` : then;
    return JSON.stringify(a);
  }
  return String(a ?? '');
}

function isIntentContract(input: unknown): input is IntentContract {
  if (!input || typeof input !== 'object') return false;
  const obj = input as Record<string, unknown>;
  return typeof obj.behavioralContract === 'object'
    && obj.behavioralContract !== null
    && typeof obj.boundedContext === 'string'
    && Array.isArray(obj.constraints)
    && Array.isArray(obj.acceptance);
}

function normalizeForPrompt(contractOrRaw: IntentContract | Record<string, unknown>): PromptNormalizedContract {
  if (isIntentContract(contractOrRaw)) {
    const sm = contractOrRaw.behavioralContract.stateMutation;
    const hasBehavioralSection = contractOrRaw.version === '2.0'
      || Boolean(contractOrRaw.targetClass)
      || Boolean(contractOrRaw.targetMethod)
      || sm.allowedFields.length > 0
      || sm.readOnlyFields.length > 0
      || contractOrRaw.behavioralContract.visibility !== 'public';

    return {
      version: contractOrRaw.version,
      intent: contractOrRaw.intent,
      module: contractOrRaw.module,
      targetClass: contractOrRaw.targetClass,
      targetMethod: contractOrRaw.targetMethod,
      visibility: contractOrRaw.behavioralContract.visibility,
      allowedFields: sm.allowedFields,
      readOnlyFields: sm.readOnlyFields,
      hasBehavioralSection,
      constraints: contractOrRaw.constraints,
      acceptance: contractOrRaw.acceptance,
      language: contractOrRaw.language,
      framework: contractOrRaw.framework,
    };
  }

  const parsed = parseContract(contractOrRaw);
  if (parsed.ok) {
    return normalizeForPrompt(parsed.contract);
  }

  // Fallback defensivo para objetos parciais (ex.: fixtures sem todos os campos obrigatórios)
  const raw = (contractOrRaw ?? {}) as Record<string, any>;
  const bc = raw.behavioral_contract ?? raw.behavioralContract;
  const sm = bc?.state_mutation ?? bc?.stateMutation ?? raw.state_mutation ?? raw.stateMutation;
  const allowedFields: string[] = Array.isArray(sm?.allowed_fields)
    ? sm.allowed_fields.map(String)
    : Array.isArray(sm?.allowedFields)
      ? sm.allowedFields.map(String)
      : [];
  const readOnlyFields: string[] = Array.isArray(sm?.read_only_fields)
    ? sm.read_only_fields.map(String)
    : Array.isArray(sm?.readOnlyFields)
      ? sm.readOnlyFields.map(String)
      : [];
  const targetClass = typeof raw.target_class === 'string'
    ? raw.target_class
    : typeof raw.targetClass === 'string'
      ? raw.targetClass
      : undefined;
  const targetMethod = typeof raw.target_method === 'string'
    ? raw.target_method
    : typeof raw.targetMethod === 'string'
      ? raw.targetMethod
      : undefined;
  const visibility = typeof bc?.visibility === 'string' ? bc.visibility : undefined;
  const hasBehavioralSection = raw.version === '2.0'
    || Boolean(bc)
    || Boolean(sm)
    || Boolean(targetClass)
    || Boolean(targetMethod);

  return {
    version: raw.version === '2.0' ? '2.0' : '1.0',
    intent: String(raw.intent ?? ''),
    module: String(raw.module ?? ''),
    targetClass,
    targetMethod,
    visibility: visibility ?? 'public',
    allowedFields,
    readOnlyFields,
    hasBehavioralSection,
    constraints: Array.isArray(raw.constraints) ? raw.constraints : [],
    acceptance: Array.isArray(raw.acceptance) ? raw.acceptance : [],
    language: typeof raw.language === 'string' ? raw.language : undefined,
    framework: typeof raw.framework === 'string' ? raw.framework : undefined,
  };
}

// ── Intent Prompt Builder ────────────────────────────────────────

export function buildPrompt(
  contractOrRaw: IntentContract | Record<string, unknown>,
  depCtx: Record<string, any> = {},
): { system: string; user: string } {
  const c = normalizeForPrompt(contractOrRaw);

  const system = [
    `Você é um gerador de código preciso para o módulo ${c.module}.`,
    c.targetClass && c.targetMethod
      ? `Escopo circunscrito: implemente o método ${c.targetClass}.${c.targetMethod} respeitando rigorosamente o contrato comportamental e a cerca de mutação.`
      : `Gere código que satisfaça EXATAMENTE a intenção declarada.`,
    `Respeite TODAS as constraints e invariantes sem exceção alguma.`,
    `Para cada critério de aceite, gere um teste unitário correspondente referenciando explicitamente o ID do critério.`,
    `Retorne APENAS um objeto JSON válido com os campos:`,
    `  "code"  — implementação completa e funcional`,
    `  "tests" — testes unitários (um por acceptance criterion)`,
    `  "docs"  — documentação em markdown`,
    `Nada fora do JSON. Sem blocos de código markdown ao redor.`,
  ].join('\n');

  const lang      = (c.language ?? 'typescript') as Language;
  const langHints = buildLangPrompt(lang, c.framework);
  const depKeys   = Object.keys(depCtx).filter(k => k !== '__formatted__');
  const depSection = depCtx.__formatted__
    ? depCtx.__formatted__
    : depKeys.length > 0
      ? `\n\nCONTEXTO DAS DEPENDÊNCIAS:\n${JSON.stringify(Object.fromEntries(depKeys.map(k => [k, depCtx[k]])), null, 2)}`
      : '';

  const userLines: string[] = [
    `INTENÇÃO: ${c.intent}`,
    `MÓDULO: ${c.module}`,
  ];

  if (c.targetClass)  userLines.push(`CLASSE ALVO (target_class): ${c.targetClass}`);
  if (c.targetMethod) userLines.push(`MÉTODO ALVO (target_method): ${c.targetMethod}`);

  userLines.push(`LINGUAGEM: ${lang}${c.framework ? ` + ${c.framework}` : ''}`);

  if (c.hasBehavioralSection) {
    userLines.push(
      ``,
      `CONTRATO COMPORTAMENTAL:`,
      `  visibilidade (visibility): ${c.visibility ?? 'public'}`,
      `  campos mutáveis permitidos (allowed_fields): ${c.allowedFields.length > 0 ? c.allowedFields.join(', ') : '(nenhum — método somente leitura / puro)'}`,
      `  campos somente leitura (read_only_fields): ${c.readOnlyFields.length > 0 ? c.readOnlyFields.join(', ') : '(nenhum declarado)'}`,
    );
  }

  userLines.push(
    `CONVENÇÕES:\n${langHints}`,
    ``,
    `CONSTRAINTS (todas obrigatórias):`,
    ...c.constraints.map((item, i) => `  ${i + 1}. ${formatConstraint(item)}`),
    ``,
    `CRITÉRIOS DE ACEITE (cada um exige um teste):`,
    ...c.acceptance.map((item, i) => `  ${i + 1}. ${formatAcceptance(item)}`),
  );

  if (depSection) userLines.push(depSection);

  return { system, user: userLines.join('\n') };
}

export interface StoreContractSnapshot {
  version:        string;
  intent:         string;
  module:         string;
  depends_on:     string[];
  constraints:    string[];
  acceptance:     string[];
  language?:      string;
  framework?:     string;
  target_class?:  string;
  target_method?: string;
  behavioral_contract?: {
    visibility: string;
    state_mutation: {
      allowed_fields:   string[];
      read_only_fields: string[];
    };
  };
}

/**
 * Produz o snapshot canônico persistido no Store (`yaml_snapshot`) compatível com
 * `context.ts`, `store.ts` e `suggest.ts`: preserva `depends_on` em snake_case e serializa
 * `constraints` e `acceptance` como `string[]` (zero `[object Object]`), mantendo metadados v2.
 */
export function buildStoreSnapshot(contract: IntentContract): StoreContractSnapshot {
  const snap: StoreContractSnapshot = {
    version:     contract.version,
    intent:      contract.intent,
    module:      contract.module,
    depends_on:  [...contract.dependsOn],
    constraints: contract.constraints.map(c => formatConstraint(c)),
    acceptance:  contract.acceptance.map(a => formatAcceptance(a)),
  };

  if (contract.language)     snap.language      = contract.language;
  if (contract.framework)    snap.framework     = contract.framework;
  if (contract.targetClass)  snap.target_class  = contract.targetClass;
  if (contract.targetMethod) snap.target_method = contract.targetMethod;

  const sm = contract.behavioralContract.stateMutation;
  if (
    contract.version === '2.0'
    || contract.targetClass
    || sm.allowedFields.length > 0
    || sm.readOnlyFields.length > 0
    || contract.behavioralContract.visibility !== 'public'
  ) {
    snap.behavioral_contract = {
      visibility: contract.behavioralContract.visibility,
      state_mutation: {
        allowed_fields:   [...sm.allowedFields],
        read_only_fields: [...sm.readOnlyFields],
      },
    };
  }

  return snap;
}

// ── Output Parser (fallback defensivo se provedor devolver texto) ─

function parseOutput(raw: string): { code: string; tests: string; docs: string } {
  try {
    const clean = raw.replace(/^```json\s*/m, '').replace(/\s*```\s*$/m, '').trim();
    const obj = JSON.parse(clean) as Record<string, unknown>;
    return {
      code:  typeof obj?.code  === 'string' ? obj.code  : '',
      tests: typeof obj?.tests === 'string' ? obj.tests : '',
      docs:  typeof obj?.docs  === 'string' ? obj.docs  : '',
    };
  } catch {
    const extractBlock = (lang: string) => {
      const m = raw.match(new RegExp('```' + lang + '\\n([\\s\\S]*?)```'));
      return m?.[1]?.trim() ?? '';
    };
    return {
      code:  extractBlock('typescript') || extractBlock('python') || extractBlock('js') || raw,
      tests: extractBlock('test') || extractBlock('spec') || '',
      docs:  extractBlock('markdown') || extractBlock('md') || '',
    };
  }
}

// ── Geração via LlmProvider centralizado ─────────────────────────

export async function generateWithProvider(
  contractOrRaw: IntentContract | Record<string, unknown>,
  depCtx: Record<string, any>,
  provider: LlmProvider,
  modelLabel?: string,
): Promise<GenerationResult> {
  const c = normalizeForPrompt(contractOrRaw);
  const { system, user } = buildPrompt(contractOrRaw, depCtx);
  const schemaName = `idd-generate-${(c.module || 'module').replace(/[^a-zA-Z0-9_-]/g, '-')}`;

  const raw = await provider.completeJson({
    system,
    user,
    schemaName,
    schema: GENERATION_SCHEMA,
    effort: 'high',
    maxTokens: 8192,
  });

  let parsed: { code: string; tests: string; docs: string };
  if (typeof raw === 'string') {
    parsed = parseOutput(raw);
  } else if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    parsed = {
      code:  typeof obj.code  === 'string' ? obj.code  : '',
      tests: typeof obj.tests === 'string' ? obj.tests : '',
      docs:  typeof obj.docs  === 'string' ? obj.docs  : '',
    };
  } else {
    throw new Error('Resposta inválida do provedor LLM: esperado objeto JSON com { code, tests, docs }.');
  }

  if (typeof parsed.code !== 'string' || !parsed.code.trim()) {
    throw new Error('Resposta do provedor LLM não contém o campo obrigatório "code".');
  }

  const model = modelLabel ?? resolverModelo();
  return { ...parsed, model };
}

// ── Comando principal ────────────────────────────────────────────

export async function cmdGenerate(args: string[]): Promise<void> {
  header('generate');

  const root    = findProjectRoot() ?? process.cwd();
  loadDotEnv(root);

  const model   = resolverModelo();
  const dryRun  = args.includes('--dry-run') || args.includes('--dry');
  const noLimit = args.includes('--no-rate-limit');
  const target  = args.find(a => !a.startsWith('--'));

  if (
    !dryRun
    && process.env.IDD_LLM?.toLowerCase() === 'anthropic'
    && !process.env.ANTHROPIC_API_KEY
    && !process.env.ANTHROPIC_AUTH_TOKEN
  ) {
    error('ANTHROPIC_API_KEY (ou ANTHROPIC_AUTH_TOKEN) não definida com IDD_LLM=anthropic.');
    info('export ANTHROPIC_API_KEY=sk-ant-... ou use IDD_LLM=manual');
    process.exit(1);
  }

  // Encontrar .intent.yaml(s)
  const yamlFiles = collectYamlFiles(root, target);

  if (yamlFiles.length === 0) {
    warn('Nenhum arquivo .intent.yaml encontrado.');
    info(target
      ? `Verifique se o módulo "${target}" existe.`
      : 'Crie um arquivo .intent.yaml ou execute "idd new <modulo/sub>".');
    process.exit(1);
  }

  info(`Encontrado(s): ${yamlFiles.length} arquivo(s) .intent.yaml`);
  info(`Modelo: ${model}${dryRun ? ' (dry-run)' : ''}\n`);

  const store = new Store(root);
  store.open();

  let generated = 0;
  let failed    = 0;

  for (const yamlPath of yamlFiles) {
    const intentRaw = fs.readFileSync(yamlPath, 'utf8');
    const rawDoc    = yaml.load(intentRaw) as Record<string, unknown>;

    // Validate .intent.yaml against canonical schema before any LLM call
    const validation = validateIntent(rawDoc);
    if (!validation.valid || !validation.contract) {
      console.log('');
      error(`Schema inválido — ${String((rawDoc as any)?.module ?? yamlPath)}`);
      for (const e of validation.errors) {
        console.log(`  ${BOLD}${e.field}:${RESET} ${e.message}`);
        console.log(`  ${GRAY}Exemplo: ${e.example}${RESET}`);
      }
      console.log('');
      failed++;
      continue;
    }

    const contract = validation.contract;

    console.log(`\n  ${BOLD}${PURPLE}${contract.module}${RESET}`);
    row('intenção', contract.intent);
    if (contract.targetClass && contract.targetMethod) {
      row('alvo', `${contract.targetClass}.${contract.targetMethod}`);
    }
    row('constraints', `${contract.constraints.length}`);
    row('critérios',   `${contract.acceptance.length}`);

    // Context Manager: resolução transitiva + cache + detecção de conflitos
    const ctxResult    = await resolveContext(store, contract.dependsOn);
    const formattedDep = formatContextForPrompt(ctxResult);
    const depCtx: Record<string, any> = {
      ...ctxResult.deps,
      ...(formattedDep ? { __formatted__: formattedDep } : {}),
    };

    if (ctxResult.conflicts.length > 0) {
      for (const c of ctxResult.conflicts) {
        warn(`Conflito de contrato: ${c.module_a} ↔ ${c.module_b} — ${c.reason}`);
      }
    }
    if (ctxResult.cached.length > 0) {
      info(`Cache: ${ctxResult.cached.join(', ')}`);
    }
    const depNames = Object.keys(ctxResult.deps);
    if (depNames.length > 0) {
      row('contexto', depNames.join(', '));
    }

    if (dryRun) {
      const { system, user } = buildPrompt(contract, depCtx);
      info('[dry-run] Chamada ao provedor LLM ignorada. Prompt canônico:');
      console.log(`\n--- SYSTEM ---\n${system}\n--- USER ---\n${user}\n`);
      continue;
    }

    const dir      = path.dirname(yamlPath);
    const baseName = path.basename(yamlPath, '.intent.yaml');
    let provider: LlmProvider;
    try {
      provider = escolherProvedor({ dir, baseName });
    } catch (err: any) {
      error(`Falha ao configurar provedor LLM: ${err.message}`);
      failed++;
      continue;
    }

    // Rate limit check para chamadas remotas
    if (provider.name === 'anthropic') {
      const rl = checkRateLimit();
      if (!rl.allowed && !noLimit) {
        error(`Rate limit atingido (${rl.callsUsed}/${rl.callsLimit} chamadas/min). Aguarde ${rl.resetInSecs}s.`);
        info('Use --no-rate-limit para ignorar (cuidado com custos).');
        failed++;
        continue;
      }
    }

    const spin = spinner(`Chamando provedor LLM (${provider.name})...`);
    let result: GenerationResult;

    try {
      result = await generateWithProvider(contract, depCtx, provider, model);
      if (provider.name === 'anthropic') recordCall();
      spin.stop(true);
    } catch (err: any) {
      if (err instanceof AguardandoRespostaManual) {
        spin.stop(true);
        info(err.message);
        continue;
      }
      spin.stop(false);
      error(`Falha na geração: ${err.message}`);
      failed++;
      continue;
    }

    // Gravar artefatos
    const sub          = contract.name;
    const resolvedLang = (contract.language
      ?? autoDetectLanguage(dir)
      ?? 'typescript') as Language;
    const langCfg = getLangConfig(resolvedLang);
    const ext     = langCfg.ext;
    const testSfx = resolvedLang === 'go' ? `_test.${ext}` :
                    resolvedLang === 'python' ? `_test.py` :
                    `.${langCfg.testExt}`;

    writeArtifact(path.join(dir, `${sub}.${ext}`),    result.code);
    writeArtifact(path.join(dir, `${sub}${testSfx}`), result.tests);
    writeArtifact(path.join(dir, `${sub}.md`),        result.docs);

    // Atualizar Intent Store (sempre passando strings formatadas, nunca objetos)
    const stored = store.upsertIntent(contract.boundedContext, contract.name, contract.intent);
    store.setConstraints(stored.id, contract.constraints.map(c => formatConstraint(c)));
    const hash    = crypto.createHash('sha256').update(intentRaw).digest('hex');
    const gitId   = getCurrentGitIdentity(root);
    const gitInfo = gitId
      ? { author: gitId.name, email: gitId.email, commit: getCurrentCommit(root) ?? undefined }
      : undefined;
    const ver = store.addVersion(stored.id, JSON.stringify(buildStoreSnapshot(contract)), hash, result.model, gitInfo);

    success(`${sub}.${ext} gerado`);
    success(`${sub}${testSfx} gerado (${contract.acceptance.length} testes)`);
    success(`${sub}.md gerado`);
    row('versão', ver.version);
    generated++;
  }

  store.close();
  footer(`${generated} gerado(s)${failed > 0 ? ` · ${failed} com erro` : ''}`);

  if (failed > 0) process.exit(1);
}

// ── Helpers ──────────────────────────────────────────────────────

function collectYamlFiles(root: string, target?: string): string[] {
  if (target) {
    const directCandidates = [path.resolve(process.cwd(), target), path.resolve(root, target)];
    for (const c of directCandidates) {
      if (fs.existsSync(c)) {
        const stat = fs.statSync(c);
        if (stat.isFile() && c.endsWith('.intent.yaml')) return [c];
        if (stat.isDirectory()) return findRecursive(c, '.intent.yaml');
      }
    }
    const [mod, sub] = target.split('/');
    if (mod && sub) {
      const candidates = [
        path.join(root, 'src', mod, `${sub}.intent.yaml`),
        path.join(root, mod, `${sub}.intent.yaml`),
        path.join(process.cwd(), `${sub}.intent.yaml`),
      ];
      return candidates.filter(p => fs.existsSync(p));
    }
    return [];
  }

  return findRecursive(process.cwd(), '.intent.yaml');
}

function findRecursive(dir: string, ext: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory())               results.push(...findRecursive(full, ext));
    else if (entry.name.endsWith(ext))     results.push(full);
  }
  return results;
}

function writeArtifact(filePath: string, content: string): void {
  if (!content?.trim()) return;
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, 'utf8');
}
