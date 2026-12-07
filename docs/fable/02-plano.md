# Plano Técnico de Implementação e Verificação — Fase 2a (Protocolo Fable / IDD)

**Data de emissão:** 2026-11-01 · **Revisão curatorial:** 2026-11-29 (estratificação em Trilha Estrutural vs. Aspectos Complementares Mantidos)  
**Autor das decisões:** Eliézer Rosa (decisões registradas em 2026-11-01; revisão solicitada em 2026-11-29)  
**Auditor e planejador técnico:** Engenheiro Sênior e Revisor Técnico Independente (Fable)  
**Escopo auditado:** Repositório `idd-ide`, branch `feat/fusao-v2-e-honestidade`  
**Base de referência:** `docs/fable/00-evidencias.md`, `docs/fable/01-incongruencias.md` e `docs/VEREDITO-CURADORIA-ACADEMICA-CODIGO-DURO-2026-11-29.md`

---

## 1. Diretrizes Epistêmicas e Regras de Execução

Este plano operacionaliza as decisões formais do autor para sanar as 13 incongruências confirmadas na Fase 1 (I1 a I13), fechando a cadeia ponta a ponta: **intenção → contrato → código verificado**.

### 1.1 Regras Rígidas para o Agente Executor (`idd-executor`)
1. **Atomicidade Estrita:** O executor deve implementar exatamente **uma entrega por vez**, na ordem sequencial designada (E01 a E09). É terminantemente proibido implementar código de entregas futuras antecipadamente.
2. **Disjuntor Determinístico (Circuit Breaker):** Se o comando de gate de uma entrega falhar **duas vezes consecutivas**, o executor deve parar imediatamente, registrar as evidências de erro no log e devolver o controle para auditoria. Nenhuma tentativa cega de "forçar" código é permitida.
3. **Auditoria e Gate de Aceite (Fase 2c):** A cada entrega concluída pelo executor, o Revisor Técnico Independente auditará o diff (`git diff`), conferirá por amostragem as declarações com `arquivo:linha`, inspecionará as árvores sintáticas (AST) e registrará o parecer formal (Aprovado ou Ajustes Necessários) na seção correspondente deste plano antes de autorizar a entrega seguinte.
4. **Proibição de Relaxamento de Testes:** É expressamente proibido alterar asserções ou enfraquecer testes para fazê-los passar. Toda ferramenta matemática deve decidir fatos reais e reprovar violações.

---

## 2. Matriz Estratificada de Entregas Atômicas (Revisão Curatorial 2026-11-29)

À luz do veredito de curadoria acadêmica ([`docs/VEREDITO-CURADORIA-ACADEMICA-CODIGO-DURO-2026-11-29.md`](../VEREDITO-CURADORIA-ACADEMICA-CODIGO-DURO-2026-11-29.md)), o plano preserva **todas** as entregas originais (`E01`–`E09`), mas separa explicitamente:

- **Trilha A — Implementação Efetiva da Proposta Estrutural do Paradigma IDD (Motor Genérico):** componentes independentes de qualquer aplicativo de exemplo, sem os quais os postulados `P1`–`P6` e o eixo de confiança `IA × GitHub × Backend` não se sustentam em código duro.
- **Trilha B — Aspectos Outros Mantidos no Plano:** corpo de prova empírico em caso piloto (`racha-conta`), integração complementar com ferramenta externa (`graphify` open source) e recalibração conceitual/fronteira Frontend.

### 2.1 Trilha A — Implementação Efetiva da Proposta Estrutural do Paradigma (Motor Genérico)

| Entrega | Título da Entrega | Postulados / Achados | Ferramenta Matemática / Mecanismo | Status |
| :---: | :--- | :---: | :--- | :---: |
| **E01** | Integridade Criptográfica e Procedência de Decisões Humanas | P2 · I10 | SHA-256 (Hashing canônico) | `[x] Aprovada` |
| **E02** | Desambiguação do Extrator AST Próprio e Suporte a Getters/Setters | P3 (estrutural) · I11-parcial, I12 | TypeScript Compiler API (AST Graph + BFS) | `[x] Aprovada` |
| **E03** | Correção do Gerador LLM v2 e Resolução Coesa/AST no Verificador | P1, P3 (estrutural) · I3, I4, I6, I13 | TypeScript AST escopada + Serialização Canônica | `[x] Aprovada` |
| **E03.5** | Unificação da Fonte de Autoridade (CLI × ESLint × LSP) e Blindagem *Fail-Closed* IA/GitHub | P1, P2, P3 · **R1, R3** (Curadoria) | Bijeção `.intent.yaml`↔TSDoc + AST LSP + Fail-Closed | `[x] Aprovada` |
| **E05 (Motor)** | Núcleo Genérico de Verificação Executável de Invariantes (PBT + SMT Z3) | P3 (negócio) · I5 | `fast-check` + SMT `z3-solver` (UNSAT QF_LIA) | `[ ] Pendente` |
| **E06** | Dualidade SHALA: Modo 1 Heurístico Offline e Modo 2 Entropia Semântica Deep | P6 (semântico) · I7 | Entropia de Shannon (Farquhar et al., 2024) | `[ ] Pendente` |
| **E07** | Compilador DAV e Motor de Fé Bayesiana (com proteção a não-estacionaridade) | P4, P5 · I8 | JSON Schema DAV + Beta-Binomial ($Q_{0.025}$ + decaimento) | `[ ] Pendente` |
| **E09** | Esteira CI/CD Determinística no Servidor GitHub + `CODEOWNERS` (Raiz de Confiança) | P2, P3, P6 · I9, **R3** | Autômato Finito Determinístico + Controle de Acesso GitHub | `[ ] Pendente` |

### 2.2 Trilha B — Aspectos Outros Mantidos (Caso Piloto, Ecossistema Externo e Recalibração)

| Entrega | Categoria | Título da Entrega | Origem / Achados | Papel no Plano | Status |
| :---: | :--- | :--- | :---: | :--- | :---: |
| **E04** | Caso Piloto | Implementação Canônica do Domínio Racha de Conta Pix e Saneamento do Livro de Recusas | I1, I2 | Corpo de prova ponta-a-ponta do motor (não define o paradigma) | `[x] Aprovada` |
| **E05 (Piloto)** | Caso Piloto | Suíte de Invariantes `INV-001`..`INV-005` e Prova Z3 do Rateio em `racha-conta` | I5 | Instanciação empírica do motor genérico de E05 sobre E04 | `[ ] Pendente` |
| **E08** | Ecossistema Externo | Rastreabilidade Estrutural Complementar com `graphify` Open Source (v0.9.99) | I11 (externo) | Auditor externo opcional (degradação graciosa; não bloqueia motor nativo) | `[ ] Pendente` |
| **E10** | Recalibração & UI | Recalibração Canônica do Enunciado e Fronteira Honesta Frontend/PWA | **R5** (Curadoria) | Alinhamento do Cânone (regenerabilidade/Backend×Frontend) + oráculo UI | `[ ] Pendente` |

### 2.3 Fora do Escopo Fable Atual (Preservados no `docs/ROADMAP.md` como `🔭` / Fase 9)

Permanecem registrados como agenda futura (sem misturar com o plano executável E01–E10): Track Cognitivo `.intent.md`, Git bimodal (`shadow/main`), Sagas com compensação em 4 fases, AST multi-linguagem fora de TypeScript/JavaScript (Python/Go/Rust/Java), Risk Dials em UI e IDE dedicada (fork Code-OSS).

---

## 3. Especificação Pormenorizada das Entregas

```mermaid
flowchart TD
    subgraph TrilhaA["Trilha A — Proposta Estrutural do Paradigma IDD (Motor Genérico)"]
        E01["E01: SHA-256 Decisões ✅"] --> E02["E02: AST Graph + Get/Set ✅"]
        E02 --> E03["E03: Gerador v2 + Verify AST ✅"]
        E03 --> E035["E03.5: Autoridade Única + Fail-Closed ✅"]
        E035 --> E05A["E05 (Motor): Arcabouço PBT + Z3 UNSAT"]
        E035 --> E06["E06: SHALA Deep (Entropia Semântica)"]
        E035 --> E07["E07: Compilador DAV + Fé Bayesiana"]
        E05A --> E09["E09: CI Determinístico + CODEOWNERS"]
        E07 --> E09
    end

    subgraph TrilhaB["Trilha B — Piloto, Ecossistema & Recalibração (Mantidos)"]
        E04["E04: Domínio Piloto Racha (I1, I2)"] --> E05B["E05 (Piloto): INV-001..005 no Racha"]
        E04 --> E08["E08: Integração Graphify Open Source"]
        E10["E10: Recalibração Canônica & Fronteira Frontend"]
    end

    E035 -.-> E04
    E05A -.-> E05B
    E05B -.-> E09
    E08 -.-> E09
```

---

### E01: Integridade Criptográfica e Procedência de Decisões Humanas
- **Incongruências resolvidas:** I10.
- **Objetivo técnico:** Eliminar a vulnerabilidade onde qualquer edição manual em `decisoes.md` contorna o Gate 1. Implementar integridade criptográfica SHA-256 e rastreabilidade de autoria por linha decidida.
- **Arquivos a modificar ou criar:**
  - `cli/src/lib/fase0/casos.ts`: Atualizar parser de decisões para validar hash SHA-256 canônico (`SHA256("${id}|${pergunta}|${resposta}|${autor}|${data}")`).
  - `cli/src/lib/fase0/gate1.ts`: O critério `(c)` passa a exigir que toda decisão marcada `[x]` possua hash SHA-256 íntegro e autoria declarada. Decisões adulteradas reprovam o gate com erro determinístico.
  - `cli/src/commands/fase0.ts`: Adicionar utilitário de validação e carimbo criptográfico.
  - `fase0/racha-conta/decisoes.md`: Atualizar as 53 decisões aprovadas com seus respectivos hashes SHA-256 canônicos e metadados de autoria.
  - `cli/src/__tests__/decisoes-crypto.test.ts`: Teste unitário comprovando a detecção de adulteração de 1 bit.
- **Ferramenta matemática que decide algo:** Hash Criptográfico SHA-256 determinístico (efeito avalanche: qualquer mutação textual altera o digest e reprova o gate).
- **Critério de aceite mensurável:**
  1. As 53 decisões de `fase0/racha-conta/decisoes.md` são verificadas e validadas criptograficamente;
  2. Modificar um único caractere no texto da decisão D-001 ou D-022 faz o Gate 1 falhar com exit code != 0 e indicação exata da linha corrompida;
  3. Decisão marcada `[x]` sem hash é rejeitada imediatamente como não autorizada.
- **Comando de gate exato:**
  ```powershell
  cd "c:\IDE IDD Claude-VS Code\idd-ide\cli"; npm run build; npx vitest run src/__tests__/decisoes-crypto.test.ts; node dist/index.js fase0 gate1 racha-conta
  ```
- **Veredito da Revisão (Fase 2c):** `[x] APROVADA (Selo: ✅ implementado e verificado)`
  - **Data de auditoria:** 2026-11-01T17:05:00Z
  - **Auditor:** Engenheiro Sênior e Revisor Técnico Independente (Fable)
  - **Auditoria do Diff e Evidências no Código Duro:**
    1. `cli/src/lib/fase0/casos.ts:130-133`: Função `calcularHashDecisao` implementa hashing determinístico canônico SHA-256 (`crypto.createHash('sha256')`) sobre a tupla `${id}|${texto}|${escolha}|${autor}|${data}`, gerando digest de 64 caracteres hexadecimais em lowercase.
    2. `cli/src/lib/fase0/casos.ts:206-211`: Função `extrairComponentesDecisao` extrai campos estruturados, computa `hashCalculado` e valida correspondência estrita `hashValido = (hash.toLowerCase() === hashCalculado.toLowerCase())`.
    3. `cli/src/lib/fase0/gate1.ts:72-110`: Critério `(c)` atualizado como gate determinístico não-consultivo que confere se toda decisão marcada `[x]` possui `hash`, `autor` e `hashValido`. Se houver qualquer divergência, adiciona à lista de falhas e reprova o Gate 1 (`ok = false`).
    4. `cli/src/commands/fase0.ts:181`: Função `faseGate1` invoca `if (!g.verde) process.exit(1);`, garantindo encerramento com exit code != 0 diante de qualquer violação.
    5. `fase0/racha-conta/decisoes.md:8-60`: Todas as 53 decisões aprovadas (D-001 a D-053) carimbadas com autoria de Eliézer Rosa e digest SHA-256 canônico de 64 caracteres.
    6. `cli/src/__tests__/decisoes-crypto.test.ts:20-221`: Suíte com 16 testes cobrindo digest canônico, efeito avalanche em todos os 5 campos da tupla, idempotência do carimbo, validação das 53 decisões de produção, reprovação pontual de 1 bit nas decisões D-001 e D-022 (apontando linha e ID exatos), e rejeição imediata de decisões sem hash, sem autor ou com digest adulterado.
  - **Cumprimento dos Critérios de Aceite:**
    - [x] 100% das 53 decisões de `racha-conta` verificadas e matematicamente íntegras.
    - [x] Efeito avalanche comprovado (mutação de 1 caractere em qualquer campo altera o hash).
    - [x] Mutação de 1 caractere em D-001 ou D-022 falha o Gate 1 com exit code 1 e mensagem de erro determinística com indicação exata de linha.
    - [x] Decisão marcada `[x]` sem hash é rejeitada imediatamente como não autorizada.
    - [x] Suíte de regressão executada com 1075 testes passando em 38 arquivos sem nenhuma regressão.

---

### E02: Desambiguação do Extrator AST e Suporte a Getters/Setters
- **Incongruências resolvidas:** I11, I12.
- **Objetivo técnico:** Encerrar a homonímia entre o módulo interno e o projeto open source `graphify`, e sanar a lacuna do extrator AST que ignora assessores `get` e `set`.
- **Arquivos a modificar ou criar:**
  - `cli/src/lib/fase0/astGraph.ts`: Novo nome do módulo interno de extração de classes, métodos e mutações sobre a TypeScript Compiler API.
  - `cli/src/lib/fase0/graphify.ts`: Shim de retrocompatibilidade reexportando de `astGraph.ts` com aviso formal de depreciação (`@deprecated`).
  - `cli/src/lib/fase0/astGraph.ts`: Estender a iteração de membros de classe em `node.members` para capturar `ts.isGetAccessorDeclaration(member)` e `ts.isSetAccessorDeclaration(member)`.
  - `cli/src/commands/fase0.ts`: Renomear comando para `idd fase0 ast-graph` (mantendo alias depreciado `graphify`).
  - `cli/src/__tests__/ast-graph.test.ts`: Teste unitário verificando a captura correta de `getters` e `setters`.
- **Ferramenta matemática que decide algo:** Análise Sintática Abstrata (AST) determinística via TypeScript Compiler API (`ts.createSourceFile`, AST Visitor).
- **Critério de aceite mensurável:**
  1. O extrator AST identifica os 3 *getters* documentados no caso real (`pedidoPath`, `respostaPath`, `port`) como membros válidos da classe;
  2. Toda referência interna desambigua categoricamente o extrator AST próprio do projeto open source de terceiros;
  3. 100% dos testes existentes do extrator continuam passando sob o novo módulo.
- **Comando de gate exato:**
  ```powershell
  cd "c:\IDE IDD Claude-VS Code\idd-ide\cli"; npm run build; npx vitest run src/__tests__/ast-graph.test.ts
  ```
- **Veredito da Revisão (Fase 2c):** `[x] APROVADA (Selo: ✅ implementado e verificado)`
  - **Data de auditoria:** 2026-11-01T20:30:00Z (consolidada no repositório em 2026-11-25)
  - **Auditor:** Engenheiro Sênior e Revisor Técnico Independente (Fable)
  - **Auditoria do Diff e Evidências no Código Duro:**
    1. `cli/src/lib/fase0/astGraph.ts:17-50`: Definição do esquema formal de nós e arestas com tipos discriminados (`GraphNodeTipo = 'Class' | 'Method' | 'Accessor' | 'Property'`, `GraphEdgeTipo = 'CALLS' | 'READS' | 'WRITES' | 'EXTENDS'`), além dos esquemas tipados `GraphNode`, `GraphEdge` e `AstGraph`.
    2. `cli/src/lib/fase0/astGraph.ts:451-531` e `615-655`: Suporte formal a `ts.isGetAccessorDeclaration`. Mapeia nós do tipo `'Accessor'`, gera arestas `'READS'` para campos de `this` acessados e `'CALLS'` para invocações funcionais, sem registrar mutações de estado.
    3. `cli/src/lib/fase0/astGraph.ts:257-266` e `656-696`: Suporte formal a `ts.isSetAccessorDeclaration`. Mapeia nós do tipo `'Accessor'`, inspeciona atribuições internas (`=`, `+=`, unários, mutadores de coleção) e emite arestas `'WRITES'` apontando do acessor para a propriedade afetada.
    4. `cli/src/lib/mutationFence.ts:56-98`: Conexão direta entre arestas `'WRITES'` e a cerca de mutação (`INV-UI-04`, `INV-ENCAP-01`, `INV-UI-05`).
    5. `cli/src/lib/fase0/astGraph.ts:839-893`: Algoritmo puro de Raio de Impacto `computeBlastRadius(nodeId: string, graph: AstGraph): string[]` via travessia BFS determinística.
    6. `cli/src/lib/fase0/astGraph.ts:900-943`: Algoritmo de Extração de Subgrafo Podado k-hop `extractSubGraph(targetId: string, graph: AstGraph, k = 1): AstGraph`.
    7. `cli/src/lib/fase0/graphify.ts:1-7` e `cli/src/lib/fase0/astMutationExtractor.ts:1-4`: Shims canônicos de retrocompatibilidade com `@deprecated`.
    8. `cli/src/__tests__/ast-graph-accessors.test.ts` e `cli/src/__tests__/ast-graph.test.ts`: 28 testes específicos da Entrega E02 cobrindo os 3 getters reais (`pedidoPath`, `respostaPath`, `port`), semântica READS vs WRITES, contenção na cerca, blast radius, ego graph e execução síncrona < 50ms.
  - **Cumprimento dos Critérios de Aceite:**
    - [x] Esquema tipado formal `GraphNode`, `GraphEdge` e `AstGraph` implementado e verificado.
    - [x] Suporte formal a `ts.isGetAccessorDeclaration` (READS) e `ts.isSetAccessorDeclaration` (WRITES) implementado e verificado.
    - [x] Conexão entre arestas `WRITES` e cerca de contenção `allowed_fields` implementada e verificada.
    - [x] Raio de impacto (`computeBlastRadius`) e subgrafo podado (`extractSubGraph`) implementados e verificados.
    - [x] Zero dependências externas de rede ou modelos de IA; processamento síncrono < 50ms comprovado em teste.
    - [x] Regressão completa: 40 suítes / 1.103 testes passando no CLI sem falhas.

---

### E03: Correção do Gerador LLM e Resolução Coesa no Verificador
- **Incongruências resolvidas:** I3, I4, I6, I13.
- **Objetivo técnico:** Corrigir `idd generate` para usar a camada centralizada de LLM e formatar contratos v2 estruturados sem gerar `[object Object]`. Ajustar `idd verify` para localizar classes e agregados coesos (`target_class`) e substituir regex por AST em `analyzeStatic`.
- **Arquivos a modificar ou criar:**
  - `cli/src/commands/generate.ts`: Eliminar `callClaude` desprotegido e modelo inexistente `claude-sonnet-5`. Integrar com `cli/src/lib/llm/` e `MODELO_PADRAO`. Formatar objetos estruturados de `constraints` (`id`, `type`, `description`) e `acceptance` (`id`, `given`, `when`, `then`). Incluir `target_class`, `target_method` e campos de mutação de estado.
  - `cli/src/commands/verify.ts`: Atualizar resolução do código-fonte: priorizar `fase0/<modulo>/src/<target_class>.ts` ou `src/<target_class>.ts` quando definido no contrato, viabilizando métodos reunidos em agregados.
  - `cli/src/commands/verify.ts` (`analyzeStatic`): Substituir checagem por regex frágil por AST TypeScript, inspecionando nós de chamada e controle de fluxo real.
  - `cli/src/__tests__/verify-generate.test.ts`: Testes unitários para a geração de prompt estruturado e localização de métodos por classe coesa.
- **Ferramenta matemática que decide algo:** Parser Sintático AST para análise estática e validação estrutural de contratos.
- **Critério de aceite mensurável:**
  1. O prompt construído por `idd generate` para contratos v2 não contém a sequência `[object Object]` em nenhum campo;
  2. Chamadas de modelo passam estritamente pela abstração `LlmProvider`;
  3. `idd verify` localiza e avalia métodos da classe `Mesa` em um único arquivo `Mesa.ts` sem apontar ausência de submódulo.
- **Comando de gate exato:**
  ```powershell
  cd "c:\IDE IDD Claude-VS Code\idd-ide\cli"; npm run build; npx vitest run src/__tests__/verify-generate.test.ts
  ```
- **Veredito da Revisão (Fase 2c):** `[x] APROVADA (Selo: ✅ implementado e verificado)`
  - **Data de auditoria:** 2026-11-29T00:55:00Z (Rodada 1 — 4 bloqueantes identificados) · 2026-11-29T01:08:00Z (Rodada 2 — re-auditoria e aprovação)
  - **Auditor:** Engenheiro Sênior e Revisor Técnico Independente (Fable)
  - **Auditoria do Diff e Evidências no Código Duro (Rodadas 1 e 2):**
    1. **I4 (serialização canônica v1/v2 e persistência no Store):** `cli/src/commands/generate.ts:6, 63-101, 113-257` parseia via `@idd/core` (`parseContract`/`validateIntent`), serializa `constraints` (`[id] (type, severity): description`), `acceptance` (`[id] DADO ... | QUANDO ... | ENTÃO ...`), `target_class`, `target_method` e `behavioral_contract` (`visibility`, `allowed_fields`, `read_only_fields`) sem `[object Object]`. `buildStoreSnapshot` (`cli/src/commands/generate.ts:259-317, 550`) persiste `yaml_snapshot` com `depends_on` em snake_case, `constraints`/`acceptance` como `string[]` e metadados v2, e `store.setConstraints` (`:544`) grava apenas strings formatadas — eliminando o Bloqueante D e comprovando round-trip `Store` → `resolveContext` (1 e 2 níveis) → `formatContextForPrompt` → `buildPrompt` sem `[object Object]` (`cli/src/__tests__/verify-generate.test.ts:568-659`).
    2. **I6 (camada centralizada `LlmProvider`, `apiKey` explícita, `.env` e paridade de modelo):** eliminados integralmente `callClaude`, `fetch(` para `api.anthropic.com` e `'claude-sonnet-5'` em `cli/src/commands/generate.ts` e `cli/src/commands/verify.ts`. `cli/src/lib/llm/anthropic.ts:5, 8-10, 17-40` e `cli/src/lib/llm/index.ts:2, 7` centralizam `MODELO_PADRAO` (`'claude-opus-5-5'`), `resolverModelo()` (`IDD_FASE0_MODEL ?? IDD_MODEL ?? MODELO_PADRAO`) e `AnthropicProviderOptions` (`{ apiKey?, client? }` retrocompatível com `ClienteMensagens`). `generateWithProvider`/`cmdGenerate` (`generate.ts:345-394`) e `AnthropicProvider.completeJson` (`anthropic.ts:40`) compartilham `resolverModelo()` (Bloqueante B sanado); `parseOutput`/`generateWithProvider` validam `typeof parsed.code === 'string'` (`generate.ts:321-330, 378`). `verifySemantic` (`verify.ts:893-978`) usa `SEMANTIC_VERIFY_SCHEMA` (`:57-66`), repassa `{ apiKey: opts.apiKey }` ao `AnthropicProvider` (`:908`) e opera fail-closed (`status: 'unknown'`); `cmdVerify` (`verify.ts:10, 996`) carrega `.idd/.env`/`.env` via `loadDotEnv(root)` antes de ler a chave (Bloqueante A sanado).
    3. **I3 (resolução coesa de classe/agregado e AST de classe/método):** `resolveCodeFile` (`cli/src/commands/verify.ts:121-175`), `resolveTestFiles` (`:808-856`) e `findClassMethodInAst` (`:177-302`, com `inspectedClasses` deduplicando `const X = class X {}` em `:256-269`) localizam múltiplos contratos da classe `Mesa` em `Mesa.ts`, tratam classes qualificadas (`Domain.Auth.UserAccount` → `UserAccount.ts`), mantêm fallback v1 e reportam classe/método ausente deterministicamente em `cmdVerify` (`:1078-1088`).
    4. **I13 (AST TypeScript escopada por método alvo em `analyzeStatic`):** `findTargetAstNodes` (`cli/src/commands/verify.ts:429-533`) e `analyzeStaticTypeScript` (`:535-713`, invocada via `analyzeStatic` `:778-804`) percorrem via `ts.createSourceFile` apenas o nó da classe/método alvo quando encontrado em arquivos coesos multimétodos (Bloqueante C sanado, sem falso negativo nem falso positivo entre métodos irmãos), mantendo o `SourceFile` inteiro apenas para contratos v1 sem alvo ou quando o alvo não existe na AST. Zero falsos positivos em comentários; rejeição de `throw` solto, `if (true)` (`:421-427`) e `JSON.parse` (`:624`) como prova de validação; fallback com remoção de comentários `#` mantido para Python (`:715-776`).
    5. **Suíte de testes e gates verificados (Rodada 2):** `cli/src/__tests__/verify-generate.test.ts:1-852` (25/25 testes passando); `tsc --noEmit` (exit 0, 0 erros); `npm run build` (`dist/index.js 1.8mb`, exit 0); `npm test` (41 arquivos / 1.128 testes passando, exit 0); `dictionary check --strict` (18 termos, 0 avisos, exit 0); `verify --project` (138 arquivos, 0 importações ilegais, exit 0).
  - **Cumprimento dos Critérios de Aceite:**
    - [x] Prompt construído por `idd generate` (e round-trip de dependências via `Store` + `resolveContext`) para contratos v2 não contém `[object Object]` em nenhum campo (validado nos 8 contratos reais da Fase 0 e em resolução transitiva de 2 níveis).
    - [x] Chamadas de modelo em `generate.ts` e `verify.ts` passam estritamente pela abstração `LlmProvider`, sem `callClaude`, `fetch` cru ou `'claude-sonnet-5'`, com paridade de modelo `resolverModelo()` e repasse real de `apiKey` / `.idd/.env`.
    - [x] `idd verify` localiza e avalia métodos da classe `Mesa` em um único arquivo coeso `Mesa.ts`, com isolamento AST por método alvo (`findTargetAstNodes` + `findClassMethodInAst` + `verificarCercaMutacao`) e sem apontar ausência de submódulo.
    - [x] Todos os 4 bloqueantes (D, A, B, C) e as 2 limpezas menores da Rodada 1 foram sanados e cobertos por testes dedicados (25/25), com regressão completa limpa (41 arquivos / 1.128 testes).
  - **Limitações Residuais Conhecidas:**
    1. **Análise AST intraprocedural e suscetível a aliasing/indireção (`cli/src/commands/verify.ts:535-713`):** `analyzeStaticTypeScript` não executa análise de fluxo de dados (taint tracking) nem interprocedural; contornos como `const fn = eval; fn(x)`, `(0, eval)(x)`, `console['log'](password)`, renomeação de variável (`const x = password; console.log(x)`), tautologias não literais (`if (1 === 1) throw ...`) e funções vazias nomeadas `validate*()` não são bloqueados pela análise sintática.
    2. **Escopo restrito a 5 categorias heurísticas de constraints (`cli/src/commands/verify.ts:696-702`):** apenas `lockout`, `JWT`, `hash`, `validação` e `transação` são verificadas por `analyzeStatic`; invariantes matemáticas de domínio (`INV-001`..`INV-005`) serão verificadas em E05 (`fast-check` + SMT Z3).
    3. **Fallback regex para linguagens não-TS/JS (`cli/src/commands/verify.ts:715-776`):** Python/Go/Rust/Java continuam usando remoção textual de comentários + regex (`stripPythonComments` não trata strings multilinha `"""..."""` com `#` interno; regex `//` pode truncar literais com URL).
    4. **Nuance de `ANTHROPIC_AUTH_TOKEN` em `cmdVerify --semantic` (`cli/src/commands/verify.ts:1000, 1129, 908`):** se o ambiente definir exclusivamente `ANTHROPIC_AUTH_TOKEN` (sem `ANTHROPIC_API_KEY`), `cmdVerify` lê o token na variável `apiKey` (`:1000`) e o repassa como `{ apiKey }` a `verifySemantic` (`:1129`), fazendo `AnthropicProvider` (`:908`, `anthropic.ts:34-35`) enviá-lo como `apiKey` (`x-api-key`) em vez de `authToken` (`Authorization: Bearer`). Funciona normalmente com `ANTHROPIC_API_KEY` (em env ou `.idd/.env`) e com `opts.apiKey` explícito.
    5. **Escrita de artefatos em `cmdGenerate` (`cli/src/commands/generate.ts:528-540`):** continua gravando um arquivo por contrato (`<dir>/<sub>.<ext>`) sem realizar merge AST em classe coesa existente.
    6. **Comandos legados fora do escopo da E03:** `cli/src/commands/capture.ts:57-78, 143` e `cli/src/commands/diff.ts:244-291` ainda utilizam `fetch` direto para `api.anthropic.com` e `'claude-sonnet-5'`, e `cli/src/index.ts:164` ainda exibe `(padrão: claude-sonnet-5)` no `--help`.

---

### E03.5: Unificação da Fonte de Autoridade (CLI × ESLint × LSP) e Blindagem *Fail-Closed* IA/GitHub *(Nova — Trilha A)*
- **Trilha:** **Trilha A — Implementação Efetiva da Proposta Estrutural do Paradigma IDD (Motor Genérico).**
- **Achados resolvidos:** **R1** (tríplice fragmentação de autoridade CLI/ESLint/LSP) e **R3** (brechas *fail-open* em `review.ts` e `idd-verify.yml` + comandos LLM legados remanescentes) de [`docs/VEREDITO-CURADORIA-ACADEMICA-CODIGO-DURO-2026-11-29.md`](../VEREDITO-CURADORIA-ACADEMICA-CODIGO-DURO-2026-11-29.md).
- **Objetivo técnico:** Fechar o Princípio 1 (*fonte única de autoridade*) no enforcement real entre CLI, ESLint e LSP, e eliminar todas as falhas silenciosas (*fail-open*) e chamadas LLM cruas no eixo IA × GitHub — de forma 100% independente de qualquer domínio piloto.
- **Arquivos a modificar ou criar:**
  - `cli/src/lib/tsdocSync.ts` (e integração em `cli/src/commands/verify.ts`): Verificador determinístico de bijeção entre o `.intent.yaml` (fonte única de autoridade) e os cabeçalhos TSDoc in-tree (`@intent`, `@mutates`, `@readonly`), bloqueando adulteração silenciosa de TSDoc por agentes de IA.
  - `extensions/idd-core/src/lsp/server.ts` (`:194-246`): Corrigir os 3 defeitos estruturais de `visitMutation`: (a) exigir receptor `this` (evitando falsos positivos em `obj.prop = x`), (b) normalizar nomes qualificados `Classe.campo`, (c) tratar `allowedFields.size === 0` em contratos v2 como somente-leitura (bloqueando mutação) e aceitar vínculo por `target_class`/`target_method` além do decorator `@Intent`.
  - `cli/src/commands/review.ts`: Eliminar retorno *fail-open* `{ score: 100, violations: [] }` em erro de API/JSON (`:150-161`) retornando `status: 'unknown'`; migrar `semanticCheck` para `LlmProvider` (`resolverModelo()`); ler contratos `.intent.yaml` diretamente do repositório (sem depender de `.idd/store.db` efêmero vazio em GitHub Actions) e suportar resolução coesa por `target_class`.
  - `cli/src/commands/capture.ts`, `cli/src/commands/diff.ts` e `cli/src/index.ts:164`: Eliminar os últimos `fetch` crus para `api.anthropic.com` e toda menção residual a `'claude-sonnet-5'`, roteando por `LlmProvider` + `resolverModelo()`.
  - `.github/workflows/idd-verify.yml`: Corrigir execução de `verify` a partir da raiz do repositório (não `cd cli`) e impor `--semantic-required` quando a verificação semântica atuar como gate.
  - `cli/src/__tests__/authority-failclosed.test.ts`: Suíte unitária comprovando detecção de divergência `.intent.yaml` ↔ TSDoc, fail-closed em `review.ts` sem `.idd/store.db`, eliminação total de `claude-sonnet-5` nos comandos CLI e correção das 3 falhas do LSP.
- **Ferramenta matemática que decide algo:** Bijeção estrutural AST (`.intent.yaml` ↔ TSDoc ↔ `this.*`) e semântica booleana estrita *fail-closed* (erro/ausência ⇒ `unknown`, nunca aprovação).
- **Critério de aceite mensurável:**
  1. Alterar `@mutates` no TSDoc de um `.ts` divergindo do `.intent.yaml` falha `idd verify` com erro crítico determinístico;
  2. `idd review` em repositório sem `.idd/store.db` resolve contratos `.intent.yaml` direto do disco e retorna `unknown` (jamais `score: 100`) se o `LlmProvider` falhar;
  3. Zero ocorrências de `api.anthropic.com`, `fetch(` para LLM ou `'claude-sonnet-5'` em `cli/src/commands/` e `cli/src/index.ts`;
  4. `extensions/idd-core` compila e o LSP rejeita mutação em método v2 com `allowed_fields: []` e campo qualificado `Classe.campo`, sem falsos positivos em `outroObj.campo = 1`.
- **Comando de gate exato:**
  ```powershell
  cd "c:\IDE IDD Claude-VS Code\idd-ide\cli"; npx tsc --noEmit; npm run build; npx vitest run src/__tests__/authority-failclosed.test.ts; cd "..\extensions\idd-core"; npm run build
  ```
- **Veredito da Revisão (Fase 2c):** `[x] APROVADA (Selo: ✅ implementado e verificado)`
  - **Data de auditoria:** 2026-12-03T19:00:00Z (Rodada 1 — 3 bloqueantes + 2 limpezas identificados) · 2026-12-03T19:16:00Z (Rodada 2 — re-auditoria e aprovação)
  - **Auditor:** Engenheiro Sênior e Revisor Técnico Independente (Fable)
  - **Auditoria do Diff e Evidências no Código Duro (Rodadas 1 e 2):**
    1. **Bijeção `.intent.yaml` ↔ TSDoc (`cli/src/lib/tsdocSync.ts:87-236, 310-423` + `cli/src/commands/verify.ts:17, 1109-1118`):** `parseTsDocBlock` (`:87-159`) e `verificarSincroniaTsdoc` (`:310-423`) verificam `@intent`, `@mutates` (incluindo `nenhum`/`none`/`-`/`—`) e `@readonly` contra os campos próprios do contrato v2, emitindo `[INV-AUTH-01]` crítico em divergências e fazendo `idd verify --fail-on=critical` encerrar com exit code 1. Na Rodada 2 (Bloqueante B sanado), `extractLeadingTsDoc(code, member, sf)` (`:161-236, 339`) passou a coletar comentários via `ts.getLeadingCommentRanges` em `member.getFullStart()`, `ts.getDecorators(member)`, `ts.getModifiers(member)`, `member.name.getFullStart()` e tokens de cabeçalho anteriores a `(`, `=`, `{`, `;` (com deduplicação `pos:end`), fechando o contorno de TSDoc posicionado entre `@Intent(...)` e a assinatura com ou sem `public` (`cli/src/__tests__/authority-failclosed.test.ts:210-250`).
    2. **`review.ts` *fail-closed*, leitura direta de disco, classe coesa e integração CI (`cli/src/commands/review.ts:36, 62-70, 101-176, 256-334, 345-585, 637, 647-753` + `.github/workflows/idd-review.yml:40-43, 94-97, 110-128`):** `loadDiskContracts` e `findDiskContractsForChange` resolvem contratos `.intent.yaml` direto do disco sem `.idd/store.db`, suportam classes coesas por `target_class` (`Mesa.ts`) e executam `analyzeStatic`, `verificarCercaMutacao` e `verificarSincroniaTsdoc` (`:431-465`). `reviewSemantic` e `analyzeModules` retornam estritamente `status: 'unknown'` e `score: 0` (jamais `score: 100`) em ausência de chave, falha de `LlmProvider`, rate limit ou JSON/score inválido (`:264-270, 300-315, 325-333, 514-562`), com `cmdReview` encerrando com `process.exit(1)` (`:749-750`). Na Rodada 2 (Bloqueante C sanado), `.github/workflows/idd-review.yml` passou a propagar `--semantic --semantic-required` (`:94-97`), atualizar a descrição de `review-outcome` (`:42`), mapear `❓ Inconclusivo` para `outcome=unknown` (`:114-116`), exigir `[ "$EXIT_CODE" -eq 0 ] && grep -q "✅ Aprovado"` para `outcome=ok` (`:120-122`) e falhar fechado no `else → outcome=unknown` (`:123-126`, validado em `authority-failclosed.test.ts:976-997`).
    3. **Eliminação de chamadas LLM legadas em `cli/src/commands/` e `cli/src/index.ts`:** zero ocorrências de `api.anthropic.com`, `fetch(`, `callClaude` ou `'claude-sonnet-5'` em `capture.ts` (`:26-37, 71-99, 164-199`), `diff.ts` (`:246-339, 353, 420-442, 484-501`), `migrate.ts` (`:120-174, 248-271`), `suggest.ts` (`:145-190, 245-263`), `review.ts`, `init.ts` (`:7, 92, 236`) e `index.ts` (`:30, 165`), todos roteando por `LlmProvider` (`AnthropicProvider`) + `resolverModelo()`/`MODELO_PADRAO` (`authority-failclosed.test.ts:557-610`). Limpeza acoplada 2 verificada: `diff.ts:437-441, 484-500` exibe `— (inconclusivo)` / `inconclusivo (fail-closed)` quando `semantic && llmResult?.status === 'unknown'`, e `init.ts:236` inclui `--semantic-required` no template gerado de `idd-verify.yml`.
    4. **LSP AST e anti-bypass (`extensions/idd-core/src/lsp/tsDiagnostics.ts:68-210, 257-579` + `extensions/idd-core/src/lsp/server.ts:51-80, 210-254`):** sanados os 3 defeitos originais — receptor raiz `this` obrigatório (`extractThisRootTarget:153-182`, zero falso positivo em `outroObj.campo = 10` e `!this.campo`), normalização de `Classe.campo` (`normalizeOwnFields:76-97`) e bloqueio de `allowed_fields: []` em v2 (`strictMutationScope:101, 429-431`) — além de vínculo sem decorator `@Intent`, correção `fileURLToPath` no Windows (`server.ts:51-65`) e teste E2E real sobre `dist/lsp/server.js --stdio`. Na Rodada 2 (Bloqueante A sanado), `getIntentDecoratorInfo` (`:205`) rejeita decorators anônimos (`calleeName !== 'Intent'`), e `resolveMethodBindings` (`:300-343`) + `analyzeTypeScriptDiagnostics` (`:385-406`) mantêm a prevalência do contrato v2 `(target_class, target_method)` e emitem `code: 'idd.unknown-intent-decorator'` (`INV-AUTH-01`) tanto para `@Intent` inexistente quanto para `@Intent` divergente apontando para outro contrato (comprovado em E2E real no servidor compilado com `MesaBypass.ts` em `authority-failclosed.test.ts:888-936`).
    5. **Workflow `.github/workflows/idd-verify.yml` (`:43-62`) e exclusão de `project.intent.yaml` (`cli/src/commands/verify.ts:1368-1379`):** `idd-verify.yml` executa da raiz do repositório sem `cd cli` e exige `--semantic-required` no gate semântico (`:54`). Limpeza acoplada 1 verificada: `findRecursive` (`verify.ts:1368-1379`) filtra `project.intent.yaml` e `IGNORED_VERIFY_DIRS` (`node_modules`, `dist`, `out`, `.vscode-test`), alinhado a `review.ts:78,113` e `server.ts:214,499`.
    6. **Suíte de testes e gates verificados (Rodada 2):** `extensions/idd-core` `npm run build` (`tsc -p ./`, `dist/extension.js`, `dist/lsp/server.js`, exit 0); `cli` `tsc --noEmit` (exit 0, 0 erros); `cli` `npm run build` (`dist/index.js 1.9mb`, exit 0); `vitest run` em `authority-failclosed.test.ts` (17/17), `ci.test.ts` (29/29) e `review.test.ts` (39/39) = 85/85 (exit 0); regressão completa `npm test` (42 arquivos / 1.145 testes passando, exit 0); `dictionary check --strict` (18 termos, 0 avisos, exit 0); `verify --project` (141 arquivos, 0 importações ilegais, exit 0); `verify --fail-on=critical` na raiz (15 intenções, 0 drifts críticos, exit 0).
  - **Cumprimento dos Critérios de Aceite:**
    - [x] Alterar `@mutates` ou omitir `@readonly` no TSDoc de um `.ts` (inclusive posicionado entre `@Intent(...)` e a assinatura, com ou sem `public`) falha `idd verify` com `[INV-AUTH-01]` crítico e exit code 1.
    - [x] `idd review` em repositório sem `.idd/store.db` resolve contratos `.intent.yaml` direto do disco (inclusive classes coesas `Mesa.ts`), retorna `status: 'unknown'` e `score: 0` (jamais `score: 100`) em falha/ausência de `LlmProvider`, e `.github/workflows/idd-review.yml` propaga `--semantic-required` e mapeia `outcome=unknown` de forma estritamente *fail-closed*.
    - [x] Zero ocorrências de `api.anthropic.com`, `fetch(` para LLM, `callClaude` ou `'claude-sonnet-5'` em `cli/src/commands/` e `cli/src/index.ts`.
    - [x] `extensions/idd-core` compila e o servidor LSP real (`dist/lsp/server.js --stdio`) rejeita mutação em método v2 com `allowed_fields: []` e campo qualificado `Classe.campo`, sem falsos positivos em `outroObj.campo = 1`, e sem permitir bypass por `@Intent` inexistente ou divergente.
    - [x] Todos os 3 bloqueantes (A, B, C) e as 2 limpezas acopladas da Rodada 1 foram sanados e cobertos por testes dedicados (17/17 em `authority-failclosed.test.ts`), com regressão completa limpa (42 arquivos / 1.145 testes).
  - **Limitações Residuais Conhecidas:**
    1. **Escopo plano de `aliases` por método no LSP (`extensions/idd-core/src/lsp/tsDiagnostics.ts:408, 460-476`):** `aliases` não faz tracking por escopo de bloco nem trata sombreamento de parâmetros em callbacks (mesma limitação de `@idd/eslint-plugin` em `packages/eslint-plugin-idd/src/rules/state-mutation.ts:42, 122-135`), podendo gerar falso positivo se um nome usado como alias de `this` for reutilizado posteriormente para outro objeto no mesmo método; tampouco rastreia desestruturação de campos (`const { itens } = this; itens.push(...)`), mutação indireta interprocedural ou método de objeto literal aninhado (`const o = { m() { this.x = 1; } }`).
    2. **Ausência de validação TSDoc no LSP em tempo real (`extensions/idd-core/src/lsp/tsDiagnostics.ts`):** o LSP fiscaliza mutações diretamente contra `.intent.yaml` (fonte única de autoridade) e valida decorators `@Intent(...)`, mas não acusa divergência `.intent.yaml` ↔ TSDoc no editor (coberta por `idd verify` e `idd review`).
    3. **Defaults legados fora de `cli/src/commands/` (`cli/src/lib/config.ts:26, 78`):** `DEFAULTS.model` e `writeDefaultConfig` ainda contêm `'claude-sonnet-5'` (inócuo para chamadas LLM que usam `resolverModelo()`, mas visível no `.idd/config.yaml` gerado por `idd init`).
    4. **Parâmetro `model` em `reviewSemantic`/`analyzeModules` (`cli/src/commands/review.ts:259, 351, 527, 551`):** aceito na assinatura por retrocompatibilidade, mas sobreposto por `resolverModelo()` dentro de `AnthropicProvider.completeJson` (`cli/src/lib/llm/anthropic.ts:40`).
    5. **Precedência de `unknown` em `verify.ts` sem `--semantic-required` (`cli/src/commands/verify.ts:1151-1154, 1231`):** se `verify --semantic --fail-on=critical` for invocado **sem** `--semantic-required` e houver drift crítico estático simultâneo à indisponibilidade do LLM, `status` vira `'unknown'` e `hasCritical` fica `false` (não ocorre em `idd-verify.yml:54` nem no template `init.ts:236`, que exigem `--semantic-required`).
    6. **Helpers de URI e performance no LSP (`extensions/idd-core/src/lsp/server.ts:210-231, 352, 407, 422`):** `loadWorkspaceContracts` relê os `.intent.yaml` do disco sem cache a cada `onDidChangeContent`, e os handlers legados `onDefinition`/`onRenameRequest` ainda constroem URIs com `'file://' + filePath` em vez de `pathToFileURL`.
    7. **Output em PR vazio no `idd-review.yml` (`.github/workflows/idd-review.yml:123-126` × `cli/src/commands/review.ts:671-674`):** quando `parseGitDiff` retorna 0 arquivos, `cmdReview` retorna cedo sem criar `/tmp/idd-review/comment.md` (exit 0), fazendo o fallback *fail-closed* de `idd-review.yml:123-125` registrar `outcome=unknown` com exit 0.

---

### E04: Implementação Canônica do Domínio Racha de Conta Pix *(Trilha B — Caso Piloto)*
- **Trilha:** **Trilha B — Caso Piloto de Validação Ponta-a-Ponta** (mantida para provar o ciclo real do motor e sanar `I1`/`I2`; não constitui requisito conceitual do motor genérico).
- **Incongruências resolvidas:** I1, I2.
- **Objetivo técnico:** Implementar as classes de domínio `Mesa` e `Pagamento` cobrindo rigorosamente os 8 contratos da Fase 0 e as 53 decisões do autor. Eliminar a validação do algoritmo rejeitado de maior resto no Livro de Recusas.
- **Arquivos a modificar ou criar:**
  - `fase0/racha-conta/src/types.ts`: Tipos canônicos de domínio (`Participante`, `ItemConsumido`, `Consumo`, `Cota`, `EstadoMesa`, `EstadoPagamento`).
  - `fase0/racha-conta/src/Mesa.ts`: Implementação do agregado raiz com os 6 métodos contratados (`criar`, `incluirParticipante`, `registrarItemConsumido`, `calcularCotas`, `fechar`, `gerarCobrancaPix`) e TSDoc completo gerado conforme contrato.
  - `fase0/racha-conta/src/Pagamento.ts`: Implementação da entidade com os 2 métodos contratados (`enviarComprovante`, `confirmar`) e TSDoc completo.
  - `fase0/racha-conta/src/index.ts`: Re-exportações canônicas.
  - `cli/src/__tests__/livro-de-recusas.test.ts`: Atualizar suíte de testes de "Soma Zero" para importar o domínio canônico `fase0/racha-conta/src/Mesa.ts` e validar o algoritmo de rodízio alfabético contínuo (D-002, D-022, D-032, D-035, D-036).
- **Ferramenta matemática que decide algo:** Aritmética modular inteira exata para distribuição determinística de centavos indivisíveis e rateio proporcional com arredondamento comercial.
- **Critério de aceite mensurável:**
  1. 100% dos 8 contratos da Fase 0 possuem implementação canônica correspondente;
  2. O teste de "Soma Zero" no Livro de Recusas executa contra `fase0/racha-conta/src/Mesa.ts` e passa 100%;
  3. O algoritmo rejeitado de maior resto (`domain_rules.ts:95-100`) é completamente desvinculado dos testes ativos;
  4. Linter de cerca de mutação (`@idd/eslint-plugin`) valida `Mesa.ts` e `Pagamento.ts` com zero violações.
- **Comando de gate exato:**
  ```powershell
  cd "c:\IDE IDD Claude-VS Code\idd-ide\cli"; npm run build; npx vitest run src/__tests__/livro-de-recusas.test.ts
  ```
- **Veredito da Revisão (Fase 2c):** `[x] APROVADA (Selo: ✅ implementado e verificado)`
  - **Data de auditoria:** 2026-12-07T00:50:00Z
  - **Auditor:** Engenheiro Sênior e Revisor Técnico Independente (Fable)
  - **Auditoria do Diff e Evidências no Código Duro:**
    1. **Modelo canônico e tipos (`fase0/racha-conta/src/types.ts:1-133`, `index.ts:1-29`):** correspondência 1-a-1 com `fase0/racha-conta/modelo/dominio.mmd:2-32` e `modelo/estados.yaml:1-40` — `EstadoMesa` (`'Aberta' | 'Fechada'`, `types.ts:5`, D-044), `EstadoPagamento` (`'Pendente' | 'Confirmado'`, `types.ts:8`, D-045), `Participante` (`:11-15`), `ItemConsumido` (`:18-24`), `Consumo` (`:27-30`), `Cota` (`:33-39`) e `CobrancaPix` (`:42-48`). `RegistroEntidadesMesa` (`types.ts:79-133`) encapsula coleções internas privadas (`participantesInternos`, `itensInternos`, `consumosInternos`) e devolve cópias defensivas (`{ ...item }`) em `ReadonlyArray<T>`.
    2. **Cobertura dos 6 contratos de `Mesa` e bijeção TSDoc (`fase0/racha-conta/src/Mesa.ts:164-636`):**
       - `Mesa.criar` (`Mesa.ts:206-239`, `contratos/Mesa.criar.intent.yaml`, TN-01): exige `nomeResponsavel` e `chavePix` (D-003, D-016), aplica taxa padrão `10` ou finita `>= 0` (D-023), registra responsável como `Participante` e inicia aberta (`fechada_em = null`); `@intent Mesa.criar`, `@mutates nenhum`.
       - `Mesa.incluirParticipante` (`Mesa.ts:241-282`, `contratos/Mesa.incluirParticipante.intent.yaml`, TN-02): valida mesa aberta (`:253-255`, D-031), autor `responsavel_id` (`:256-258`, D-030) e unicidade de nome via `normalizarNomeParticipante` (`:18-20, 265-268`, D-026); `@intent Mesa.incluirParticipante`, `@mutates nenhum`, `@readonly fechada_em`.
       - `Mesa.registrarItemConsumido` (`Mesa.ts:284-357`, `contratos/Mesa.registrarItemConsumido.intent.yaml`, TN-03): valida mesa aberta (D-031), autor `responsavel_id` (D-030), preço inteiro `>= 0` (C-02), mínimo 1 consumidor (`:312-314`, `INV-003`), pertencimento à mesma mesa com deduplicação de consumidores (`:316-326`, `INV-004`) e ordem 1-based (`:333`); `@intent Mesa.registrarItemConsumido`, `@mutates nenhum`, `@readonly fechada_em`, `@invariant INV-003`/`INV-004`.
       - `Mesa.calcularCotas` (`Mesa.ts:359-495`, `contratos/Mesa.calcularCotas.intent.yaml`, TN-04): funciona em mesa aberta ou fechada (`D-039`), exige ao menos 1 item (`:371-373`), ordena itens por `ordem` (`:370`) e participantes por `compararNomesAlfabeticamente` (`:23-27, 375-377`, D-022), aplica rodízio alfabético contínuo dos centavos indivisíveis (`cursorRodizio`, `:388-425`, D-002/D-022) pulando não-consumidores (`:414`, `INV-002`), calcula total da taxa em aritmética `BigInt` exata *half-up* via `calcularTaxaComercialCentavos` (`:33-86, 429-432`, D-035), rateia a taxa proporcionalmente ao consumo (`BigInt`, `:435-450`) continuando o mesmo `cursorRodizio` (`:451-467`, D-032/D-036) e valida `INV-005` (`:474-476`) e `INV-001` (`:486-492`); `@intent Mesa.calcularCotas`, `@mutates nenhum`, `@readonly taxa_servico_percentual`, `@invariant INV-001`/`INV-002`/`INV-005`.
       - `Mesa.fechar` (`Mesa.ts:497-519`, `contratos/Mesa.fechar.intent.yaml`, TN-05): permite fechar inclusive sem itens (D-040), restringe ao `responsavel_id` (D-031), impede reabertura/segundo fechamento (D-037) e muta exclusivamente `this.fechada_em` (`:518`); `@intent Mesa.fechar`, `@mutates fechada_em`.
       - `Mesa.gerarCobrancaPix` (`Mesa.ts:521-566`, `contratos/Mesa.gerarCobrancaPix.intent.yaml`, TN-06): exige mesa fechada (C-01, D-031), participante da mesa distinto do responsável (C-02) e cota `> 0` (`:547-549`, C-03, D-041), gerando payload EMVCo/BR Code (`montarBrCodePix`, `:136-162`, D-015) com checksum `CRC-16/CCITT-FALSE` (`:89-103`); `@intent Mesa.gerarCobrancaPix`, `@mutates nenhum`, `@readonly fechada_em, chave_pix`, `@invariant INV-005`.
    3. **Cobertura dos 2 contratos de `Pagamento` e quitação derivada (`fase0/racha-conta/src/Pagamento.ts:17-127`, `Mesa.ts:619-635`):**
       - `Pagamento.enviarComprovante` (`Pagamento.ts:48-97`, `contratos/Pagamento.enviarComprovante.intent.yaml`, TN-07): exige mesa fechada (D-031), participante distinto do responsável com cota `> 0` (`:68-71`, D-041) e URL não vazia; permite substituição preservando `id` apenas enquanto `confirmado_em === null` (`:78-95`, D-027, D-045) e registra `valor_centavos` da cota no momento do envio (`:68, 96`, D-028); `@intent Pagamento.enviarComprovante`, `@mutates nenhum`.
       - `Pagamento.confirmar` (`Pagamento.ts:99-126`, `contratos/Pagamento.confirmar.intent.yaml`, TN-08): exige `atorId === responsavelMesaId` (`:111-113`, D-024), `comprovante_url` preenchido (`:114-116`) e `confirmado_em === null` (`:117-119`, estado terminal Confirmado D-045), mutando exclusivamente `this.confirmado_em` (`:125`); `@intent Pagamento.confirmar`, `@mutates confirmado_em`, `@readonly comprovante_url`.
       - `Mesa.estaTotalmenteQuitada` (`Mesa.ts:619-635`) deriva a quitação total dos pagamentos confirmados dispensando responsável e cotas zero (D-041, D-044).
    4. **Saneamento do Livro de Recusas e desvinculação do algoritmo rejeitado (`cli/src/__tests__/livro-de-recusas.test.ts:1-496`):**
       - `livro-de-recusas.test.ts:7` importa `Mesa`, `Pagamento` e `calcularCrc16CcittFalse` de `../../../fase0/racha-conta/src/index.ts`, eliminando o import legado de `paradigma/40-evidencias/apps-exemplos/racha_conta_pix/domain_rules.ts` (`MesaRachaDominio`).
       - Recusas #1 a #6 (`livro-de-recusas.test.ts:20-273`) mantidas integralmente intocadas, sem relaxamento de asserções, preservando o alinhamento com `paradigma/00-canone/LIVRO-DE-RECUSAS.md:8-18`.
       - Suíte de Soma Zero (`livro-de-recusas.test.ts:286-495`) exercita 50 mesas semeadas (`mulberry32(0x20261029)`) sobre `Mesa`, valida `INV-001`, `INV-002` e `INV-005`, recusa divergência de 1 centavo (`:352-373`), comprova explicitamente divergência contra o algoritmo rejeitado de maior resto (`:375-427`) e cobre o ciclo completo `Mesa` + `Pagamento` (`:429-495`).
    5. **Gates e verificações registrados em `docs/fable/log-execucao.md:298-327`:** `cli` `tsc --noEmit` + build + `livro-de-recusas.test.ts` (10/10, exit 0); `fase0/racha-conta/src` `tsc --strict` (0 erros) + `Mesa.test.ts` (13/13) + `Pagamento.test.ts` (3/3); `@idd/eslint-plugin` programático em `{types,Mesa,Pagamento,index}.ts` (0 erros, 0 avisos, com controle negativo falhando em `[INV-ENCAP-01]`); `idd verify fase0/racha-conta/contratos --fail-on=critical` (8/8 com score 100%, 0 testes faltando, 0 drifts críticos); `idd fase0 gate1` e `gate2` verdes; regressão completa `cli` `npm test` (42 arquivos / 1.147 testes, exit 0); varredura com zero ocorrências de `domain_rules|MesaRachaDominio` em testes ativos e `fase0/racha-conta/src/`.
  - **Cumprimento dos Critérios de Aceite:**
    - [x] 100% dos 8 contratos da Fase 0 possuem implementação canônica correspondente em `Mesa.ts` e `Pagamento.ts` com bijeção TSDoc exata e testes `[A-01]` dedicados (`Mesa.test.ts:11, 50, 79, 144, 245, 264`; `Pagamento.test.ts:8, 107`).
    - [x] Teste de "Soma Zero" no Livro de Recusas (`cli/src/__tests__/livro-de-recusas.test.ts:7, 286-495`) executa contra `fase0/racha-conta/src/Mesa.ts` (via `index.ts`) e passa 100% (10/10), com Recusas #1–#6 intactas (`:20-273`).
    - [x] Algoritmo rejeitado de maior resto (`paradigma/40-evidencias/apps-exemplos/racha_conta_pix/domain_rules.ts:95-100`) completamente desvinculado dos testes ativos (`log-execucao.md:326-327`).
    - [x] Linter de cerca de mutação (`@idd/eslint-plugin`: `state-mutation` + `no-exposed-mutable-state`) valida `Mesa.ts` e `Pagamento.ts` (e `types.ts`/`index.ts`) com zero violações (`log-execucao.md:308-316`).
  - **Limitações Residuais Conhecidas:**
    1. **Opacidade do colaborador `RegistroEntidadesMesa` perante a análise AST estática (`fase0/racha-conta/src/types.ts:79-133`, `Mesa.ts:170`, `cli/src/lib/fase0/astGraph.ts:145-164, 366-368`, `cli/src/lib/mutationFence.ts:35-101`, `packages/eslint-plugin-idd/src/rules/state-mutation.ts:165-171`, `extensions/idd-core/src/lsp/tsDiagnostics.ts:526-532`):** porque `entidades` tem tipo declarado `RegistroEntidadesMesa` (classificado como colaborador não-coleção `outro` / `nonCollectionFields`) e seus métodos (`adicionarParticipante`, `adicionarItem`, `adicionarConsumo`) não pertencem ao conjunto `ARRAY_MUTATORS`, nem `astGraph`/`mutationFence`, nem `@idd/eslint-plugin`, nem o LSP inspecionam mutações internas de `participantesInternos`/`itensInternos`/`consumosInternos` ou impediriam estaticamente uma chamada mutadora acidental a `this.entidades.adicionar*(...)` dentro de métodos `@mutates nenhum` (como `Mesa.calcularCotas` ou `Mesa.gerarCobrancaPix`).
    2. **Métodos fábrica `static` fora do escopo de cercas `this`-cêntricas (`Mesa.ts:212-239`, `Pagamento.ts:54-97`, `astGraph.ts:112-137`, `state-mutation.ts:75-95`, `tsDiagnostics.ts:460-538`):** `Mesa.criar` e `Pagamento.enviarComprovante` criam e manipulam instâncias locais (`const mesa = new Mesa(...)`; `return new Pagamento(...)`), sobre as quais as regras baseadas em `this` não rastreiam mutações.
    3. **Substituição de comprovante em memória dependente de `pagamentoAnterior` (`Pagamento.ts:54-97`):** como `Pagamento` possui atributos `readonly` (exceto `confirmado_em`), `enviarComprovante` retorna uma nova instância preservando `pagamentoAnterior.id` (`:92-94`); em uso em memória sem camada de repositório, a unicidade de um pagamento por participante (D-027) depende de o chamador repassar `pagamentoAnterior` e substituir a referência anterior.
    4. **Parâmetros padrão e autorização por chamador (`Mesa.ts:250, 298, 504`, `Pagamento.ts:106-113`):** `Mesa.incluirParticipante`, `Mesa.registrarItemConsumido` e `Mesa.fechar` usam `atorId = this.responsavel_id` como default caso o argumento seja omitido, e `Pagamento.confirmar(atorId, responsavelMesaId)` confia no `responsavelMesaId` informado pelo chamador (já que `Pagamento` em `dominio.mmd:25-32` não referencia `Mesa`).
    5. **Escopo de IDs de aceite em arquivo de teste compartilhado (`cli/src/commands/verify.ts:859-890`):** `checkAcceptanceTests` busca o marcador `A-01` no arquivo `Mesa.test.ts` (ou `Pagamento.test.ts`) inteiro sem isolar por `describe` do método; em E04 os 8 métodos possuem testes `[A-01]` reais e individuais (`Mesa.test.ts:11, 50, 79, 144, 245, 264`; `Pagamento.test.ts:8, 107`), mas o verificador genérico não distinguiria caso um método futuro reutilizasse o mesmo ID `A-01` omitindo seu teste específico.
    6. **Validação de invariantes matemáticas ainda restrita a casos unitários/semeados nesta entrega (`fase0/racha-conta/src/__tests__/Mesa.test.ts`, `livro-de-recusas.test.ts:288-350`):** a suíte de propriedades `fast-check` (10.000 iterações sobre `INV-001`..`INV-005`) e a prova SMT `UNSAT` em `z3-solver` pertencem ao escopo da entrega **E05**.

---

### E05: Verificação Formal e Execução de Invariantes — Motor Genérico (Trilha A) + Prova Piloto (Trilha B)
- **Trilha:** **Híbrida — Trilha A (Núcleo Genérico de Invariantes PBT/SMT)** + **Trilha B (Instanciação sobre o Piloto `racha-conta`)**.
- **Incongruências resolvidas:** I5 (Postulado P3 — invariantes de negócio executáveis).
- **Objetivo técnico:** Tirar as invariantes da condição de meros marcadores lexicais criando uma **camada genérica reutilizável de verificação formal/propriedades** em `cli/src/lib/verification/` (Trilha A) e validando-a empiricamente contra as 5 invariantes do domínio piloto `racha-conta` (Trilha B).
- **Arquivos a modificar ou criar:**
  - **[Trilha A — Motor Genérico]** `cli/src/lib/verification/smtProver.ts` e `cli/src/lib/verification/invariantHarness.ts`: Abstração genérica de prova SMT sobre `z3-solver` (WebAssembly, fragmento QF_LIA, interface padronizada retornando `UNSAT | SAT (com contraexemplo) | UNKNOWN`) e contrato estruturado de registro/execução de invariantes nomeadas (`INV-*`) via `fast-check`, integrável a qualquer módulo do CLI.
  - **[Trilha B — Piloto]** `cli/src/lib/verification/z3RateioProver.ts`: Especialização sobre `smtProver.ts` provando que a violação de `INV-001` ($\sum \text{cotas} \ne \text{total}$) é **UNSAT** em QF_LIA.
  - **[Trilha B — Piloto]** `fase0/racha-conta/test/invariants.property.test.ts`: Suíte `fast-check` (10.000 iterações) citando nominalmente `INV-001`..`INV-005` e o rodízio alfabético contínuo.
  - `cli/src/__tests__/z3-rateio.test.ts`: Testes automatizados do núcleo `smtProver.ts` (incluindo detecção de contraexemplo `SAT` quando uma fórmula é corrompida) e do provador `z3RateioProver.ts`.
- **Ferramenta matemática que decide algo:**
  1. Property-Based Testing com Shrinking determinístico (`fast-check`, 10.000 iterações estocásticas);
  2. Provador de Teoremas SMT (`z3-solver` em fragmento QF_LIA comprovando negação UNSAT).
- **Critério de aceite mensurável:**
  1. 10.000 execuções do fast-check sem uma única quebra das 5 invariantes em cenários aleatórios de mesas e taxas;
  2. Provador Z3 retorna formalmente `UNSAT` para a condição de violação de soma do rateio com centavos indivisíveis;
  3. Se a regra de arredondamento for corrompida propositalmente, o teste reprova imediatamente.
- **Comando de gate exato:**
  ```powershell
  cd "c:\IDE IDD Claude-VS Code\idd-ide"; npx vitest run fase0/racha-conta/test/invariants.property.test.ts cli/src/__tests__/z3-rateio.test.ts
  ```
- **Veredito da Revisão (Fase 2c):** `[ ] Pendente`

---

### E06: Dualidade SHALA — Modo 1 (Heurístico) e Modo 2 (Entropia Semântica Deep) *(Trilha A — Motor Genérico)*
- **Trilha:** **Trilha A — Implementação Efetiva da Proposta Estrutural do Paradigma IDD (Motor Genérico, P6 semântico / Fase 0).**
- **Incongruências resolvidas:** I7.
- **Objetivo técnico:** Implementar a decisão formal do autor: Modo 1 rápido consultivo offline como padrão e Modo 2 de Entropia Semântica Deep real para sistemas críticos.
- **Arquivos a modificar ou criar:**
  - `cli/src/lib/fase0/shala.ts`:
    - **Modo 1 (Heurística rápida consultiva):** Preservar a execução offline sem dependência externa, desprovida de jargões indevidos (Earley/SAT), operando com pesos e contraexemplos declarados;
    - **Modo 2 (Entropia Semântica Deep):** Coleta $N$ interpretações formais independentes via `LlmProvider` com amostragem estocástica ($\tau > 0$), executa agrupamento por equivalência lógica bidirecional ($A \implies B \land B \implies A$) e calcula a Entropia de Shannon discreta:
      $$H(X) = - \sum_{i=1}^K p_i \log_2 p_i$$
      onde $K$ é o número de clusters semânticos e $p_i$ é a frequência empírica do cluster $i$.
  - `cli/src/commands/fase0.ts`: Adicionar flag `--deep` ao comando `idd fase0 shala <caso>`.
  - `cli/src/__tests__/shala-deep.test.ts`: Testes unitários com simulação controlada de $N$ saídas demonstrando o agrupamento lógico e o cálculo exato de $H$ em bits.
- **Ferramenta matemática que decide algo:** Entropia de Shannon sobre classes de equivalência semântica empírica (Farquhar et al., *Nature*, 2024).
- **Critério de aceite mensurável:**
  1. Modo padrão opera 100% offline em menos de 50 ms sem chamadas de rede;
  2. Flag `--deep` agrupa $N$ amostras em classes de equivalência e computa $H$ em bits reais;
  3. Quando todas as amostras são equivalentes ($K=1$), $H = 0.00$ bits; quando dividem-se em dois clusters simétricos ($K=2$), $H = 1.00$ bit;
  4. Ambiguidade profunda detectada ($H > 0.5$ bits) emite aviso formal ao operador.
- **Comando de gate exato:**
  ```powershell
  cd "c:\IDE IDD Claude-VS Code\idd-ide\cli"; npm run build; npx vitest run src/__tests__/shala-deep.test.ts
  ```
- **Veredito da Revisão (Fase 2c):** `[ ] Pendente`

---

### E07: Compilador do Dicionário de Ações e Vocabulário (DAV) e Motor de Fé Bayesiana *(Trilha A — Motor Genérico)*
- **Trilha:** **Trilha A — Implementação Efetiva da Proposta Estrutural do Paradigma IDD (Motor Genérico, Postulados P4 e P5).**
- **Incongruências resolvidas:** I8.
- **Objetivo técnico:** Atender à determinação do autor de não rebaixar os Princípios 4 e 5, tornando verdade o compilador de DAV na Fase 0 e o mecanismo de Fé Bayesiana em código duro — incorporando a salvaguarda curatorial contra não-estacionaridade (mudança de contrato ou modelo LLM).
- **Arquivos a modificar ou criar:**
  - `cli/src/lib/fase0/davCompiler.ts`: Compilador genérico que lê `fase0/<caso>/modelo/metodos.yaml` e contratos v2 para gerar o catálogo canônico DAV em JSON Schema e YAML (`dav.json` e `dav.yaml`), mapeando `{ id, action_name, aggregate, actor, inputs_schema, state_mutation_allowed, preconditions, invariants }`.
  - `cli/src/lib/fase0/bayesianFaith.ts`: Motor de autonomia probabilística Beta-Binomial:
    - Priori por criticidade da ação: $\text{Beta}(\alpha_0, \beta_0)$;
    - Atualização com proteção a não-estacionaridade (recomendação curatorial): suporte a fator de esquecimento temporal $\gamma \in (0, 1]$ e *reset* explícito da evidência acumulada sempre que o hash do contrato ou o identificador do modelo LLM mudar;
    - Cálculo do limite inferior do intervalo de credibilidade de 95% ($Q_{0.025}$ da distribuição Beta via fração contínua da função Beta Incompleta Regularizada);
    - Portão de autonomia Confirm-Once: transição para autônomo ocorre apenas se $Q_{0.025} \ge \tau_{\text{autonomia}}$ (ex: 0.95).
  - `cli/src/commands/fase0.ts`: Adicionar subcomando `idd fase0 dav <caso>`.
  - `cli/src/__tests__/bayesian-faith.test.ts`: Teste matemático da atualização Beta-Binomial e dos limiares de credibilidade.
- **Ferramenta matemática que decide algo:** Estatística Bayesiana Conjugada (Modelo Beta-Binomial e função quantil para intervalo de credibilidade de 95%).
- **Critério de aceite mensurável:**
  1. `idd fase0 dav racha-conta` compila com sucesso o arquivo `fase0/racha-conta/dav.json` cobrindo as 8 ações do Racha com validação de schema;
  2. O motor probabilístico recusa autonomia quando $Q_{0.025} < 0.95$ (ex: 2 sucessos e 0 falhas com prior Beta(1,1) resulta em $Q_{0.025} \approx 0.19$, recusando autonomia);
  3. A autonomia é desbloqueada estritamente quando o histórico empírico garante o intervalo de credibilidade exigido.
- **Comando de gate exato:**
  ```powershell
  cd "c:\IDE IDD Claude-VS Code\idd-ide\cli"; npm run build; npx vitest run src/__tests__/bayesian-faith.test.ts; node dist/index.js fase0 dav racha-conta
  ```
- **Veredito da Revisão (Fase 2c):** `[ ] Pendente`

---

### E08: Rastreabilidade Estrutural com Graphify Open Source *(Trilha B — Ecossistema Externo)*
- **Trilha:** **Trilha B — Integração Complementar de Ferramenta Externa** (mantida com degradação graciosa; o motor nativo não depende de Python/`graphifyy`).
- **Incongruências resolvidas:** I11 (parte externa).
- **Objetivo técnico:** Integrar o projeto open source `graphify` (v0.9.99) na verificação determinística de rastreabilidade entre código implementado e contratos formais, com degradação graciosa informada.
- **Arquivos a modificar ou criar:**
  - `cli/src/lib/fase0/graphifyIntegration.ts`: Leitor e auditor de `graph.json` gerado pelo comando externo `graphify update`:
    - Verifica correspondência dos nós do tipo `method` (com confiança `EXTRACTED`) com os 8 métodos dos contratos v2;
    - Alerta sobre métodos públicos não contratados no código de domínio;
    - Degradação graciosa: se o executável `graphify` ou o arquivo `graph.json` não estiver presente, emite aviso explícito sem quebrar o fluxo padrão do CLI.
  - `cli/src/commands/fase0.ts`: Adicionar comando de auditoria de grafo `idd fase0 audit-traceability <caso> --graph <caminho>`.
  - `cli/src/__tests__/graphify-traceability.test.ts`: Teste automatizado com fixture real de `graph.json` validando a checagem biunívoca.
- **Ferramenta matemática que decide algo:** Teoria dos Grafos (Mapeamento de correspondência biunívoca entre subgrafos induzidos de contratos e código com arestas dirigidas `EXTRACTED`).
- **Critério de aceite mensurável:**
  1. O gate aprova quando os 8 contratos do Racha mapeiam perfeitamente para os nós do grafo gerado sobre `fase0/racha-conta/src/`;
  2. O gate reprova se for injetado um método público na classe `Mesa` sem contrato v2 correspondente;
  3. Mensagens de aviso diferenciam claramente arestas `EXTRACTED` de `INFERRED`.
- **Comando de gate exato:**
  ```powershell
  cd "c:\IDE IDD Claude-VS Code\idd-ide\cli"; npm run build; npx vitest run src/__tests__/graphify-traceability.test.ts
  ```
- **Veredito da Revisão (Fase 2c):** `[ ] Pendente`

---

### E09: Automação de CI/CD, Portões Determinísticos e `CODEOWNERS` no Servidor GitHub *(Trilha A — Raiz Real de Confiança)*
- **Trilha:** **Trilha A — Implementação Efetiva da Proposta Estrutural do Paradigma IDD (Eixo GitHub — P2, P3, P6).**
- **Incongruências resolvidas:** I9 e **R3** (fechamento do modelo de ameaça agêntico no servidor).
- **Objetivo técnico:** Estabelecer no GitHub a **raiz real de autoridade fora do alcance de agentes locais**, automatizando os gates da Fase 0, cerca de mutação, integridade matemática e proteção administrativa (`CODEOWNERS`) sobre contratos, dicionário e decisões humanas.
- **Arquivos a modificar ou criar:**
  - `.github/CODEOWNERS`: Proteger explicitamente `**/*.intent.yaml`, `**/decisoes.md`, `.intent/ubiquitous-dictionary.json`, `project.intent.yaml` e `paradigma/00-canone/` sob aprovação humana exclusiva do owner.
  - `.github/workflows/ci.yml`: Pipeline com execução sequencial determinística (*fail-closed*):
    1. Instalação limpa e build do CLI e plugins (`npm ci`, `npm run build`);
    2. Suíte de testes unitários do CLI e `@idd/eslint-plugin`;
    3. Governança global (`idd dictionary check --strict` e `idd verify --project`);
    4. Gate 1 com verificação criptográfica SHA-256 (`idd fase0 gate1 racha-conta`);
    5. Gate 2 de integridade referencial (`idd fase0 gate2 racha-conta`);
    6. Geração e validação de DAV (`idd fase0 dav racha-conta`);
    7. Suíte de invariantes (fast-check e SMT Z3 — com estratégia de execução seletiva por módulos afetados em PRs maiores);
    8. ESLint de cerca de mutação (`@idd/state-mutation`) e checagem de bijeção `.intent.yaml`↔TSDoc sobre `fase0/racha-conta/src/`;
    9. Verificação do Racha via CLI (`idd verify fase0/racha-conta/contratos --fail-on=critical`).
- **Ferramenta matemática que decide algo:** Autômato Finito Determinístico de Pipeline (função de transição booleana onde qualquer falha resulta em parada e reprovação do build) combinado a controle de acesso assimétrico no servidor remoto.
- **Critério de aceite mensurável:**
  1. Os arquivos `.github/CODEOWNERS` e `.github/workflows/ci.yml` existem e passam em validação estrutural;
  2. Todos os comandos da esteira rodam localmente com exit code 0;
  3. Injeção de uma mutação ilegal em `Mesa.ts`, divergência `.intent.yaml`↔TSDoc ou corrupção de 1 bit em `decisoes.md` bloqueiam o pipeline.
- **Comando de gate exato:**
  ```powershell
  cd "c:\IDE IDD Claude-VS Code\idd-ide"; node cli/dist/index.js fase0 gate1 racha-conta && node cli/dist/index.js fase0 gate2 racha-conta && npx vitest run fase0/racha-conta/test/invariants.property.test.ts
  ```
- **Veredito da Revisão (Fase 2c):** `[ ] Pendente`

---

### E10: Recalibração Canônica do Enunciado e Fronteira Honesta Frontend/PWA *(Nova — Trilha B)*
- **Trilha:** **Trilha B — Recalibração Conceitual & Fronteira Frontend/UI** (mantida para blindagem acadêmica e coerência do repositório; alterações no Cânone exigem ratificação explícita do autor).
- **Achados resolvidos:** **R5** de [`docs/VEREDITO-CURADORIA-ACADEMICA-CODIGO-DURO-2026-11-29.md`](../VEREDITO-CURADORIA-ACADEMICA-CODIGO-DURO-2026-11-29.md).
- **Objetivo técnico:** Alinhar o texto canônico e a camada Frontend do repositório aos limites reais verificados na pilha `IA × GitHub × Backend × Frontend`.
- **Arquivos a modificar ou criar:**
  - `paradigma/00-canone/IDD-CANONE.md` (sob ratificação expressa de Eliézer Rosa — errata ou `v1.0-rc2`) e `paradigma/00-canone/AFIRMACOES.md`:
    - Recalibrar "código derivado e regenerável" para "código circunscrito e substituível sob invariantes executáveis";
    - Explicitar a **Taxonomia de Verificabilidade (`Backend` × `Frontend` × `IA` × `GitHub`)** e o escopo de *effect boundary* (`this.*` vs. I/O externo);
    - Registrar o servidor Git protegido como única fronteira real de autoridade contra bypass agêntico local.
  - `packages/idd-ui-pwa/src/App.tsx` (`:49-109`): Rotular explicitamente na UI o verificador leve do browser (`detectMutations`) como *preview léxico offline* (não equivalente ao verificador AST/ESLint) e corrigir o bypass da linha 73 em contratos somente-leitura (`allowedFields: []`, `readOnlyFields: []`).
  - `docs/ROADMAP.md`: Atualizar contagens de testes, status pós-E03 e referência formal à revisão curatorial.
- **Critério de aceite mensurável:**
  1. Cânone e `AFIRMACOES.md` ratificados sem contradição com os limites comprovados em código duro;
  2. Build da PWA (`packages/idd-ui-pwa`: `npm run build`) passa com aviso transparente de preview léxico e sem falso verde em contratos somente-leitura;
  3. `idd dictionary check --strict` e `idd verify --project` seguem exit code 0.
- **Comando de gate exato:**
  ```powershell
  cd "c:\IDE IDD Claude-VS Code\idd-ide\packages\idd-ui-pwa"; npm run build; cd "..\.."; node cli/dist/index.js dictionary check --strict; node cli/dist/index.js verify --project
  ```
- **Veredito da Revisão (Fase 2c):** `[ ] Pendente`

---

## 4. Ordem de Execução Recomendada e Decisão de Próximo Passo (Pós-E03.5)

Com **E01, E02, E03 e E03.5 aprovadas** (toda a base de autoridade unificada e *fail-closed* da Trilha A fechada), o planejamento oferece **dois caminhos ordenados** sob autorização explícita do autor (sempre 1 entrega atômica por vez com auditoria independente Fase 2c):

1. **Caminho 1 — Fechar Cadeia Ponta-a-Ponta (recomendado para desbloquear E05 completa de uma vez):**
   - **`E04`** (Trilha B — implementar `fase0/racha-conta/src/{types,Mesa,Pagamento,index}.ts` já sob autoridade unificada + sanear `livro-de-recusas.test.ts`, eliminando I1/I2) → **`E05`** (Trilha A `smtProver.ts`/`invariantHarness.ts` + Trilha B `INV-001`..`INV-005` + Z3 UNSAT) → **`E06`** (SHALA Deep) → **`E07`** (DAV + Fé Bayesiana) → **`E08`** (Graphify) → **`E09`** (CI + `CODEOWNERS`) → **`E10`** (Recalibração Canônica & PWA).
2. **Caminho 2 — Seguir Estritamente pela Trilha A (Motor Genérico) antes do Piloto:**
   - **`E06`** (SHALA Deep — Entropia Semântica, 100% independente de `Mesa.ts`) ou **`E07`** (Compilador DAV + Motor de Fé Bayesiana — lê `modelo/metodos.yaml` + contratos v2 já existentes, independente de `Mesa.ts`), deixando **`E04` + `E05`** para o passo seguinte.

**Status atual:** Aguardando determinação explícita de Eliézer Rosa sobre qual entrega atômica autorizar em seguida (**`E04`**, **`E06`** ou **`E07`**).
