# Sessão 2026-11-28 — Protocolo Fable: Entrega E03 (I3, I4, I6, I13)

- **Branch:** `feat/fusao-v2-e-honestidade` (PR #75)
- **Escopo atômico:** Entrega **E03** de `docs/fable/02-plano.md` (*Correção do Gerador LLM e Resolução Coesa no Verificador*).
- **Fluxo de governança executado:** `idd-executor` (Fase 2b, Rodada 1) → validação independente do coordenador → `idd-revisor` (Fase 2c, Rodada 1: `[ ] Ajustes Necessários` com 4 defeitos bloqueantes + 2 limpezas) → `idd-executor` (Rodada 2) → validação independente do coordenador → `idd-revisor` (Fase 2c, Rodada 2: **`[x] APROVADA (Selo: ✅ implementado e verificado)`**).

## 1. Alterações Aprovadas (`arquivo:linha`)
- `cli/src/lib/llm/anthropic.ts:5, 8-10, 17-40` e `cli/src/lib/llm/index.ts:2, 7`:
  - Unificado `resolverModelo(env = process.env)` (`IDD_FASE0_MODEL ?? IDD_MODEL ?? MODELO_PADRAO`, `'claude-opus-5-5'`).
  - Adicionado `AnthropicProviderOptions` (`{ apiKey?, client? }`) retrocompatível com `ClienteMensagens`, repassando `apiKey` explícita ao SDK da Anthropic.
- `cli/src/commands/generate.ts:6, 34-43, 63-101, 113-394, 544-550`:
  - Eliminados `callClaude`, `fetch(` direto para `api.anthropic.com` e `'claude-sonnet-5'`.
  - Parsing canônico `@idd/core` (`parseContract`/`validateIntent`), `formatConstraint`, `formatAcceptance`, `buildPrompt`, `GENERATION_SCHEMA`, `generateWithProvider` e `escolherProvedor` com `resolverModelo()`.
  - `buildStoreSnapshot(contract)` (`:259-317, :550`) grava `yaml_snapshot` compatível com `Store`/`context.ts` (`depends_on` em snake_case, `constraints`/`acceptance` como `string[]` e metadados v2), eliminando regressão de `[object Object]` na resolução transitiva de dependências.
- `cli/src/commands/verify.ts:10, 57-66, 121-302, 429-856, 893-1088`:
  - Resolução coesa por classe/agregado (`resolveCodeFile`, `resolveTestFiles` com 5º parâmetro opcional `targetClass`, `findClassMethodInAst` com `inspectedClasses` deduplicando `const X = class X {}`).
  - `analyzeStatic` migrado de regex para TypeScript Compiler API AST (`findTargetAstNodes` + `analyzeStaticTypeScript`), escopado ao nó da classe/método alvo em arquivos coesos multimétodos (zero falsos positivos em comentários, rejeição de `throw` solto/`if (true)`/`JSON.parse`, isolamento sem falso negativo nem falso positivo entre métodos irmãos); fallback Python sem comentários `#`.
  - `verifySemantic` via `LlmProvider` (`SEMANTIC_VERIFY_SCHEMA`), fail-closed (`status: 'unknown'`), repassando `{ apiKey: opts.apiKey }` ao `AnthropicProvider`, e `loadDotEnv(root)` adicionado em `cmdVerify` (`:996`).
- `cli/src/__tests__/verify-generate.test.ts:1-852`:
  - 25 testes reais cobrindo I3, I4, I6, I13, os 8 contratos reais de `fase0/racha-conta/contratos/`, round-trip `Store` → `resolveContext` (1 e 2 níveis) → `formatContextForPrompt` → `buildPrompt`, `AnthropicProvider({ apiKey })`, `.idd/.env` em `cmdVerify`, paridade `IDD_MODEL` e isolamento AST em `Mesa`.
- Documentação Fable: `docs/fable/02-plano.md:29, 150-170` (veredito formal + 6 limitações residuais conhecidas) e `docs/fable/log-execucao.md:96-175`.

## 2. Verificações Reais (Rodada 2, exit code 0)
- `cd cli; npx tsc --noEmit` — 0 erros.
- `cd cli; npm run build` — `dist/index.js 1.8mb`, 120ms.
- `cd cli; npx vitest run src/__tests__/verify-generate.test.ts` — **25/25 testes passando**.
- `cd cli; npm test` — **41 arquivos / 1.128 testes passando** (57.00s).
- `node cli/dist/index.js dictionary check --strict` — 18 termos, 0 avisos.
- `node cli/dist/index.js verify --project` — 138 arquivos analisados, 0 importações ilegais.
- `node cli/dist/index.js fase0 gate1 racha-conta` & `gate2 racha-conta` — ambos verdes.

## 3. Limitações Residuais Registradas (`docs/fable/02-plano.md:164-170`)
1. AST intraprocedural sem taint tracking/interprocedural (aliasing de `eval`, `console['log']`, tautologias não literais, funções vazias `validate*`).
2. `analyzeStatic` cobre 5 categorias heurísticas; invariantes matemáticas (`INV-001`..`INV-005`) pertencem à E05 (`fast-check` + Z3).
3. Fallback regex em não-TS/JS (`stripPythonComments` não trata `"""..."""` multilinha com `#`; regex `//` pode truncar URLs em literais).
4. Nuance de `ANTHROPIC_AUTH_TOKEN` exclusivo em `cmdVerify --semantic` (repassado como `{ apiKey }` em vez de `authToken`).
5. `cmdGenerate` continua gravando 1 arquivo por contrato sem merge AST em classe existente.
6. Comandos fora do escopo da E03 (`capture.ts`, `diff.ts`, `--help` em `index.ts:164`) ainda preservam referências legadas a `fetch`/`claude-sonnet-5`.

## 4. Próximo Passo (Aguardando Autorização Explícita)
- **Entrega E04:** Implementação canônica do domínio Racha de Conta Pix (`fase0/racha-conta/src/{types,Mesa,Pagamento,index}.ts` + migração de `cli/src/__tests__/livro-de-recusas.test.ts` para o rodízio alfabético contínuo e validação `@idd/eslint-plugin`).
