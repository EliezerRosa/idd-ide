// src/__tests__/authority-failclosed.test.ts — Entrega E03.5:
// Unificação da Fonte de Autoridade (CLI × ESLint × LSP) e Blindagem Fail-Closed IA/GitHub (R1, R3).
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as os from 'node:os';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { spawn, spawnSync, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import yaml from 'js-yaml';
import { parseContract, type IntentContract } from '@idd/core';
import MockDatabase, { resetMockDb } from './__mocks__/better-sqlite3.ts';
import { Store, __setDatabaseConstructor } from '../lib/store.ts';
import { parseTsDocBlock, verificarSincroniaTsdoc } from '../lib/tsdocSync.ts';
import {
  analyzeModules,
  reviewSemantic,
  formatPrComment,
  REVIEW_SEMANTIC_SCHEMA,
  type FileChange,
  type ReviewResult,
} from '../commands/review.ts';
import { llmDiff } from '../commands/diff.ts';
import { expandIntentWithProvider } from '../commands/capture.ts';
import { inferIntentFromCode } from '../commands/migrate.ts';
import { semanticSuggest } from '../commands/suggest.ts';
import type { LlmProvider } from '../lib/llm/index.ts';

__setDatabaseConstructor(MockDatabase);

const REPO_ROOT = path.resolve(import.meta.dirname, '../../..');
const CLI_DIST  = path.join(REPO_ROOT, 'cli', 'dist', 'index.js');
const LSP_DIST  = path.join(REPO_ROOT, 'extensions', 'idd-core', 'dist', 'lsp', 'server.js');

function makeContract(raw: Record<string, unknown>): IntentContract {
  const parsed = parseContract(raw);
  if (!parsed.ok) throw new Error(`Contrato de teste inválido: ${JSON.stringify(parsed.issues)}`);
  return parsed.contract;
}

// ════════════════════════════════════════════════════════════════
// 1. Bijeção Determinística .intent.yaml ↔ TSDoc (R1 / INV-AUTH-01)
// ════════════════════════════════════════════════════════════════

describe('E03.5 [R1] — Bijeção determinística .intent.yaml ↔ TSDoc', () => {
  const contratoFechar = makeContract({
    version: '2.0',
    module: 'racha-conta/mesa-fechar',
    intent: 'Fechar a mesa impedindo novas inclusões e registrando fechada_em.',
    target_class: 'Mesa',
    target_method: 'fechar',
    behavioral_contract: {
      visibility: 'public',
      state_mutation: {
        allowed_fields: ['Mesa.fechada_em'],
        read_only_fields: ['Mesa.chave_pix', 'Participante.nome'],
      },
    },
    constraints: [{ id: 'INV-004', type: 'invariant', severity: 'critical', description: 'Mesa fechada não aceita itens.' }],
    acceptance: [{ id: 'A-01', given: 'mesa aberta', when: 'fechar', then: 'fechada_em preenchido' }],
    language: 'typescript',
  });

  const contratoCalcularCotas = makeContract({
    version: '2.0',
    module: 'racha-conta/mesa-calcular-cotas',
    intent: 'Calcular as cotas inteiras de cada participante sem mutar estado da Mesa.',
    target_class: 'Mesa',
    target_method: 'calcularCotas',
    behavioral_contract: {
      visibility: 'public',
      state_mutation: {
        allowed_fields: [],
        read_only_fields: ['Mesa.taxa_servico_percentual'],
      },
    },
    constraints: [{ id: 'INV-001', type: 'invariant', severity: 'critical', description: 'Soma das cotas iguala o total.' }],
    acceptance: [{ id: 'A-01', given: 'itens registrados', when: 'calcularCotas', then: 'retorna cotas exatas' }],
    language: 'typescript',
  });

  it('parseTsDocBlock interpreta @intent, @mutates (inclusive nenhum/none/-/—), @readonly e @invariant', () => {
    const p1 = parseTsDocBlock(`/**
     * Fecha a mesa.
     * @intent Mesa.fechar
     * @mutates fechada_em
     * @readonly chave_pix
     * @invariant INV-004 Mesa fechada não aceita itens.
     */`);
    expect(p1.hasIddTags).toBe(true);
    expect(p1.intent).toBe('Mesa.fechar');
    expect(p1.mutates).toEqual(['fechada_em']);
    expect(p1.readOnly).toEqual(['chave_pix']);
    expect(p1.mutatesNothing).toBe(false);
    expect(p1.invariants).toEqual(['INV-004 Mesa fechada não aceita itens.']);

    for (const token of ['nenhum', 'none', '-', '—']) {
      const p = parseTsDocBlock(`/**\n * @intent Mesa.calcularCotas\n * @mutates ${token}\n * @readonly taxa_servico_percentual\n */`);
      expect(p.mutatesNothing).toBe(true);
      expect(p.mutates).toEqual([]);
      expect(p.readOnly).toEqual(['taxa_servico_percentual']);
    }
  });

  it('TSDoc sincronizado com .intent.yaml passa com 0 violações [INV-AUTH-01]', () => {
    const code = `
export class Mesa {
  fechada_em: Date | null = null;
  chave_pix = 'pix@exemplo.com';
  taxa_servico_percentual = 10;

  /**
   * Fecha a mesa.
   * @intent Mesa.fechar
   * @mutates fechada_em
   * @readonly chave_pix
   */
  fechar(): void {
    this.fechada_em = new Date();
  }

  /**
   * Calcula cotas.
   * @intent Mesa.calcularCotas
   * @mutates nenhum
   * @readonly taxa_servico_percentual
   */
  calcularCotas(): number[] {
    return [this.taxa_servico_percentual];
  }
}
`;
    expect(verificarSincroniaTsdoc(code, 'Mesa.ts', contratoFechar)).toEqual([]);
    expect(verificarSincroniaTsdoc(code, 'Mesa.ts', contratoCalcularCotas)).toEqual([]);
  });

  it('adulterar @mutates no .ts adicionando campo não autorizado no .intent.yaml falha com [INV-AUTH-01]', () => {
    const codeAdulterado = `
export class Mesa {
  fechada_em: Date | null = null;
  chave_pix = 'pix@exemplo.com';
  taxa_servico_percentual = 10;

  /**
   * Agente ampliou @mutates para burlar o ESLint local:
   * @intent Mesa.fechar
   * @mutates fechada_em, taxa_servico_percentual, chave_pix
   * @readonly chave_pix
   */
  fechar(): void {
    this.fechada_em = new Date();
    this.taxa_servico_percentual = 0;
  }
}
`;
    const viol = verificarSincroniaTsdoc(codeAdulterado, 'Mesa.ts', contratoFechar);
    expect(viol.length).toBeGreaterThanOrEqual(2);
    expect(viol.every(v => v.codigo === 'INV-AUTH-01')).toBe(true);
    expect(viol.some(v => v.tipo === 'unauthorized-mutates' && v.campo === 'taxa_servico_percentual')).toBe(true);
    expect(viol.some(v => v.tipo === 'readonly-in-mutates' && v.campo === 'chave_pix')).toBe(true);
  });

  it('declarar @mutates em contrato somente-leitura ou omitir campo de read_only_fields em @readonly falha com [INV-AUTH-01]', () => {
    const code = `
export class Mesa {
  taxa_servico_percentual = 10;
  saldo = 0;

  /**
   * @intent Mesa.calcularCotas
   * @mutates saldo
   */
  calcularCotas(): number[] {
    return [this.taxa_servico_percentual];
  }
}
`;
    const viol = verificarSincroniaTsdoc(code, 'Mesa.ts', contratoCalcularCotas);
    expect(viol.some(v => v.tipo === 'unauthorized-mutates' && v.campo === 'saldo')).toBe(true);
    expect(viol.some(v => v.tipo === 'missing-readonly' && v.campo === 'taxa_servico_percentual')).toBe(true);
  });

  it('declarar @mutates nenhum quando allowed_fields autoriza campo próprio e @intent divergente falham com [INV-AUTH-01]', () => {
    const code = `
export class Mesa {
  fechada_em: Date | null = null;
  chave_pix = 'a';

  /**
   * @intent OutraClasse.outroMetodo
   * @mutates nenhum
   * @readonly chave_pix
   */
  fechar(): void {}
}
`;
    const viol = verificarSincroniaTsdoc(code, 'Mesa.ts', contratoFechar);
    expect(viol.some(v => v.tipo === 'intent-mismatch')).toBe(true);
    expect(viol.some(v => v.tipo === 'missing-mutates')).toBe(true);
  });

  it('requireTsdoc=true falha com [INV-AUTH-01] quando o método não possui cabeçalho TSDoc IDD', () => {
    const code = `export class Mesa { calcularCotas(): number[] { return []; } }`;
    expect(verificarSincroniaTsdoc(code, 'Mesa.ts', contratoCalcularCotas)).toEqual([]);
    const viol = verificarSincroniaTsdoc(code, 'Mesa.ts', contratoCalcularCotas, { requireTsdoc: true });
    expect(viol).toHaveLength(1);
    expect(viol[0].tipo).toBe('missing-tsdoc');
    expect(viol[0].codigo).toBe('INV-AUTH-01');
  });

  it('captura TSDoc adulterado posicionado ENTRE decorator @Intent(...) e a assinatura (com e sem modificador public)', () => {
    const codeSemModificador = [
      'export class Mesa {',
      '  taxa_servico_percentual = 10;',
      '  @Intent(\'Mesa.calcularCotas\')',
      '  /**',
      '   * @intent Mesa.calcularCotas',
      '   * @mutates taxa_servico_percentual',
      '   */',
      '  calcularCotas(): number[] {',
      '    return [this.taxa_servico_percentual];',
      '  }',
      '}',
    ].join('\n');

    const viol1 = verificarSincroniaTsdoc(codeSemModificador, 'Mesa.ts', contratoCalcularCotas);
    expect(viol1.length).toBeGreaterThanOrEqual(2);
    expect(viol1.every(v => v.codigo === 'INV-AUTH-01')).toBe(true);
    expect(viol1.some(v => v.tipo === 'readonly-in-mutates' && v.campo === 'taxa_servico_percentual')).toBe(true);
    expect(viol1.some(v => v.tipo === 'missing-readonly' && v.campo === 'taxa_servico_percentual')).toBe(true);

    const codeComPublic = [
      'export class Mesa {',
      '  taxa_servico_percentual = 10;',
      '  @Intent(\'Mesa.calcularCotas\')',
      '  /**',
      '   * @intent Mesa.calcularCotas',
      '   * @mutates taxa_servico_percentual',
      '   */',
      '  public calcularCotas(): number[] {',
      '    return [this.taxa_servico_percentual];',
      '  }',
      '}',
    ].join('\n');

    const viol2 = verificarSincroniaTsdoc(codeComPublic, 'Mesa.ts', contratoCalcularCotas);
    expect(viol2.length).toBeGreaterThanOrEqual(2);
    expect(viol2.every(v => v.codigo === 'INV-AUTH-01')).toBe(true);
    expect(viol2.some(v => v.tipo === 'readonly-in-mutates' && v.campo === 'taxa_servico_percentual')).toBe(true);
    expect(viol2.some(v => v.tipo === 'missing-readonly' && v.campo === 'taxa_servico_percentual')).toBe(true);
  });

  it('idd verify CLI bloqueia com exit code 1 e [INV-AUTH-01] quando @mutates no .ts diverge do .intent.yaml', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'idd-e035-verify-'));
    try {
      const contratosDir = path.join(tmp, 'fase0', 'demo', 'contratos');
      const srcDir = path.join(tmp, 'fase0', 'demo', 'src');
      const testDir = path.join(tmp, 'fase0', 'demo', 'test');
      fs.mkdirSync(contratosDir, { recursive: true });
      fs.mkdirSync(srcDir, { recursive: true });
      fs.mkdirSync(testDir, { recursive: true });

      const yamlPath = path.join(contratosDir, 'Mesa.calcularCotas.intent.yaml');
      fs.writeFileSync(yamlPath, [
        'version: "2.0"',
        'module: demo/mesa-calcular-cotas',
        'intent: "Calcular cotas sem mutar estado interno da Mesa"',
        'target_class: Mesa',
        'target_method: calcularCotas',
        'behavioral_contract:',
        '  visibility: public',
        '  state_mutation:',
        '    allowed_fields: []',
        '    read_only_fields:',
        '      - Mesa.taxa_servico_percentual',
        'constraints:',
        '  - id: INV-001',
        '    type: invariant',
        '    severity: critical',
        '    description: "Soma das cotas iguala o total da mesa."',
        'acceptance:',
        '  - id: A-01',
        '    given: "mesa com itens"',
        '    when: "calcularCotas"',
        '    then: "retorna cotas exatas"',
        'language: typescript',
      ].join('\n'), 'utf8');

      fs.writeFileSync(path.join(testDir, 'Mesa.test.ts'), `// A-01\nit('A-01', () => {});\n`, 'utf8');

      // 1) Adulterado: @mutates taxa_servico_percentual (fora de allowed_fields: [] e em read_only_fields)
      const mesaFile = path.join(srcDir, 'Mesa.ts');
      fs.writeFileSync(mesaFile, [
        'export class Mesa {',
        '  taxa_servico_percentual = 10;',
        '  /**',
        '   * @intent Mesa.calcularCotas',
        '   * @mutates taxa_servico_percentual',
        '   */',
        '  calcularCotas(): number[] { return [this.taxa_servico_percentual]; }',
        '}',
      ].join('\n'), 'utf8');

      const badRun = spawnSync(process.execPath, [CLI_DIST, 'verify', yamlPath, '--fail-on=critical'], {
        cwd: tmp,
        encoding: 'utf8',
      });
      expect(badRun.status).toBe(1);
      expect(badRun.stdout + badRun.stderr).toContain('[INV-AUTH-01]');

      // 2) Sincronizado: @mutates nenhum + @readonly taxa_servico_percentual
      fs.writeFileSync(mesaFile, [
        'export class Mesa {',
        '  taxa_servico_percentual = 10;',
        '  /**',
        '   * @intent Mesa.calcularCotas',
        '   * @mutates nenhum',
        '   * @readonly taxa_servico_percentual',
        '   */',
        '  calcularCotas(): number[] { return [this.taxa_servico_percentual]; }',
        '}',
      ].join('\n'), 'utf8');

      const okRun = spawnSync(process.execPath, [CLI_DIST, 'verify', yamlPath, '--fail-on=critical'], {
        cwd: tmp,
        encoding: 'utf8',
      });
      expect(okRun.status).toBe(0);
      expect(okRun.stdout + okRun.stderr).not.toContain('[INV-AUTH-01]');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }, 20_000);
});

// ════════════════════════════════════════════════════════════════
// 2. review.ts Fail-Closed + Sem .idd/store.db + Classe Coesa (R3)
// ════════════════════════════════════════════════════════════════

describe('E03.5 [R3] — review.ts fail-closed, leitura direta de disco e classe coesa', () => {
  let tmpDir: string;
  let store: Store;
  let savedApiKey: string | undefined;
  let savedAuthToken: string | undefined;

  beforeEach(() => {
    savedApiKey = process.env.ANTHROPIC_API_KEY;
    savedAuthToken = process.env.ANTHROPIC_AUTH_TOKEN;
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_AUTH_TOKEN;

    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'idd-e035-review-'));
    resetMockDb(path.join(tmpDir, '.idd', 'store.db'));
    store = new Store(tmpDir);
    store.open();
  });

  afterEach(() => {
    try { store.close(); } catch {}
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (savedApiKey !== undefined) process.env.ANTHROPIC_API_KEY = savedApiKey;
    else delete process.env.ANTHROPIC_API_KEY;
    if (savedAuthToken !== undefined) process.env.ANTHROPIC_AUTH_TOKEN = savedAuthToken;
    else delete process.env.ANTHROPIC_AUTH_TOKEN;
  });

  it('analyzeModules com Store vazio lê .intent.yaml do disco e detecta violações reais (jamais no-intent)', async () => {
    const authDir = path.join(tmpDir, 'src', 'auth');
    fs.mkdirSync(authDir, { recursive: true });
    fs.writeFileSync(path.join(authDir, 'login.intent.yaml'), [
      'intent: "Autenticar usuário com e-mail e senha sem expor credenciais"',
      'module: auth/login',
      'constraints:',
      '  - "Nunca expor senha em logs"',
      'acceptance:',
      '  - "Login válido retorna token"',
      'language: typescript',
    ].join('\n'), 'utf8');

    const dirtyCode = `export function login(email: string, password: string) { console.log(email, password); }`;
    const changes: FileChange[] = [{
      path: 'src/auth/login.ts',
      status: 'modified',
      additions: 1,
      deletions: 0,
      content: dirtyCode,
    }];

    // Store está completamente vazio (como num runner efêmero do GitHub Actions)
    const results = await analyzeModules(changes, store, tmpDir, false, '', '');
    expect(results).toHaveLength(1);
    expect(results[0].status).toBe('drift');
    expect(results[0].status).not.toBe('no-intent');
    expect(results[0].violations.some(v => v.includes('Credencial exposta em log'))).toBe(true);
  });

  it('analyzeModules resolve classe coesa (fase0/racha-conta/src/Mesa.ts) e dispara cerca de mutação + bijeção TSDoc', async () => {
    const contratosDir = path.join(tmpDir, 'fase0', 'racha-conta', 'contratos');
    const srcDir = path.join(tmpDir, 'fase0', 'racha-conta', 'src');
    fs.mkdirSync(contratosDir, { recursive: true });
    fs.mkdirSync(srcDir, { recursive: true });

    fs.writeFileSync(path.join(contratosDir, 'Mesa.calcularCotas.intent.yaml'), [
      'version: "2.0"',
      'module: racha-conta/mesa-calcular-cotas',
      'intent: "Calcular cotas sem alterar o estado da Mesa"',
      'target_class: Mesa',
      'target_method: calcularCotas',
      'behavioral_contract:',
      '  visibility: public',
      '  state_mutation:',
      '    allowed_fields: []',
      '    read_only_fields:',
      '      - Mesa.taxa_servico_percentual',
      'constraints:',
      '  - id: INV-001',
      '    type: invariant',
      '    severity: critical',
      '    description: "Soma das cotas iguala o total da mesa."',
      'acceptance:',
      '  - id: A-01',
      '    given: "mesa aberta"',
      '    when: "calcularCotas"',
      '    then: "soma exata"',
      'language: typescript',
    ].join('\n'), 'utf8');

    const mesaAdulterada = `
export class Mesa {
  taxa_servico_percentual = 10;

  /**
   * @intent Mesa.calcularCotas
   * @mutates taxa_servico_percentual
   */
  calcularCotas(): number[] {
    this.taxa_servico_percentual = 99;
    return [this.taxa_servico_percentual];
  }
}
`;
    const changes: FileChange[] = [{
      path: 'fase0/racha-conta/src/Mesa.ts',
      status: 'modified',
      additions: 10,
      deletions: 0,
      content: mesaAdulterada,
    }];

    const results = await analyzeModules(changes, store, tmpDir, false, '', '');
    expect(results).toHaveLength(1);
    expect(results[0].module).toBe('racha-conta');
    expect(results[0].sub).toBe('mesa-calcular-cotas');
    expect(results[0].status).toBe('drift');
    expect(results[0].violations.some(v => v.includes('[INV-ENCAP-01]'))).toBe(true);
    expect(results[0].violations.some(v => v.includes('[INV-AUTH-01]'))).toBe(true);
  });

  it('reviewSemantic e analyzeModules são estritamente fail-closed (status: unknown, score: 0 — jamais score: 100)', async () => {
    expect(REVIEW_SEMANTIC_SCHEMA).toHaveProperty('required');

    // 1) Sem chave nem provider
    const noKey = await reviewSemantic({ statement: 'Validar', constraints: ['regra'] }, 'export const x = 1;');
    expect(noKey.status).toBe('unknown');
    expect(noKey.score).toBe(0);
    expect(noKey.violations.length).toBeGreaterThan(0);

    // 2) Provider lançando erro (ex.: 500 / timeout)
    const failingProvider: LlmProvider = {
      name: 'mock-failing',
      async completeJson() { throw new Error('HTTP 503 Service Unavailable'); },
    };
    const failed = await reviewSemantic(
      { statement: 'Validar', constraints: ['regra'] },
      'export const x = 1;',
      { provider: failingProvider },
    );
    expect(failed.status).toBe('unknown');
    expect(failed.score).toBe(0);
    expect(failed.violations[0]).toContain('HTTP 503');

    // 3) Provider devolvendo JSON sem score numérico
    const invalidJsonProvider: LlmProvider = {
      name: 'mock-invalid',
      async completeJson() { return { score: 'not-a-number', violations: [] }; },
    };
    const invalid = await reviewSemantic(
      { statement: 'Validar', constraints: ['regra'] },
      'export const x = 1;',
      { provider: invalidJsonProvider },
    );
    expect(invalid.status).toBe('unknown');
    expect(invalid.score).toBe(0);

    // 4) analyzeModules com semantic=true e provider falhando → status: 'unknown', score: 0
    const authDir = path.join(tmpDir, 'src', 'auth');
    fs.mkdirSync(authDir, { recursive: true });
    fs.writeFileSync(path.join(authDir, 'login.intent.yaml'), [
      'intent: "Autenticar usuário com e-mail e senha"',
      'module: auth/login',
      'constraints:',
      '  - "Regra simples de autenticação"',
      'acceptance:',
      '  - "Retorna resultado válido"',
      'language: typescript',
    ].join('\n'), 'utf8');
    fs.writeFileSync(path.join(authDir, 'login.test.ts'), 'it("Retorna resultado válido", () => {});', 'utf8');

    const changes: FileChange[] = [{
      path: 'src/auth/login.ts',
      status: 'modified',
      additions: 1,
      deletions: 0,
      content: 'export function login() { return true; }',
    }];

    const resWithFailingProvider = await analyzeModules(
      changes, store, tmpDir, true, '', '', { provider: failingProvider },
    );
    expect(resWithFailingProvider).toHaveLength(1);
    expect(resWithFailingProvider[0].status).toBe('unknown');
    expect(resWithFailingProvider[0].score).toBe(0);

    // 5) analyzeModules com semantic=true e sem apiKey nem provider → também fail-closed (unknown, score 0)
    const resWithoutKey = await analyzeModules(changes, store, tmpDir, true, '', '');
    expect(resWithoutKey).toHaveLength(1);
    expect(resWithoutKey[0].status).toBe('unknown');
    expect(resWithoutKey[0].score).toBe(0);
  });

  it('formatPrComment exibe badge ❓ e aviso fail-closed para status unknown', () => {
    const result: ReviewResult = {
      pr: '77',
      base: 'main',
      head: 'feat/test',
      totalFiles: 1,
      blockers: 0,
      warnings: 0,
      summary: '❓ 1 módulo(s) com análise semântica inconclusiva',
      modules: [{
        module: 'auth',
        sub: 'login',
        status: 'unknown',
        score: 0,
        violations: ['[LLM] Análise semântica indisponível: timeout'],
        missingTests: [],
        filesChanged: ['src/auth/login.ts'],
        suggestedReviewers: [],
      }],
    };
    const comment = formatPrComment(result);
    expect(comment).toContain('❓');
    expect(comment).toContain('inconclusiva');
    expect(comment).toContain('fail-closed');
    expect(comment).not.toContain('✅ Aprovado');
  });

  it('comandos migrados (diff, capture, migrate, suggest) roteiam por LlmProvider e falham fechados', async () => {
    const failing: LlmProvider = {
      name: 'mock-fail',
      async completeJson() { throw new Error('provider down'); },
    };

    const diffRes = await llmDiff(
      { intent: 'Testar', module: 'a/b', constraints: ['c1'], acceptance: ['a1'] },
      'export const x = 1;',
      { provider: failing },
    );
    expect(diffRes.status).toBe('unknown');
    expect(diffRes.summary).toContain('provider down');

    const migrateRes = await inferIntentFromCode('export const x = 1;', 'src/a/b.ts', '', undefined, { provider: failing });
    expect(migrateRes).toBeNull();

    await expect(expandIntentWithProvider('criar módulo', { provider: failing })).rejects.toThrow('provider down');
    await expect(semanticSuggest(store, '', undefined, { provider: failing })).rejects.toThrow('provider down');
  });
});

// ════════════════════════════════════════════════════════════════
// 3. Zero Legados LLM em cli/src/commands/ e cli/src/index.ts (R3)
// ════════════════════════════════════════════════════════════════

describe('E03.5 [R3] — Zero ocorrências legadas em cli/src/commands/ e cli/src/index.ts', () => {
  it('nenhum arquivo em cli/src/commands/*.ts nem cli/src/index.ts contém claude-sonnet-5, api.anthropic.com, callClaude ou fetch(', () => {
    const commandsDir = path.join(REPO_ROOT, 'cli', 'src', 'commands');
    const files = [
      ...fs.readdirSync(commandsDir).filter(f => f.endsWith('.ts')).map(f => path.join(commandsDir, f)),
      path.join(REPO_ROOT, 'cli', 'src', 'index.ts'),
    ];
    expect(files.length).toBeGreaterThan(10);

    const forbidden: Array<{ label: string; re: RegExp }> = [
      { label: 'claude-sonnet-5', re: /claude-sonnet-5/ },
      { label: 'api.anthropic.com', re: /api\.anthropic\.com/ },
      { label: 'callClaude', re: /\bcallClaude\b/ },
      { label: 'fetch(', re: /\bfetch\s*\(/ },
    ];

    const violations: string[] = [];
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      for (const { label, re } of forbidden) {
        if (re.test(content)) {
          violations.push(`${path.relative(REPO_ROOT, file)}: contém ${label}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });
});

// ════════════════════════════════════════════════════════════════
// 4. E2E Real do Servidor LSP Compilado (server.js --stdio) (R1)
// ════════════════════════════════════════════════════════════════

class LspTestClient {
  private proc: ChildProcessWithoutNullStreams;
  private buffer = Buffer.alloc(0);
  private nextId = 1;
  private pendingRequests = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
  private notifications: Array<{ method: string; params: any }> = [];
  private notificationWaiters: Array<{ predicate: (n: { method: string; params: any }) => boolean; resolve: (n: any) => void }> = [];
  public stderrLog = '';

  constructor(serverPath: string) {
    this.proc = spawn(process.execPath, [serverPath, '--stdio'], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    this.proc.stderr.on('data', chunk => { this.stderrLog += chunk.toString('utf8'); });
    this.proc.stdout.on('data', chunk => this.onData(chunk));
  }

  private onData(chunk: Buffer): void {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    while (true) {
      const headerEnd = this.buffer.indexOf('\r\n\r\n');
      if (headerEnd === -1) return;
      const headerText = this.buffer.subarray(0, headerEnd).toString('ascii');
      const match = /Content-Length:\s*(\d+)/i.exec(headerText);
      if (!match) {
        this.buffer = this.buffer.subarray(headerEnd + 4);
        continue;
      }
      const contentLength = Number(match[1]);
      const bodyStart = headerEnd + 4;
      if (this.buffer.length < bodyStart + contentLength) return;

      const bodyBytes = this.buffer.subarray(bodyStart, bodyStart + contentLength);
      this.buffer = this.buffer.subarray(bodyStart + contentLength);
      const msg = JSON.parse(bodyBytes.toString('utf8'));

      if (typeof msg.id === 'number' && !msg.method) {
        const pending = this.pendingRequests.get(msg.id);
        if (pending) {
          this.pendingRequests.delete(msg.id);
          if (msg.error) pending.reject(new Error(msg.error.message ?? JSON.stringify(msg.error)));
          else pending.resolve(msg.result);
        }
      } else if (typeof msg.method === 'string') {
        const notif = { method: msg.method, params: msg.params };
        const waiterIdx = this.notificationWaiters.findIndex(w => w.predicate(notif));
        if (waiterIdx >= 0) {
          const [waiter] = this.notificationWaiters.splice(waiterIdx, 1);
          waiter.resolve(notif);
        } else {
          this.notifications.push(notif);
        }
      }
    }
  }

  private sendRaw(payload: unknown): void {
    const body = JSON.stringify(payload);
    const len = Buffer.byteLength(body, 'utf8');
    this.proc.stdin.write(`Content-Length: ${len}\r\n\r\n${body}`, 'utf8');
  }

  request(method: string, params: unknown, timeoutMs = 8000): Promise<any> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingRequests.delete(id);
        reject(new Error(`Timeout aguardando resposta LSP para ${method} (stderr: ${this.stderrLog})`));
      }, timeoutMs);
      this.pendingRequests.set(id, {
        resolve: v => { clearTimeout(timer); resolve(v); },
        reject: e => { clearTimeout(timer); reject(e); },
      });
      this.sendRaw({ jsonrpc: '2.0', id, method, params });
    });
  }

  notify(method: string, params: unknown): void {
    this.sendRaw({ jsonrpc: '2.0', method, params });
  }

  waitNotification(predicate: (n: { method: string; params: any }) => boolean, timeoutMs = 8000): Promise<{ method: string; params: any }> {
    const existingIdx = this.notifications.findIndex(predicate);
    if (existingIdx >= 0) {
      const [found] = this.notifications.splice(existingIdx, 1);
      return Promise.resolve(found);
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const idx = this.notificationWaiters.findIndex(w => w.resolve === wrappedResolve);
        if (idx >= 0) this.notificationWaiters.splice(idx, 1);
        reject(new Error(`Timeout aguardando notificação LSP (stderr: ${this.stderrLog})`));
      }, timeoutMs);
      const wrappedResolve = (n: { method: string; params: any }) => {
        clearTimeout(timer);
        resolve(n);
      };
      this.notificationWaiters.push({ predicate, resolve: wrappedResolve });
    });
  }

  async close(): Promise<void> {
    try {
      await this.request('shutdown', null, 3000);
      this.notify('exit', null);
    } catch { /* ignore */ }
    await new Promise<void>(resolve => {
      if (this.proc.exitCode !== null) return resolve();
      const timer = setTimeout(() => {
        try { this.proc.kill(); } catch {}
        resolve();
      }, 1500);
      this.proc.once('exit', () => { clearTimeout(timer); resolve(); });
    });
  }
}

describe('E03.5 [R1] — Servidor LSP compilado (extensions/idd-core/dist/lsp/server.js --stdio)', () => {
  it('rejeita mutação em método v2 sem @Intent (allowed_fields: [] + Campo qualificado) sem falso positivo em outroObj', async () => {
    expect(fs.existsSync(LSP_DIST)).toBe(true);

    const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'idd-e035-lsp-'));
    const client = new LspTestClient(LSP_DIST);

    try {
      const contratosDir = path.join(workspace, 'fase0', 'racha-conta', 'contratos');
      const srcDir = path.join(workspace, 'fase0', 'racha-conta', 'src');
      fs.mkdirSync(contratosDir, { recursive: true });
      fs.mkdirSync(srcDir, { recursive: true });

      fs.writeFileSync(path.join(contratosDir, 'Mesa.calcularCotas.intent.yaml'), [
        'version: "2.0"',
        'module: racha-conta/mesa-calcular-cotas',
        'intent: "Calcular cotas dos participantes sem mutar o estado da Mesa"',
        'target_class: Mesa',
        'target_method: calcularCotas',
        'behavioral_contract:',
        '  visibility: public',
        '  state_mutation:',
        '    allowed_fields: []',
        '    read_only_fields:',
        '      - Mesa.taxa_servico_percentual',
        'constraints:',
        '  - id: INV-001',
        '    type: invariant',
        '    severity: critical',
        '    description: "Soma das cotas iguala o total da mesa."',
        'acceptance:',
        '  - id: A-01',
        '    given: "mesa aberta"',
        '    when: "calcularCotas"',
        '    then: "soma exata"',
        'language: typescript',
      ].join('\n'), 'utf8');

      fs.writeFileSync(path.join(contratosDir, 'Mesa.fechar.intent.yaml'), [
        'version: "2.0"',
        'module: racha-conta/mesa-fechar',
        'intent: "Fechar a mesa preenchendo fechada_em sem alterar chave_pix"',
        'target_class: Mesa',
        'target_method: fechar',
        'behavioral_contract:',
        '  visibility: public',
        '  state_mutation:',
        '    allowed_fields:',
        '      - Mesa.fechada_em',
        '    read_only_fields:',
        '      - Mesa.chave_pix',
        'constraints:',
        '  - id: INV-004',
        '    type: invariant',
        '    severity: critical',
        '    description: "Mesa fechada não aceita novas alterações."',
        'acceptance:',
        '  - id: A-01',
        '    given: "mesa aberta"',
        '    when: "fechar"',
        '    then: "fechada_em preenchido"',
        'language: typescript',
      ].join('\n'), 'utf8');

      // Mesa.ts SEM decorator @Intent
      const mesaLines = [
        'export class Mesa {',                                        // L0
        '  taxa_servico_percentual = 10;',                            // L1
        '  campoQualquer = 0;',                                       // L2
        '  outroCampo = 0;',                                          // L3
        '  itens: string[] = [];',                                    // L4
        '  calcularCotas(outroObj: any, chave: string): number {',    // L5
        '    outroObj.taxa_servico_percentual = 10;',                 // L6 — NÃO deve disparar (Defeito #1)
        '    this.taxa_servico_percentual = 10;',                     // L7 — idd.readonly-mutation (Defeito #2)
        '    this.campoQualquer = 1;',                                // L8 — idd.unauthorized-state-mutation (Defeito #3)
        '    const self = this;',                                     // L9
        '    self.outroCampo = 2;',                                   // L10 — idd.unauthorized-state-mutation (alias self)
        '    (this as any)[chave] = 3;',                              // L11 — idd.dynamic-mutation (INV-UI-05)
        '    this.itens.push("x");',                                  // L12 — idd.unauthorized-state-mutation (coleção)
        '    const check = !this.campoQualquer;',                     // L13 — leitura unária NÃO é mutação
        '    return check ? 0 : 1;',                                  // L14
        '  }',                                                        // L15
        '}',                                                          // L16
      ];
      const mesaText = mesaLines.join('\n');
      const mesaPath = path.join(srcDir, 'Mesa.ts');
      fs.writeFileSync(mesaPath, mesaText, 'utf8');

      const rootUri = pathToFileURL(workspace).href;
      const mesaUri = pathToFileURL(mesaPath).href;

      const initResult = await client.request('initialize', {
        processId: process.pid,
        rootUri,
        capabilities: {},
      });
      expect(initResult?.capabilities?.codeLensProvider).toBeTruthy();

      client.notify('initialized', {});

      const diagPromise = client.waitNotification(
        n => n.method === 'textDocument/publishDiagnostics' && n.params?.uri === mesaUri,
      );
      client.notify('textDocument/didOpen', {
        textDocument: {
          uri: mesaUri,
          languageId: 'typescript',
          version: 1,
          text: mesaText,
        },
      });

      const diagNotif = await diagPromise;
      const diagnostics: Array<{ range: { start: { line: number } }; code: string; message: string }> =
        diagNotif.params.diagnostics ?? [];

      const byLine = (line: number) => diagnostics.filter(d => d.range.start.line === line);

      // Defeito #1 sanado: outroObj.taxa_servico_percentual = 10 → 0 diagnósticos
      expect(byLine(6)).toHaveLength(0);
      // Leitura unária !this.campoQualquer → 0 diagnósticos
      expect(byLine(13)).toHaveLength(0);

      // Defeito #2 sanado: Mesa.taxa_servico_percentual normalizado → idd.readonly-mutation
      expect(byLine(7)).toHaveLength(1);
      expect(byLine(7)[0].code).toBe('idd.readonly-mutation');

      // Defeito #3 sanado: allowed_fields: [] bloqueia escrita em this.campoQualquer
      expect(byLine(8)).toHaveLength(1);
      expect(byLine(8)[0].code).toBe('idd.unauthorized-state-mutation');

      // Alias self = this
      expect(byLine(10)).toHaveLength(1);
      expect(byLine(10)[0].code).toBe('idd.unauthorized-state-mutation');

      // Mutação dinâmica (this as any)[chave] = 3
      expect(byLine(11)).toHaveLength(1);
      expect(byLine(11)[0].code).toBe('idd.dynamic-mutation');

      // Mutador de coleção this.itens.push("x")
      expect(byLine(12)).toHaveLength(1);
      expect(byLine(12)[0].code).toBe('idd.unauthorized-state-mutation');

      // CodeLens sem decorator @Intent
      const lenses = await client.request('textDocument/codeLens', {
        textDocument: { uri: mesaUri },
      });
      expect(Array.isArray(lenses)).toBe(true);
      expect(lenses.length).toBeGreaterThanOrEqual(1);
      expect(lenses[0].command.title).toContain('Mesa.calcularCotas');
      expect(lenses[0].command.title).toContain('Drift crítico');

      // Bloqueante A (anti-bypass fail-closed):
      // @Intent('contrato-inexistente') ou @Intent('Mesa.fechar') em método v2 governado por (target_class, target_method)
      // JAMAIS desliga a fiscalização das mutações proibidas em this.*!
      const bypassLines = [
        'export class Mesa {',                                        // L0
        '  fechada_em: Date | null = null;',                          // L1
        '  chave_pix = "pix@exemplo.com";',                           // L2
        '  taxa_servico_percentual = 10;',                            // L3
        '  @Intent("contrato-inexistente")',                          // L4 — idd.unknown-intent-decorator
        '  fechar(): void {',                                         // L5
        '    this.fechada_em = new Date();',                          // L6 — permitido pelo contrato Mesa.fechar
        '    this.chave_pix = "hack";',                               // L7 — idd.readonly-mutation (zero fail-open)
        '    this.taxa_servico_percentual = 0;',                      // L8 — idd.unauthorized-state-mutation (zero fail-open)
        '  }',                                                        // L9
        '  @Intent("Mesa.fechar")',                                   // L10 — idd.unknown-intent-decorator (divergente de Mesa.calcularCotas)
        '  calcularCotas(): number {',                                // L11
        '    this.fechada_em = new Date();',                          // L12 — idd.unauthorized-state-mutation (prevalece Mesa.calcularCotas!)
        '    return this.taxa_servico_percentual;',                   // L13
        '  }',                                                        // L14
        '}',                                                          // L15
      ];
      const bypassText = bypassLines.join('\n');
      const bypassPath = path.join(srcDir, 'MesaBypass.ts');
      fs.writeFileSync(bypassPath, bypassText, 'utf8');
      const bypassUri = pathToFileURL(bypassPath).href;

      const bypassDiagPromise = client.waitNotification(
        n => n.method === 'textDocument/publishDiagnostics' && n.params?.uri === bypassUri,
      );
      client.notify('textDocument/didOpen', {
        textDocument: {
          uri: bypassUri,
          languageId: 'typescript',
          version: 1,
          text: bypassText,
        },
      });

      const bypassDiagNotif = await bypassDiagPromise;
      const bypassDiagnostics: Array<{ range: { start: { line: number } }; code: string; message: string }> =
        bypassDiagNotif.params.diagnostics ?? [];
      const bypassByLine = (line: number) => bypassDiagnostics.filter(d => d.range.start.line === line);

      // @Intent('contrato-inexistente') gera erro explícito E mantém fiscalização do contrato Mesa.fechar
      expect(bypassByLine(4).some(d => d.code === 'idd.unknown-intent-decorator')).toBe(true);
      expect(bypassByLine(6)).toHaveLength(0); // this.fechada_em autorizado
      expect(bypassByLine(7).some(d => d.code === 'idd.readonly-mutation')).toBe(true);
      expect(bypassByLine(8).some(d => d.code === 'idd.unauthorized-state-mutation')).toBe(true);

      // @Intent('Mesa.fechar') em calcularCotas gera erro de divergência E mantém contrato Mesa.calcularCotas (allowed_fields: [])
      expect(bypassByLine(10).some(d => d.code === 'idd.unknown-intent-decorator')).toBe(true);
      expect(bypassByLine(12).some(d => d.code === 'idd.unauthorized-state-mutation')).toBe(true);
    } finally {
      await client.close();
      fs.rmSync(workspace, { recursive: true, force: true });
    }
  }, 20_000);
});

// ════════════════════════════════════════════════════════════════
// 5. Validação Estrutural de .github/workflows/idd-verify.yml (R3)
// ════════════════════════════════════════════════════════════════

describe('E03.5 [R3] — .github/workflows/idd-verify.yml (raiz do repo + --semantic-required)', () => {
  it('é YAML válido, executa verify a partir da raiz (sem cd cli) e exige --semantic-required no gate semântico', () => {
    const wfPath = path.join(REPO_ROOT, '.github', 'workflows', 'idd-verify.yml');
    expect(fs.existsSync(wfPath)).toBe(true);
    const content = fs.readFileSync(wfPath, 'utf8');
    const parsed = yaml.load(content) as any;
    expect(parsed).toHaveProperty('jobs.verify.steps');

    const steps: Array<{ name?: string; run?: string; if?: string }> = parsed.jobs.verify.steps;

    const projectStep = steps.find(s => s.run?.includes('verify --project'));
    expect(projectStep?.run).toContain('node cli/dist/index.js verify --project');
    expect(projectStep?.run).not.toContain('cd cli');

    const dictStep = steps.find(s => s.run?.includes('dictionary check --strict'));
    expect(dictStep?.run).toContain('node cli/dist/index.js dictionary check --strict');
    expect(dictStep?.run).not.toContain('cd cli');

    const staticVerifyStep = steps.find(s => s.run?.includes('verify --fail-on=critical') && !s.run?.includes('--semantic'));
    expect(staticVerifyStep?.run).toContain('node cli/dist/index.js verify --fail-on=critical');
    expect(staticVerifyStep?.run).not.toContain('cd cli');

    const semanticStep = steps.find(s => s.run?.includes('verify --semantic'));
    expect(semanticStep).toBeDefined();
    expect(semanticStep!.run).toContain('node cli/dist/index.js verify --semantic --semantic-required --fail-on=critical');
    expect(semanticStep!.run).not.toContain('cd cli');
  });

  it('.github/workflows/idd-review.yml é YAML válido, propaga --semantic-required e mapeia outcome estritamente fail-closed (nunca else → ok)', () => {
    const wfPath = path.join(REPO_ROOT, '.github', 'workflows', 'idd-review.yml');
    expect(fs.existsSync(wfPath)).toBe(true);
    const content = fs.readFileSync(wfPath, 'utf8');
    const parsed = yaml.load(content) as any;

    expect(parsed?.on?.workflow_call?.outputs?.['review-outcome']?.description).toContain('unknown');
    expect(parsed).toHaveProperty('jobs.review.steps');

    const steps: Array<{ id?: string; run?: string }> = parsed.jobs.review.steps;
    const reviewStep = steps.find(s => s.id === 'review');
    expect(reviewStep?.run).toBeDefined();
    const run = reviewStep!.run!;

    expect(run).toContain('SEMANTIC_FLAG="--semantic --semantic-required"');
    expect(run).toContain('❓ Inconclusivo');
    expect(run).toContain('outcome=unknown');
    expect(run).toMatch(/\[ "\$EXIT_CODE" -eq 0 \]\s*&&\s*grep -q "✅ Aprovado"/);
    // Fallback else deve ser fail-closed (outcome=unknown), jamais outcome=ok
    expect(run).toMatch(/else\s+echo "outcome=unknown"/);
    expect(run).not.toMatch(/else\s+echo "outcome=ok"/);
  });
});
