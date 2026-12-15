/* IDD Pro Kit — Navegação, Glossário Técnico (40 termos), Mapa de Maturidade e Desafios Sênior */
(function () {
  const scriptEl = document.currentScript;
  const AULA_ID = (scriptEl && scriptEl.getAttribute('data-aula')) || 'index';
  const STORAGE_KEY = 'idd_aulas_pro_progress_v1';

  const AULAS_META = {
    '01': { title: 'Aula 01 • Arquitetura IDD & Honestidade Epistêmica', file: './aula-01-arquitetura-idd.html' },
    '02': { title: 'Aula 02 • Contratos YAML, Schemas & Dicionário Ubíquo', file: './aula-02-yaml-contratos-dicionario.html' },
    '03': { title: 'Aula 03 • Fase 0: MER/UML, Cadeia SHA-256 & Gates', file: './aula-03-fase0-gates-sha256.html' },
    '04': { title: 'Aula 04 • Cerca Estática: AST, ESLint & LSP', file: './aula-04-ast-eslint-lsp.html' },
    '05': { title: 'Aula 05 • Verificação Forte: PBT (fast-check) & Z3 SMT', file: './aula-05-pbt-z3-smt.html' },
    '06': { title: 'Aula 06 • CI/CD, GitHub Actions, CODEOWNERS & SQLite', file: './aula-06-ci-github-actions-store.html' },
    '07': { title: 'Aula 07 • IDD em Qualquer Stack (Sem Extensão)', file: './aula-07-pipeline-pro-sem-extensao.html' },
  };

  // Glossário técnico apurado (40 termos)
  const GLOSSARY = [
    // Contratos & YAML
    { term: 'YAML (YAML Ain\'t Markup Language)', cat: 'Contratos & YAML', def: 'Formato de serialização baseado em indentação usado para contratos de intenção, dicionários e workflows de CI. Armadilhas clássicas: coerção implícita ("Norway problem": NO virando false em YAML 1.1), tabs inválidos e anchors (&/*) que obscurecem diffs.' },
    { term: 'JSON Schema', cat: 'Contratos & YAML', def: 'Especificação declarativa para validar estrutura, tipos, enums e campos obrigatórios de documentos JSON/YAML antes que cheguem ao motor ou ao CI.' },
    { term: 'Dicionário Ubíquo (DDD)', cat: 'Contratos & YAML', def: 'Vocabulário controlado do domínio (ex.: Mesa, Comanda, Pagamento) checado por `idd dictionary check --strict` para impedir sinônimos ambíguos entre especificação e código.' },
    { term: 'Contrato de Intenção', cat: 'Contratos & YAML', def: 'Artefato versionado em Git que formaliza objetivo, escopo, invariantes, pré/pós-condições e critérios de recusa antes da geração de código.' },
    { term: 'Invariante', cat: 'Contratos & YAML', def: 'Propriedade que deve permanecer verdadeira em todos os estados alcançáveis do sistema (ex.: INV-001: soma das parcelas pagas nunca excede o total da mesa).' },
    { term: 'Confirm-Once', cat: 'Contratos & YAML', def: 'Protocolo em que cada decisão ambígua é registrada uma única vez com hash/ID, evitando que o agente reinterprete ou reverta silenciosamente a escolha humana.' },
    { term: 'Drift Semântico', cat: 'Contratos & YAML', def: 'Divergência entre o que o contrato declara e o que o código efetivamente implementa. Detectado por `idd verify --fail-on=critical`.' },
    { term: 'Livro de Recusas', cat: 'Contratos & YAML', def: 'Registro estruturado de operações que o sistema ou agente rejeitou por violarem invariantes ou fronteiras, testado em `livro-de-recusas.test.ts`.' },

    // CI/CD & Git
    { term: 'GitHub Actions', cat: 'CI/CD & Git', def: 'Motor de automação orientado a eventos no GitHub configurado via `.github/workflows/*.yml`. No IDD, executa gates determinísticos (build, lint, dictionary check, verify, testes) em cada PR.' },
    { term: 'Workflow / Job / Step', cat: 'CI/CD & Git', def: 'Hierarquia do GitHub Actions: um workflow (.yml) dispara em eventos (push, pull_request), contém jobs paralelos ou sequenciais (`needs:`) executados em runners, e cada job roda steps (`uses:` ou `run:`).' },
    { term: 'CODEOWNERS', cat: 'CI/CD & Git', def: 'Arquivo `.github/CODEOWNERS` que exige revisão humana de donos designados para caminhos críticos (contratos, regras ESLint, workflows de CI), impedindo que um agente altere a própria régua.' },
    { term: 'Branch Protection / Required Status Checks', cat: 'CI/CD & Git', def: 'Política do repositório que bloqueia merge na branch principal se qualquer check determinístico do CI falhar ou faltar aprovação de CODEOWNERS.' },
    { term: 'Pre-commit Hook', cat: 'CI/CD & Git', def: 'Script local em `.git/hooks/pre-commit` (ou Husky/pre-commit) que bloqueia commits que violem lint, formatação ou checagem de dicionário antes mesmo do push.' },
    { term: 'Exit Code (Código de Saída)', cat: 'CI/CD & Git', def: 'Inteiro retornado por processos CLI: `0` indica sucesso; diferente de `0` interrompe o pipeline de CI imediatamente (`--fail-on=critical`).' },
    { term: 'Determinismo em CI', cat: 'CI/CD & Git', def: 'Propriedade de um check produzir o mesmo resultado para o mesmo commit, sem depender de chamadas não-determinísticas a LLMs externos no gate de merge.' },
    { term: 'SHA-256 & Cadeia de Hashes', cat: 'CI/CD & Git', def: 'Função hash criptográfica de 256 bits. Encadear o hash de cada decisão ao anterior (Fase 0 / `gate1`) torna qualquer adulteração retroativa imediatamente detectável.' },

    // AST & LSP
    { term: 'AST (Abstract Syntax Tree)', cat: 'AST & LSP', def: 'Representação em árvore da estrutura sintática do código-fonte. Permite inspeção estática exata de nós (chamadas, atribuições, imports) sem executar o programa.' },
    { term: 'ESTree / TypeScript Compiler API', cat: 'AST & LSP', def: 'Formatos de AST usados por ESLint (`@typescript-eslint/parser`) e `tsc`. O `packages/eslint-plugin-idd` usa visitantes de AST para aplicar regras como `[INV-ENCAP-01]`.' },
    { term: 'LSP (Language Server Protocol)', cat: 'AST & LSP', def: 'Protocolo JSON-RPC via `stdio` que desacopla análise de código do editor. No `idd-ide`, `extensions/idd-core/dist/lsp/server.js --stdio` entrega diagnósticos em tempo real.' },
    { term: 'JSON-RPC 2.0', cat: 'AST & LSP', def: 'Protocolo leve de chamada remota em JSON usado pelo LSP para trocar mensagens (`initialize`, `textDocument/publishDiagnostics`, `shutdown`).' },
    { term: 'Aliasing', cat: 'AST & LSP', def: 'Limitação clássica de análise AST puramente sintática: atribuir uma referência interna a outra variável (`const ref = mesa; ref.itens.push(...)`) pode contornar regras locais sem análise de fluxo de dados (points-to).' },
    { term: 'Reflexão / Proxy / `as any`', cat: 'AST & LSP', def: 'Mecanismos dinâmicos (`Reflect.set`, `Object.assign`, type assertions `as any`) que contornam checagens estáticas de tipo e AST; exigem combinação com encapsulamento real e testes em runtime.' },
    { term: 'Strict Mode (`tsc --strict`)', cat: 'AST & LSP', def: 'Conjunto de flags do TypeScript (`strictNullChecks`, `noImplicitAny`, etc.) que elimina classes inteiras de erros de tipo antes da execução.' },
    { term: 'Cerca Estática (Static Fence)', cat: 'AST & LSP', def: 'Conjunto de regras de fronteira (imports permitidos, encapsulamento, proibições de mutação) verificadas em tempo de edição (LSP) e CI (`idd verify --project`).' },

    // Verificação Formal
    { term: 'PBT (Property-Based Testing)', cat: 'Verificação Formal', def: 'Técnica de teste que gera centenas ou milhares de entradas aleatórias para tentar quebrar propriedades/invariantes universais, em vez de testar apenas 2 ou 3 exemplos fixos.' },
    { term: 'fast-check', cat: 'Verificação Formal', def: 'Biblioteca de PBT para TypeScript/JavaScript prevista na entrega E05 do plano Fable para estressar invariantes (`INV-001`..`INV-005`) com 10.000 iterações e shrinking automático.' },
    { term: 'Shrinking (Encolhimento)', cat: 'Verificação Formal', def: 'Processo pelo qual um motor de PBT reduz um contraexemplo aleatório complexo até a menor entrada possível que ainda reproduz a falha.' },
    { term: 'SMT Solver (Z3)', cat: 'Verificação Formal', def: 'Resolvedor de Satisfatibilidade Módulo Teorias (Microsoft Research). Recebe fórmulas lógicas/aritméticas e prova se existe um contraexemplo (`SAT`) ou se nenhum contraexemplo é matematicamente possível (`UNSAT`).' },
    { term: 'SAT vs. UNSAT', cat: 'Verificação Formal', def: 'Ao modelar a negação de uma invariante no Z3: `UNSAT` prova que a violação é impossível dentro do modelo; `SAT` devolve um contraexemplo concreto que viola a regra.' },
    { term: 'Validação vs. Verificação', cat: 'Verificação Formal', def: 'Verificação: "construímos o sistema conforme o contrato?" (mecanizável). Validação: "o contrato reflete o que o negócio/usuário realmente precisa?" (responsabilidade humana).' },
    { term: 'Controle Negativo', cat: 'Verificação Formal', def: 'Teste deliberadamente projetado para falhar sob uma regra (ex.: disparar `[INV-ENCAP-01]` propositalmente) para provar que o detector não está silenciosamente quebrado.' },

    // Arquitetura IDD
    { term: 'IDD (Intent-Driven Development)', cat: 'Arquitetura IDD', def: 'Paradigma em que a intenção formalizada e auditável governa o ciclo de desenvolvimento assistido por IA, subordinando a geração de código a contratos, cercas e verificação determinística.' },
    { term: 'MER / UML (Fase 0)', cat: 'Arquitetura IDD', def: 'Modelagem Entidade-Relacionamento e diagramas UML (classes, estados, sequência) produzidos antes do código para explicitar entidades, cardinalidades e transições válidas.' },
    { term: 'SQLite Store (Grafo Local)', cat: 'Arquitetura IDD', def: 'Banco relacional embarcado usado pela CLI do `idd-ide` para persistir intenções, decisões, recusas e histórico de verificações localmente sem depender de nuvem.' },
    { term: 'SHALA (Deep)', cat: 'Arquitetura IDD', def: 'Componente previsto na entrega E06 do plano Fable para análise semântica profunda além de heurísticas superficiais de texto.' },
    { term: 'DAV & Fé Bayesiana', cat: 'Arquitetura IDD', def: 'Entrega E07 do plano Fable: atualização calibrada de confiança sobre evidências de verificação com proteção contra não-estacionaridade (mudanças de distribuição ao longo do tempo).' },
    { term: 'Auditoria Independente (2.ª Sessão)', cat: 'Arquitetura IDD', def: 'Executar revisão de código/contrato em um agente ou sessão limpa, sem o histórico de viés de confirmação do agente executor.' },
    { term: 'Fronteira Honesta Frontend/PWA (R5)', cat: 'Arquitetura IDD', def: 'Reconhecimento explícito (entrega E10) de que invariantes de segurança/negócio não podem ser garantidas apenas no cliente/browser; a autoridade final reside no backend/domínio controlado.' },
    { term: 'Honestidade Epistêmica', cat: 'Arquitetura IDD', def: 'Diretriz de engenharia que exige provar afirmações em código executável, expor limitações técnicas reais e vedar jargões de marketing.' },
  ];

  const CHALLENGES = {
    '01': {
      q: 'Qual afirmação descreve corretamente a fronteira entre Verificação e Validação no IDD?',
      opts: [
        { t: 'Se `idd verify` e `tsc --strict` passarem com exit 0, a regra de negócio está garantidamente correta para o cliente.', ok: false, why: 'Isso confunde verificação com validação. O contrato pode estar 100% verificado e ainda assim especificar a regra errada.' },
        { t: 'Verificação checa aderência mecânica ao contrato; validação continua sendo responsabilidade humana sobre o próprio contrato.', ok: true, why: 'Correto. Ferramentas determinísticas verificam conformidade contra o contrato; humanos validam se o contrato expressa o problema real.' },
        { t: 'AST e ESLint eliminam qualquer necessidade de testes em runtime ou revisão de código.', ok: false, why: 'Análise AST tem limites conhecidos (aliasing, reflexão, estado dinâmico) e não substitui testes nem validação humana.' },
      ],
    },
    '02': {
      q: 'Em um contrato YAML 1.1 sem aspas, o que pode acontecer com `country: NO` ou `enable: off`?',
      opts: [
        { t: 'O parser pode converter silenciosamente para o booleano `false` ("Norway problem"), quebrando contratos tipados.', ok: true, why: 'Correto. Sempre use YAML 1.2 + JSON Schema estrito e aspas em strings ambíguas.' },
        { t: 'Nada; YAML trata todo valor sem número como string automaticamente.', ok: false, why: 'Falso em YAML 1.1 (usado por vários parsers legados): `NO`, `off`, `on`, `yes` viram booleanos.' },
        { t: 'O GitHub Actions recusa o arquivo com erro de sintaxe fatal em todos os casos.', ok: false, why: 'Não recusa: ele interpreta `on:` como booleano `true` em vários parsers, causando bugs sutis.' },
      ],
    },
    '03': {
      q: 'Por que o `gate1` da Fase 0 usa hashes SHA-256 encadeados nas decisões registradas?',
      opts: [
        { t: 'Para criptografar as decisões e impedir que humanos leiam o arquivo.', ok: false, why: 'SHA-256 é hash (integridade), não criptografia de confidencialidade.' },
        { t: 'Para detectar qualquer alteração silenciosa ou retroativa em uma decisão já confirmada.', ok: true, why: 'Correto. Alterar 1 byte em uma decisão muda seu hash e invalida o gate determinístico.' },
        { t: 'Para acelerar a compilação do TypeScript.', ok: false, why: 'Não tem relação com performance de compilação.' },
      ],
    },
    '04': {
      q: 'Qual é uma limitação real de regras ESLint baseadas apenas em AST sintático (como `[INV-ENCAP-01]`)?',
      opts: [
        { t: 'Elas não conseguem ler arquivos `.ts`.', ok: false, why: 'Com `@typescript-eslint/parser`, ESLint analisa AST de TypeScript normalmente.' },
        { t: 'Podem ser contornadas por aliasing de referência, `Reflect.set` ou type assertions `as any` sem análise interprocedural.', ok: true, why: 'Correto. Por isso o IDD combina cerca estática (AST/LSP) com encapsulamento real, testes e CI.' },
        { t: 'Elas exigem conexão com a API da Anthropic para rodar.', ok: false, why: 'Falso. Regras ESLint e LSP rodam 100% locais e determinísticas.' },
      ],
    },
    '05': {
      q: 'Ao modelar a negação de uma invariante financeira no Z3 SMT, qual resultado prova ausência de contraexemplo dentro do modelo?',
      opts: [
        { t: '`SAT` — porque a fórmula foi satisfeita.', ok: false, why: 'Se a negação da invariante é `SAT`, o Z3 encontrou um contraexemplo que QUEBRA a invariante.' },
        { t: '`UNSAT` — porque não existe atribuição de variáveis que viole a invariante no modelo.', ok: true, why: 'Correto. `UNSAT` na negação significa que a propriedade vale para todo o espaço modelado.' },
        { t: '`UNKNOWN` — porque significa que nenhum erro apareceu.', ok: false, why: '`UNKNOWN` significa que o solver não conseguiu decidir (ex.: aritmética não-linear ou timeout), não é prova.' },
      ],
    },
    '06': {
      q: 'Por que `CODEOWNERS` é crítico em um repositório onde agentes de IA abrem Pull Requests?',
      opts: [
        { t: 'Para impedir que o próprio agente altere contratos, regras ESLint ou `.github/workflows/` e aprove o próprio PR.', ok: true, why: 'Correto. Sem `CODEOWNERS` + branch protection, um agente poderia relaxar o teste/regra para "fazer o CI passar".' },
        { t: 'Porque o GitHub Actions não executa sem um arquivo `CODEOWNERS`.', ok: false, why: 'Actions executa sem `CODEOWNERS`, mas sem proteção contra auto-alteração da régua.' },
        { t: 'Para substituir o `tsc --strict`.', ok: false, why: '`CODEOWNERS` é governança de revisão, não checagem de tipos.' },
      ],
    },
    '07': {
      q: 'Ao aplicar o pipeline IDD hoje sem a extensão `idd-ide`, por que a auditoria deve rodar em uma 2.ª sessão limpa de IA?',
      opts: [
        { t: 'Para gastar menos tokens apenas.', ok: false, why: 'O motivo central não é custo, mas isolamento epistêmico.' },
        { t: 'Para reduzir viés de confirmação: o chat que gerou o código tende a defender as próprias premissas implícitas.', ok: true, why: 'Correto. Uma sessão limpa avalia o diff exclusivamente contra o contrato e os testes.' },
        { t: 'Porque o primeiro chat não consegue ler arquivos YAML.', ok: false, why: 'Consegue ler, mas carrega o histórico de racionalizações da geração.' },
      ],
    },
  };

  function loadProgress() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {};
    } catch (_) {
      return {};
    }
  }
  function saveProgress(obj) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(obj));
    } catch (_) {}
  }

  function injectTopbar() {
    const bar = document.createElement('header');
    bar.className = 'pro-topbar';
    const label = AULA_ID === 'index'
      ? 'TRILHA PRO • ENGENHARIA AVANÇADA'
      : (AULAS_META[AULA_ID] ? AULAS_META[AULA_ID].title : 'IDD PRO');

    const prog = loadProgress();
    const doneThis = AULA_ID !== 'index' && !!prog[AULA_ID];

    bar.innerHTML = `
      <div class="pro-topbar-left">
        <a class="pro-pill" href="./index.html">🏠 Trilha Pro</a>
        <span class="pro-badge">${label}</span>
      </div>
      <div class="pro-topbar-actions">
        <button type="button" class="pro-pill warn" id="pro-btn-reality">🧪 Real × Roadmap</button>
        <button type="button" class="pro-pill" id="pro-btn-gloss">📖 Glossário (${GLOSSARY.length})</button>
        ${AULA_ID !== 'index' ? `<button type="button" class="pro-pill ${doneThis ? 'ok' : ''}" id="pro-btn-challenge">${doneThis ? '✅ Desafio Concluído' : '🎯 Desafio Sênior'}</button>` : ''}
      </div>
    `;
    document.body.insertBefore(bar, document.body.firstChild);
  }

  function createModal(id, title, bodyHtml) {
    const bd = document.createElement('div');
    bd.className = 'pro-modal-backdrop';
    bd.id = id;
    bd.innerHTML = `
      <div class="pro-modal" role="dialog" aria-modal="true">
        <div class="pro-modal-head">
          <h3>${title}</h3>
          <button type="button" class="pro-btn ghost" data-close-modal>Fechar (Esc)</button>
        </div>
        <div class="pro-modal-body">${bodyHtml}</div>
      </div>
    `;
    bd.addEventListener('click', (e) => {
      if (e.target === bd || e.target.hasAttribute('data-close-modal')) {
        bd.classList.remove('open');
      }
    });
    document.body.appendChild(bd);
    return bd;
  }

  function setupModals() {
    // 1) Modal Real x Roadmap
    const realityModal = createModal(
      'pro-modal-reality',
      'Mapa de Maturidade: Código Real × Simulação × Roadmap Fable',
      `
      <div class="pro-callout ok">
        <strong>✅ Implementado e verificado hoje no repositório <code>idd-ide</code>:</strong>
        <ul>
          <li><code>cli/</code>: <code>idd dictionary check --strict</code>, <code>idd verify --project</code>, <code>idd verify --fail-on=critical</code>, SQLite local, <code>livro-de-recusas.test.ts</code> (42 suítes / 1.147 testes).</li>
          <li><code>packages/eslint-plugin-idd</code>: regras AST incluindo <code>[INV-ENCAP-01]</code> (4 suítes / 45 testes).</li>
          <li><code>extensions/idd-core</code>: servidor LSP real em <code>dist/lsp/server.js --stdio</code> (E03.5).</li>
          <li><code>fase0/racha-conta</code>: <code>gate1</code> (53 decisões SHA-256), <code>gate2</code> e implementação estrita em TypeScript (E04).</li>
        </ul>
      </div>
      <div class="pro-callout warn">
        <strong>🔭 Roadmap Fable (ainda NÃO implementado em produção):</strong>
        <ul>
          <li><strong>E05:</strong> Motor genérico de PBT (<code>fast-check</code>, 10.000 iterações) + prova formal Z3 <code>UNSAT</code>.</li>
          <li><strong>E06:</strong> SHALA Deep (análise semântica profunda).</li>
          <li><strong>E07:</strong> DAV + Fé Bayesiana com proteção contra não-estacionaridade.</li>
          <li><strong>E08–E10:</strong> <code>graphify</code> open source, CI determinístico completo + <code>CODEOWNERS</code> e recalibração de fronteira Frontend/PWA (R5).</li>
        </ul>
      </div>
      <div class="pro-callout err">
        <strong>⚠️ Limite Epistêmico Permanente (Validação × Verificação):</strong>
        Nenhuma ferramenta determinística (AST, PBT, Z3 ou CI) garante que o contrato descreve o que o negócio realmente precisa. O IDD verifica aderência ao contrato; humanos continuam responsáveis pela validação do contrato.
      </div>
      `
    );

    // 2) Modal Glossário
    const cats = ['Todos', ...Array.from(new Set(GLOSSARY.map((g) => g.cat)))];
    const glossModal = createModal(
      'pro-modal-gloss',
      `Glossário Técnico de Engenharia IDD (${GLOSSARY.length} termos)`,
      `
      <input type="search" id="pro-gloss-search" class="pro-input" placeholder="Filtrar por termo ou conceito (ex.: YAML, AST, Z3, CODEOWNERS, SHA-256)..." />
      <div class="pro-gloss-cats" id="pro-gloss-cats">
        ${cats.map((c, i) => `<button type="button" class="pro-gloss-cat ${i === 0 ? 'active' : ''}" data-cat="${c}">${c}</button>`).join('')}
      </div>
      <div id="pro-gloss-list"></div>
      `
    );

    let activeCat = 'Todos';
    function renderGlossary() {
      const q = (document.getElementById('pro-gloss-search').value || '').toLowerCase().trim();
      const list = document.getElementById('pro-gloss-list');
      const filtered = GLOSSARY.filter((item) => {
        if (activeCat !== 'Todos' && item.cat !== activeCat) return false;
        if (!q) return true;
        return item.term.toLowerCase().includes(q) || item.def.toLowerCase().includes(q) || item.cat.toLowerCase().includes(q);
      });
      list.innerHTML = filtered.length
        ? filtered.map((item) => `
            <div class="pro-gloss-item">
              <strong>${item.term}</strong><span class="cat">${item.cat}</span>
              <p>${item.def}</p>
            </div>
          `).join('')
        : '<p style="color:var(--muted)">Nenhum termo encontrado para esse filtro.</p>';
    }

    document.getElementById('pro-gloss-search').addEventListener('input', renderGlossary);
    document.getElementById('pro-gloss-cats').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cat]');
      if (!btn) return;
      activeCat = btn.getAttribute('data-cat');
      document.querySelectorAll('.pro-gloss-cat').forEach((b) => b.classList.toggle('active', b === btn));
      renderGlossary();
    });
    renderGlossary();

    // 3) Modal Desafio Sênior
    let challengeModal = null;
    if (AULA_ID !== 'index' && CHALLENGES[AULA_ID]) {
      const ch = CHALLENGES[AULA_ID];
      challengeModal = createModal(
        'pro-modal-challenge',
        `Desafio Técnico — Aula ${AULA_ID}`,
        `
        <p style="margin-top:0"><strong>${ch.q}</strong></p>
        <div id="pro-ch-opts">
          ${ch.opts.map((o, idx) => `<button type="button" class="pro-opt-btn" data-idx="${idx}">${o.t}</button>`).join('')}
        </div>
        <div id="pro-ch-feedback" class="pro-output" style="display:none"></div>
        `
      );

      document.getElementById('pro-ch-opts').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-idx]');
        if (!btn) return;
        const idx = Number(btn.getAttribute('data-idx'));
        const chosen = ch.opts[idx];
        document.querySelectorAll('#pro-ch-opts .pro-opt-btn').forEach((b) => b.classList.remove('correct', 'wrong'));
        btn.classList.add(chosen.ok ? 'correct' : 'wrong');
        const fb = document.getElementById('pro-ch-feedback');
        fb.style.display = 'block';
        fb.className = 'pro-output ' + (chosen.ok ? 'ok' : 'err');
        fb.textContent = (chosen.ok ? '✅ ' : '❌ ') + chosen.why;
        if (chosen.ok) {
          const prog = loadProgress();
          prog[AULA_ID] = true;
          saveProgress(prog);
          const pill = document.getElementById('pro-btn-challenge');
          if (pill) {
            pill.classList.add('ok');
            pill.textContent = '✅ Desafio Concluído';
          }
        }
      });
    }

    document.getElementById('pro-btn-reality').addEventListener('click', () => realityModal.classList.add('open'));
    document.getElementById('pro-btn-gloss').addEventListener('click', () => {
      glossModal.classList.add('open');
      setTimeout(() => document.getElementById('pro-gloss-search').focus(), 50);
    });
    const chBtn = document.getElementById('pro-btn-challenge');
    if (chBtn && challengeModal) {
      chBtn.addEventListener('click', () => challengeModal.classList.add('open'));
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.pro-modal-backdrop.open').forEach((m) => m.classList.remove('open'));
      }
    });

    // Expor helpers globais para o index.html
    window.IDDProKit = {
      STORAGE_KEY,
      AULAS_META,
      loadProgress,
      saveProgress,
      openReality: () => realityModal.classList.add('open'),
      openGlossary: () => glossModal.classList.add('open'),
    };
  }

  // Roteiros de narração técnica do Professor com Áudio (por aula)
  const NARRATIONS = {
    index: [
      { title: 'Boas-vindas à Trilha Pro', target: '.pro-hero', text: 'Bem-vindo à Trilha Técnica Avançada de Intent-Driven Development. Aqui tratamos o IDD como disciplina de engenharia determinística sobre código gerado por modelos de linguagem, sem marketing e com foco no que está provado em código.' },
      { title: 'Como navegar pelas 7 aulas', target: '#idx-grid', text: 'As aulas 1 a 4 cobrem o que já roda hoje no repositório idd-ide: arquitetura, YAML com dicionário estrito, Fase 0 com SHA-256 e cerca estática via AST e LSP. As aulas 5 e 6 detalham o roadmap E05 a E10 com PBT, Z3, GitHub Actions e CODEOWNERS. A aula 7 entrega um gerador pronto para aplicar o protocolo hoje em qualquer stack.' }
    ],
    '01': [
      { title: 'Tese Arquitetural', target: '.pro-hero', text: 'Nesta aula 1, definimos o problema central: LLMs geram código plausível em alta velocidade, mas sem memória formal de invariantes. O IDD coloca contratos versionados, cercas estáticas e verificação determinística entre o prompt e o merge.' },
      { title: 'Anatomia do Monorepo', target: '#layer-btns', text: 'Use o inspetor de camadas abaixo para separar com clareza o que já está implementado e testado hoje — CLI com SQLite, eslint-plugin-idd, servidor LSP e Fase 0 — do que pertence ao roadmap Fable de E05 a E10.' },
      { title: 'Verificação versus Validação', target: '.pro-table', text: 'Guarde a distinção epistêmica mais importante do curso: ferramentas determinísticas verificam aderência ao contrato. Mas validar se o contrato expressa a necessidade real do negócio continua sendo responsabilidade humana.' }
    ],
    '02': [
      { title: 'Contratos em YAML sem Armadilhas', target: '.pro-hero', text: 'Na aula 2, trabalhamos contratos YAML e Dicionário Ubíquo. YAML é legível para revisão em Pull Request, mas parsers YAML 1.1 escondem armadilhas como o Norway problem, onde valores sem aspas viram booleanos.' },
      { title: 'Laboratório de Linter', target: '#yaml-input', text: 'Teste os presets no laboratório abaixo. Observe como termos fora do Dicionário Ubíquo e invariantes vagas são bloqueados de forma determinística antes que qualquer linha de código seja gerada.' }
    ],
    '03': [
      { title: 'Fase 0 e Confirm-Once', target: '.pro-hero', text: 'Na aula 3, vemos por que a Fase 0 congela decisões arquiteturais antes da implementação. No piloto racha-conta, o gate1 valida 53 decisões com integridade SHA-256.' },
      { title: 'Cadeia SHA-256 na Prática', target: '#btn-seal', text: 'No laboratório abaixo, sele a baseline e altere um único caractere em qualquer decisão. Ao clicar em Verificar Gate 1, o SHA-256 real detecta a adulteração e propaga a quebra pela cadeia.' }
    ],
    '04': [
      { title: 'Cerca Estática: AST e LSP', target: '.pro-hero', text: 'Na aula 4, entramos na cerca estática: visitantes AST no eslint-plugin-idd aplicam regras como INV-ENCAP-01, enquanto o servidor LSP entrega diagnósticos via JSON-RPC em tempo real na IDE.' },
      { title: 'Bypass Lab e Honestidade Técnica', target: '#ast-btns', text: 'Use o Bypass Lab abaixo para ver onde regras AST sintáticas falham: aliasing de referência, Reflect.set e type assertions as any. É por isso que combinamos AST com campos privados reais, tsc strict e testes.' }
    ],
    '05': [
      { title: 'PBT e Z3 SMT (Roadmap E05)', target: '.pro-hero', text: 'Na aula 5, abordamos a entrega E05 do roadmap Fable: Property-Based Testing com fast-check e provas formais UNSAT com o solver Z3.' },
      { title: 'Laboratório de Shrinking e SMT-LIB2', target: '#run-buggy', text: 'Execute o gerador PBT contra a implementação em ponto flutuante e observe o shrinking reduzir o bug ao menor contraexemplo. Depois compare com o modelo SMT-LIB2 ao lado e lembre: Z3 prova o modelo, não a tradução para o runtime.' }
    ],
    '06': [
      { title: 'GitHub Actions e CODEOWNERS', target: '.pro-hero', text: 'Na aula 6, levamos os checks locais para o GitHub Actions como portão obrigatório de merge. Sem CODEOWNERS e Branch Protection, um agente poderia relaxar o próprio teste ou workflow para deixar o CI verde.' },
      { title: 'Simulador de PR e Fronteira R5', target: '#ci-btns', text: 'Simule os três cenários de Pull Request abaixo e observe o exit code de cada etapa. Por fim, lembre da fronteira R5: invariantes críticas de negócio devem ser garantidas no backend, nunca apenas no navegador.' }
    ],
    '07': [
      { title: 'IDD Hoje sem Extensão', target: '.pro-hero', text: 'Na aula 7, você vê como adotar o protocolo IDD hoje em produção em qualquer stack — TypeScript, Python, Go ou Java — usando apenas Git, YAML, GitHub Actions, CODEOWNERS e auditoria em um segundo chat limpo.' },
      { title: 'Gerador Multi-Stack', target: '#st-stack', text: 'Selecione sua stack, informe o nome do serviço e o time CODEOWNERS. O gerador monta na hora os quatro artefatos prontos para copiar ou baixar em Markdown.' }
    ]
  };

  function setupProfessor() {
    const main = document.querySelector('main.pro-wrap');
    if (!main) return;
    const steps = NARRATIONS[AULA_ID] || NARRATIONS.index;
    const hasSpeech = typeof window !== 'undefined' && 'speechSynthesis' in window;

    const dock = document.createElement('section');
    dock.className = 'pro-prof-dock';
    dock.id = 'pro-prof-dock';
    dock.innerHTML = `
      <div class="pro-prof-head">
        <div class="pro-prof-id">
          <span class="pro-prof-avatar" id="prof-avatar">🎙️</span>
          <div>
            <strong style="display:block;font-size:0.95rem">Professor IDD • Áudio Guiado</strong>
            <span id="prof-step-title" style="font-size:0.78rem;color:var(--muted)">Bloco 1/${steps.length}: ${steps[0].title}</span>
          </div>
        </div>
        <div class="pro-prof-controls">
          <button type="button" class="pro-btn" id="prof-prev" title="Bloco anterior">⏮</button>
          <button type="button" class="pro-btn primary" id="prof-play">▶ Ouvir Aula</button>
          <button type="button" class="pro-btn" id="prof-next" title="Próximo bloco">⏭</button>
          <button type="button" class="pro-btn ghost" id="prof-stop" title="Parar áudio">⏹</button>
          <select id="prof-rate" class="pro-select" style="width:auto;padding:6px 8px;font-size:0.8rem" title="Velocidade da fala">
            <option value="0.95">0.95x</option>
            <option value="1.05" selected>1.05x</option>
            <option value="1.2">1.2x</option>
            <option value="1.35">1.35x</option>
          </select>
        </div>
      </div>
      <div class="pro-prof-caption" id="prof-caption">${steps[0].text}</div>
      <div class="pro-prof-meta">
        <span id="prof-voice-info">Voz neural de estúdio: Gemini 3.8 Neural Studio TTS (Charon • EBU R128 -14 LUFS)</span>
        <span>Dica: o bloco em leitura destaca a seção correspondente na página.</span>
      </div>
    `;
    main.insertBefore(dock, main.firstChild);

    let idx = 0;
    let playing = false;
    let ptVoice = null;
    let currentAudio = null;

    const avatarEl = document.getElementById('prof-avatar');
    const titleEl = document.getElementById('prof-step-title');
    const capEl = document.getElementById('prof-caption');
    const playBtn = document.getElementById('prof-play');
    const rateEl = document.getElementById('prof-rate');
    const voiceInfo = document.getElementById('prof-voice-info');

    function pickVoice() {
      if (!hasSpeech) return;
      const voices = window.speechSynthesis.getVoices() || [];
      ptVoice = voices.find((v) => /pt[-_]BR/i.test(v.lang)) || voices.find((v) => /^pt/i.test(v.lang)) || null;
    }
    if (hasSpeech) {
      pickVoice();
      window.speechSynthesis.onvoiceschanged = pickVoice;
    }

    function clearSpotlight() {
      document.querySelectorAll('.pro-spotlight').forEach((el) => el.classList.remove('pro-spotlight'));
    }

    function renderStep(scroll) {
      const s = steps[idx];
      titleEl.textContent = `Bloco ${idx + 1}/${steps.length}: ${s.title}`;
      capEl.textContent = s.text;
      clearSpotlight();
      if (s.target) {
        const el = document.querySelector(s.target);
        if (el) {
          el.classList.add('pro-spotlight');
          if (scroll) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
    }

    function stopSpeech() {
      playing = false;
      avatarEl.classList.remove('speaking');
      playBtn.textContent = '▶ Ouvir Aula';
      if (currentAudio) {
        try {
          currentAudio.pause();
          currentAudio.currentTime = 0;
        } catch (_) {}
        currentAudio = null;
      }
      if (hasSpeech) {
        try { window.speechSynthesis.cancel(); } catch (_) {}
      }
    }

    function speakFallbackTTS() {
      if (!hasSpeech) {
        stopSpeech();
        return;
      }
      voiceInfo.textContent = 'Fallback: voz local do navegador (speechSynthesis)';
      const u = new SpeechSynthesisUtterance(steps[idx].text);
      u.lang = (ptVoice && ptVoice.lang) || 'pt-BR';
      if (ptVoice) u.voice = ptVoice;
      u.rate = Number(rateEl.value) || 1.05;
      u.onstart = () => {
        playing = true;
        avatarEl.classList.add('speaking');
        playBtn.textContent = '⏸ Pausar';
      };
      u.onend = () => {
        if (!playing) return;
        if (idx + 1 < steps.length) {
          idx++;
          speakCurrent();
        } else {
          stopSpeech();
        }
      };
      u.onerror = () => stopSpeech();
      window.speechSynthesis.speak(u);
    }

    function speakCurrent() {
      renderStep(true);
      if (currentAudio) {
        try { currentAudio.pause(); } catch (_) {}
        currentAudio = null;
      }
      if (hasSpeech) {
        try { window.speechSynthesis.cancel(); } catch (_) {}
      }

      const key = `${AULA_ID}_${idx}`;
      const embedded = window.__IDD_PRO_AUDIO__ && window.__IDD_PRO_AUDIO__[key];
      const src = embedded || `./audio/${key}.mp3`;

      const audio = new Audio(src);
      audio.playbackRate = Number(rateEl.value) || 1.05;
      currentAudio = audio;

      audio.onplay = () => {
        playing = true;
        avatarEl.classList.add('speaking');
        playBtn.textContent = '⏸ Pausar';
        voiceInfo.textContent = 'Voz neural de estúdio: Gemini 3.8 Neural Studio TTS (Charon • EBU R128 -14 LUFS)';
      };
      audio.onended = () => {
        if (!playing || currentAudio !== audio) return;
        if (idx + 1 < steps.length) {
          idx++;
          speakCurrent();
        } else {
          stopSpeech();
        }
      };
      audio.onerror = () => {
        if (currentAudio === audio) {
          currentAudio = null;
          speakFallbackTTS();
        }
      };

      const p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          if (currentAudio === audio) {
            currentAudio = null;
            speakFallbackTTS();
          }
        });
      }
    }

    playBtn.addEventListener('click', () => {
      if (playing) {
        stopSpeech();
      } else {
        speakCurrent();
      }
    });
    document.getElementById('prof-prev').addEventListener('click', () => {
      idx = Math.max(0, idx - 1);
      if (playing) speakCurrent(); else renderStep(true);
    });
    document.getElementById('prof-next').addEventListener('click', () => {
      idx = Math.min(steps.length - 1, idx + 1);
      if (playing) speakCurrent(); else renderStep(true);
    });
    document.getElementById('prof-stop').addEventListener('click', () => {
      stopSpeech();
      clearSpotlight();
    });
    rateEl.addEventListener('change', () => {
      if (currentAudio) {
        currentAudio.playbackRate = Number(rateEl.value) || 1.05;
      } else if (playing) {
        speakCurrent();
      }
    });
    window.addEventListener('beforeunload', stopSpeech);
  }

  document.addEventListener('DOMContentLoaded', () => {
    injectTopbar();
    setupModals();
    setupProfessor();
  });
})();
