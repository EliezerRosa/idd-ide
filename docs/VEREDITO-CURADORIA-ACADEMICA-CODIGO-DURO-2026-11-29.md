# Veredito de Curadoria Acadêmica: Código Duro × Paradigma IDD (Formulação Eliézer Rosa)

**Data de emissão:** 2026-11-29  
**Corte do repositório auditado:** `EliezerRosa/idd-ide`, branch `feat/fusao-v2-e-honestidade`, commit base `989ab77` (pós-entregas Fable E01, E02 e E03)  
**Postura metodológica:** Curadoria acadêmica em Engenharia de Software, Métodos Formais, Análise Estática/Compiladores e Engenharia de Sistemas Agênticos (*padrão ICSE / FSE / OOPSLA / IEEE TSE*)  
**Escopo da avaliação:** Confronto entre os **postulados teóricos e arquiteturais da formulação** ([`paradigma/00-canone/IDD-CANONE.md`](../paradigma/00-canone/IDD-CANONE.md)) e o **motor genérico efetivamente implementado em código duro** (`packages/core`, `cli/`, `packages/eslint-plugin-idd`, `extensions/idd-core`, `packages/idd-ui-pwa`, `.github/workflows`), **independentemente de qualquer exemplo ou aplicativo piloto** (*Racha de Conta*, *Barbearia*, *Cafeteria*, *Refrigeração* etc.).  
**Regra epistêmica:** Nenhuma afirmação é aceita sem lastro direto em `arquivo:linha` ou em teoremas e limites verificáveis da ciência da computação e da pilha tecnológica atual.

---

## 1. Sumário Executivo e Veredito Global

### Veredito Curatorial (em três planos)

1. **Plano Conceitual (a Formulação em si):** **Coerente como síntese de engenharia e parcialmente original na articulação operacional, mas superestendida em três enunciados centrais.** A formulação de Eliézer Rosa tem mérito genuíno ao reunir *Comando Epistêmico*, *Linguagem Ubíqua como gate verificável*, *contratos circunscritos de mutação* e *DAV (separação estrita entre interpretação de intenção e circulação de dados)* como resposta ao *vibe coding* e ao fracasso histórico do MDA. Contudo, o núcleo conceitual apresenta tensões não resolvidas entre: (i) a tese de *código derivado e regenerável* sob LLMs não-determinísticos, (ii) a promessa de *verificação determinística contínua* frente à indecidibilidade semântica (Teorema de Rice) e à incompletude de ASTs intraprocedurais, e (iii) a ausência de delimitação formal entre domínios de alta tratabilidade lógica (**Backend/Domínio**) e domínios de validação perceptiva/interativa (**Frontend/UI**).
2. **Plano da Implementação Efetiva (`idd-ide` em `989ab77`):** **Protótipo de pesquisa com fundação estrutural real, ainda incompleto frente aos próprios postulados centrais.** O repositório não é vaporware: possui **113 arquivos TypeScript** no CLI (41 suítes / 1.128 testes), núcleo `@idd/core` compartilhado, normalização formal 2NF–BCNF por fecho de Armstrong, verificação de fronteiras de *Bounded Context*, dicionário ubíquo como *hard gate*, procedência criptográfica SHA-256 nas decisões humanas e cerca de mutação AST para TypeScript. Porém, **o código duro atual ainda não instancia três pilares distintivos da própria formulação**: (a) execução verificável de invariantes de negócio contra código (hoje restrita a checagem léxica/estrutural), (b) compilador/runtime DAV e motor de Fé Bayesiana (zero código no `idd-ide`), e (c) entropia semântica empírica em SHALA (hoje árvore heurística por regex). Além disso, a auditoria revelou **fragmentação da fonte de autoridade em três vínculos desconectados** (CLI `.intent.yaml`, ESLint TSDoc e LSP `@Intent`) e **falhas silenciosas (*fail-open*) no revisor de PR e no CI**.
3. **Plano da Efetividade Tecnológica (`IA × GitHub × Backend × Frontend`):** **Alta tração estrutural no eixo `Backend + GitHub CI`, tração intermediária sob contenção no eixo `IA`, e tração estruturalmente baixa no eixo `Frontend`.** Na tecnologia existente em 2026, o IDD é tecnicamente viável e útil **não** como compilador universal de linguagem natural para sistemas completos descartáveis, mas como **arquitetura de governança contratual e contenção de risco para agentes de IA sobre núcleos de domínio tipados**, tendo o servidor Git (GitHub) como única raiz real de confiança.

### Classificação Sintética das Evidências

| Dimensão Avaliada | Classificação Curatorial | Síntese Objetiva |
| :--- | :--- | :--- |
| **Originalidade da formulação** | **Síntese arquitetural legítima (não paradigma formal autônomo)** | Recombina DBC (Meyer), DDD (Evans), BDD (North), Literate Programming (Knuth) e SDD com foco específico em contenção de agentes de IA (Comando Epistêmico, DAV, Confirm-Once). |
| **Consistência Proposta × Código** | **Parcial (núcleo estrutural real; pilares semânticos/estatísticos ausentes)** | Forte em contratos YAML, dicionário, BCNF, fronteiras de contexto, SHA-256 e cerca de mutação TS; fraco/ausente em invariantes executáveis, DAV, Fé Bayesiana, SHALA empírico e autoridade unificada. |
| **Efetividade com IA (2026)** | **Viável como contenção; inviável como compilação determinística pura** | Contratos v2 reduzem ambiguidade do prompt; porém LLMs são estocásticos, têm limite real de raciocínio semântico (Issue #30) e contornam gates locais se tiverem shell. |
| **Efetividade com GitHub (2026)** | **Forte em potencial; hoje perfurado por brechas nos próprios workflows** | GitHub é o único plano real de enforcement (*branch protection*, `CODEOWNERS`, CI obrigatório); hoje `idd-verify.yml` e `idd-review.yml` têm lacunas objetivas que permitem falso verde. |
| **Efetividade no Backend** | **Alta (melhor aderência do paradigma)** | Aderente a domínio puro, contratos de método, schema/SQL, OpenAPI, PBT e SMT em fragmentos decidíveis; limitado hoje por monocultura TS e cegueira para I/O/mutação externa a `this.*`. |
| **Efetividade no Frontend** | **Baixa no desenho contratual atual** | Contratos YAML/AST governam bem payloads/ações de borda, mas não capturam layout, responsividade, a11y ou estados visuais assíncronos — fato exposto pela própria PWA do repositório (`App.tsx`, 2.005 linhas sem contrato). |

---

## 2. Confronto Estrutural: Proposta-Conceituação × Implementação Efetiva

### 2.1 A Tese Central (`IDD-CANONE.md §1`) sob Escrutínio

O Cânone (`paradigma/00-canone/IDD-CANONE.md:12-19`) enuncia quatro proposições acopladas:

1. *A intenção humana em linguagem natural é a fonte de autoridade;*
2. *Ela é compilada em contratos estruturados (invariantes, vocabulário de ações, critérios de aceite);*
3. *Uma verificação determinística confere continuamente a aderência;*
4. *O código, produzido em boa parte por IA, é derivado e regenerável, permanecendo rastreável à intenção.*

O confronto direto com o código duro revela **dois achados estruturais maiores**, independentes de qualquer aplicativo de negócio:

#### Achado 1 — Tríplice Fragmentação da Fonte de Autoridade (contradição interna de engenharia)
Embora o postulado P1 exija uma fonte única de autoridade (o contrato de intenção), o motor implementado no `idd-ide` opera hoje com **três mecanismos incompatíveis e não reconciliados** para vincular contrato e código TypeScript:

- **Canal A — CLI (`idd verify` / `mutationFence.ts`):** lê `.intent.yaml` externo via `@idd/core` (`cli/src/commands/verify.ts:1018`) e localiza a classe/método no arquivo `.ts` por `target_class`/`target_method` (`verify.ts:121-302`, `cli/src/lib/mutationFence.ts:35-101`).
- **Canal B — ESLint (`@idd/eslint-plugin`):** ignora completamente o arquivo `.intent.yaml` e lê **comentários TSDoc embutidos no próprio código-fonte** (`@intent`, `@mutates`, `@readonly`) via `parseTsDocContract` (`packages/eslint-plugin-idd/src/rules/state-mutation.ts:48-54`). Um agente pode alterar `@mutates` dentro do mesmo `.ts` em que introduz uma mutação indevida e passar limpo pelo ESLint sem tocar no `.intent.yaml`.
- **Canal C — LSP (`extensions/idd-core/src/lsp/server.ts`):** ignora TSDoc e procura **decorators TypeScript `@Intent("...")`** (`ts.isDecorator`, `extensions/idd-core/src/lsp/server.ts:199-207, 238-246`). Pior: na função `visitMutation` (`server.ts:211-232`), o LSP:
  1. não verifica se o receptor é `this` (qualquer `obj.campo = x` é tratado como mutação de campo);
  2. na linha 217 (`!isAllowed && contract.allowedFields.size > 0`), **desativa a proteção para contratos somente-leitura** (`allowed_fields: []`), permitindo qualquer mutação;
  3. compara `property.name.text` (ex.: `fechada_em`) diretamente contra `contract.allowedFields` que em contratos v2 armazena nomes qualificados (ex.: `Mesa.fechada_em`), causando divergência nominal sistemática.

**Diagnóstico curatorial:** Enquanto CLI, ESLint e LSP lerem fontes diferentes (`.intent.yaml`, TSDoc in-tree e decorator `@Intent`) com regras divergentes de semântica somente-leitura, a "fonte única de autoridade" existe no discurso e em `@idd/core`, mas está **quebrada na camada de enforcement**.

#### Achado 2 — A Tensão da "Regenerabilidade" sob LLMs Estocásticos (a sombra do MDA)
O próprio Cânone (`IDD-CANONE.md:72`) reconhece corretamente o fracasso do **MDA/OMG (2001)**: sem round-trip fiel e com drift, o modelo apodrece (*spec rot*). A saída proposta pelo IDD é substituir geradores determinísticos rígidos por LLMs + verificação contínua.

Porém, do ponto de vista de teoria de compiladores, **geração por LLM não é compilação determinística**:
- Em `cli/src/commands/generate.ts:280-319` e `cli/src/lib/llm/anthropic.ts:21-51`, a chamada ao modelo depende de inferência estocástica remota (`MODELO_PADRAO = 'claude-opus-5-5'`, sujeita a atualizações de pesos do fornecedor e `betas: ['server-side-fallback-2026-07-01']`). Mesmo com JSON Schema fixo, duas execuções não produzem árvores sintáticas idênticas nem invariâncias de latência/memória/estruturas auxiliares.
- Além disso, `cmdGenerate` (`cli/src/commands/generate.ts:528-540`) grava artefatos sobrescrevendo um arquivo inteiro por contrato (`<dir>/<sub>.<ext>`), sem capacidade de *merge* AST em agregados coesos com múltiplos métodos.
- Consequência teórica: **código real em produção não é "descartável" como um `.class` ou `.o` gerado por `javac`/`gcc`**. Quando a formulação chama o código de "derivado e regenerável" sem restringir o escopo, cria uma promessa mais forte do que a computação baseada em LLMs sustenta. O enunciado rigoroso e defensável é: **código co-evoluído e substituível em unidades circunscritas (método/módulo), condicionado à existência de invariantes executáveis que decidam equivalência observacional suficiente**.

---

### 2.2 Matriz dos 6 Postulados (`P1`–`P6`) × Motor Genérico

Legenda de diagnóstico curatorial:
- **Sustentado em código duro:** existe mecanismo verificável aderente ao postulado (com limites explícitos).
- **Hiato de implementação:** ausência de código no motor atual, mas tecnicamente viável sem contradição.
- **Tensão conceitual / limite teórico:** o enunciado promete mais do que o mecanismo escolhido ou a computação permitem sem recalibração.

| Postulado (`IDD-CANONE.md §3`) | O que a Formulação Postula | O que o Código Duro Realmente Garante Hoje (`arquivo:linha`) | Diagnóstico Curatorial |
| :--- | :--- | :--- | :--- |
| **P1. Intenção como fonte de autoridade** | Mudanças nascem da intenção escrita; código é derivado, regenerável e rastreável até ela. | Parser canônico v1+v2 ([`packages/core/src/contract.ts:1-421`](../packages/core/src/contract.ts)); Intent Store SQLite (`cli/src/lib/store.ts`); `idd generate` serializa v2 sem `[object Object]` e preserva `depends_on` no snapshot ([`generate.ts:259-317, 550`](../cli/src/commands/generate.ts)); `idd verify` resolve classes coesas ([`verify.ts:121-302`](../cli/src/commands/verify.ts)). | **Sustentado parcialmente + Tensão conceitual.** Rastreabilidade documental/contratual existe; porém há **tríplice fragmentação de autoridade** (CLI vs. ESLint vs. LSP), `cmdGenerate` não faz merge AST em classes coesas e "regenerabilidade total" colide com o não-determinismo de LLMs. |
| **P2. Comando Epistêmico humano** | Humano detém *quê* e *porquê* (intenção, invariantes, decisões, ética); agente detém *como*. | Carimbo SHA-256 canônico e autoria obrigatória em decisões humanas ([`cli/src/lib/fase0/casos.ts:130-211`](../cli/src/lib/fase0/casos.ts)); Gate 1c determinístico bloqueia adulteração de 1 bit ou decisão sem hash ([`cli/src/lib/fase0/gate1.ts:72-110`](../cli/src/lib/fase0/gate1.ts)); campo `ethics` no schema v2 (`contract.ts:43-46`). | **Sustentado na Fase 0 local + Hiato de enforcement no servidor.** O selo criptográfico é sólido como detecção de integridade, mas **não impede** um agente com shell de recalcular o hash ou ignorar o gate localmente enquanto `gate1` não rodar em CI protegido por `CODEOWNERS` (ausente em `.github/workflows/idd-verify.yml`). O campo `ethics` é apenas metadado passivo (nenhuma regra o consome). |
| **P3. Invariantes como contrato verificável** | Regras de negócio inegociáveis são checadas por mecanismo determinístico (e futuramente prova formal). | **Cerca de mutação AST (TS):** [`astGraph.ts`](../cli/src/lib/fase0/astGraph.ts) (`get`/`set`, `READS`/`WRITES`, blast radius), [`mutationFence.ts:35-101`](../cli/src/lib/mutationFence.ts) e [`state-mutation.ts:1-177`](../packages/eslint-plugin-idd/src/rules/state-mutation.ts) (bloqueiam escrita em `this.*` fora de `allowed_fields`, `read_only_fields`, `this[dinamico]`, `(this as any)`, `Object.assign(this)` e `Reflect.set(this)`). **Análise estática AST:** [`verify.ts:429-804`](../cli/src/commands/verify.ts) escopada por método (5 categorias de segurança/validação). **Normalização formal:** 2NF–BCNF via Armstrong em [`fds.ts:1-328`](../cli/src/lib/domain/fds.ts). | **Sustentado para propriedades estruturais + Hiato crítico para invariantes de negócio + Limite teórico.** O código verifica *quem pode mutar qual campo de `this`* e *se há `if/throw`*, mas **zero invariantes de negócio são executadas ou provadas** (`state-mutation.ts` nunca lê `currentContract.invariants`; zero `fast-check`; zero Z3/SMT). Pela incompletude de AST local, continua vulnerável a aliases de subpropriedade (`const xs = this.itens; xs.push(x)`), mutação interprocedural (`helper(this)`) e qualquer efeito colateral fora de `this.*`. |
| **P4. DAV — Deterministic Action Vocabulary** | LLM produz apenas `{ação, parâmetros}` em vocabulário fechado; dados circulam só em código determinístico; fast-path pré-LLM. | Apenas Layer 0 (Dicionário Ubíquo de termos) em [`packages/core/src/dictionary.ts`](../packages/core/src/dictionary.ts). Zero compilador DAV, zero esquema de ações compilado e zero roteador/fast-path no repositório `idd-ide`. | **Hiato total de implementação no motor `idd-ide`.** Embora exista evidência em repositório externo de aplicação (RVM Designações), o motor genérico do paradigma ainda não materializa P4 — tornando-o hoje uma diretriz arquitetural documentada, não um componente verificável do ferramental IDD. |
| **P5. Confirm-Once com Fé Bayesiana** | Humano aprova plano uma vez; autonomia cresce estritamente por evidência acumulada (nunca por fé). | Protocolo sequencial em arquivo (`rodadas/*.md` → `.aplicada` → `decisoes.md`) restrito ao módulo `cli/src/lib/fase0/`. Zero modelo estatístico Beta-Binomial, zero intervalo de credibilidade, zero estado `CONFIRMED` global e zero *Risk Dial* *evidence-gated*. | **Hiato total de implementação para Fé Bayesiana + Tensão prática.** Além de inexistente em código, a calibração de "autonomia por evidência" enfrenta um problema estatístico clássico fora de testes sintéticos: taxas de sucesso em domínios não-estacionários (mudança de requisito, mudança de versão do LLM) violam a hipótese i.i.d. de um modelo Beta-Binomial simples — o que exigirá decaimento temporal (*forgetting factor*) ou reset por mudança de contrato/modelo quando for implementado. |
| **P6. Linguagem Ubíqua governada** | Termos do domínio têm dicionário; termo fora do dicionário é ambiguidade antes do código. | [`packages/core/src/dictionary.ts`](../packages/core/src/dictionary.ts), [`cli/src/commands/dictionary.ts`](../cli/src/commands/dictionary.ts), LSP (`idd.dictionary.*`), hard gate `dictionary check --strict` em [`.github/workflows/idd-verify.yml:46-47`](../.github/workflows/idd-verify.yml). | **Sustentado em código duro (com escopo léxico).** É o postulado mais coerentemente fechado ponta-a-ponta (core → CLI → LSP → CI). Limite real: opera sobre tokens PascalCase / `[[Termo]]` e listas manuais de sinônimos; não detecta polissemia contextual (ambiguidade de uma mesma palavra com dois sentidos de domínio), o que depende de SHALA semântico ainda não implementado. |

### 2.3 As Quatro Camadas do Cânone (`IDD-CANONE.md §2`)

- **Filosofia:** bem delimitada e epistemologicamente madura após a reconciliação documental de `2026-11-25` (separação clara entre *vibe coding*, *prompt engineering*, *SDD* e a formulação de E. Rosa).
- **Método:** fortemente materializado na **Fase 0** (Loop 1 + Loop 2 + Gate 1 + Gate 2 com 21 critérios em `cli/src/lib/fase0/gate2.ts` + normalização formal 2NF–BCNF em `fds.ts`), mas **desconectado da Fase de Execução** (a ponte Fase 0 → geração coesa → invariantes executáveis → CI ainda não fechou).
- **Arquitetura (de produto/runtime):** **camada ausente no código duro do `idd-ide`** (DAV, fast-path, fallback UI e Sagas com compensação em 4 fases existem apenas como especificação documental no acervo).
- **Ferramenta:** CLI maduro em amplitude (28 comandos, 113 arquivos TS), porém heterogêneo em qualidade interna — coexistem módulos rigorosos (`@idd/core`, `fds.ts`, `astGraph.ts`, `mutationFence.ts`, `generate.ts`/`verify.ts` pós-E03) ao lado de comandos legados ainda baseados em `fetch` cru, `'claude-sonnet-5'` e *fail-open* (`capture.ts:57-78, 143`, `diff.ts:244-291`, `review.ts:127-162`, `cli/src/index.ts:164`).

---

## 3. Teste de Efetividade na Pilha Tecnológica Existente (`IA × GitHub × Backend × Frontend`)

Para testar se a formulação sobrevive fora do papel, confronta-se o paradigma com as propriedades físicas e operacionais das quatro peças que compõem a engenharia de software real em 2026.

### 3.1 Eixo IA (LLMs e Agentes Autônomos de Código)

**Onde a formulação acerta frente à tecnologia de IA atual:**
- **Contratos estruturados v2 + Dicionário Ubíquo reduzem entropia de geração:** fornecer `target_class`, `target_method`, `allowed_fields`, `read_only_fields`, invariantes nomeadas e critérios Given/When/Then com `output_config: { format: { type: 'json_schema' } }` (`cli/src/lib/llm/anthropic.ts:32`) reduz objetivamente deriva de interface e alucinação de escopo quando comparado a prompts livres.
- **Separação de papéis (Executor × Revisor Independente):** empiricamente validada no próprio histórico do repositório (a auditoria da Entrega E03 bloqueou 4 defeitos concretos na Rodada 1, incluindo regressão de `[object Object]` via `yaml_snapshot` no Store).

**Onde a tecnologia de IA atual impõe atrito ou refuta premissas fortes:**
1. **Indecidibilidade e limite de profundidade semântica (LLM como juiz):** o próprio repositório documentou empiricamente (Issue #30 em `docs/ROADMAP.md:141, 232-235`) que `idd verify --semantic` falhou em detectar uma divergência lógica genuína em `evolver.ts` mesmo com o arquivo inteiro no contexto. Pior: no código duro atual, `cli/src/commands/review.ts:150-161` implementa `semanticCheck` como **fail-open** (se a API falhar ou o JSON quebrar, retorna `{ score: 100, violations: [] }`), e `cli/src/commands/diff.ts:276` trunca o código em **2.000 caracteres**. **Conclusão:** LLMs funcionam bem como *geradores restringidos* e *revisores auxiliares*, nunca como oráculos finais de correção semântica.
2. **Modelo de ameaça agêntico local:** agentes modernos (Claude Code, Codex, Antigravity, Cursor) possuem acesso irrestrito ao sistema de arquivos e ao shell local. Qualquer verificação estritamente local (`.git/hooks`, ESLint lendo TSDoc no próprio `.ts`, ou `decisoes.md` sem proteção remota) pode ser contornada acidental ou instrumentalmente pelo agente (`--no-verify`, edição simultânea de contrato/TSDoc e código, enfraquecimento de testes).
3. **Custo e latência da entropia semântica (SHALA Deep):** amostragem estocástica de $N$ gerações + matriz de implicação bidirecional ($O(N^2)$ ou $O(N \cdot K)$ chamadas LLM) tem custo e latência incompatíveis com o loop interativo de edição de código; só é operacionalmente sustentável como gate assíncrono de **Fase 0** (antes do código) em requisitos de alta criticidade — o que torna correta a decisão do autor por dualidade (Modo 1 offline rápido + Modo 2 `--deep` sob demanda).
4. **Não-determinismo vs. "código regenerável":** como demonstrado em §2.1, LLMs não são compiladores puros; regenerar um módulo de produção inteiro sem testes de propriedade/contrato executáveis reintroduz regressões silenciosas.

### 3.2 Eixo GitHub (Git, PRs, Actions, Branch Protection, `CODEOWNERS`)

**Onde o GitHub é o sustentáculo indispensável da formulação:**
- Na pilha de 2026, **o GitHub é a única fronteira de autoridade real** fora do alcance de um agente local. Combinando *Branch Protection* + `CODEOWNERS` exigindo aprovação humana exclusiva em `**/*.intent.yaml`, `**/decisoes.md`, `.intent/ubiquitous-dictionary.json` e `project.intent.yaml` + *Required Status Checks* determinísticos, o postulado **P2 (Comando Epistêmico)** deixa de ser acordo moral e passa a ser **restrição criptográfica/administrativa de acesso**.

**Onde o código duro atual falha na fronteira com o GitHub (evidências diretas):**
1. **`idd-review.yml` + `review.ts` nasce cego em runners efêmeros:** o workflow [`.github/workflows/idd-review.yml:86-109`](../.github/workflows/idd-review.yml) executa `idd review` num runner Ubuntu limpo onde `.idd/store.db` não existe; porém `analyzeModules` (`cli/src/commands/review.ts:189-200`) consulta `store.getIntent(mod, sub)` em vez de ler `.intent.yaml` do disco, fazendo todos os arquivos caírem em `status: 'no-intent'`. Adicionalmente, `fileToModule` (`review.ts:80-101`) assume layout `src/<mod>/<sub>.ts`, não resolvendo arquiteturas coesas ou `fase0/<mod>/src/<Classe>.ts`.
2. **`idd-verify.yml` tem três brechas de enforcement:**
   - Linha 52 ([`.github/workflows/idd-verify.yml:50-52`](../.github/workflows/idd-verify.yml)) executa `cd cli && node dist/index.js verify --fail-on=critical` a partir de `cli/`, nunca verificando contratos fora de `cli/`;
   - Linha 58 ([`.github/workflows/idd-verify.yml:54-60`](../.github/workflows/idd-verify.yml)) executa `verify --semantic --fail-on=critical` **sem** `--semantic-required`, de modo que erro/timeout do provedor (`status: 'unknown'`) não reprova o job;
   - Linhas 68–88 não executam `fase0 gate1` (verificação SHA-256 das decisões humanas) nem `fase0 gate2`, e executam `@idd/eslint-plugin` apenas sobre `npm run lint:example` (`:88`).
3. **Atrito real de propostas ainda não construídas no GitHub:**
   - **Git bimodal (`shadow/main`):** exige sincronização automatizada de commits entre duas árvores, o que gera conflitos frequentes de merge, poluição de histórico de PRs e atrito severo com ferramentas padrão (GitHub Code Review, Dependabot, `git bisect`).
   - **CI pesado (SMT Z3 + PBT 10.000 iterações):** viável em GitHub Actions **apenas se** restrito a módulos críticos alterados no diff (execução seletiva por *blast radius* / *affected graph*); rodar provas SMT indiscriminadamente em cada commit degrada o ciclo de feedback.

### 3.3 Eixo Backend (Domínio, Persistência/SQL, APIs, Transações, Runtime DAV)

**Diagnóstico:** o Backend — em particular a **camada de domínio puro, contratos de API e persistência relacional** — é o terreno onde a formulação IDD entrega **valor mensurável real** com a tecnologia de 2026:
- **O que funciona com rigor matemático hoje no `idd-ide`:**
  - Normalização relacional 2NF, 3NF e BCNF por fecho de Armstrong, cobertura mínima e verificação de junção sem perda (*chase*) em [`cli/src/lib/domain/fds.ts:1-328`](../cli/src/lib/domain/fds.ts) (delimitado honestamente por `MAX_EXPONENTIAL_ATTRS = 20` em `:10`);
  - Isolamento arquitetural de *Bounded Contexts* em [`packages/core/src/project.ts`](../packages/core/src/project.ts) + `verify --project` (138 arquivos, 0 importações ilegais);
  - Cerca de mutação sobre estado de instância `this.*` em [`astGraph.ts`](../cli/src/lib/fase0/astGraph.ts), [`mutationFence.ts`](../cli/src/lib/mutationFence.ts) e [`state-mutation.ts`](../packages/eslint-plugin-idd/src/rules/state-mutation.ts) (capturando atribuições, `get`/`set`, mutadores de coleção, `(this as any)`, `this[dinamico]`, `Object.assign(this)` e `Reflect.set(this)`);
  - Contrato OpenAPI (`idd api`) e diff de evolução de schema (`idd domain evolve`).

**Limites duros do Backend que o motor atual ainda não vence:**
1. **Cegueira para efeitos colaterais fora de `this.*`:** no backend real, a maioria das violações críticas ocorre em **I/O externo** (queries SQL, chamadas HTTP, filas, cache Redis, sistema de arquivos, mutação de parâmetros recebidos por referência). A cerca AST atual fiscaliza exclusivamente mutações de propriedades da própria instância (`this.*`), e deliberadamente isenta colaboradores injetados (`this.repo.delete(id)` em [`state-mutation.ts:165-171`](../packages/eslint-plugin-idd/src/rules/state-mutation.ts)). Sem *effect typing* (como em Koka/Effect-TS) ou injeção estrita de capacidades (*object-capability model*), o motor não impede que um método declarado "somente-leitura" dispare um `UPDATE` no banco via repositório injetado.
2. **Contornos intraprocedurais de AST:** `const xs = this.itens; xs.push(x)` (alias de subpropriedade) e `helper(this)` (mutação em função auxiliar externa) atravessam tanto `mutationFence.ts` quanto `state-mutation.ts` sem alerta, porque nenhum dos dois realiza análise de *points-to* / *taint* interprocedural.
3. **Monocultura TypeScript:** apesar de `packages/core/src/contract.ts:9` listar 6 linguagens (`typescript`, `javascript`, `python`, `go`, `rust`, `java`), **100% da verificação AST, cerca de mutação, ESLint, LSP e `verify --project` funcionam apenas em TypeScript/JavaScript**; as demais linguagens caem em remoção textual de comentários + regex (`cli/src/commands/verify.ts:715-776`).
4. **Invariantes executáveis ainda pendentes:** no backend real, propriedades algébricas e financeiras (conservação de soma, idempotência, monotonicidade de estados) só ganham força quando compiladas em **Property-Based Testing (`fast-check`)**, **constraints de banco (`CHECK`/triggers/transações ACID)** e **SMT (Z3 UNSAT)** sobre fragmentos decidíveis (QF_LIA/QF_BV) — camada prevista nas entregas E04–E05, ainda inexistente no motor.

### 3.4 Eixo Frontend (UI Reativa, Estado Visual, UX, Browser/PWA)

**Diagnóstico:** o Frontend é o **ponto de menor efetividade** da formulação contratual atual — e o próprio repositório `idd-ide` serve como prova empírica involuntária disso:

1. **Autoevidência no próprio código do `idd-ide`:**
   - [`packages/idd-ui-pwa/src/App.tsx`](../packages/idd-ui-pwa/src/App.tsx) possui **2.005 linhas** em um único arquivo React (`useState`/`useMemo`) sem **nenhum `.intent.yaml`** governando sua interface, acessibilidade, navegação ou estado visual;
   - Para evitar empacotar `~10 MB` do compilador TypeScript no bundle Web, a própria PWA teve que abandonar a AST e reimplementar a cerca de mutação com **regex** (`sanitizarCodigoParaPwa` + `detectMutations`, [`packages/idd-ui-pwa/src/App.tsx:49-109`](../packages/idd-ui-pwa/src/App.tsx)), que ignora aliases, mutações dinâmicas e ainda pula verificação quando `allowedFields` e `readOnlyFields` estão vazios (`:73`);
   - A extensão VS Code (`extensions/idd-core/src/lsp/server.ts:194-246`) não valida componentes React/DOM nem sincroniza com o modelo TSDoc/YAML unificado, apresentando os 3 defeitos estruturais descritos em §2.1.
2. **Inadequação estrutural do contrato puramente lógico/YAML para UX:**
   - **O que o IDD governa bem no Frontend:** a **fronteira de dados e comandos** (DTOs tipados, máquinas de estado finitas de tela como XState, vocabulário fechado DAV de ações disparadas pela UI, isolamento de imports em `project.intent.yaml` onde `pwa` e `ui-extension` já têm `allowed_dependencies: []`).
   - **O que contratos YAML/AST não decidem no Frontend:** overflow de viewport em DPIs diferentes, hierarquia visual, contraste real renderizado, foco de teclado/ARIA, latência percebida de animações, *race conditions* visuais entre React/DOM/CSS e ergonomia semântica.
   - **Consequência curatorial:** No Frontend, a verificação determinística de intenção **não pode** ser puramente sintática (AST/YAML); exige **oráculos de execução em browser real** (Playwright / Chrome DevTools / testes de regressão visual / auditorias a11y automatizadas) acoplados aos critérios de aceite. Tratar Frontend sob o mesmo modelo contratual de métodos OO de Backend gera ou burocracia improdutiva (*spec rot* de UI) ou cobertura ilusória.

---

## 4. Quadro Consolidado de Contradições Internas e Riscos à Validade

Ordenados do maior para o menor risco de comprometer a credibilidade científica e prática do paradigma:

| Prioridade | Risco / Contradição | Evidência no Código Duro | Efeito se Não Corrigido |
| :---: | :--- | :--- | :--- |
| **R1** | **Fragmentação da Fonte de Autoridade (3 vínculos divergentes)** | CLI lê `.intent.yaml` (`verify.ts:1018`); ESLint lê TSDoc in-tree (`state-mutation.ts:48-54`); LSP lê `@Intent` decorator (`lsp/server.ts:199-246`) com bug em `allowedFields = []` (`:217`). | O mesmo código passa num verificador e falha no outro; agente pode adulterar TSDoc no próprio `.ts` e driblar o ESLint. |
| **R2** | **Ausência de Invariantes Executáveis (P3 incompleto)** | `state-mutation.ts` nunca referencia `currentContract.invariants`; `gate1.ts`/`gate2.ts` fazem apenas checagem léxica/referencial; zero `fast-check`/Z3 no repo. | O paradigma prova *estrutura* (quem muta qual campo), mas não prova *correção de domínio* — criando risco de falsa sensação de segurança. |
| **R3** | **Brechas *Fail-Open* e Pontos Cegos no GitHub CI** | `review.ts:155, 161` retorna `score: 100` em erro de API/JSON e depende de SQLite local vazio em CI (`:189`); `idd-verify.yml:52` roda de `cd cli` e `:58` omite `--semantic-required`; Fase 0 fora do CI. | A única fronteira real contra bypass agêntico (o servidor GitHub) pode aprovar PRs desalinhados com selo verde. |
| **R4** | **Motor Sem Camada Arquitetural de Runtime (P4/P5 ausentes no `idd-ide`)** | Zero código de compilador DAV, fast-path ou Fé Bayesiana no `idd-ide`; SHALA em `shala.ts:680-803` ainda usa multiplicadores fixos por regex. | Os diferenciais mais originais da formulação Eliézer Rosa frente a Spec Kit / Kiro / Stockley ficam restritos a prosa ou a outro repositório isolado. |
| **R5** | **Enunciado Superestendido de Regenerabilidade e Fronteira Frontend** | `IDD-CANONE.md:14-15` ("código derivado e regenerável"); `generate.ts:528-540` sem merge AST; `packages/idd-ui-pwa/src/App.tsx` (2.005 linhas) sem contrato e com fallback regex (`:49-109`). | Expõe a tese à crítica clássica do MDA (2001) e à refutação imediata em projetos com forte componente visual/UX ou multi-linguagem. |

---

## 5. Recomendações Curatoriais (Recalibração Conceitual + Prioridades de Engenharia)

### 5.1 Recalibrações na Formulação (para blindagem acadêmica)

1. **Trocar "código derivado e regenerável" por "código circunscrito e substituível sob invariantes executáveis":** explicitar que LLMs não são compiladores determinísticos; a substituibilidade segura decorre do acoplamento entre **escopo circunscrito** (`Classe.metodo`), **cerca de mutação** e **oráculos executáveis** (PBT + testes de contrato + SMT em fragmentos decidíveis).
2. **Declarar explicitamente a Taxonomia de Verificabilidade por Camada (`Backend × Frontend × IA × GitHub`):**
   - *Domínio puro / regras algébricas:* verificável por AST + PBT + SMT (fragmento decidível);
   - *Infraestrutura / I/O:* verificável por fronteiras de contexto + capacidades injetadas + testes de integração;
   - *Frontend / UX:* contrato governa máquina de estados e ações DAV; fidelidade visual/ergonômica é verificada por oráculos de browser/DOM/a11y;
   - *Servidor Git (GitHub):* raiz única de autoridade (*branch protection* + `CODEOWNERS` + CI determinístico *fail-closed*); gates locais são *feedback cognitivo*, não fronteira de segurança.
3. **Explicitar o escopo de *effect boundary*:** reconhecer que a cerca de mutação atual governa apenas estado próprio de instância (`this.*`) em TypeScript; efeitos externos (SQL/HTTP/repositórios) exigem contratos de capacidade explícitos (ou arquitetura *Functional Core, Imperative Shell*, na qual o domínio contratado é puro e não recebe repositórios mutáveis).

### 5.2 Prioridades Estruturais no Motor `idd-ide` (independentes de domínio)

1. **Unificar a Fonte de Autoridade (fechar R1):**
   - Tornar `.intent.yaml` a única fonte de verdade consumida por CLI, ESLint e LSP — ou adicionar um gate determinístico obrigatório garantindo bijeção exata entre o TSDoc in-tree gerado (`tsdoc.ts`) e o `.intent.yaml` correspondente;
   - Corrigir `extensions/idd-core/src/lsp/server.ts:211-232` (restringir a `this`, normalizar nomes qualificados `Classe.campo`, honrar `allowedFields.size === 0` como somente-leitura e suportar contratos sem decorator `@Intent`).
2. **Tornar o Plano GitHub 100% *Fail-Closed* (fechar R3):**
   - Corrigir `cli/src/commands/review.ts` (eliminar *fail-open* `{ score: 100 }`, migrar para `LlmProvider`, ler `.intent.yaml` diretamente do repositório em vez de depender de `.idd/store.db` efêmero, e unificar `capture.ts`/`diff.ts` em `LlmProvider`);
   - Ajustar `.github/workflows/idd-verify.yml` para rodar `verify` a partir da raiz do repositório, incorporar os gates determinísticos da Fase 0 (`gate1` SHA-256 + `gate2`) e exigir `--semantic-required` quando o modo semântico for gate de merge.
3. **Executar a Sequência E04–E09 do Plano Fable ([`docs/fable/02-plano.md`](fable/02-plano.md)) com rigor de generalização:**
   - **E05 (PBT + Z3 UNSAT)** fecha a maior lacuna científica de **P3**;
   - **E06 (SHALA Deep)** transforma a heurística em experimento falsificável de entropia semântica;
   - **E07 (DAV Compiler + Fé Bayesiana)** materializa **P4** e **P5** dentro do próprio motor `idd-ide` (recomendando-se incorporar fator de esquecimento ou reset por mudança de contrato/modelo na atualização Beta-Binomial);
   - **E09 (CI determinístico completo)** fecha a arquitetura de confiança no servidor GitHub.

---

## 6. Conclusão Final do Curador

No corte `2026-11-29` (`989ab77`), o Paradigma IDD na formulação de Eliézer Rosa **já superou o estágio de mera especulação retórica**: existe um núcleo real de compilação de contratos, governança de vocabulário, normalização formal até BCNF, procedência criptográfica de decisões humanas e contenção AST de mutações em TypeScript.

Entretanto, **a implementação efetiva ainda sustenta apenas a metade estrutural do paradigma** — não a sua promessa completa. Os três saltos que separam o estado atual de uma contribuição tecnicamente irrefutável em Engenharia de Software com IA são: **(1) unificar a fonte de autoridade entre CLI, ESLint, LSP e CI *fail-closed* no GitHub**; **(2) provar e testar invariantes de domínio executáveis contra código duro (E04–E05)**; e **(3) materializar no próprio motor os diferenciais conceituais da formulação (SHALA empírico, compilador DAV e governança probabilística de autonomia — E06–E07)**, recalibrando simultaneamente a tese de regenerabilidade e a fronteira entre Backend e Frontend à luz dos limites reais da computação de 2026.
