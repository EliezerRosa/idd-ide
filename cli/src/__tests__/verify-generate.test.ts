// src/__tests__/verify-generate.test.ts — Entrega E03 (I3, I4, I6, I13)
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs   from 'node:fs';
import * as os   from 'node:os';
import * as path from 'node:path';
import yaml      from 'js-yaml';
import { parseContract } from '@idd/core';
import MockDatabase, { resetMockDb } from './__mocks__/better-sqlite3.ts';
import { Store, __setDatabaseConstructor } from '../lib/store.ts';
import { resolveContext, formatContextForPrompt, clearCache } from '../lib/context.ts';
import {
  formatConstraint,
  formatAcceptance,
  buildPrompt,
  buildStoreSnapshot,
  generateWithProvider,
  GENERATION_SCHEMA,
} from '../commands/generate.ts';
import {
  resolveCodeFile,
  resolveTestFiles,
  findClassMethodInAst,
  analyzeStatic,
  verifySemantic,
  cmdVerify,
  SEMANTIC_VERIFY_SCHEMA,
  type IntentYaml,
} from '../commands/verify.ts';
import {
  AnthropicProvider,
  MODELO_PADRAO,
  resolverModelo,
  RecordedProvider,
  type LlmJsonRequest,
  type LlmProvider,
} from '../lib/llm/index.ts';

__setDatabaseConstructor(MockDatabase);

const REPO_ROOT          = path.resolve(__dirname, '../../..');
const RACHA_CONTRATOS    = path.join(REPO_ROOT, 'fase0', 'racha-conta', 'contratos');
const CALCULAR_COTAS_YML = path.join(RACHA_CONTRATOS, 'Mesa.calcularCotas.intent.yaml');
const REGISTRAR_ITEM_YML = path.join(RACHA_CONTRATOS, 'Mesa.registrarItemConsumido.intent.yaml');

// ════════════════════════════════════════════════════════════════
// 1. Serialização Canônica de Contratos v2 e v1 (I4)
// ════════════════════════════════════════════════════════════════

describe('E03 / I4 — buildPrompt, formatConstraint e formatAcceptance', () => {
  it('serializa contrato real Mesa.calcularCotas.intent.yaml sem [object Object]', () => {
    const raw    = yaml.load(fs.readFileSync(CALCULAR_COTAS_YML, 'utf8')) as Record<string, unknown>;
    const parsed = parseContract(raw);
    expect(parsed.ok).toBe(true);

    // Testa tanto a partir do IntentContract normalizado quanto do YAML bruto
    for (const input of [parsed.contract!, raw]) {
      const { system, user } = buildPrompt(input, {});

      expect(system).not.toContain('[object Object]');
      expect(user).not.toContain('[object Object]');

      // Metadados v2 obrigatórios
      expect(system).toContain('Mesa.calcularCotas');
      expect(user).toContain('target_class');
      expect(user).toContain('Mesa');
      expect(user).toContain('target_method');
      expect(user).toContain('calcularCotas');
      expect(user).toContain('visibility');
      expect(user).toContain('public');
      expect(user).toContain('allowed_fields');
      expect(user).toContain('read_only_fields');
      expect(user).toContain('ItemConsumido.preco_centavos');
      expect(user).toContain('Mesa.taxa_servico_percentual');

      // Constraints estruturados (INV-001, INV-002, INV-005, C-01, C-02)
      expect(user).toContain('[INV-001] (invariant, critical):');
      expect(user).toContain('[INV-002] (invariant, critical):');
      expect(user).toContain('[INV-005] (invariant, critical):');
      expect(user).toContain('[C-01] (business, critical):');
      expect(user).toContain('[C-02] (business, critical):');

      // Acceptance estruturado (A-01 com given / when / then)
      expect(user).toContain('[A-01]');
      expect(user).toContain('DADO A [[Mesa]] possui [[ItemConsumido]]s registrados');
      expect(user).toContain('QUANDO Mesa.calcularCotas é executado.');
      expect(user).toContain('ENTÃO Retorna a [[Cota]] inteira >= 0');
    }
  });

  it('serializa INV-003 e INV-004 em Mesa.registrarItemConsumido e 0 [object Object] nos 8 contratos reais da Fase 0', () => {
    const registrarRaw = yaml.load(fs.readFileSync(REGISTRAR_ITEM_YML, 'utf8')) as Record<string, unknown>;
    const { user: registrarUser } = buildPrompt(registrarRaw, {});
    expect(registrarUser).toContain('[INV-003] (invariant, critical):');
    expect(registrarUser).toContain('[INV-004] (invariant, critical):');
    expect(registrarUser).toContain('ItemConsumido, Consumo');
    expect(registrarUser).toContain('Mesa.fechada_em');

    const allContracts = fs.readdirSync(RACHA_CONTRATOS).filter(f => f.endsWith('.intent.yaml'));
    expect(allContracts).toHaveLength(8);

    for (const file of allContracts) {
      const doc = yaml.load(fs.readFileSync(path.join(RACHA_CONTRATOS, file), 'utf8')) as Record<string, unknown>;
      const { system, user } = buildPrompt(doc, {});
      expect(system).not.toContain('[object Object]');
      expect(user).not.toContain('[object Object]');
    }
  });

  it('suporta contratos v1 (strings simples) e formatters isolados sem [object Object]', () => {
    expect(formatConstraint('senha >= 8 caracteres')).toBe('senha >= 8 caracteres');
    expect(formatConstraint({ id: 'INV-001', type: 'invariant', severity: 'critical', description: 'Soma zero' }))
      .toBe('[INV-001] (invariant, critical): Soma zero');

    expect(formatAcceptance('login válido retorna JWT')).toBe('login válido retorna JWT');
    expect(formatAcceptance({ id: 'A-01', given: 'usuário ativo', when: 'faz login', then: 'recebe JWT' }))
      .toBe('[A-01] DADO usuário ativo | QUANDO faz login | ENTÃO recebe JWT');

    const v1 = {
      intent: 'Autenticar usuário com email e senha',
      module: 'auth/login',
      constraints: ['senha >= 8 caracteres', 'bloquear após 5 tentativas'],
      acceptance: ['login válido retorna 200 + JWT', 'senha errada retorna 401'],
      language: 'typescript',
    };
    const { system, user } = buildPrompt(v1, {});
    expect(system).not.toContain('[object Object]');
    expect(user).not.toContain('[object Object]');
    expect(user).toContain('senha >= 8 caracteres');
    expect(user).toContain('login válido retorna 200 + JWT');
  });
});

// ════════════════════════════════════════════════════════════════
// 2. Roteamento estrito por LlmProvider e eliminação de I6
// ════════════════════════════════════════════════════════════════

describe('E03 / I6 — generateWithProvider e eliminação de fetch cru / claude-sonnet-5', () => {
  it('encaminha geração estritamente por LlmProvider.completeJson com JSON Schema', async () => {
    const raw    = yaml.load(fs.readFileSync(CALCULAR_COTAS_YML, 'utf8')) as Record<string, unknown>;
    const parsed = parseContract(raw);
    expect(parsed.ok).toBe(true);

    const provider = new RecordedProvider([
      {
        code: 'export class Mesa { calcularCotas() { return []; } }',
        tests: 'import { it, expect } from "vitest"; it("A-01", () => expect(true).toBe(true));',
        docs: '# Mesa.calcularCotas',
      },
    ]);

    const res = await generateWithProvider(parsed.contract!, {}, provider);

    expect(provider.pedidos).toHaveLength(1);
    const req = provider.pedidos[0];
    expect(req.schema).toEqual(GENERATION_SCHEMA);
    expect(req.schemaName).toContain('racha-conta');
    expect(req.system).not.toContain('[object Object]');
    expect(req.user).not.toContain('[object Object]');
    expect(req.user).toContain('INV-001');
    expect(req.user).toContain('Mesa');
    expect(req.user).toContain('calcularCotas');

    expect(res.code).toContain('class Mesa');
    expect(res.tests).toContain('A-01');
    expect(res.docs).toContain('Mesa.calcularCotas');
    expect(res.model).toBe(process.env.IDD_FASE0_MODEL ?? process.env.IDD_MODEL ?? MODELO_PADRAO);
  });

  it('rejeita resposta do provedor sem campo obrigatório code', async () => {
    const provider = new RecordedProvider([{ code: '', tests: '', docs: '' }]);
    await expect(
      generateWithProvider(
        { intent: 'Validar entrada de usuário', module: 'auth/validate', constraints: ['validar entrada'], acceptance: ['rejeita vazio'] },
        {},
        provider,
      ),
    ).rejects.toThrow(/code/);
  });

  it('generate.ts e verify.ts não contêm callClaude, fetch direto para Anthropic nem claude-sonnet-5', () => {
    const genSrc = fs.readFileSync(path.resolve(__dirname, '../commands/generate.ts'), 'utf8');
    const verSrc = fs.readFileSync(path.resolve(__dirname, '../commands/verify.ts'), 'utf8');

    for (const src of [genSrc, verSrc]) {
      expect(src).not.toContain('claude-sonnet-5');
      expect(src).not.toContain('api.anthropic.com');
      expect(src).not.toMatch(/\bfetch\s*\(/);
      expect(src).not.toContain('callClaude');
    }
  });
});

// ════════════════════════════════════════════════════════════════
// 3. Resolução Coesa de Classe/Agregado e AST de Métodos (I3)
// ════════════════════════════════════════════════════════════════

describe('E03 / I3 — resolveCodeFile, resolveTestFiles e findClassMethodInAst', () => {
  let tmpRoot: string;

  beforeEach(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'idd-e03-'));
  });

  afterEach(() => {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('resolve o mesmo arquivo coeso fase0/racha-conta/src/Mesa.ts para todos os contratos da classe Mesa', () => {
    const contratosDir = path.join(tmpRoot, 'fase0', 'racha-conta', 'contratos');
    const srcDir       = path.join(tmpRoot, 'fase0', 'racha-conta', 'src');
    const testsDir     = path.join(srcDir, '__tests__');
    fs.mkdirSync(contratosDir, { recursive: true });
    fs.mkdirSync(testsDir, { recursive: true });

    const mesaFile = path.join(srcDir, 'Mesa.ts');
    const mesaCode = `
      export class Mesa {
        private fechada = false;
        static criar(chavePix: string) { return new Mesa(); }
        calcularCotas() { return []; }
        fechar() { this.fechada = true; }
        get estaFechada() { return this.fechada; }
      }
    `;
    fs.writeFileSync(mesaFile, mesaCode, 'utf8');

    const mesaTestFile = path.join(testsDir, 'Mesa.test.ts');
    fs.writeFileSync(mesaTestFile, '// A-01\n', 'utf8');

    const methods = [
      { file: 'Mesa.criar.intent.yaml',         module: 'racha-conta/mesa-criar',          method: 'criar' },
      { file: 'Mesa.calcularCotas.intent.yaml', module: 'racha-conta/mesa-calcular-cotas', method: 'calcularCotas' },
      { file: 'Mesa.fechar.intent.yaml',        module: 'racha-conta/mesa-fechar',         method: 'fechar' },
    ];

    for (const m of methods) {
      const yamlPath = path.join(contratosDir, m.file);
      fs.writeFileSync(yamlPath, 'version: "2.0"\n', 'utf8');

      const resolved = resolveCodeFile(
        yamlPath,
        { module: m.module, targetClass: 'Mesa', targetMethod: m.method, language: 'typescript' },
        tmpRoot,
      );
      expect(resolved).toBe(mesaFile);

      const astMatch = findClassMethodInAst(mesaCode, 'Mesa', m.method, mesaFile);
      expect(astMatch.classFound).toBe(true);
      expect(astMatch.methodFound).toBe(true);
      expect(astMatch.line).toBeGreaterThan(0);

      const resolvedTests = resolveTestFiles(yamlPath, m.module.split('/')[1], '.test.ts', tmpRoot, 'Mesa');
      expect(resolvedTests).toContain(mesaTestFile);
    }

    // Getter também é reconhecido
    expect(findClassMethodInAst(mesaCode, 'Mesa', 'estaFechada', mesaFile).methodFound).toBe(true);

    // Método ausente na classe é detectado deterministicamente
    const missingMethod = findClassMethodInAst(mesaCode, 'Mesa', 'estornar', mesaFile);
    expect(missingMethod.classFound).toBe(true);
    expect(missingMethod.methodFound).toBe(false);

    // Classe ausente no arquivo é detectada deterministicamente
    const missingClass = findClassMethodInAst(mesaCode, 'Pagamento', 'confirmar', mesaFile);
    expect(missingClass.classFound).toBe(false);
    expect(missingClass.methodFound).toBe(false);
  });

  it('resolve classe qualificada (Domain.Auth.UserAccount) pelo nome folha UserAccount.ts', () => {
    const contratosDir = path.join(tmpRoot, 'contratos');
    const srcDir       = path.join(tmpRoot, 'src', 'auth');
    fs.mkdirSync(contratosDir, { recursive: true });
    fs.mkdirSync(srcDir, { recursive: true });

    const yamlPath = path.join(contratosDir, 'register.intent.yaml');
    const userFile = path.join(srcDir, 'UserAccount.ts');
    fs.writeFileSync(yamlPath, '', 'utf8');
    fs.writeFileSync(userFile, 'export class UserAccount { registerFailedLoginAttempt() {} }', 'utf8');

    const resolved = resolveCodeFile(
      yamlPath,
      { module: 'auth/register-failed', targetClass: 'Domain.Auth.UserAccount', targetMethod: 'registerFailedLoginAttempt' },
      tmpRoot,
    );
    expect(resolved).toBe(userFile);

    const ast = findClassMethodInAst(fs.readFileSync(userFile, 'utf8'), 'Domain.Auth.UserAccount', 'registerFailedLoginAttempt', userFile);
    expect(ast.classFound).toBe(true);
    expect(ast.methodFound).toBe(true);
  });

  it('mantém fallback para contratos v1 legados (<dir>/<sub>.ts)', () => {
    const modDir = path.join(tmpRoot, 'src', 'auth');
    fs.mkdirSync(modDir, { recursive: true });
    const yamlPath = path.join(modDir, 'login.intent.yaml');
    const codeFile = path.join(modDir, 'login.ts');
    fs.writeFileSync(yamlPath, '', 'utf8');
    fs.writeFileSync(codeFile, 'export function login() {}', 'utf8');

    const resolved = resolveCodeFile(yamlPath, { module: 'auth/login', language: 'typescript' }, tmpRoot);
    expect(resolved).toBe(codeFile);
  });
});

// ════════════════════════════════════════════════════════════════
// 4. Análise Estática via AST TypeScript (I13)
// ════════════════════════════════════════════════════════════════

describe('E03 / I13 — analyzeStatic baseada em AST TypeScript', () => {
  const BASE_INTENT: IntentYaml = {
    intent: 'Executar operação segura',
    module: 'core/op',
    constraints: ['tempo de resposta < 200ms'],
    acceptance: ['retorna resultado'],
    language: 'typescript',
  };

  it('emite ZERO falsos positivos para padrões proibidos dentro de comentários', () => {
    const codeWithOnlyComments = `
      // TODO: melhorar performance futuramente
      // FIXME: revisar nomenclatura
      /* HACK: exemplo documentado
         SELECT * FROM users
         eval("perigoso")
         new Function("return 1")
         console.log(password, secret, token)
         Math.random()
      */
      export function safeAdd(a: number, b: number): number {
        return a + b;
      }
    `;
    const res = analyzeStatic(codeWithOnlyComments, BASE_INTENT, 'safe.ts');
    expect(res.violations).toEqual([]);
    expect(res.critical).toBe(false);
  });

  it('detecta deterministicamente eval(), new Function(), console.log(password/token), Math.random() e SELECT * em código AST real', () => {
    const rEval = analyzeStatic(`export function f(x: string) { return eval(x); }`, BASE_INTENT);
    expect(rEval.violations).toContain('eval() pode causar injeção de código');
    expect(rEval.critical).toBe(true);

    const rNewFn = analyzeStatic(`export const fn = new Function('a', 'return a');`, BASE_INTENT);
    expect(rNewFn.violations).toContain('eval() pode causar injeção de código');
    expect(rNewFn.critical).toBe(true);

    const rPwd = analyzeStatic(`export function log(password: string) { console.log('user', password); }`, BASE_INTENT);
    expect(rPwd.violations).toContain('Credencial exposta em log');
    expect(rPwd.critical).toBe(true);

    const rSecret = analyzeStatic(`export function log(cfg: { secret: string }) { console.error(cfg.secret); }`, BASE_INTENT);
    expect(rSecret.violations).toContain('Credencial exposta em log');
    expect(rSecret.critical).toBe(true);

    const rToken = analyzeStatic(`export function log(token: string) { console.warn('auth:', token); }`, BASE_INTENT);
    expect(rToken.violations).toContain('Token exposto em log');
    expect(rToken.critical).toBe(false);

    const rRand = analyzeStatic(`export const id = Math.random().toString(36);`, BASE_INTENT);
    expect(rRand.violations).toContain('Math.random() não é seguro para criptografia');
    expect(rRand.critical).toBe(false);

    const rSelect = analyzeStatic(`export async function list(db: any) { return db.query('SELECT * FROM users'); }`, BASE_INTENT);
    expect(rSelect.violations).toContain('SELECT * pode expor dados desnecessários');

    const rSelectTpl = analyzeStatic('export const q = `SELECT * FROM ${tbl}`;', BASE_INTENT);
    expect(rSelectTpl.violations).toContain('SELECT * pode expor dados desnecessários');
  });

  it('rejeita throw solto ou guarda trivial if(true) como falsa satisfação de constraint de validação', () => {
    const intentValidacao: IntentYaml = {
      ...BASE_INTENT,
      constraints: ['validar dados de entrada antes de salvar'],
    };

    // throw solto (stub) NÃO satisfaz validação
    const stubThrow = `
      export function salvar(input: unknown) {
        throw new Error('not implemented');
      }
    `;
    const rStub = analyzeStatic(stubThrow, intentValidacao);
    expect(rStub.violations.some(v => v.includes('validação de entrada'))).toBe(true);
    expect(rStub.critical).toBe(true);

    // if (true) throw também NÃO satisfaz validação
    const trivialIf = `
      export function salvar(input: unknown) {
        if (true) { throw new Error('stub'); }
      }
    `;
    const rTrivial = analyzeStatic(trivialIf, intentValidacao);
    expect(rTrivial.violations.some(v => v.includes('validação de entrada'))).toBe(true);
    expect(rTrivial.critical).toBe(true);

    // Comentário mencionando validate NÃO satisfaz validação
    const commentOnly = `
      // validateInput(input)
      export function salvar(input: unknown) { return input; }
    `;
    expect(analyzeStatic(commentOnly, intentValidacao).critical).toBe(true);

    // Guarda condicional real com throw SATISFAZ
    const guardedThrow = `
      export function salvar(input: string) {
        if (!input || input.trim().length === 0) {
          throw new Error('inválido');
        }
        return input;
      }
    `;
    const rGuarded = analyzeStatic(guardedThrow, intentValidacao);
    expect(rGuarded.violations).toEqual([]);
    expect(rGuarded.critical).toBe(false);

    // Guarda condicional real com retorno de erro SATISFAZ
    const guardedReturnErr = `
      export function salvar(input: string) {
        if (!input) return { ok: false, error: 'obrigatório' };
        return { ok: true, value: input };
      }
    `;
    const rReturnErr = analyzeStatic(guardedReturnErr, intentValidacao);
    expect(rReturnErr.violations).toEqual([]);
    expect(rReturnErr.critical).toBe(false);

    // Chamada explícita a validateInput SATISFAZ
    const callValidate = `
      export function salvar(input: unknown) {
        validateInput(input);
        return input;
      }
    `;
    const rCall = analyzeStatic(callValidate, intentValidacao);
    expect(rCall.violations).toEqual([]);
    expect(rCall.critical).toBe(false);
  });

  it('valida constraints de lockout, JWT, hash e transação exclusivamente por nós AST executáveis', () => {
    const authIntent: IntentYaml = {
      intent: 'Autenticar e persistir sessão com segurança',
      module: 'auth/login',
      constraints: [
        'bloquear após 5 tentativas',
        'JWT expira em 24h',
        'usar bcrypt para hash da senha',
        'executar em transação de banco',
      ],
      acceptance: ['login válido'],
      language: 'typescript',
    };

    // Apenas comentários: falha todas as 4 constraints
    const commented = `
      // getAttempts lockout signJWT expiresIn bcrypt.hash BEGIN COMMIT transaction
      export async function login(email: string, pwd: string) {
        return { ok: true };
      }
    `;
    const rBad = analyzeStatic(commented, authIntent);
    expect(rBad.critical).toBe(true);
    expect(rBad.violations).toHaveLength(4);

    // Código AST real satisfaz todas as 4 constraints
    const realAuth = `
      export async function login(email: string, pwd: string, db: any, bcrypt: any) {
        const attempts = await getAttempts(email);
        if (attempts >= 5) throw new LockoutError();
        const ok = await bcrypt.compare(pwd, 'hash');
        if (!ok) throw new Error('inválido');
        await db.transaction(async () => { await db.save(email); });
        return signJWT({ email }, { expiresIn: '24h' });
      }
    `;
    const rGood = analyzeStatic(realAuth, authIntent);
    expect(rGood.violations).toEqual([]);
    expect(rGood.critical).toBe(false);
  });

  it('mantém fallback limpo para Python ignorando comentários com #', () => {
    const pyIntent: IntentYaml = {
      ...BASE_INTENT,
      language: 'python',
    };
    const pyCommented = `
# SELECT * FROM users
# eval("bad")
# print(password)
def soma(a: int, b: int) -> int:
    return a + b
`;
    const r = analyzeStatic(pyCommented, pyIntent, 'soma.py');
    expect(r.violations).toEqual([]);
    expect(r.critical).toBe(false);
  });
});

// ════════════════════════════════════════════════════════════════
// 5. Verificação Semântica fail-closed via LlmProvider (I6)
// ════════════════════════════════════════════════════════════════

describe('E03 / I6 — verifySemantic fail-closed via LlmProvider', () => {
  const prevKey   = process.env.ANTHROPIC_API_KEY;
  const prevToken = process.env.ANTHROPIC_AUTH_TOKEN;

  afterEach(() => {
    if (prevKey !== undefined) process.env.ANTHROPIC_API_KEY = prevKey;
    else delete process.env.ANTHROPIC_API_KEY;
    if (prevToken !== undefined) process.env.ANTHROPIC_AUTH_TOKEN = prevToken;
    else delete process.env.ANTHROPIC_AUTH_TOKEN;
  });

  it('retorna status unknown (fail-closed) quando sem chave e sem provedor injetado', async () => {
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_AUTH_TOKEN;

    const raw    = yaml.load(fs.readFileSync(CALCULAR_COTAS_YML, 'utf8')) as Record<string, unknown>;
    const parsed = parseContract(raw);
    const res    = await verifySemantic(parsed.contract!, 'export class Mesa {}', { apiKey: '' });

    expect(res.status).toBe('unknown');
    expect(res.score).toBe(0);
    expect(res.violations[0]).toMatch(/indisponível/i);
  });

  it('retorna status unknown (fail-closed) quando o LlmProvider lança erro', async () => {
    const failingProvider: LlmProvider = {
      name: 'failing-mock',
      async completeJson(_req: LlmJsonRequest): Promise<unknown> {
        throw new Error('timeout simulado');
      },
    };
    const raw    = yaml.load(fs.readFileSync(CALCULAR_COTAS_YML, 'utf8')) as Record<string, unknown>;
    const parsed = parseContract(raw);
    const res    = await verifySemantic(parsed.contract!, 'export class Mesa {}', { provider: failingProvider });

    expect(res.status).toBe('unknown');
    expect(res.score).toBe(0);
    expect(res.error).toContain('timeout simulado');
    expect(res.violations[0]).toContain('timeout simulado');
  });

  it('retorna score/status corretos via LlmProvider mock e envia contrato v2 estruturado sem [object Object]', async () => {
    const raw    = yaml.load(fs.readFileSync(CALCULAR_COTAS_YML, 'utf8')) as Record<string, unknown>;
    const parsed = parseContract(raw);
    const provider = new RecordedProvider([
      { score: 92, violations: [], status: 'ok' },
    ]);

    const res = await verifySemantic(parsed.contract!, 'export class Mesa { calcularCotas() { return []; } }', { provider });

    expect(res).toEqual({ score: 92, violations: [], status: 'ok' });
    expect(provider.pedidos).toHaveLength(1);
    expect(provider.pedidos[0].schema).toEqual(SEMANTIC_VERIFY_SCHEMA);
    expect(provider.pedidos[0].user).not.toContain('[object Object]');
    expect(provider.pedidos[0].user).toContain('[INV-001]');
    expect(provider.pedidos[0].user).toContain('[A-01]');
    expect(provider.pedidos[0].user).toContain('Mesa');
    expect(provider.pedidos[0].user).toContain('calcularCotas');
  });
});

// ════════════════════════════════════════════════════════════════
// 6. Ajustes da Auditoria Fase 2c — Bloqueantes A, B, C, D e Limpezas
// ════════════════════════════════════════════════════════════════

describe('E03 / Bloqueante D — round-trip Store (yaml_snapshot) com depends_on e zero [object Object]', () => {
  let tmpRoot: string;
  let store: Store;

  beforeEach(() => {
    clearCache();
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'idd-e03-store-'));
    resetMockDb(path.join(tmpRoot, '.idd', 'store.db'));
    store = new Store(tmpRoot);
    store.open();
  });

  afterEach(() => {
    try { store.close(); } catch { /* ignore */ }
    clearCache();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('persiste snapshot v2 compatível no Store, preserva depends_on transitivamente e não emite [object Object]', async () => {
    const rawA = yaml.load(fs.readFileSync(CALCULAR_COTAS_YML, 'utf8')) as Record<string, unknown>;
    const parsedA = parseContract(rawA);
    expect(parsedA.ok).toBe(true);
    const contractA = parsedA.contract!;

    const rawB: Record<string, unknown> = {
      version: '2.0',
      module: 'racha-conta/mesa-fechar-com-rateio',
      target_class: 'Mesa',
      target_method: 'fechar',
      intent: 'Fechar a mesa consolidando as cotas previamente calculadas para cobrança Pix.',
      depends_on: [contractA.module],
      behavioral_contract: {
        visibility: 'public',
        state_mutation: {
          allowed_fields: ['Mesa.fechada_em'],
          read_only_fields: ['ItemConsumido.preco_centavos'],
        },
      },
      constraints: [
        { id: 'C-10', type: 'business', severity: 'critical', description: 'A mesa precisa estar aberta para fechar.' },
      ],
      acceptance: [
        { id: 'A-10', given: 'Mesa aberta com cotas válidas', when: 'Mesa.fechar é executado', then: 'Mesa passa para estado fechada' },
      ],
    };
    const parsedB = parseContract(rawB);
    expect(parsedB.ok).toBe(true);
    const contractB = parsedB.contract!;

    // Salva contrato A (com buildStoreSnapshot) e contrato B (que depende de A) no Store
    const snapA = buildStoreSnapshot(contractA);
    const storedA = store.upsertIntent(contractA.boundedContext, contractA.name, contractA.intent);
    store.setConstraints(storedA.id, contractA.constraints.map(c => formatConstraint(c)));
    store.addVersion(storedA.id, JSON.stringify(snapA), 'hash-a', resolverModelo());

    const snapB = buildStoreSnapshot(contractB);
    const storedB = store.upsertIntent(contractB.boundedContext, contractB.name, contractB.intent);
    store.setConstraints(storedB.id, contractB.constraints.map(c => formatConstraint(c)));
    store.addVersion(storedB.id, JSON.stringify(snapB), 'hash-b', resolverModelo());

    // Snapshot grava depends_on em snake_case e constraints/acceptance como string[]
    expect(snapB.depends_on).toEqual([contractA.module]);
    expect(snapA.constraints.every(c => typeof c === 'string')).toBe(true);
    expect(snapA.acceptance.every(a => typeof a === 'string')).toBe(true);
    expect(snapA.target_class).toBe('Mesa');
    expect(snapA.target_method).toBe('calcularCotas');
    expect(snapA.behavioral_contract?.state_mutation.read_only_fields).toContain('ItemConsumido.preco_centavos');

    // Round-trip: resolveContext(B -> A) + formatContextForPrompt + buildPrompt(B, depCtx)
    const ctxResult = await resolveContext(store, contractB.dependsOn, { noCache: true });
    expect(ctxResult.resolved).toContain(contractA.module);
    expect(ctxResult.deps[contractA.module]).toBeDefined();
    expect(ctxResult.deps[contractA.module].constraints.some(c => c.includes('[INV-001]'))).toBe(true);
    expect(ctxResult.deps[contractA.module].acceptance.some(a => a.includes('[A-01]'))).toBe(true);

    // Verifica resolução transitiva em 2 níveis (C -> B -> A)
    const ctxTransitive = await resolveContext(store, [contractB.module], { noCache: true });
    expect(ctxTransitive.resolved).toEqual(expect.arrayContaining([contractB.module, contractA.module]));
    expect(ctxTransitive.depth_max).toBe(2);

    const formattedCtx = formatContextForPrompt(ctxResult);
    expect(formattedCtx).not.toContain('[object Object]');
    expect(formattedCtx).toContain('[INV-001]');
    expect(formattedCtx).toContain('[A-01]');

    const { system, user } = buildPrompt(contractB, { ...ctxResult.deps, __formatted__: formattedCtx });
    expect(system).not.toContain('[object Object]');
    expect(user).not.toContain('[object Object]');
    expect(user).toContain('CONTEXTO DAS DEPENDÊNCIAS');
    expect(user).toContain('[INV-001]');
  });
});

describe('E03 / Bloqueante A e B — apiKey explícita, loadDotEnv em cmdVerify e paridade IDD_MODEL', () => {
  const prevKey        = process.env.ANTHROPIC_API_KEY;
  const prevToken      = process.env.ANTHROPIC_AUTH_TOKEN;
  const prevModel      = process.env.IDD_MODEL;
  const prevFase0Model = process.env.IDD_FASE0_MODEL;

  afterEach(() => {
    if (prevKey !== undefined) process.env.ANTHROPIC_API_KEY = prevKey; else delete process.env.ANTHROPIC_API_KEY;
    if (prevToken !== undefined) process.env.ANTHROPIC_AUTH_TOKEN = prevToken; else delete process.env.ANTHROPIC_AUTH_TOKEN;
    if (prevModel !== undefined) process.env.IDD_MODEL = prevModel; else delete process.env.IDD_MODEL;
    if (prevFase0Model !== undefined) process.env.IDD_FASE0_MODEL = prevFase0Model; else delete process.env.IDD_FASE0_MODEL;
  });

  it('AnthropicProvider aceita { apiKey } explícito e repassa ao SDK, mantendo retrocompatibilidade com client', async () => {
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_AUTH_TOKEN;

    const pWithKey = new AnthropicProvider({ apiKey: 'sk-ant-explicit-test-key' });
    expect((pWithKey as any).client.apiKey).toBe('sk-ant-explicit-test-key');

    const chamadas: any[] = [];
    const fakeClient = {
      beta: {
        messages: {
          create: async (params: any) => {
            chamadas.push(params);
            return { stop_reason: 'end_turn', content: [{ type: 'text', text: '{"ok":true}' }] };
          },
        },
      },
    };
    const pViaOpts = new AnthropicProvider({ client: fakeClient });
    const pDirect  = new AnthropicProvider(fakeClient);
    const req: LlmJsonRequest = {
      system: 'sys', user: 'usr', schemaName: 'test',
      schema: { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'], additionalProperties: false },
    };
    expect(await pViaOpts.completeJson(req)).toEqual({ ok: true });
    expect(await pDirect.completeJson(req)).toEqual({ ok: true });
    expect(chamadas).toHaveLength(2);
  });

  it('cmdVerify carrega .idd/.env via loadDotEnv(root) antes de ler ANTHROPIC_API_KEY', async () => {
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_AUTH_TOKEN;

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'idd-e03-dotenv-'));
    const prevCwd = process.cwd();
    try {
      fs.mkdirSync(path.join(tmpDir, '.idd'), { recursive: true });
      fs.writeFileSync(path.join(tmpDir, '.idd', '.env'), 'ANTHROPIC_API_KEY=sk-ant-from-dotenv-verify\n', 'utf8');
      resetMockDb(path.join(tmpDir, '.idd', 'store.db'));

      process.chdir(tmpDir);
      await cmdVerify([]);

      expect(process.env.ANTHROPIC_API_KEY).toBe('sk-ant-from-dotenv-verify');
    } finally {
      process.chdir(prevCwd);
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('paridade de modelo: IDD_MODEL é respeitado por resolverModelo, AnthropicProvider e generateWithProvider', async () => {
    delete process.env.IDD_FASE0_MODEL;
    process.env.IDD_MODEL = 'claude-custom-test';

    expect(resolverModelo()).toBe('claude-custom-test');

    const chamadas: any[] = [];
    const fakeClient = {
      beta: {
        messages: {
          create: async (params: any) => {
            chamadas.push(params);
            return {
              stop_reason: 'end_turn',
              content: [{
                type: 'text',
                text: JSON.stringify({
                  code: 'export class Mesa { calcularCotas() { return []; } }',
                  tests: 'it("A-01", () => {});',
                  docs: '# Mesa',
                }),
              }],
            };
          },
        },
      },
    };

    const provider = new AnthropicProvider(fakeClient);
    const raw = yaml.load(fs.readFileSync(CALCULAR_COTAS_YML, 'utf8')) as Record<string, unknown>;
    const parsed = parseContract(raw);
    const res = await generateWithProvider(parsed.contract!, {}, provider);

    expect(chamadas).toHaveLength(1);
    expect(chamadas[0].model).toBe('claude-custom-test');
    expect(res.model).toBe('claude-custom-test');
  });

  it('generateWithProvider rejeita JSON string sem campo code com erro claro (sem TypeError)', async () => {
    const provider = new RecordedProvider(['{"tests":"ok","docs":"ok"}']);
    await expect(
      generateWithProvider(
        { intent: 'Validar entrada de usuário', module: 'auth/validate', constraints: ['validar entrada'], acceptance: ['rejeita vazio'] },
        {},
        provider,
      ),
    ).rejects.toThrow(/campo obrigatório "code"/);
  });
});

describe('E03 / Bloqueante C e Limpeza — escopo AST por método em classe coesa multimétodos', () => {
  const MESA_MULTIMETODO = `
    export class Mesa {
      criar(chavePix: string) {
        if (!chavePix) {
          throw new Error('chavePix obrigatória');
        }
        return this;
      }

      calcularCotas() {
        return [];
      }

      fechar(token: string) {
        console.log('fechando com token:', token);
        const r = Math.random();
        return eval('1 + 1') + r;
      }
    }
  `;

  it('sem falso negativo: guarda if/throw no método irmão criar NÃO satisfaz constraint de validação de calcularCotas', () => {
    const intentCalcular: IntentYaml = {
      intent: 'Calcular cotas validando entradas da mesa',
      module: 'racha-conta/mesa-calcular-cotas',
      target_class: 'Mesa',
      target_method: 'calcularCotas',
      constraints: ['validar dados de entrada antes do cálculo'],
      acceptance: ['retorna cotas'],
      language: 'typescript',
    };

    const res = analyzeStatic(MESA_MULTIMETODO, intentCalcular, 'Mesa.ts');
    expect(res.violations.some(v => v.includes('validação de entrada'))).toBe(true);
    expect(res.critical).toBe(true);
  });

  it('sem falso positivo: eval(), Math.random() e console.log(token) no método irmão fechar NÃO contaminam calcularCotas, mas são detectados se estiverem dentro de calcularCotas', () => {
    const intentCalcular: IntentYaml = {
      intent: 'Calcular cotas da mesa sem efeito colateral',
      module: 'racha-conta/mesa-calcular-cotas',
      target_class: 'Mesa',
      target_method: 'calcularCotas',
      constraints: ['soma das cotas igual ao total'],
      acceptance: ['retorna cotas'],
      language: 'typescript',
    };

    const resClean = analyzeStatic(MESA_MULTIMETODO, intentCalcular, 'Mesa.ts');
    expect(resClean.violations).toEqual([]);
    expect(resClean.critical).toBe(false);

    const mesaComViolacaoNoAlvo = `
      export class Mesa {
        calcularCotas(token: string) {
          console.log('token:', token);
          const x = Math.random();
          return eval('x');
        }
        fechar() { return true; }
      }
    `;
    const resDirty = analyzeStatic(mesaComViolacaoNoAlvo, intentCalcular, 'Mesa.ts');
    expect(resDirty.violations).toContain('eval() pode causar injeção de código');
    expect(resDirty.violations).toContain('Math.random() não é seguro para criptografia');
    expect(resDirty.violations).toContain('Token exposto em log');
    expect(resDirty.critical).toBe(true);
  });

  it('findClassMethodInAst não duplica membros nem classe para const X = class X {}', () => {
    const code = `export const Mesa = class Mesa { criar() {} calcularCotas() {} };`;
    const match = findClassMethodInAst(code, 'Mesa', 'criar', 'Mesa.ts');
    expect(match.classFound).toBe(true);
    expect(match.methodFound).toBe(true);
    expect(match.availableClasses).toEqual(['Mesa']);
    expect(match.availableMethods).toEqual(['criar', 'calcularCotas']);
  });
});
