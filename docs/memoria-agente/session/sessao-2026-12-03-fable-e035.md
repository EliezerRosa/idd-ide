# Sessão 2026-12-03 — Protocolo Fable: Entrega E03.5 (Trilha A — R1, R3)

- **Branch:** `feat/fusao-v2-e-honestidade` (PR #75)
- **Escopo atômico:** Entrega **E03.5** de `docs/fable/02-plano.md` (*Unificação da Fonte de Autoridade CLI × ESLint × LSP e Blindagem Fail-Closed IA/GitHub*).
- **Fluxo de governança executado:** `idd-executor` (Rodada 1) → validação independente do coordenador → `idd-revisor` (Fase 2c, Rodada 1: `[ ] Ajustes Necessários` com 3 defeitos bloqueantes + 2 limpezas acopladas) → `idd-executor` (Rodada 2) → validação independente do coordenador → `idd-revisor` (Fase 2c, Rodada 2: **`[x] APROVADA (Selo: ✅ implementado e verificado)`**).

## 1. Alterações Aprovadas (`arquivo:linha`)
- **R1 — Bijeção `.intent.yaml` ↔ TSDoc (`INV-AUTH-01`):**
  - `cli/src/lib/tsdocSync.ts` (`:87-159, 161-236, 278-391`) + integração em `cli/src/commands/verify.ts:17, 1109-1118` (capturando inclusive blocos TSDoc adulterados posicionados entre `@Intent(...)` e a assinatura, com e sem `public`).
  - `cli/src/commands/verify.ts:1368-1379`: `findRecursive` ignora `project.intent.yaml` e `IGNORED_VERIFY_DIRS`.
- **R1 — Correção estrutural e anti-bypass no LSP:**
  - `extensions/idd-core/src/lsp/tsDiagnostics.ts:68-174, 192-210, 300-343, 385-576` e `extensions/idd-core/src/lsp/server.ts:51-80, 210-254`: receptor `this` obrigatório, normalização `Classe.campo`, bloqueio de mutações quando `allowed_fields: []` em v2, vínculo sem decorator `@Intent`, fix `rootUri` Windows via `fileURLToPath`, rejeição de decorators anônimos e prevalência do contrato v2 + erro `idd.unknown-intent-decorator` quando `@Intent` é inexistente ou divergente.
- **R3 — `review.ts` fail-closed + disco + classe coesa + CI fail-closed:**
  - `cli/src/commands/review.ts:36, 62-70, 101-176, 256-334, 345-753`: leitura direta de `.intent.yaml` sem `.idd/store.db` efêmero, resolução coesa (`Mesa.ts`) com `analyzeStatic` + `verificarCercaMutacao` + `verificarSincroniaTsdoc`, e `reviewSemantic` estritamente *fail-closed* (`status: 'unknown'`, `score: 0`, exit 1).
  - `.github/workflows/idd-verify.yml:43-62`: execução da raiz do repo + `--semantic-required`.
  - `.github/workflows/idd-review.yml:40-43, 94-97, 110-128`: propagação de `--semantic-required` e mapeamento *fail-closed* (`❓ Inconclusivo` e `else` → `outcome=unknown`, nunca `else → ok`).
- **R3 — Zero legados LLM em comandos CLI:**
  - `capture.ts`, `diff.ts` (com exibição `inconclusivo (fail-closed)` em `:435-501`), `migrate.ts`, `suggest.ts`, `review.ts`, `init.ts` (`:7, 92, 236`) e `index.ts:30, 165` — todos sem `fetch(`, `api.anthropic.com`, `callClaude` ou `'claude-sonnet-5'`, usando `LlmProvider` + `resolverModelo()`/`MODELO_PADRAO`.
- **Testes:** `cli/src/__tests__/authority-failclosed.test.ts` (**17 testes**, incluindo E2E real sobre `extensions/idd-core/dist/lsp/server.js --stdio`).

## 2. Verificações Reais (Rodada 2, exit code 0)
- `cd extensions/idd-core; npm run build`: `tsc -p ./` + `dist/extension.js` (954.8 kb) + `dist/lsp/server.js` (10.0 mb).
- `cd cli; npx tsc --noEmit; npm run build`: 0 erros, `dist/index.js` (1.9 mb).
- `cd cli; npx vitest run src/__tests__/authority-failclosed.test.ts src/__tests__/ci.test.ts src/__tests__/review.test.ts`: **3 arquivos / 85 testes passando** (17/17 E03.5).
- `cd cli; npm test`: **42 arquivos / 1.145 testes passando** (58.39s).
- `node cli/dist/index.js dictionary check --strict`: 18 termos, 0 avisos.
- `node cli/dist/index.js verify --project`: 141 arquivos, 0 violações (`G-ARCH-02` intacto).
- `node cli/dist/index.js verify --fail-on=critical` (raiz): 15 intenções, 0 drifts críticos.
- `node cli/dist/index.js fase0 gate1 racha-conta` & `gate2 racha-conta`: ambos verdes.

## 3. Próximo Passo (Aguardando Autorização Explícita)
- **`E04`** (Trilha B — Domínio Canônico Racha de Conta Pix + Livro de Recusas, desbloqueando `E05` completa) ou seguir na Trilha A pura (**`E06`** SHALA Deep ou **`E07`** DAV + Fé Bayesiana).
