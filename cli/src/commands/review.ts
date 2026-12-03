// src/commands/review.ts — Issue #14 / E03.5: IDD Review (Fail-Closed + Resolução Direta de Contratos)
//
// Analisa um diff de PR e verifica se as mudanças respeitam as intenções declaradas.
// Pode ser usado localmente (idd review) ou via GitHub Actions (modo --ci), inclusive sem .idd/store.db.
import * as fs    from 'node:fs';
import * as path  from 'node:path';
import { execSync } from 'node:child_process';
import yaml from 'js-yaml';
import { parseContract, type IntentContract } from '@idd/core';
import { Store, findProjectRoot } from '../lib/store.ts';
import { runStaticChecks, autoDetectLanguage } from '../lib/lang.ts';
import { loadDotEnv, getApiKey, checkRateLimit, recordCall } from '../lib/security.ts';
import { AnthropicProvider, resolverModelo, type LlmProvider } from '../lib/llm/index.ts';
import { analyzeStatic, resolveTestFiles, checkAcceptanceTests } from './verify.ts';
import { verificarCercaMutacao } from '../lib/mutationFence.ts';
import { verificarSincroniaTsdoc } from '../lib/tsdocSync.ts';
import { formatConstraint } from './generate.ts';
import {
  header, footer, success, error, info, warn, row, table, spinner,
  BOLD, RESET, GRAY, CYAN, GREEN, RED, YELLOW,
} from '../lib/ui.ts';

// ── Tipos ─────────────────────────────────────────────────────────

export interface FileChange {
  path:      string;
  status:    'added' | 'modified' | 'deleted' | 'renamed';
  additions: number;
  deletions: number;
  content?:  string;   // conteúdo atual do arquivo
}

export interface ModuleReview {
  module:        string;
  sub:           string;
  status:        'ok' | 'warn' | 'drift' | 'unknown' | 'no-intent';
  score:         number;
  violations:    string[];
  missingTests:  string[];
  filesChanged:  string[];
  suggestedReviewers: string[];
}

export interface ReviewResult {
  pr:          string;
  base:        string;
  head:        string;
  totalFiles:  number;
  modules:     ModuleReview[];
  summary:     string;
  blockers:    number;
  warnings:    number;
}

export interface ReviewSemanticResult {
  score:      number;
  violations: string[];
  status:     'ok' | 'warn' | 'drift' | 'unknown';
  error?:     string;
}

export const REVIEW_SEMANTIC_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    score:      { type: 'number', minimum: 0, maximum: 100 },
    violations: { type: 'array', items: { type: 'string' } },
  },
  required: ['score', 'violations'],
  additionalProperties: false,
};

interface DiskContract {
  yamlPath: string;
  relPath:  string;
  contract: IntentContract;
}

const IGNORED_DIRS = new Set(['node_modules', '.git', '.idd', 'dist', 'out', '.vscode-test']);
const TS_JS_EXTS = new Set(['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs']);

function extractLeafClassName(targetClass?: string): string | undefined {
  if (!targetClass || !targetClass.trim()) return undefined;
  const parts = targetClass.trim().split('.');
  return parts[parts.length - 1] || undefined;
}

function extractBaseNameNoExt(filePath: string): string {
  const base = path.basename(filePath.replace(/\\/g, '/'));
  return base
    .replace(/\.intent\.yaml$/, '')
    .replace(/\.(test|spec)\.[a-z]+$/, '')
    .replace(/_test\.go$/, '')
    .replace(/\.[a-z]+$/, '');
}

function isTestFilePath(filePath: string): boolean {
  const norm = filePath.replace(/\\/g, '/');
  return norm.includes('.test.') || norm.includes('.spec.') || norm.includes('_test.');
}

function loadDiskContracts(root: string): DiskContract[] {
  if (!root || !fs.existsSync(root)) return [];
  const contracts: DiskContract[] = [];

  const walk = (dir: string) => {
    let entries: fs.Dirent[];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (IGNORED_DIRS.has(entry.name) || entry.name.startsWith('.')) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && entry.name.endsWith('.intent.yaml') && entry.name !== 'project.intent.yaml') {
        try {
          const raw = yaml.load(fs.readFileSync(full, 'utf8'));
          const parsed = parseContract(raw);
          if (parsed.ok) {
            contracts.push({
              yamlPath: full,
              relPath: path.relative(root, full).replace(/\\/g, '/'),
              contract: parsed.contract,
            });
          }
        } catch { /* contratos inválidos são reportados pelo verify/LSP */ }
      }
    }
  };

  walk(root);
  return contracts;
}

function findDiskContractsForChange(
  change: FileChange,
  diskContracts: readonly DiskContract[],
  root: string,
): DiskContract[] {
  if (diskContracts.length === 0) return [];
  const normPath = change.path.replace(/\\/g, '/');

  // 1. O próprio arquivo alterado é um .intent.yaml
  if (normPath.endsWith('.intent.yaml')) {
    const absTarget = path.resolve(root, change.path);
    return diskContracts.filter(dc => path.resolve(dc.yamlPath) === absTarget);
  }

  // 2. Resolução coesa por target_class (ex.: fase0/racha-conta/src/Mesa.ts ou src/Mesa.ts → todos contratos target_class: Mesa)
  const baseName = extractBaseNameNoExt(normPath);
  if (baseName) {
    const byClass = diskContracts.filter(dc => {
      const leaf = extractLeafClassName(dc.contract.targetClass);
      return leaf !== undefined && leaf === baseName;
    });
    if (byClass.length > 0) {
      const fase0Match = normPath.match(/^fase0\/([^/]+)\//);
      if (fase0Match) {
        const caso = fase0Match[1];
        const scoped = byClass.filter(dc =>
          dc.relPath.startsWith(`fase0/${caso}/`) || dc.contract.boundedContext === caso,
        );
        if (scoped.length > 0) return scoped;
      }
      return byClass;
    }
  }

  // 3. Resolução direta por module/sub (v1 ou v2 com arquivo por submódulo)
  const m = fileToModule(normPath);
  if (m) {
    const key = `${m.module}/${m.sub}`;
    const byModule = diskContracts.filter(dc => dc.contract.module === key);
    if (byModule.length > 0) return byModule;
  }

  return [];
}

// ── Git diff parser ───────────────────────────────────────────────

export function parseGitDiff(root: string, base: string, head: string): FileChange[] {
  try {
    const out = execSync(
      `git diff --name-status "${base}" "${head}"`,
      { cwd: root, stdio: ['pipe', 'pipe', 'ignore'] }
    ).toString();

    return out.split('\n').filter(Boolean).map(line => {
      const [status, ...parts] = line.split('\t');
      const filePath = parts[parts.length - 1] ?? '';
      const s: FileChange['status'] =
        status.startsWith('A') ? 'added'    :
        status.startsWith('D') ? 'deleted'  :
        status.startsWith('R') ? 'renamed'  : 'modified';

      let content: string | undefined;
      const abs = path.join(root, filePath);
      if (s !== 'deleted' && fs.existsSync(abs)) {
        try { content = fs.readFileSync(abs, 'utf8'); } catch { /* skip */ }
      }

      return { path: filePath, status: s, additions: 0, deletions: 0, content };
    });
  } catch {
    return [];
  }
}

// Detecta a qual módulo IDD pertence um arquivo alterado
export function fileToModule(filePath: string): { module: string; sub: string } | null {
  // Exemplos:
  //   src/auth/login.ts         → auth/login
  //   src/auth/login.test.ts    → auth/login
  //   src/auth/login.intent.yaml → auth/login
  //   src/users/crud/index.ts   → users/crud

  const normalized = filePath.replace(/\\/g, '/');
  const parts = normalized.split('/');

  // Remove 'src' prefix if present
  const idx = parts.indexOf('src');
  const relevant = idx >= 0 ? parts.slice(idx + 1) : parts;

  if (relevant.length < 2) return null;

  const [mod, subRaw] = relevant;
  // Strip extension from file name
  const sub = subRaw
    .replace(/\.intent\.yaml$/, '')
    .replace(/\.(test|spec)\.[a-z]+$/, '')
    .replace(/_test\.go$/, '')         // Go test convention: login_test.go → login
    .replace(/\.[a-z]+$/, '');

  if (!mod || !sub) return null;
  return { module: mod, sub };
}

// ── Reviewer suggestion via idd blame ─────────────────────────────

export function suggestReviewers(store: Store, mod: string, sub: string): string[] {
  const intent = store.getIntent(mod, sub);
  if (!intent) return [];

  const versions = store.getVersions(intent.id);
  const authors  = new Map<string, number>();
  for (const v of versions) {
    if (v.git_author) authors.set(v.git_author, (authors.get(v.git_author) ?? 0) + 1);
  }
  return [...authors.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name]) => name);
}

// ── Análise semântica via LlmProvider (Fail-Closed) ───────────────

export async function reviewSemantic(
  intent: { statement: string; constraints: string[]; targetClass?: string; targetMethod?: string },
  code: string,
  opts?: { apiKey?: string; model?: string; provider?: LlmProvider },
): Promise<ReviewSemanticResult> {
  let provider = opts?.provider;
  if (!provider) {
    const resolvedKey = opts?.apiKey || process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || '';
    if (!resolvedKey) {
      return {
        score: 0,
        violations: ['Análise semântica indisponível: ANTHROPIC_API_KEY não configurada.'],
        status: 'unknown',
      };
    }
    provider = new AnthropicProvider(opts?.apiKey ? { apiKey: opts.apiKey } : undefined);
  }

  const userLines = [
    `INTENÇÃO: ${intent.statement}`,
    ...(intent.targetClass ? [`CLASSE ALVO: ${intent.targetClass}`] : []),
    ...(intent.targetMethod ? [`MÉTODO ALVO: ${intent.targetMethod}`] : []),
    '',
    'CONSTRAINTS:',
    ...intent.constraints.map((c, i) => `${i + 1}. ${c}`),
    '',
    `CÓDIGO MODIFICADO (até 16000 chars — arquivos maiores são truncados):\n\`\`\`\n${code.slice(0, 16000)}\n\`\`\``,
  ];

  try {
    const raw = await provider.completeJson({
      system: [
        'Você é um revisor de código especializado em Intent Driven Development.',
        'Analise se o código respeita a intenção e todas as constraints declaradas.',
        'Retorne APENAS JSON: {"score":0-100,"violations":["string"]}',
        'score 100 = totalmente alinhado, 0 = completamente desalinhado.',
      ].join('\n'),
      user: userLines.join('\n'),
      schemaName: 'idd-review-semantic',
      schema: REVIEW_SEMANTIC_SCHEMA,
      effort: 'medium',
      maxTokens: 1024,
    });

    if (!raw || typeof raw !== 'object') {
      return {
        score: 0,
        violations: ['Análise semântica indisponível: resposta inválida do provedor LLM.'],
        status: 'unknown',
      };
    }

    const parsed = raw as Record<string, unknown>;
    if (typeof parsed.score !== 'number' || Number.isNaN(parsed.score)) {
      return {
        score: 0,
        violations: ['Análise semântica indisponível: score numérico ausente na resposta do provedor LLM.'],
        status: 'unknown',
      };
    }

    const score = Math.max(0, Math.min(100, parsed.score));
    const violations = Array.isArray(parsed.violations)
      ? parsed.violations.map(v => String(v))
      : [];
    const status: 'ok' | 'warn' | 'drift' =
      score < 50 ? 'drift' : (score < 80 || violations.length > 0) ? 'warn' : 'ok';

    return { score, violations, status };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'erro desconhecido';
    return {
      score: 0,
      violations: [`Análise semântica indisponível: ${msg}`],
      status: 'unknown',
      error: msg,
    };
  }
}

// ── Core: analisa módulos afetados ────────────────────────────────

interface ReviewGroup {
  mod:           string;
  sub:           string;
  files:         FileChange[];
  diskContract?: DiskContract;
}

export async function analyzeModules(
  changes: FileChange[],
  store: Store,
  root: string,
  semantic: boolean,
  apiKey: string,
  model: string,
  opts?: { provider?: LlmProvider },
): Promise<ModuleReview[]> {
  const diskContracts = loadDiskContracts(root);
  const groups = new Map<string, ReviewGroup>();

  const addFileToGroup = (mod: string, sub: string, change: FileChange, diskContract?: DiskContract) => {
    const key = `${mod}/${sub}`;
    let group = groups.get(key);
    if (!group) {
      group = { mod, sub, files: [], diskContract };
      groups.set(key, group);
    } else if (diskContract && !group.diskContract) {
      group.diskContract = diskContract;
    }
    if (!group.files.includes(change)) {
      group.files.push(change);
    }
  };

  for (const change of changes) {
    const matchedDisk = findDiskContractsForChange(change, diskContracts, root);
    if (matchedDisk.length > 0) {
      for (const dc of matchedDisk) {
        const [mod, sub] = dc.contract.module.split('/');
        if (mod && sub) addFileToGroup(mod, sub, change, dc);
      }
      continue;
    }

    const m = fileToModule(change.path);
    if (!m) continue;
    addFileToGroup(m.module, m.sub, change);
  }

  const results: ModuleReview[] = [];

  for (const [, group] of groups) {
    const { mod, sub, files } = group;
    const storedIntent = store.getIntent(mod, sub);
    const diskContract = group.diskContract
      ?? diskContracts.find(dc => dc.contract.module === `${mod}/${sub}`);

    if (!storedIntent && !diskContract) {
      results.push({
        module: mod, sub, status: 'no-intent',
        score: -1, violations: [], missingTests: [],
        filesChanged: files.map(f => f.path),
        suggestedReviewers: [],
      });
      continue;
    }

    const contract = diskContract?.contract;
    const statement = contract?.intent ?? storedIntent!.statement;
    const constraints = contract
      ? contract.constraints.map(c => formatConstraint(c))
      : store.getConstraints(storedIntent!.id).map((c: any) => c.text);

    const allViolations: string[] = [];
    let minScore = 100;
    let hasCritical = false;

    const codeFiles = files.filter(f => !isTestFilePath(f.path) && !f.path.endsWith('.intent.yaml'));
    const testFilesInDiff = files.filter(f => isTestFilePath(f.path));

    // Análise estática + cerca de mutação + bijeção TSDoc
    for (const f of files) {
      if (f.status === 'deleted' || f.path.endsWith('.intent.yaml')) continue;
      const absPath = path.resolve(root, f.path);
      const content = f.content ?? (fs.existsSync(absPath) ? fs.readFileSync(absPath, 'utf8') : undefined);
      if (!content) continue;

      if (contract) {
        if (isTestFilePath(f.path)) continue;
        const ext = path.extname(f.path).toLowerCase();
        const isTsJs = TS_JS_EXTS.has(ext)
          || contract.language === 'typescript'
          || contract.language === 'javascript';

        const staticRes = analyzeStatic(content, contract, absPath);
        for (const v of staticRes.violations) {
          allViolations.push(`${f.path}: ${v}`);
        }
        if (staticRes.critical) {
          hasCritical = true;
          minScore = Math.min(minScore, 30);
        } else if (staticRes.violations.length > 0) {
          minScore = Math.min(minScore, 70);
        }

        if (isTsJs) {
          const leafClass = extractLeafClassName(contract.targetClass);
          const { allowedFields, readOnlyFields } = contract.behavioralContract.stateMutation;
          const fenceViol = verificarCercaMutacao(content, absPath, {
            targetClass: leafClass,
            targetMethod: contract.targetMethod,
            allowedFields,
            readOnlyFields,
          });
          for (const v of fenceViol) {
            allViolations.push(v.mensagem);
            hasCritical = true;
            minScore = Math.min(minScore, 30);
          }

          if (contract.targetClass && contract.targetMethod) {
            const tsdocViol = verificarSincroniaTsdoc(content, absPath, contract);
            for (const v of tsdocViol) {
              allViolations.push(v.mensagem);
              hasCritical = true;
              minScore = Math.min(minScore, 30);
            }
          }
        }
      } else {
        const lang = autoDetectLanguage(path.dirname(absPath)) ?? 'typescript';
        const checks = runStaticChecks(content, lang as any);
        allViolations.push(...checks.map(c => `${f.path}: ${c.message}`));
        if (checks.some(c => c.severity === 'critical')) {
          hasCritical = true;
          minScore = Math.min(minScore, 30);
        } else if (checks.length > 0) {
          minScore = Math.min(minScore, 70);
        }
      }
    }

    // Checagem de testes ausentes
    const missingTests: string[] = [];
    if (codeFiles.length > 0 && testFilesInDiff.length === 0) {
      if (diskContract && contract) {
        const testSfx = contract.language === 'python' ? '_test.py' : '.test.ts';
        const existingTests = resolveTestFiles(diskContract.yamlPath, sub, testSfx, root, contract.targetClass);
        missingTests.push(...checkAcceptanceTests(existingTests, contract.acceptance, contract.version));
      } else if (storedIntent) {
        const versions = store.getVersions(storedIntent.id);
        const snap = versions[0]?.yaml_snapshot;
        if (snap) {
          try {
            const parsedSnap = JSON.parse(snap) as { acceptance?: string[] };
            (parsedSnap.acceptance ?? []).forEach(a => {
              missingTests.push(a);
            });
          } catch { /* skip */ }
        }
      }
    }

    // Análise semântica (estritamente fail-closed)
    let semanticUnknown = false;
    if (semantic && codeFiles.length > 0) {
      const combined = codeFiles
        .map(f => {
          if (f.content !== undefined) return f.content;
          const abs = path.resolve(root, f.path);
          return fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : '';
        })
        .filter(Boolean)
        .join('\n\n');

      if (!opts?.provider) {
        const rl = checkRateLimit();
        if (!rl.allowed) {
          semanticUnknown = true;
          minScore = 0;
          allViolations.push(`[LLM] Análise semântica indisponível: rate limit atingido (${rl.callsUsed}/${rl.callsLimit}).`);
        } else {
          const semRes = await reviewSemantic(
            {
              statement,
              constraints,
              targetClass: contract?.targetClass,
              targetMethod: contract?.targetMethod,
            },
            combined,
            { apiKey, model },
          );
          if (apiKey || process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN) {
            recordCall();
          }
          if (semRes.status === 'unknown') {
            semanticUnknown = true;
            minScore = 0;
            allViolations.push(...semRes.violations.map(v => `[LLM] ${v}`));
          } else {
            allViolations.push(...semRes.violations.map(v => `[LLM] ${v}`));
            minScore = Math.min(minScore, semRes.score);
            if (semRes.status === 'drift' || semRes.score < 50) hasCritical = true;
          }
        }
      } else {
        const semRes = await reviewSemantic(
          {
            statement,
            constraints,
            targetClass: contract?.targetClass,
            targetMethod: contract?.targetMethod,
          },
          combined,
          { provider: opts.provider, model },
        );
        if (semRes.status === 'unknown') {
          semanticUnknown = true;
          minScore = 0;
          allViolations.push(...semRes.violations.map(v => `[LLM] ${v}`));
        } else {
          allViolations.push(...semRes.violations.map(v => `[LLM] ${v}`));
          minScore = Math.min(minScore, semRes.score);
          if (semRes.status === 'drift' || semRes.score < 50) hasCritical = true;
        }
      }
    }

    const status: ModuleReview['status'] =
      semanticUnknown
        ? 'unknown'
        : hasCritical || allViolations.some(v => v.includes('critical') || v.includes('DRIFT') || v.startsWith('[INV-'))
          ? 'drift'
          : allViolations.length > 0 || missingTests.length > 0
            ? 'warn'
            : 'ok';

    results.push({
      module: mod, sub, status,
      score: minScore,
      violations: allViolations,
      missingTests,
      filesChanged: files.map(f => f.path),
      suggestedReviewers: suggestReviewers(store, mod, sub),
    });
  }

  return results;
}

// ── Formata comentário markdown para PR ───────────────────────────

export function formatPrComment(result: ReviewResult): string {
  const badge = (s: string) =>
    s === 'ok'        ? '🟢' :
    s === 'warn'      ? '🟡' :
    s === 'drift'     ? '🔴' :
    s === 'unknown'   ? '❓' :
    s === 'no-intent' ? '⚪' : '⚪';

  const lines = [
    '## ⬡ IDD Review',
    '',
    `**PR:** ${result.pr}  ·  **Base:** \`${result.base}\` → **Head:** \`${result.head}\``,
    '',
    `| Status | Módulo | Score | Violações | Testes faltando |`,
    `|---|---|---|---|---|`,
  ];

  for (const m of result.modules) {
    const scoreStr = m.score >= 0 ? `${m.score}%` : '—';
    lines.push(`| ${badge(m.status)} | \`${m.module}/${m.sub}\` | ${scoreStr} | ${m.violations.length} | ${m.missingTests.length} |`);
  }

  lines.push('');

  // Detalhes por módulo com problemas
  const withIssues = result.modules.filter(m => m.status !== 'ok');
  if (withIssues.length > 0) {
    lines.push('### Detalhes');
    for (const m of withIssues) {
      lines.push(`\n**${badge(m.status)} ${m.module}/${m.sub}**`);
      if (m.status === 'no-intent') {
        lines.push('> ⚠ Arquivo modificado sem intenção IDD declarada. Execute `idd new ' + m.module + '/' + m.sub + '` para criar.');
      }
      if (m.status === 'unknown') {
        lines.push('> ❓ Análise semântica inconclusiva (fail-closed) — o provedor LLM falhou ou não está configurado.');
      }
      m.violations.slice(0, 5).forEach(v => lines.push(`- ❌ ${v}`));
      m.missingTests.slice(0, 3).forEach(t => lines.push(`- ⚠ Teste faltando: "${t}"`));
      if (m.suggestedReviewers.length > 0) {
        lines.push(`- 👤 Revisores sugeridos: ${m.suggestedReviewers.map(r => `@${r}`).join(', ')}`);
      }
    }
  }

  const unknowns = result.modules.filter(m => m.status === 'unknown').length;
  lines.push('');
  lines.push(`---`);
  lines.push(
    `**${result.blockers > 0 ? '❌ Bloqueado' : unknowns > 0 ? '❓ Inconclusivo (fail-closed)' : result.warnings > 0 ? '⚠ Avisos' : '✅ Aprovado'}** — ${result.blockers} bloqueio(s), ${result.warnings} aviso(s)${unknowns > 0 ? `, ${unknowns} inconclusivo(s)` : ''}`
  );
  lines.push('');
  lines.push('<sub>Gerado por [IDD Review](https://github.com/EliezerRosa/idd-ide) — `idd review`</sub>');

  return lines.join('\n');
}

// ── Comando principal ────────────────────────────────────────────

export async function cmdReview(args: string[]): Promise<void> {
  const base             = args.find(a => a.startsWith('--base='))?.split('=')[1]   ?? 'HEAD~1';
  const head             = args.find(a => a.startsWith('--head='))?.split('=')[1]   ?? 'HEAD';
  const prId             = args.find(a => a.startsWith('--pr='))?.split('=')[1]     ?? 'local';
  const outFile          = args.find(a => a.startsWith('--out='))?.split('=')[1];
  const failOn           = args.find(a => a.startsWith('--fail-on='))?.split('=')[1] ?? 'drift';
  const semantic         = args.includes('--semantic');
  const semanticRequired = args.includes('--semantic-required');
  const ciMode           = args.includes('--ci');

  if (!ciMode) header('review');

  const root   = findProjectRoot() ?? process.cwd();
  loadDotEnv(root);
  const store  = new Store(root);
  const apiKey = getApiKey(root);
  const model  = resolverModelo();
  store.open();

  // Parse changes
  const spin = spinner('Analisando diff...');
  const changes = parseGitDiff(root, base, head);
  spin.stop(true);

  if (changes.length === 0) {
    info('Nenhum arquivo alterado encontrado.');
    store.close(); footer(''); return;
  }

  // Analyze modules
  const modules = await analyzeModules(changes, store, root, semantic, apiKey, model);

  const blockers = modules.filter(m => m.status === 'drift').length;
  const unknowns = modules.filter(m => m.status === 'unknown').length;
  const warnings = modules.filter(m => m.status === 'warn' || m.status === 'no-intent').length;

  const result: ReviewResult = {
    pr: prId, base, head,
    totalFiles: changes.length,
    modules, blockers, warnings,
    summary: blockers > 0
      ? `❌ ${blockers} módulo(s) com drift crítico`
      : unknowns > 0
      ? `❓ ${unknowns} módulo(s) com análise semântica inconclusiva`
      : warnings > 0
      ? `⚠ ${warnings} módulo(s) com avisos`
      : `✅ Todos os módulos alinhados`,
  };

  // Output
  if (ciMode || outFile) {
    const comment = formatPrComment(result);
    if (outFile) {
      fs.mkdirSync(path.dirname(outFile), { recursive: true });
      fs.writeFileSync(outFile, comment, 'utf8');
      if (!ciMode) success(`Comentário salvo em: ${outFile}`);
    } else {
      console.log(comment);
    }
  } else {
    // Terminal output
    console.log('');
    row('arquivos alterados', `${changes.length}`);
    row('módulos afetados',   `${modules.length}`);
    console.log('');

    table(
      ['status', 'módulo', 'score', 'violações', 'testes faltando'],
      modules.map(m => [
        m.status === 'ok'        ? `${GREEN}ok${RESET}`            :
        m.status === 'drift'     ? `${RED}drift${RESET}`           :
        m.status === 'unknown'   ? `${YELLOW}inconclusivo${RESET}` :
        m.status === 'warn'      ? `${YELLOW}warn${RESET}`         : `${GRAY}sem intent${RESET}`,
        `${m.module}/${m.sub}`,
        m.score >= 0 ? `${m.score}%` : '—',
        `${m.violations.length}`,
        `${m.missingTests.length}`,
      ])
    );

    if (blockers > 0 || warnings > 0 || unknowns > 0) {
      console.log('');
      for (const m of modules.filter(m => m.status !== 'ok')) {
        console.log(`  ${BOLD}${m.module}/${m.sub}${RESET}`);
        m.violations.slice(0, 3).forEach(v => console.log(`    ${RED}✗${RESET}  ${v}`));
        m.missingTests.slice(0, 2).forEach(t => console.log(`    ${YELLOW}⚠${RESET}  Teste: "${t}"`));
      }
    }

    console.log('');
    row('resultado', result.summary);

    footer([
      '"idd review --semantic"          → inclui análise LLM',
      '"idd review --out=review.md"     → salva comentário Markdown',
      '"idd review --fail-on=warn"      → bloqueia em avisos também',
    ].join('\n  '));
  }

  store.close();

  // Exit code for CI (fail-closed em análise semântica inconclusiva)
  const hasUnknown = unknowns > 0;
  if (hasUnknown && semantic && (semanticRequired || failOn === 'drift' || failOn === 'warn')) process.exit(1);
  if (failOn === 'drift' && blockers > 0) process.exit(1);
  if (failOn === 'warn'  && (blockers > 0 || warnings > 0)) process.exit(1);
}
