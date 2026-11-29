# Log de Execução — IDD Fase 2b (Protocolo Fable)

Este documento registra faticamente cada comando executado, alteração de arquivo e validação durante a implementação das entregas da Fase 2b.

---

## Entrega E01: Integridade Criptográfica e Procedência de Decisões Humanas (I10)

- **Início:** 2026-11-01T16:35:00Z
- **Conclusão:** 2026-11-01T16:58:00Z
- **Status:** Concluído com sucesso (Aprovado no Gate E01)

### 1. Arquivos Modificados e Criados:
- `cli/src/lib/fase0/casos.ts`:
  - Implementada função de hash canônico `calcularHashDecisao({ id, texto, escolha, autor, data })` com SHA-256 (`node:crypto`).
  - Implementada extração canônica de componentes semânticos e criptográficos `extrairComponentesDecisao`.
  - Atualizada interface `Decisao` com campos canônicos (`autor`, `data`, `hash`, `hashCalculado`, `hashValido`).
  - Implementadas funções de carimbo idempotente `carimbarDecisaoLinha` e `carimbarDecisoesTexto`.
  - Atualizado template `CAB_DECISOES` para exigir procedência e SHA-256 canônico.
- `cli/src/lib/fase0/gate1.ts`:
  - Critério `(c)` atualizado para exigir determinismo criptográfico: reprova com exit code != 0 e indicação exata de linha e ID caso qualquer decisão `[x]` não possua hash, não declare autoria ou apresente divergência de hash (adulteração).
- `cli/src/commands/fase0.ts`:
  - Adicionado subcomando `idd fase0 carimbar <caso> [--autor=...]` para carimbar decisões em lote.
  - Integrado status de integridade das decisões em `idd fase0 status`.
- `cli/src/lib/fase0/aplicar.ts` e `cli/src/lib/fase0/loop2.ts`:
  - Registro automático de decisões respondidas/aprovadas com carimbo SHA-256 e autor ("Eliézer Rosa").
- `fase0/racha-conta/decisoes.md`:
  - Carimbadas todas as 53 decisões aprovadas com autor `Eliézer Rosa` e respectivos hashes SHA-256 canônicos.
- `cli/src/__tests__/decisoes-crypto.test.ts`:
  - Criada suíte de testes com 16 asserções cobrindo cálculo determinístico, efeito avalanche de 1 bit em todos os campos, validação das 53 decisões reais, prova de reprovação do Gate 1 por mutação de 1 bit em D-001 e D-022, e rejeição de hashes forjados ou decisões sem hash.
- `cli/src/__tests__/fase0-gate.test.ts`:
  - Atualizada asserção pontual de decisão marcada para incluir autor e hash canônico correspondente.
- `cli/package.json`:
  - Configurado `--testTimeout=15000` no script de teste para estabilidade sob concorrência de 38 workers no Windows.

### 2. Comandos Executados e Resultados:
1. **Build do CLI:**
   - Comando: `npm run build` em `cli/`
   - Saída: `dist/index.js 1.8mb` (concluído em ~200ms, exit code 0).
2. **Carimbo em Lote das Decisões:**
   - Comando: `node cli/dist/index.js fase0 carimbar racha-conta`
   - Saída: `✓ 53 decisão(ões) carimbada(s) com SHA-256 canônico e autor "Eliézer Rosa" em fase0\racha-conta\decisoes.md` (exit code 0).
3. **Teste Criptográfico Dedicado:**
   - Comando: `npx vitest run src/__tests__/decisoes-crypto.test.ts`
   - Saída: 1 test file passed, 16 passed de 16 testes (exit code 0).
4. **Comando de Gate E01 Canônico (`02-plano.md`):**
   - Comando: `cd "c:\IDE IDD Claude-VS Code\idd-ide\cli"; npm run build; npx vitest run src/__tests__/decisoes-crypto.test.ts; node dist/index.js fase0 gate1 racha-conta`
   - Saída:
     - Build: 0 erros
     - Vitest: 16 passed de 16
     - Gate 1:
       ```
       Gate 1
       ✓ (a) intencoes.md e invariantes.md sem erros do lint — nenhum erro
       ✓ (b) toda invariante tem id, tipo válido e enunciado testável — 5 invariante(s) válida(s)
       ✓ (c) decisões íntegras (SHA-256), com autoria declarada e nenhuma bloqueante em aberto — 53 decisão(ões) com SHA-256 íntegro; nenhuma bloqueante em aberto
       ✓ (d) pelo menos 1 intenção e 1 invariante — 7 intenção(ões), 5 invariante(s)
       ⚠ (e) (consultivo) SHALA não detecta interpretações concorrentes — 8 interpretações estimadas (3 bits)
       Gate 1 verde
       ```
     - Exit code: 0.
5. **Suíte Completa de Regressão do CLI:**
   - Comando: `npm --prefix cli test`
   - Saída: `Test Files 38 passed (38), Tests 1075 passed (1075)` (exit code 0). Zero regressões.

---

## Entrega E02: Desambiguação do Extrator AST e Suporte a Getters/Setters (I11, I12)

- **Execução:** 2026-11-01T20:16:00Z até 2026-11-01T20:26:00Z (auditoria Fase 2c aprovada em 2026-11-01T20:30:00Z; consolidado em `idd-ide/docs/fable/` em 2026-11-25)
- **Status:** Concluído e Aprovado (`[x] APROVADA`)

### 1. Arquivos Modificados e Criados:
- `cli/src/lib/fase0/astGraph.ts`: Módulo canônico via TypeScript Compiler API com `GraphNode` (`Class | Method | Accessor | Property`), `GraphEdge` (`CALLS | READS | WRITES | EXTENDS`), captura de `ts.isGetAccessorDeclaration` (`READS`, zero mutações) e `ts.isSetAccessorDeclaration` (`WRITES`), travessia pura de raio de impacto `computeBlastRadius(nodeId, graph)` e extração de subgrafo podado `extractSubGraph(targetId, graph, k = 1)`.
- `cli/src/lib/fase0/graphify.ts` e `cli/src/lib/fase0/astMutationExtractor.ts`: Shims de retrocompatibilidade com `@deprecated` reexportando `astGraph.ts`.
- `cli/src/lib/mutationFence.ts`: Conexão direta das arestas `'WRITES'` do `astGraph` à contenção por `allowed_fields` (`INV-UI-04`), `read_only_fields` (`INV-ENCAP-01`) e mutação dinâmica (`INV-UI-05`).
- `cli/src/commands/fase0.ts` e `cli/src/lib/inspect.ts`: Atualização das importações e subcomando `ast-graph` (mantendo alias depreciado `graphify`).
- `cli/src/__tests__/ast-graph.test.ts`, `cli/src/__tests__/ast-graph-accessors.test.ts` e `cli/src/__tests__/graphify.test.ts`: 28 novos testes E02 cobrindo os 3 getters reais (`pedidoPath`, `respostaPath`, `port`), `READS` vs `WRITES`, contenção na cerca, `computeBlastRadius`, `extractSubGraph` e benchmark síncrono `< 50ms`.

### 2. Resultados Validados:
- `npx tsc --noEmit` (em `cli/`): exit 0, 0 erros.
- `npm run build` (em `cli/`): exit 0, `dist/index.js` gerado.
- `npx vitest run src/__tests__/ast-graph.test.ts src/__tests__/ast-graph-accessors.test.ts`: 28/28 testes passando.
- Suíte completa do CLI: **40 arquivos / 1.103 testes passando**, 0 falhas.

---

## Reconciliação Documental e Parecer v2 (2026-11-25)

- **Parecer reescrito:** criado `docs/PARECER-GENEALOGIA-E-CONVERGENCIAS-2026-11-25.md` com correções bibliográficas (EARS atribuído a Mavin et al., 2009; Volere a S. & J. Robertson; referências formais), enxugamento genealógico, análise de *spec rot*/MDA, limites da tese de código regenerável, modelo de ameaça agêntico local vs. servidor, limites de AST em TypeScript, matriz comparativa calibrada por maturidade e agenda experimental falsificável.
- **Reconciliação contra o código duro:** atualizados `README.md`, `docs/ROADMAP.md`, `docs/ARCHITECTURE.md`, `docs/DOMAIN.md`, `docs/CLI.md` e `paradigma/00-canone/AFIRMACOES.md` (`A5`).
- **Gates de autogovernança:** `dictionary check --strict` (0 avisos, exit 0) e `verify --project` (137 arquivos, 0 importações ilegais, exit 0).

---

## Entrega E03: Correção do Gerador LLM e Resolução Coesa no Verificador (I3, I4, I6, I13)

- **Execução:** Rodada 1 (`2026-11-29T00:28:38Z`–`00:46:30Z`) + Rodada 2 pós-auditoria (`2026-11-29T00:56:26Z`–`01:03:00Z`)
- **Status:** `[x] APROVADA` na Fase 2c — Rodada 2 (`2026-11-29T01:08:00Z`, selo `✅ implementado e verificado` em `docs/fable/02-plano.md`)

### 1. Arquivos Modificados e Criados:
- `cli/src/lib/llm/index.ts:2-7`:
  - Re-exportado `MODELO_PADRAO` (`'claude-opus-5-5'`) junto a `AnthropicProvider` e `ManualProvider`.
- `cli/src/commands/generate.ts`:
  - Eliminados `callClaude`, `fetch` direto para `api.anthropic.com` e toda referência ao modelo inexistente `'claude-sonnet-5'`.
  - Integrado à camada centralizada `cli/src/lib/llm/` (`escolherProvedor`, `LlmProvider`, `AguardandoRespostaManual`, `MODELO_PADRAO`) e ao parser canônico `@idd/core` (`parseContract` / `validateIntent`).
  - Exportados `GENERATION_SCHEMA` (`:34-43`), `formatConstraint` (`:63-78`), `formatAcceptance` (`:80-100`), `buildPrompt` (`:195-261`) e `generateWithProvider` (`:280-319`).
  - `buildPrompt` serializa canonicamente `target_class`, `target_method`, `behavioral_contract.visibility`, `allowed_fields`, `read_only_fields`, `constraints` (`[ID] (type, severity): description`) e `acceptance` (`[ID] DADO ... | QUANDO ... | ENTÃO ...`), suportando contratos v1 e v2 com zero `[object Object]` e sem emitir `{ "__formatted__": "" }` quando não há dependências.
  - `cmdGenerate` (`:323-497`) preserva `--dry-run`, trata `AguardandoRespostaManual` graciosamente, envia todas as chamadas por `LlmProvider.completeJson` com JSON Schema e grava strings formatadas em `store.setConstraints` (`:479`).
- `cli/src/commands/verify.ts`:
  - Implementados e exportados `resolveCodeFile` (`:120-174`) e `findClassMethodInAst` (`:176-301`) para resolução coesa por `target_class` (`../src/<Classe>.ts`, `fase0/<mod>/src/<Classe>.ts`, `src/<mod>/<Classe>.ts`, `src/<Classe>.ts`, `<dir>/<Classe>.ts`) com fallback legado (`<dir>/<sub>.ts`, `src/<mod>/<sub>.ts`) e verificação determinística via AST TypeScript da existência da classe e do método alvo em `cmdVerify` (`:955-965`).
  - Atualizado `resolveTestFiles` (`:686-734`) com 5º parâmetro opcional `targetClass?: string` para localizar testes da classe coesa (`__tests__/<Classe>.test.ts`, `src/__tests__/<Classe>.test.ts`, `test/<Classe>.test.ts`).
  - Substituído `analyzeStatic` (`:663-682`, via `analyzeStaticTypeScript` `:429-598`) de regex cru por travessia AST oficial (`ts.createSourceFile`), eliminando falsos positivos em comentários (`// TODO`, `// SELECT *`, `// eval()`, `// console.log(password)`, `// Math.random()`), detectando padrões proibidos apenas em nós AST executáveis e exigindo controle de fluxo condicional real (`ts.isIfStatement` com guarda não trivial contendo `ThrowStatement` ou `ReturnStatement` de rejeição/erro, ou chamada real `validate*`/`isValid*`/`assert*`/`parse*`/`safeParse*`) para satisfazer constraints de validação; mantido fallback limpo com remoção de comentários `#` para Python (`:600-661`).
  - Migrado `verifySemantic` (`:771-856`, com `SEMANTIC_VERIFY_SCHEMA` `:56-65`) para `LlmProvider` (`AnthropicProvider` ou provedor injetável), eliminando `fetch` cru e `claude-sonnet-5`, preservando semântica fail-closed (`status: 'unknown'`) e serialização estruturada sem `[object Object]`.
  - Preservados integralmente todos os exports anteriores e as asserções de integração em `verify.ts:861`, `:988`, `:1011` e `:1204`.
- `cli/src/__tests__/verify-generate.test.ts`:
  - Criada suíte dedicada com 17 testes reais cobrindo `I3`, `I4`, `I6` e `I13`, incluindo leitura dos 8 contratos reais em `fase0/racha-conta/contratos/` (com verificação nominal de `INV-001..INV-005`, `C-01`, `C-02`, `A-01`), injeção de `RecordedProvider`/`LlmProvider`, resolução coesa de `Mesa.ts`, detecção AST de métodos/comentários/validação e `verifySemantic` fail-closed.

### 2. Comandos Executados e Resultados:
1. **Primeira verificação de tipos (`npx tsc --noEmit` em `cli/`):**
   - Falhou (exit 1) por narrowing de união `IntentContract | IntentYaml` em `cli/src/commands/verify.ts:789-790`.
   - Corrigido narrowing explícito (`'target_class' in intent` / `'target_method' in intent`) em `verify.ts:789-794`.
2. **Smoke test CLI (`node cli/dist/index.js generate ... --dry-run`):**
   - Detectou serialização de `{ "__formatted__": "" }` quando `dependsOn` está vazio; corrigido em `cli/src/commands/generate.ts:215-221` e `:394-412`.
3. **Typecheck, Build e Gate E03 final (pós-correções):**
   - Comando: `cd "c:\IDE IDD Claude-VS Code\idd-ide\cli"; npx tsc --noEmit; if ($LASTEXITCODE -eq 0) { npm run build; npx vitest run src/__tests__/verify-generate.test.ts }`
   - Saída:
     - `tsc --noEmit`: 0 erros, exit code 0.
     - `npm run build`: `dist\index.js 1.8mb`, Done in 223ms, exit code 0.
     - `vitest run src/__tests__/verify-generate.test.ts`: `Test Files 1 passed (1), Tests 17 passed (17)`, Duration 3.08s, exit code 0.
4. **Smoke tests CLI pós-correções (`c:\IDE IDD Claude-VS Code\idd-ide`):**
   - `node cli/dist/index.js verify --project`: 138 arquivos analisados, 0 importações ilegais, exit code 0.
   - `node cli/dist/index.js generate fase0/racha-conta/contratos/Mesa.calcularCotas.intent.yaml --dry-run`: modelo `claude-opus-5-5`, prompt canônico v2 sem `[object Object]` e sem bloco de dependências vazio, exit code 0.
5. **Suíte Completa de Regressão (`npm test` em `cli/`):**
   - 1ª tentativa pós-ajuste (executada em paralelo com o smoke test): 1 timeout transiente de I/O (`src/__tests__/blame.test.ts:95`, 15000ms), 1119/1120 passaram.
   - Re-execução sequencial isolada (`cd "c:\IDE IDD Claude-VS Code\idd-ide\cli"; npm test`): **`Test Files 41 passed (41), Tests 1120 passed (1120)`**, Duration 64.46s, exit code 0. Zero regressões.

### 3. Rodada 2 — Ajustes da Auditoria Fase 2c (4 Bloqueantes + 2 Limpezas Menores)

- **Execução:** 2026-11-29T00:56:26Z até 2026-11-29T01:03:00Z
- **Ajustes aplicados:**
  1. **[Bloqueante D / I4] Snapshot compatível no Store (`cli/src/commands/generate.ts:284-317, :550`):**
     - Criado e exportado `buildStoreSnapshot(contract: IntentContract)` gerando `depends_on` em snake_case, `constraints` e `acceptance` como `string[]` (zero `[object Object]`) e metadados v2 (`target_class`, `target_method`, `behavioral_contract`).
     - `cmdGenerate` agora grava `JSON.stringify(buildStoreSnapshot(contract))` em `store.addVersion` (`:550`).
  2. **[Bloqueante A / I6] `apiKey` explícita em `AnthropicProvider` e `loadDotEnv(root)` em `cmdVerify`:**
     - `cli/src/lib/llm/anthropic.ts:17-37`: `AnthropicProviderOptions` (`{ apiKey?, client? }`) suportado no construtor junto da assinatura legada `ClienteMensagens`, repassando `apiKey` ao SDK `new Anthropic({ timeout, apiKey })`.
     - `cli/src/commands/verify.ts:908`: `verifySemantic` instancia `new AnthropicProvider(opts?.apiKey ? { apiKey: opts.apiKey } : undefined)`.
     - `cli/src/commands/verify.ts:10, :996`: `cmdVerify` importa e invoca `loadDotEnv(root)` antes de ler `ANTHROPIC_API_KEY` / `ANTHROPIC_AUTH_TOKEN`.
  3. **[Bloqueante B / I6] Paridade estrita de `IDD_MODEL`:**
     - `cli/src/lib/llm/anthropic.ts:8-10, :40`: exportada `resolverModelo(env = process.env)` (`IDD_FASE0_MODEL ?? IDD_MODEL ?? MODELO_PADRAO`) e aplicada em `AnthropicProvider.completeJson`.
     - `cli/src/lib/llm/index.ts:2, :7`: re-exportados `resolverModelo` e `AnthropicProviderOptions`.
     - `cli/src/commands/generate.ts:382, :394`: `generateWithProvider` e `cmdGenerate` usam `resolverModelo()`.
  4. **[Bloqueante C / I3+I13] Escopo AST por classe/método alvo em arquivos coesos multimétodos:**
     - `cli/src/commands/verify.ts:429-533, :535-691, :785-805`: adicionado `findTargetAstNodes(sf, targetClass, targetMethod)` e aplicado em `analyzeStaticTypeScript` via `analyzeStatic`, restringindo a travessia AST ao nó do método/classe alvo quando encontrado (mantendo `SourceFile` inteiro para v1 ou alvo ausente).
  5. **[Limpezas Menores]:**
     - `cli/src/commands/generate.ts:323-330, :378`: `parseOutput` normaliza campos ausentes para string vazia e `generateWithProvider` valida `typeof parsed.code !== 'string' || !parsed.code.trim()`.
     - `cli/src/commands/verify.ts:256-286`: `findClassMethodInAst` rastreia `inspectedClasses = new Set<ts.Node>()` evitando duplicação de membros para `const X = class X {}`.
  6. **Novos testes adicionados em `cli/src/__tests__/verify-generate.test.ts:563-851`:**
     - +8 testes cobrindo round-trip real de `Store` + `resolveContext` (1 e 2 níveis) + `formatContextForPrompt` + `buildPrompt`, `AnthropicProvider({ apiKey })`, `cmdVerify` com `.idd/.env`, paridade `IDD_MODEL`, JSON string sem `code`, isolamento AST sem falso negativo/positivo entre métodos irmãos de `Mesa` e não-duplicação em `const Mesa = class Mesa {}`.
- **Comandos executados (sequenciais, sem concorrência de I/O) e saídas reais:**
  1. `cd "c:\IDE IDD Claude-VS Code\idd-ide\cli"; npx tsc --noEmit; if ($LASTEXITCODE -eq 0) { npm run build; npx vitest run src/__tests__/verify-generate.test.ts }`:
     - `tsc --noEmit`: 0 erros, exit code 0.
     - `npm run build`: `dist\index.js 1.8mb`, Done in 146ms, exit code 0.
     - `vitest run src/__tests__/verify-generate.test.ts`: **`Test Files 1 passed (1), Tests 25 passed (25)`**, Duration 2.68s, exit code 0.
  2. `cd "c:\IDE IDD Claude-VS Code\idd-ide\cli"; npm test`:
     - **`Test Files 41 passed (41), Tests 1128 passed (1128)`**, Duration 56.14s, exit code 0. Zero regressões.
  3. `cd "c:\IDE IDD Claude-VS Code\idd-ide"; node cli/dist/index.js dictionary check --strict; node cli/dist/index.js verify --project`:
     - `dictionary check --strict`: 18 termos no dicionário, 0 avisos, exit code 0.
     - `verify --project`: 138 arquivos analisados, 0 importações ilegais, exit code 0.

### 4. Auditoria Independente (Fase 2c — `idd-revisor`):
- **Rodada 1 (`2026-11-29T00:55:00Z`):** `[ ] Ajustes Necessários` — 4 defeitos bloqueantes identificados (D: `yaml_snapshot` no Store; A: `opts.apiKey`/`loadDotEnv`; B: divergência `IDD_MODEL`; C: escopo AST de arquivo inteiro em vez de `targetMethod`) + 2 limpezas menores.
- **Rodada 2 (`2026-11-29T01:08:00Z`):** **`[x] APROVADA (Selo: ✅ implementado e verificado)`** em `docs/fable/02-plano.md:29, 150-170`, com re-validação independente do coordenador (`tsc --noEmit` exit 0, `esbuild` 120ms, `verify-generate.test.ts` 25/25, `npm test` 41 arquivos / 1.128 testes, `dictionary check --strict` 0 avisos, `verify --project` 138 arquivos / 0 violações, `fase0 gate1` e `gate2` verdes) e 6 limitações residuais documentadas explicitamente.
