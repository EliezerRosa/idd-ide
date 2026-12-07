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


---

## Entrega E03.5: Unificação da Fonte de Autoridade (CLI × ESLint × LSP) e Blindagem *Fail-Closed* IA/GitHub (Trilha A — R1, R3)

- **Execução:** Rodada 1 (`2026-12-03T18:29:34Z`–`18:50:00Z`) + Rodada 2 pós-auditoria (`2026-12-03T19:03:24Z`–`19:10:00Z`)
- **Status:** `[x] APROVADA` na Fase 2c — Rodada 2 (`2026-12-03T19:16:00Z`, selo `✅ implementado e verificado` em `docs/fable/02-plano.md`)

### 1. Arquivos Criados e Modificados:
- `cli/src/lib/tsdocSync.ts` *(criado)*:
  - `parseTsDocBlock` (`:87-153`): parser TSDoc alinhado à semântica de `packages/eslint-plugin-idd/src/utils/tsdoc-parser.ts` (`@intent`, `@mutates` com suporte a `nenhum`/`none`/`-`/`—`, `@readonly`, `@invariant`).
  - `verificarSincroniaTsdoc` (`:278-383`): verifica bijeção determinística `.intent.yaml` ↔ TSDoc via `ts.createSourceFile` + `ts.getLeadingCommentRanges` para métodos, acessores (`get`/`set`), construtores e propriedades-função; separa campos próprios da classe alvo conforme `cli/src/lib/fase0/tsdoc.ts:23-32` e emite violações críticas `[INV-AUTH-01]` para `@intent` divergente, `@mutates` fora de `allowed_fields`, campo `read_only_fields` em `@mutates`, `@mutates nenhum` quando `allowed_fields` não é vazio, omissão de `read_only_fields` em `@readonly` e ausência de TSDoc quando `requireTsdoc: true`.
- `cli/src/commands/verify.ts`:
  - Importação (`:17`) e integração de `verificarSincroniaTsdoc` (`:1109-1118`) imediatamente após `verificarCercaMutacao`, marcando `staticCritical = true` e emitindo anotação `::error` em `GITHUB_ACTIONS`; preservadas integralmente todas as linhas verificadas por `dictionary.test.ts` e `project.test.ts`.
- `extensions/idd-core/src/lsp/tsDiagnostics.ts` *(criado — apenas TypeScript + `vscode-languageserver/node` + `@idd/core`, zero importação de `cli/src`)*:
  - `normalizeOwnFields` (`:68-89`) e `toLspContract` (`:91-106`): normalizam campos qualificados (`Classe.campo` → `campo`, ignorando outras entidades) e definem `strictMutationScope = version === '2.0' || Boolean(targetMethod)` para bloquear mutações em contratos somente-leitura (`allowed_fields: []`).
  - `resolveMethodBindings` (`:252-333`): vincula métodos/acessores/construtores/propriedades-função ao contrato `.intent.yaml` via decorator `@Intent(...)` OU por `(target_class, target_method)` sem decorator.
  - `analyzeTypeScriptDiagnostics` (`:340-488`) e `buildTypeScriptCodeLenses` (`:490-519`): exigem receptor raiz `this` (incluindo `(this as any)`, `this!`, `const self = this`, `let s; s = this`), não disparam em `outroObj.campo = 1` nem em leitura unária `!this.campo`, e detectam atribuições, `++`/`--`, `delete`, mutadores de coleção (`push`, `splice`, etc., ignorando colaboradores não-coleção tipados), escritores reflexivos (`Object.assign(this, ...)`, `Reflect.set(this, ...)`) e acessos dinâmicos `this[k] = ...` (`code: 'idd.dynamic-mutation'`, `INV-UI-05`).
- `extensions/idd-core/src/lsp/server.ts`:
  - `uriToFsPath` (`:51-65`) e `onInitialize` (`:75-80`): corrigido bug Windows `rootUri` usando `fileURLToPath` com fallback para `workspaceFolders[0].uri` e `rootPath`.
  - `loadWorkspaceContracts` (`:210-222`), `validateTypeScriptDocument` (`:228-231`) e `onCodeLens` (`:249-254`): conectados a `tsDiagnostics.ts`.
- `cli/src/commands/review.ts`:
  - `ModuleReview['status']` ampliado com `'unknown'` (`:36`); exportados `REVIEW_SEMANTIC_SCHEMA` (`:62-69`) e `reviewSemantic` (`:256-333`) via `LlmProvider` (`AnthropicProvider` ou provedor injetável, `code.slice(0, 16000)`), retornando estritamente `{ score: 0, violations: [...], status: 'unknown' }` em ausência de chave, erro de API ou JSON/score inválido (eliminado *fail-open* `{ score: 100, violations: [] }`).
  - `loadDiskContracts` (`:97-126`) e `findDiskContractsForChange` (`:128-176`) integrados em `analyzeModules` (`:345-585`, mantendo assinatura retrocompatível com 7º parâmetro opcional `opts?: { provider?: LlmProvider }`): lê contratos `.intent.yaml` direto do disco quando o `Store` está vazio (runners efêmeros), resolve arquivos coesos por `target_class` (ex.: `fase0/racha-conta/src/Mesa.ts`) executando `analyzeStatic`, `verificarCercaMutacao` e `verificarSincroniaTsdoc`.
  - `formatPrComment` (`:589-643`) exibe badge `❓` e aviso fail-closed para `status: 'unknown'`; `cmdReview` (`:647-752`) chama `loadDotEnv(root)`, usa `resolverModelo()`, suporta `--semantic-required` e encerra com `process.exit(1)` em análise semântica inconclusiva.
- Eliminação total de `fetch` cru, `api.anthropic.com`, `callClaude` e `'claude-sonnet-5'` em comandos CLI:
  - `cli/src/commands/capture.ts` (`:26-99`, `:149-214`): migrado para `AnthropicProvider` + `CAPTURE_SCHEMA` + `resolverModelo()` + `loadDotEnv(root)`; exportados `buildExpansionPrompt`, `expandIntentWithProvider`, `parseExpansion`, `expandedToYaml`, `cmdCapture`.
  - `cli/src/commands/diff.ts` (`:246-339`, `:343-432`): migrado `llmDiff` para `AnthropicProvider` + `DIFF_SEMANTIC_SCHEMA` + `resolverModelo()` + `loadDotEnv(root)`, retornando `status: 'unknown'` em erro.
  - `cli/src/commands/migrate.ts` (`:120-169`, `:234-265`): migrado `inferIntentFromCode` para `AnthropicProvider` + `MIGRATE_INFER_SCHEMA` + `resolverModelo()` + `loadDotEnv(root)`.
  - `cli/src/commands/suggest.ts` (`:145-190`, `:246-278`): migrado `semanticSuggest` para `AnthropicProvider` + `SUGGEST_SEMANTIC_SCHEMA` + `resolverModelo()` + `loadDotEnv(root)`.
  - `cli/src/commands/init.ts:7, 92` e `cli/src/index.ts:30, 165`: substituído `'claude-sonnet-5'` por `MODELO_PADRAO` (`claude-opus-5-5`).
- `.github/workflows/idd-verify.yml` (`:43-60`):
  - Steps `verify --project`, `dictionary check --strict`, `verify --fail-on=critical`, `verify --semantic --semantic-required --fail-on=critical` e `stats` executam a partir da raiz do repositório (`node cli/dist/index.js ...`, sem `cd cli`).
- `cli/src/__tests__/authority-failclosed.test.ts` *(criado — 15 testes)*:
  - Cobre bijeção `.intent.yaml` ↔ TSDoc (unitário + CLI `idd verify --fail-on=critical` E2E), `review.ts` fail-closed + sem `.idd/store.db` + classe coesa `Mesa.ts`, comandos migrados (`diff`, `capture`, `migrate`, `suggest`), varredura de zero legados em `cli/src/commands/*.ts` e `cli/src/index.ts`, E2E real via JSON-RPC stdio contra `extensions/idd-core/dist/lsp/server.js --stdio` e validação estrutural de `.github/workflows/idd-verify.yml`.

### 2. Comandos Executados e Saídas Reais:
1. **Build de `extensions/idd-core` (`npm run build`):**
   - `tsc -p ./`: exit 0; `dist\extension.js 954.8kb` (332ms); `dist\lsp\server.js 10.0mb` (678ms); `EXT_BUILD=0`.
2. **Primeira execução de `authority-failclosed.test.ts` (antes do ajuste de timeout):**
   - `CLI_TSC=0`, `CLI_BUILD=0` (`dist\index.js 1.9mb`, 221ms), 14/15 testes passaram; 1 timeout (`5000ms` default do `vitest run` sem `--testTimeout`) no teste CLI E2E com dois `spawnSync` (`authority-failclosed.test.ts:210`, 6849ms). Adicionado timeout explícito de `20_000ms` nos 2 testes com processo filho (`authority-failclosed.test.ts:289` e `:665`).
3. **Gate Canônico E03.5 (2ª execução — verde):**
   - Comando: `Set-Location "c:\IDE IDD Claude-VS Code\idd-ide\extensions\idd-core"; npm run build; Set-Location "c:\IDE IDD Claude-VS Code\idd-ide\cli"; npx tsc --noEmit; npm run build; npx vitest run src/__tests__/authority-failclosed.test.ts`
   - Saída: `EXT_BUILD=0`, `CLI_TSC=0`, `CLI_BUILD=0` (`dist\index.js 1.9mb`, 135ms), `Test Files 1 passed (1), Tests 15 passed (15)` (6.84s), `E035_VITEST=0`.
4. **Suíte Completa de Regressão do CLI (`npm test` em `cli/`):**
   - Saída: **`Test Files 42 passed (42), Tests 1143 passed (1143)`**, Duration 55.01s, `NPM_TEST_EXIT=0`. Zero regressões.
5. **Gates de Autogovernança na Raiz do Repositório (`c:\IDE IDD Claude-VS Code\idd-ide`):**
   - `node cli/dist/index.js dictionary check --strict`: 18 termos no dicionário, 0 avisos, `DICT_EXIT=0`.
   - `node cli/dist/index.js verify --project`: 141 arquivos analisados, 0 importações ilegais (`G-ARCH-02` intacto), `PROJECT_EXIT=0`.
   - `node cli/dist/index.js verify --fail-on=critical`: 17 intenções verificadas (1 alinhada, 16 avisos, 0 drifts críticos), `VERIFY_EXIT=0`.
   - `Select-String -Path "cli/src/commands/*.ts","cli/src/index.ts" -Pattern "claude-sonnet-5|api\.anthropic\.com|callClaude|\bfetch\s*\("`: `ZERO_LEGACY_HITS`.

### 3. Rodada 2 — Ajustes da Auditoria Fase 2c (3 Bloqueantes + 2 Limpezas Acopladas)

- **Execução:** 2026-12-03T19:03:24Z até 2026-12-03T19:10:00Z
- **Ajustes aplicados:**
  1. **[Bloqueante A — Anti-Bypass *Fail-Open* no LSP (`extensions/idd-core/src/lsp/tsDiagnostics.ts:192-210, 300-343, 382-406, 540-561`):**
     - `getIntentDecoratorInfo` (`:192-210`): corrigido `if (calleeName !== 'Intent') continue;` (`:205`) rejeitando decorators anônimos (`calleeName === ''`).
     - `resolveMethodBindings` (`:300-343`) e `analyzeTypeScriptDiagnostics` (`:382-406`): quando `@Intent(...)` aponta para contrato inexistente ou divergente do contrato `(target_class, target_method)` do método, prevalece o contrato v2 do método (mantendo 100% da fiscalização de mutações em `this.*`, sem *fail-open*) e emite diagnóstico de erro dedicado `code: 'idd.unknown-intent-decorator'` (`INV-AUTH-01`).
  2. **[Bloqueante B — Captura de TSDoc Entre Decorator e Assinatura (`cli/src/lib/tsdocSync.ts:161-235, 339`):**
     - `extractLeadingTsDoc(code, member, sf)` agora coleta comentários via `ts.getLeadingCommentRanges` a partir de `member.getFullStart()`, cada decorator de `ts.getDecorators(member)`, cada modificador de `ts.getModifiers(member)`, `member.name.getFullStart()` e todos os tokens de cabeçalho de `member.getChildren(sf)` anteriores a `(`, `=`, `{` ou `;` (cobrindo `get`, `set`, `constructor`, `*`), além de `ts.getTrailingCommentRanges` nos decorators/modificadores, com deduplicação por `pos:end` e ordenação por `pos`.
  3. **[Bloqueante C — Output *Fail-Closed* em `.github/workflows/idd-review.yml:40-43, 94-97, 110-128`):**
     - Atualizada descrição do output `review-outcome` (`:42`) para incluir `'unknown'`.
     - `SEMANTIC_FLAG="--semantic --semantic-required"` quando `inputs.semantic == 'true'` (`:94-97`).
     - Extração de `outcome` (`:110-126`): mapeia `❌ Bloqueado` → `drift`, `❓ Inconclusivo` → `unknown`, `⚠ Avisos` → `warn`, `[ "$EXIT_CODE" -eq 0 ] && grep -q "✅ Aprovado"` → `ok`, e fallback `else` → `outcome=unknown` (eliminado `else → ok`).
  4. **[Limpeza Acoplada 1 — `cli/src/commands/verify.ts:1368-1378`]:**
     - `findRecursive` ignora `project.intent.yaml` e diretórios `node_modules`, `dist`, `out`, `.vscode-test` (`IGNORED_VERIFY_DIRS`), alinhado a `review.ts` e `server.ts`.
  5. **[Limpeza Acoplada 2 — `cli/src/commands/diff.ts:435-503` e `cli/src/commands/init.ts:236`]:**
     - `cmdDiff`: quando `semantic && llmResult?.status === 'unknown'`, marca `overallStatus = 'unknown'`, `score = null` (`— (inconclusivo)`) e exibe status `inconclusivo (fail-closed)`.
     - `init.ts:236`: template gerado de `idd-verify.yml` inclui `--semantic-required` na etapa semântica.
  6. **[Novos testes em `cli/src/__tests__/authority-failclosed.test.ts` (+2 testes, total 17/17)]:**
     - Captura de TSDoc adulterado entre `@Intent(...)` e a assinatura (`calcularCotas()` e `public calcularCotas()`);
     - Teste E2E real no servidor LSP compilado (`dist/lsp/server.js --stdio`) com `MesaBypass.ts` (`@Intent('contrato-inexistente')` em `fechar()` e `@Intent('Mesa.fechar')` divergente em `calcularCotas()`), comprovando `idd.unknown-intent-decorator` + manutenção integral de `idd.readonly-mutation` e `idd.unauthorized-state-mutation`;
     - Validação estrutural de `.github/workflows/idd-review.yml` (YAML válido, `--semantic-required`, `❓ Inconclusivo` → `outcome=unknown`, `[ "$EXIT_CODE" -eq 0 ] && ✅ Aprovado` e `else → outcome=unknown`).
- **Comandos executados (sequenciais, sem concorrência de I/O) e saídas reais:**
  1. `cd "c:\IDE IDD Claude-VS Code\idd-ide\extensions\idd-core"; npm run build; cd "..\cli"; npx tsc --noEmit; npm run build; npx vitest run src/__tests__/authority-failclosed.test.ts src/__tests__/ci.test.ts src/__tests__/review.test.ts`:
     - `EXT_BUILD=0` (`tsc -p ./`, `dist\extension.js 954.8kb`, `dist\lsp\server.js 10.0mb`).
     - `CLI_TSC=0`, `CLI_BUILD=0` (`dist\index.js 1.9mb`, 207ms).
     - `FOCUSED_VITEST=0`: **`Test Files 3 passed (3), Tests 85 passed (85)`** (8.42s — 17/17 `authority-failclosed.test.ts`, 29/29 `ci.test.ts`, 39/39 `review.test.ts`).
  2. `cd "c:\IDE IDD Claude-VS Code\idd-ide\cli"; npm test`:
     - **`Test Files 42 passed (42), Tests 1145 passed (1145)`**, Duration 58.69s, `NPM_TEST_EXIT=0`. Zero regressões.
  3. `cd "c:\IDE IDD Claude-VS Code\idd-ide"; node cli/dist/index.js dictionary check --strict; node cli/dist/index.js verify --project; node cli/dist/index.js verify --fail-on=critical`:
     - `dictionary check --strict`: 18 termos, 0 avisos, `DICT_EXIT=0`.
     - `verify --project`: 141 arquivos analisados, 0 importações ilegais, `PROJECT_EXIT=0`.
     - `verify --fail-on=critical`: 15 intenções verificadas (os 2 `project.intent.yaml` filtrados; 1 alinhada, 14 avisos, 0 drifts críticos), `VERIFY_EXIT=0`.

### 4. Auditoria Independente (Fase 2c — `idd-revisor`):
- **Rodada 1 (`2026-12-03T19:02:00Z`):** `[ ] Ajustes Necessários` — 3 defeitos bloqueantes identificados (A: bypass *fail-open* no LSP via `@Intent` inexistente/anônimo; B: bypass na bijeção `.intent.yaml`↔TSDoc quando bloco fica entre decorator e assinatura; C: output *fail-open* `outcome=ok` e ausência de `--semantic-required` em `.github/workflows/idd-review.yml`) + 2 limpezas acopladas (`verify.ts` ignorar `project.intent.yaml`; `diff.ts` inconclusivo e `init.ts` `--semantic-required`).
- **Rodada 2 (`2026-12-03T19:16:00Z`):** **`[x] APROVADA (Selo: ✅ implementado e verificado)`** em `docs/fable/02-plano.md:37, 226-249`, com re-validação independente do coordenador (`extensions/idd-core` build exit 0, `cli` `tsc --noEmit` + build exit 0, `authority-failclosed + ci + review` 85/85 sendo 17/17 E03.5, `npm test` 42 arquivos / 1.145 testes, `dictionary check --strict` 0 avisos, `verify --project` 141 arquivos / 0 violações, `verify --fail-on=critical` 15 intenções / 0 drifts, `fase0 gate1` e `gate2` verdes) e 7 limitações residuais documentadas explicitamente.

---

## Entrega E04: Implementação Canônica do Domínio Racha de Conta Pix e Saneamento do Livro de Recusas (Trilha B — I1, I2)

- **Execução:** 2026-12-03T19:40:24Z até 2026-12-03T19:56:00Z
- **Status:** Implementada e validada localmente (aguardando auditoria Fase 2c do `idd-revisor`)

### 1. Arquivos Criados e Modificados:
- `fase0/racha-conta/src/types.ts` *(criado — 133 linhas)*:
  - Tipos canônicos alinhados a `fase0/racha-conta/modelo/dominio.mmd` e `modelo/estados.yaml`: `EstadoMesa` (`'Aberta' | 'Fechada'`, `:5`, D-044), `EstadoPagamento` (`'Pendente' | 'Confirmado'`, `:8`, D-045), `Participante` (`:11-15`), `ItemConsumido` (`:18-24`), `Consumo` (`:27-30`), `Cota` (`:33-39`), `CobrancaPix` (`:42-48`), `CriarMesaParams` (`:51-57`), `RegistrarItemConsumidoParams` (`:60-66`), `RegistroItemConsumidoResultado` (`:69-72`).
  - `RegistroEntidadesMesa` (`:79-133`): colaborador em memória que encapsula as entidades filhas associadas (`Participante`, `ItemConsumido`, `Consumo`) mantendo correspondência 1-a-1 entre os 5 atributos próprios de `Mesa` e `dominio.mmd`, sempre retornando cópias defensivas (`ReadonlyArray<T>`) para satisfazer `no-exposed-mutable-state` (`[INV-ENCAP-02]`).
  - **Observação técnica transparente:** em `dominio.mmd`, `Mesa` possui 5 colunas próprias (`id`, `responsavel_id`, `chave_pix`, `taxa_servico_percentual`, `fechada_em`), e os contratos `Mesa.incluirParticipante` (`allowed_fields: [Participante]`) e `Mesa.registrarItemConsumido` (`allowed_fields: [ItemConsumido, Consumo]`) referenciam entidades filhas e não atributos próprios de `Mesa`. O isolamento em `RegistroEntidadesMesa` preserva a modelagem relacional do MER e a bijeção com `tsdocSync.ts` (`@mutates nenhum`), observando-se que a análise AST estática (`mutationFence.ts`, `@idd/eslint-plugin` e LSP) trata campos colaboradores não-coleção como opacos e não fiscaliza mutações internas ocorridas dentro dos métodos do colaborador.
- `fase0/racha-conta/src/Mesa.ts` *(criado — 636 linhas)*:
  - Funções puras de domínio: `normalizarNomeParticipante` (`:18-20`, D-026), `compararNomesAlfabeticamente` (`:23-27`, D-022), `calcularTaxaComercialCentavos` (`:64-86`, aritmética inteira exata em `BigInt` com arredondamento comercial *half-up* D-035: `(2n * numerador + den) / (2n * den)`), `calcularCrc16CcittFalse` (`:89-103`, polinômio `0x1021`, inicial `0xFFFF`), `montarBrCodePix` (`:136-162`, payload EMVCo/BR Code com campo `6304` + CRC-16).
  - Classe `Mesa` (`:164-636`) com os 5 campos próprios de `dominio.mmd` (`:165-169`), getters seguros (`:186-204`), e os **6 métodos contratados** com blocos TSDoc em bijeção exata com `contratos/*.intent.yaml`:
    1. `Mesa.criar` (`:206-239`, `TN-01`, `@mutates nenhum`);
    2. `Mesa.incluirParticipante` (`:241-282`, `TN-02`, `@mutates nenhum`, `@readonly fechada_em`, D-026/D-030/D-031);
    3. `Mesa.registrarItemConsumido` (`:284-357`, `TN-03`, `@mutates nenhum`, `@readonly fechada_em`, `INV-003`/`INV-004`, D-022/D-030/D-031);
    4. `Mesa.calcularCotas` (`:359-495`, `TN-04`, `@mutates nenhum`, `@readonly taxa_servico_percentual`, `INV-001`/`INV-002`/`INV-005`, rodízio alfabético contínuo D-002/D-022/D-032/D-035/D-036/D-039);
    5. `Mesa.fechar` (`:497-519`, `TN-05`, `@mutates fechada_em`, D-031/D-037/D-040);
    6. `Mesa.gerarCobrancaPix` (`:521-566`, `TN-06`, `@mutates nenhum`, `@readonly fechada_em, chave_pix`, `INV-005`, D-015/D-041).
  - Helpers de consulta/verificação: `subtotalItensCentavos` (`:569-571`), `taxaServicoCentavos` (`:574-576`), `totalComTaxaCentavos` (`:579-581`), `obterCotaParticipante` (`:587-596`), `validarInvarianteSomaZero` (`:599-613`), `estaTotalmenteQuitada` (`:619-635`, D-044).
- `fase0/racha-conta/src/Pagamento.ts` *(criado — 127 linhas)*:
  - Classe `Pagamento` (`:17-127`) com os 6 campos de `dominio.mmd` (`:18-23`), getters `estado`/`estaConfirmado` (`:40-46`) e os **2 métodos contratados**:
    1. `Pagamento.enviarComprovante` (`:48-97`, `TN-07`, `@mutates nenhum`, D-027/D-028/D-041);
    2. `Pagamento.confirmar` (`:99-126`, `TN-08`, `@mutates confirmado_em`, `@readonly comprovante_url`, D-024/D-045).
- `fase0/racha-conta/src/index.ts` *(criado — 29 linhas)*: re-exportações canônicas de `types.ts`, `Mesa.ts` e `Pagamento.ts`.
- `fase0/racha-conta/src/__tests__/Mesa.test.ts` *(criado — 13 testes)* e `fase0/racha-conta/src/__tests__/Pagamento.test.ts` *(criado — 3 testes)*: cobertura nominal `[A-01]` para todos os 8 contratos, `INV-001`..`INV-005`, casos de borda das decisões e vetor CRC-16/CCITT-FALSE (`'123456789' -> '29B1'`).
- `cli/src/__tests__/livro-de-recusas.test.ts` *(modificado)*:
  - Removido o import legado de `paradigma/40-evidencias/apps-exemplos/racha_conta_pix/domain_rules.ts` (`I2`) e substituído por `../../../fase0/racha-conta/src/index.ts` (`:7`).
  - Preservadas 100% intocadas as Recusas #1 a #6 (`:20-273`).
  - Atualizada a suíte de Soma Zero (`:286-496`): 50 mesas semeadas (`mulberry32`) validadas em `Mesa` canônica (`INV-001`, `INV-002`, `INV-005`), recusa de divergência de 1 centavo (`:352-373`), prova explícita de divergência contra o algoritmo rejeitado de maior resto (`:375-427`, D-002/D-022/D-032/D-035/D-036) e fluxo ponta-a-ponta `Mesa` + `Pagamento` (`:429-495`).

### 2. Comandos Executados (Sequenciais) e Saídas Reais:
1. **Typecheck, Build e Gate Canônico E04 (`cli/`):**
   - Comando: `Set-Location "c:\IDE IDD Claude-VS Code\idd-ide\cli"; npx tsc --noEmit; npm run build; npx vitest run src/__tests__/livro-de-recusas.test.ts`
   - Saída: `CLI_TSC=0`, `CLI_BUILD=0` (`dist\index.js 1.9mb`, 136ms), `Test Files 1 passed (1), Tests 10 passed (10)` (12.02s), `RECUSAS_EXIT=0`.
2. **Typecheck `--strict` e Testes Unitários de Aceite (`fase0/racha-conta/src/`):**
   - `npx tsc --noEmit --strict --target ES2022 --module NodeNext --moduleResolution NodeNext --allowImportingTsExtensions --skipLibCheck ../fase0/racha-conta/src/{index,Mesa,Pagamento,types}.ts`: `FASE0_TSC=0` (0 erros).
   - 1ª tentativa Vitest com `--config=false` a partir de `cli/` falhou no carregamento de config (`Cannot resolve entry module false`); executada a partir da raiz com `.\cli\node_modules\.bin\vitest.cmd run "fase0/racha-conta/src/__tests__/Mesa.test.ts" "fase0/racha-conta/src/__tests__/Pagamento.test.ts"`: **`Test Files 2 passed (2), Tests 16 passed (16)`** (2.10s), `FASE0_VITEST=0`.
3. **Validação Real com `@idd/eslint-plugin` (`state-mutation` + `no-exposed-mutable-state`):**
   - `npm test` em `packages/eslint-plugin-idd`: `Test Files 4 passed (4), Tests 45 passed (45)`, `ESLINT_PLUGIN_TEST=0`.
   - `npm run lint:example` em `packages/eslint-plugin-idd`: `ESLINT_PLUGIN_EXAMPLE=0`.
   - Execução programática da API `ESLint` (`idd.configs.recommended` + `@typescript-eslint/parser`) sobre `fase0/racha-conta/src/{types,Mesa,Pagamento,index}.ts`:
     - 1ª tentativa sem `cwd: root` retornou aviso do ESLint 9 (`File ignored because outside of base path`).
     - Re-execução com `cwd: path.resolve('../..')` + controle negativo in-memory (`__probe__.ts` mutando `@readonly a`):
       - `types.ts`: `errors=0 warnings=0`
       - `Mesa.ts`: `errors=0 warnings=0`
       - `Pagamento.ts`: `errors=0 warnings=0`
       - `index.ts`: `errors=0 warnings=0`
       - `NEGATIVE_CONTROL_ERRORS=1` (`idd/state-mutation:[INV-ENCAP-01]`)
       - `TOTAL_ERRORS=0 TOTAL_WARNINGS=0`, `ESLINT_RACHA_EXIT=0`.
4. **Verificadores CLI e Gates da Fase 0 na Raiz (`c:\IDE IDD Claude-VS Code\idd-ide`):**
   - `node cli/dist/index.js verify fase0/racha-conta/contratos --fail-on=critical`: 8 intenções verificadas, **score `100%`** e **0 testes faltando (`—`)** em todos os 8 contratos, **0 drifts críticos** (apenas avisos não-críticos do dicionário da raiz `.intent/ubiquitous-dictionary.json` para termos específicos do caso `racha-conta`), `VERIFY_RACHA_EXIT=0`.
   - `node cli/dist/index.js verify --fail-on=critical`: 15 intenções verificadas, 0 drifts críticos, `VERIFY_ALL_EXIT=0`.
   - `node cli/dist/index.js dictionary check --strict`: 18 termos no dicionário, 0 avisos (todos os 8 contratos de `racha-conta` com 0 termos fora do dicionário), `DICT_EXIT=0`.
   - `node cli/dist/index.js verify --project`: 141 arquivos analisados, 0 importações ilegais, `PROJECT_EXIT=0`.
   - `node cli/dist/index.js fase0 gate1 racha-conta`: Gate 1 verde (53 decisões SHA-256 íntegras), `GATE1_EXIT=0`.
   - `node cli/dist/index.js fase0 gate2 racha-conta`: Gate 2 verde (critérios `a`..`u` + `d`), `GATE2_EXIT=0`.
5. **Suíte Completa de Regressão (`npm test` em `cli/`, isolada):**
   - **`Test Files 42 passed (42), Tests 1147 passed (1147)`**, Duration 54.91s, `NPM_TEST_EXIT=0`. Zero regressões.
6. **Varredura de Referências Legadas (`I2`):**
   - `Select-String -Path "cli/src/__tests__/*.ts","fase0/racha-conta/src/**/*.ts" -Pattern "domain_rules|MesaRachaDominio"`: zero ocorrências.

### 3. Auditoria Independente (Fase 2c — `idd-revisor`):
- **Rodada 1 (`2026-12-07T00:50:00Z`):** **`[x] APROVADA (Selo: ✅ implementado e verificado)`** em `docs/fable/02-plano.md:47, 273-305`, sem necessidade de Rodada 2:
  - Conferida correspondência 1-a-1 de `types.ts`/`index.ts` com `modelo/dominio.mmd` e `modelo/estados.yaml`, cobertura canônica dos 8 contratos (`Mesa.criar`, `Mesa.incluirParticipante`, `Mesa.registrarItemConsumido`, `Mesa.calcularCotas`, `Mesa.fechar`, `Mesa.gerarCobrancaPix`, `Pagamento.enviarComprovante`, `Pagamento.confirmar`) e `Mesa.estaTotalmenteQuitada`, bijeção TSDoc exata e testes `[A-01]` dedicados (`Mesa.test.ts` 13/13, `Pagamento.test.ts` 3/3).
  - Validado o saneamento do Livro de Recusas (`cli/src/__tests__/livro-de-recusas.test.ts:7, 20-273, 286-495`: Recusas #1–#6 intocadas, zero referências a `domain_rules.ts`/`MesaRachaDominio`, 50 mesas semeadas e prova de divergência contra maior resto), mais validação `@idd/eslint-plugin` (0 erros / 0 avisos com controle negativo `[INV-ENCAP-01]`) e regressão completa (`42` arquivos / `1.147` testes).
  - **6 limitações residuais conhecidas registradas** em `docs/fable/02-plano.md:300-305`: opacidade de `RegistroEntidadesMesa` perante análise AST estática; métodos fábrica `static` fora das cercas `this`-cêntricas; substituição em memória em `Pagamento.enviarComprovante` dependente de `pagamentoAnterior`; parâmetros padrão/autorização por chamador em `Mesa` e `Pagamento.confirmar`; escopo de IDs `[A-01]` por arquivo em `checkAcceptanceTests` (`verify.ts:859-890`); e invariantes `fast-check` (10.000 iterações) / prova SMT Z3 reservadas a **E05**.

