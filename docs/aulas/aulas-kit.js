(function () {
  'use strict';

  const STORAGE_KEY = 'idd_aulas_progress_v1';

  const GLOSSARY = [
    {
      term: 'Intenção',
      plain: 'O pedido escrito em português claro explicando o quê o aplicativo precisa fazer e por quê.',
      analogy: 'É o pedido da casa que você entrega ao arquiteto antes de comprar tijolo.'
    },
    {
      term: 'Invariante',
      plain: 'Uma regra absoluta do negócio que nunca pode ser quebrada em nenhuma tela ou cálculo.',
      analogy: 'Lei de trânsito da obra: o total dividido entre os amigos sempre tem que bater exatamente com a conta.'
    },
    {
      term: 'Contrato (.intent.yaml)',
      plain: 'Ficha organizada onde ficam gravadas a intenção, as regras e o que a IA pode ou não pode alterar.',
      analogy: 'Contrato de reforma assinado antes de chamar o pedreiro.'
    },
    {
      term: 'Vibe Coding ("no escuro")',
      plain: 'Pedir código para a IA direto no improviso, sem regras escritas nem testes de conferência.',
      analogy: 'Construir sem planta: parece rápido no primeiro dia, mas cada remendo quebra outro cômodo.'
    },
    {
      term: 'Ambiguidade',
      plain: 'Frase que parece clara para você, mas admite dois ou três sentidos diferentes na prática.',
      analogy: 'Dizer "divide igual": ninguém sabe se o centavo que sobra vai para o primeiro ou para o último.'
    },
    {
      term: 'Dicionário Ubíquo',
      plain: 'Lista oficial de nomes combinados entre você e a IA para ninguém usar duas palavras para a mesma coisa.',
      analogy: 'Se a receita chama de "Saldo", ninguém pode inventar "Crédito" ou "Caixa" no meio do programa.'
    },
    {
      term: 'DAV (Vocabulário Fechado de Ações)',
      plain: 'Lista fechada das únicas ações permitidas para a IA usar no sistema.',
      analogy: 'Um controle remoto com 4 botões exatos: a IA não pode inventar um botão secreto que apague tudo.'
    },
    {
      term: 'Confirm-Once (Aprovar 1x)',
      plain: 'A IA primeiro mostra o plano do que entendeu em linguagem humana; só escreve código depois do seu "ok".',
      analogy: 'O mecânico liga com o orçamento antes de trocar a peça.'
    },
    {
      term: 'MER (Modelo Entidade-Relacionamento)',
      plain: 'Mapa das "fichas" que o aplicativo guarda (ex.: Meta e Lançamento) e como elas se ligam.',
      analogy: 'Organizar as gavetas de um arquivo antes de imprimir formulários.'
    },
    {
      term: 'Relação 1:N e FK (Chave Estrangeira)',
      plain: 'Significa que 1 ficha principal (ex.: 1 Meta) pode ter vários registros ligados a ela (N depósitos), amarrados pelo código identificador (FK).',
      analogy: 'Um boletim (1) com várias notas (N), ligadas pelo número de matrícula do aluno.'
    },
    {
      term: 'UML (Diagrama de Estados)',
      plain: 'Desenho das fases de um objeto (ex.: Aberto -> Meta Atingida -> Encerrado) e o que destrava ou bloqueia cada passo.',
      analogy: 'Semáforo com regras: no sinal fechado ninguém passa.'
    },
    {
      term: 'Pipeline',
      plain: 'Sequência ordenada de estações por onde sua ideia passa até virar aplicativo conferido.',
      analogy: 'Linha de montagem organizada: intenção -> planta -> código -> fiscalização.'
    },
    {
      term: 'Intent Engine',
      plain: 'O motor que lê o contrato, reúne o contexto necessário, envia para a IA e salva o código com assinatura.',
      analogy: 'O mestre de obras que entrega a planta certa para a equipe.'
    },
    {
      term: 'Parser',
      plain: 'Peça de software que lê um texto estruturado (como um contrato) e verifica se nenhum campo obrigatório faltou.',
      analogy: 'O conferente na portaria que checa se a ficha foi preenchida corretamente.'
    },
    {
      term: 'JSON',
      plain: 'Formato de texto com chaves e campos padronizados usado para a IA devolver resposta organizada em gavetas.',
      analogy: 'Formulário com caixas fixas: Nome, Telefone, Endereço.'
    },
    {
      term: 'SHA-256 / intent_hash',
      plain: 'Impressão digital matemática gerada a partir do texto do contrato ou decisão.',
      analogy: 'Lacre numerado de malote: se mudar uma vírgula no contrato, o número muda na hora.'
    },
    {
      term: 'Drift (Desvio)',
      plain: 'Quando o código do aplicativo deixou de obedecer ao contrato escrito em linguagem humana.',
      analogy: 'O pedreiro levantou uma parede onde a planta mandava deixar porta.'
    },
    {
      term: 'Cerca de Mutação',
      plain: 'Regra que lista quais campos uma função pode alterar (`allowed_fields`) e quais estão trancados (`readonly`).',
      analogy: 'Fita de isolamento na obra: quem está pintando a sala não pode mexer no quadro elétrico.'
    },
    {
      term: 'AST (Árvore Sintática)',
      plain: 'Raio-X estrutural do código feito pelo computador para conferir regras sem depender da opinião da IA.',
      analogy: 'Inspeção de raio-X na estrutura, não apenas olhar a pintura por fora.'
    },
    {
      term: 'Intent Verifier',
      plain: 'O fiscal automático que compara código, testes e contratos para apontar desvios antes de publicar.',
      analogy: 'Vistoria final antes de liberar a obra.'
    },
    {
      term: 'Git, Commit e Pre-Commit',
      plain: 'Git guarda a linha do tempo do projeto; Commit é salvar uma versão; Pre-Commit é uma trava automática antes de aceitar esse salvamento.',
      analogy: 'Caixa-preta com trava: se o fiscal acender luz vermelha, a versão defeituosa não entra no histórico.'
    },
    {
      term: 'Intent Graph',
      plain: 'Mapa de dependências que mostra quem usa quem para prever o efeito cascata antes de mudar uma regra.',
      analogy: 'Mapa de canos e fios da casa antes de furar a parede.'
    },
    {
      term: 'Intent Store (SQLite)',
      plain: 'Banco local onde ficam registradas versões antigas, contratos e assinaturas das mudanças.',
      analogy: 'Cartório interno do aplicativo com histórico de todas as plantas aprovadas.'
    },
    {
      term: 'Validação × Verificação',
      plain: 'Verificação confere se o código cumpre o contrato; Validação confere se o contrato expressa o que você realmente desejava.',
      analogy: 'Um código pode tirar nota 10 no fiscal seguindo perfeitamente uma regra que você mesmo escreveu errada.'
    },
    {
      term: 'LLM e Token',
      plain: 'LLM é o modelo de inteligência artificial de linguagem; Token é cada pedacinho de palavra que ele lê ou gera (impacta limite de memória e custo).',
      analogy: 'Sílabas medidas por página que a IA consegue ler de uma vez.'
    }
  ];

  const AULA_DATA = {
    '01': {
      title: 'Aula 01 — Do Improviso à Intenção Clara',
      note: null,
      withoutIdd: 'Você escreve "quero um cofrinho" no chat da IA. Ela cria um app bonito, mas sem regra de saldo negativo: alguém digita saque de R$ 500 tendo R$ 100 e o saldo vira -R$ 400 em silêncio.',
      withIdd: 'Antes de gerar tela, você fixa a regra: "O saldo nunca pode ficar abaixo de zero". A IA mostra o plano (Confirm-Once) e gera código com checagem dessa invariante.',
      questions: [
        {
          q: '1) No Paradigma IDD, qual é o papel principal da pessoa que não programa?',
          opts: [
            'Decorar comandos complexos para digitar mais rápido que a IA.',
            'Definir O QUÊ o app deve fazer, POR QUÊ e quais regras nunca podem quebrar.',
            'Confiar em qualquer código que a IA entregar sem testar.'
          ],
          correct: 1,
          explain: 'O humano detém o Comando Epistêmico (o quê, por quê e regras do negócio); a IA propõe e escreve o como, sob fiscalização.'
        },
        {
          q: '2) O que acontece se você pedir "um app simples" sem listar o que é proibido?',
          opts: [
            'A IA adivinha todas as regras do seu negócio perfeitamente.',
            'A IA preenche as dúvidas por conta própria e pode criar brechas silenciosas (como saldo negativo).',
            'O navegador impede o app de abrir.'
          ],
          correct: 1,
          explain: 'Frases curtas deixam espaço para a IA chutar o comportamento dos casos difíceis. No IDD, dúvida vira regra explícita antes do código.'
        }
      ]
    },
    '02': {
      title: 'Aula 02 — Visão do Pipeline Sem Mistério',
      note: null,
      withoutIdd: 'Você pede uma função nova na semana seguinte. A IA altera 3 partes do app de uma vez sem avisar e uma regra antiga para de funcionar sem ninguém perceber.',
      withIdd: 'Cada mudança passa por uma sequência clara: Captura (contrato) -> Motor -> Cerca/Verificador -> Grafo. Se algo fugir do combinado, o desvio (Drift) aparece na hora.',
      questions: [
        {
          q: '1) Em linguagem simples, o que significa "Drift" no pipeline?',
          opts: [
            'Quando o código do programa passou a fazer algo diferente do contrato combinado.',
            'Quando a internet está lenta para abrir a página.',
            'Quando o usuário escolhe outra cor para o botão.'
          ],
          correct: 0,
          explain: 'Drift é o desvio entre a intenção registrada no contrato e o que o código realmente faz na prática.'
        },
        {
          q: '2) Para que serve responder às perguntas iniciais na etapa de Captura antes de gerar código?',
          opts: [
            'Apenas para deixar o texto mais bonito.',
            'Para transformar um pedido vago em regras testáveis e limites do que a IA pode alterar.',
            'Para evitar usar qualquer inteligência artificial.'
          ],
          correct: 1,
          explain: 'A Captura fecha lacunas e define critérios de aceite e limites antes de a IA escrever qualquer função.'
        }
      ]
    },
    '03': {
      title: 'Aula 03 — Organizar Dados (MER) e Fases (UML) Antes do Código',
      note: null,
      withoutIdd: 'Sem modelar fases nem histórico, o cofrinho guarda só um número solto. Quando é encerrado, um botão esquecido ainda deixa sacar ou depositar dinheiro.',
      withIdd: 'Com o MER (1 Meta para N Lançamentos) e os Estados UML (Aberto -> Meta Atingida -> Encerrado), fica explícito onde cada dado mora e quando cada ação trava.',
      questions: [
        {
          q: '1) Por que separar a ficha "Meta" da ficha "Lançamento" (relação 1:N)?',
          opts: [
            'Para o histórico de cada depósito/retirada ficar preservado e auditável em vez de sumir num único número.',
            'Porque o computador não sabe somar dois números juntos.',
            'Apenas para desenhar mais caixas na tela.'
          ],
          correct: 0,
          explain: 'Separar Meta (1) e Lançamentos (N) garante trilha histórica: cada movimentação existe com data e valor próprios.'
        },
        {
          q: '2) No diagrama de estados (UML), qual o ganho prático de definir o estado "Encerrado"?',
          opts: [
            'Apaga todo o dinheiro guardado na conta.',
            'Bloqueia automaticamente depósitos e saques posteriores, preservando apenas consultas.',
            'Transforma o app em planilha.'
          ],
          correct: 1,
          explain: 'Estados claros dizem ao sistema (e aos testes) quais ações são válidas em cada momento e quais devem ser recusadas.'
        }
      ]
    },
    '04': {
      title: 'Aula 04 — Por Dentro do Motor (Opcional para Leigos)',
      note: 'Nota didática: esta aula mostra as 4 engrenagens internas do Intent Engine (útil para curiosos e desenvolvedores). Você NÃO precisa decorar essas peças para usar o método na prática na Aula 07.',
      withoutIdd: 'A IA recebe apenas um pedido solto sem conhecer os módulos vizinhos; ela inventa nomes diferentes de campos e entrega um código sem testes ligados ao pedido original.',
      withIdd: 'O motor lê o contrato, traz os módulos ligados (`depends_on`), exige saída estruturada com testes e carimba uma assinatura (`intent_hash`) daquela versão.',
      questions: [
        {
          q: '1) Se alguém mudar uma regra do contrato e o `intent_hash` mudar, o que isso revela?',
          opts: [
            'Que houve alteração no combinado original e o código/testes precisam ser reconferidos.',
            'Que o computador pegou vírus.',
            'Que todos os dados do usuário foram perdidos.'
          ],
          correct: 0,
          explain: 'O hash funciona como lacre numérico do texto do contrato: qualquer mudança no texto gera outra impressão digital.'
        },
        {
          q: '2) Por que o Context Manager busca os contratos das dependências antes de pedir código à IA?',
          opts: [
            'Para a IA saber como conversar com os módulos vizinhos sem quebrar regras já existentes.',
            'Para deixar o prompt mais longo sem motivo.',
            'Para substituir o banco de dados.'
          ],
          correct: 0,
          explain: 'Sem contexto das dependências, a IA inventa nomes incompatíveis e quebra o restante do aplicativo.'
        }
      ]
    },
    '05': {
      title: 'Aula 05 — A Cerca que Impede a IA de Mexer Onde Não Deve',
      note: null,
      withoutIdd: 'Você pede um ajuste simples ("mude o texto da tela de fechar meta") e a IA aproveita para zerar o saldo ou mudar a taxa escondida na mesma função.',
      withIdd: 'A Cerca de Mutação lista exatamente qual campo pode mudar (`allowed_fields`) e quais estão trancados (`readonly`). Se a função tocar no campo proibido, o fiscal trava antes de salvar.',
      questions: [
        {
          q: '1) Quando o fiscal trava a publicação acusando violação na Cerca de Mutação, quais são os 2 caminhos honestos?',
          opts: [
            'Desligar o fiscal para passar direto.',
            'Corrigir o código que invadiu campo proibido OU atualizar intencionalmente o contrato se a regra mudou.',
            'Apagar os testes automatizados.'
          ],
          correct: 1,
          explain: 'Se o código invadiu sem autorização, conserta-se o código. Se o dono realmente mudou de ideia sobre a regra, atualiza-se o contrato primeiro.'
        },
        {
          q: '2) Se o contrato de "Fechar Mesa" diz `@mutates fechada_em` e `@readonly total_conta`, o que a função PODE alterar no objeto?',
          opts: [
            'Qualquer campo que a IA achar conveniente.',
            'Apenas o campo `fechada_em`; tocar em `total_conta` viola a cerca.',
            'Nenhum campo, nem `fechada_em`.'
          ],
          correct: 1,
          explain: 'A cerca autoriza somente o que foi listado em mutação e bloqueia alterações nos demais campos próprios.'
        }
      ]
    },
    '06': {
      title: 'Aula 06 — Grafo de Impacto e Memória para o App Crescer Sem Bagunça',
      note: null,
      withoutIdd: 'Você muda o jeito de calcular a taxa no módulo central. Tudo parece certo ali, mas duas telas que dependiam do cálculo antigo passam a mostrar valores errados sem aviso.',
      withIdd: 'O Intent Graph rastreia quem depende de quem (`used_by`) para avisar antes o que pode quebrar em cascata, e o Store registra o histórico de cada evolução.',
      questions: [
        {
          q: '1) Por que consultar o Grafo de Impacto antes de alterar uma regra central do app?',
          opts: [
            'Para descobrir antecipadamente quais outros módulos dependem dela e precisam ser conferidos.',
            'Para deixar os ícones coloridos na tela.',
            'Para impedir qualquer atualização futura no app.'
          ],
          correct: 0,
          explain: 'Sem enxergar as dependências (`used_by`), uma melhoria local pode provocar efeito dominó em telas ligadas àquele cálculo.'
        },
        {
          q: '2) O que fecha o Feedback Loop quando surge uma ideia nova para o app?',
          opts: [
            'Editar o código direto sem anotar nada.',
            'Voltar ao documento de intenção/contrato, registrar a nova decisão e rodar o ciclo novamente.',
            'Reinstalar o navegador.'
          ],
          correct: 1,
          explain: 'No IDD, a intenção continua sendo a autoridade durante toda a vida do sistema — toda evolução nasce na intenção.'
        }
      ]
    },
    '07': {
      title: 'Aula 07 — Aplicando o Pipeline Completo Hoje Sem Extensão',
      note: null,
      withoutIdd: 'Você aceita a primeira resposta rápida de um único chat da IA e testa só o caso feliz ("R$ 100 para 2 pessoas"). Quando o usuário real coloca 3 amigos ou tenta sacar após encerrar, o sistema falha.',
      withIdd: 'Você usa os 5 arquivos simples de texto, exige o Caçador de Ambiguidades antes do código, aplica Confirm-Once + Cerca no prompt, audita em um 2º chat limpo e testa os 3 cenários maldosos.',
      questions: [
        {
          q: '1) Se você mesmo escrever por engano "pode sacar mesmo sem saldo" e a IA implementar e passar em todos os testes, o que aconteceu?',
          opts: [
            'O fiscal automático (Verificação) acertou, mas houve falha na sua Validação humana: regra errada gera app errado com selo verde.',
            'O sistema falhou na Verificação técnica.',
            'Significa que o aplicativo está 100% seguro no mundo real.'
          ],
          correct: 0,
          explain: 'Verificação (código cumpre o contrato) != Validação (contrato representa o desejo real e seguro). Por isso o humano revisa o plano e os cenários extremos.'
        },
        {
          q: '2) Por que abrir um SEGUNDO chat limpo da IA para conferir o código gerado no primeiro chat?',
          opts: [
            'Para gastar mais tempo sem ganho prático.',
            'Porque o primeiro chat tende a concordar com o próprio código; o chat limpo lê só o contrato + código e aponta desvios.',
            'Porque o segundo chat apaga o primeiro.'
          ],
          correct: 1,
          explain: 'Separar quem escreve de quem audita reduz o viés da mesma conversa e simula o papel do Intent Verifier sem precisar de extensão.'
        },
        {
          q: '3) Quais são os "3 cenários maldosos" que todo leigo deve testar na calculadora antes de confiar no app?',
          opts: [
            'Apenas mudar a cor do fundo e recarregar a página.',
            'Valor zero/negativo ou centavo quebrado; ação em estado bloqueado; e conta conferida na mão/calculadora.',
            'Abrir o app em dois monitores iguais.'
          ],
          correct: 1,
          explain: 'Borda numérica (zero/negativo/centavos), bloqueio de estado (após fechar) e conferência manual pegam quase todos os erros graves antes do uso real.'
        }
      ]
    }
  };

  const currentAula = (function detectAula() {
    if (document.currentScript && document.currentScript.dataset && document.currentScript.dataset.aula) {
      return document.currentScript.dataset.aula;
    }
    const sc = document.querySelector('script[src*="aulas-kit.js"][data-aula]');
    return sc ? sc.getAttribute('data-aula') : '01';
  })();

  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && typeof p === 'object') {
          return {
            visited: p.visited || {},
            challengeDone: p.challengeDone || {}
          };
        }
      }
    } catch (_) {}
    return { visited: {}, challengeDone: {} };
  }

  function saveProgress(prog) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prog));
      window.dispatchEvent(new CustomEvent('idd:progress', { detail: prog }));
    } catch (_) {}
  }

  function markVisited(aula) {
    if (!aula || aula === 'index') return;
    const prog = loadProgress();
    prog.visited[aula] = true;
    saveProgress(prog);
  }

  function isChallengeDone(aula) {
    const prog = loadProgress();
    return Boolean(prog.challengeDone[aula]);
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function createModals() {
    if (document.getElementById('kitModalBg')) return;
    const wrap = document.createElement('div');
    wrap.id = 'kitModalBg';
    wrap.className = 'kit-modal-bg hidden';
    wrap.innerHTML = `
      <div class="kit-modal-card" role="dialog" aria-modal="true" aria-labelledby="kitModalTitle">
        <div class="kit-modal-head">
          <div>
            <h2 id="kitModalTitle">Recurso da Aula</h2>
            <small id="kitModalSub"></small>
          </div>
          <button class="kit-modal-close" type="button" id="kitModalClose">Fechar ✕</button>
        </div>
        <div class="kit-modal-body" id="kitModalBody"></div>
      </div>
    `;
    wrap.addEventListener('click', (e) => {
      if (e.target === wrap) closeModal();
    });
    document.body.appendChild(wrap);
    document.getElementById('kitModalClose').addEventListener('click', closeModal);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !wrap.classList.contains('hidden')) closeModal();
    });
  }

  function openModal(title, sub, html) {
    createModals();
    document.getElementById('kitModalTitle').textContent = title;
    document.getElementById('kitModalSub').textContent = sub || '';
    document.getElementById('kitModalBody').innerHTML = html;
    document.getElementById('kitModalBg').classList.remove('hidden');
  }

  function closeModal() {
    const bg = document.getElementById('kitModalBg');
    if (bg) bg.classList.add('hidden');
  }

  function openGlossary() {
    const renderTerms = (q) => {
      const nq = (q || '').trim().toLowerCase();
      const filtered = GLOSSARY.filter(g =>
        !nq ||
        g.term.toLowerCase().includes(nq) ||
        g.plain.toLowerCase().includes(nq) ||
        g.analogy.toLowerCase().includes(nq)
      );
      const grid = document.getElementById('kitGlossaryGrid');
      if (!grid) return;
      if (!filtered.length) {
        grid.innerHTML = '<div style="color:#9eb0d6;">Nenhum termo encontrado para essa busca.</div>';
        return;
      }
      grid.innerHTML = filtered.map(g => `
        <div class="kit-term-card">
          <strong>${escapeHtml(g.term)}</strong>
          <p>${escapeHtml(g.plain)}</p>
          <small>💡 <em>Analogia:</em> ${escapeHtml(g.analogy)}</small>
        </div>
      `).join('');
    };

    openModal(
      '📖 Glossário em Português Simples',
      'Tradução de todos os termos técnicos que aparecem nas Aulas 01 a 07',
      `
        <input id="kitGlossarySearch" class="kit-search" type="search" placeholder="Digite um termo para traduzir (ex.: Drift, AST, MER, Hash, Store)..." />
        <div id="kitGlossaryGrid" class="kit-glossary-grid"></div>
      `
    );
    renderTerms('');
    const inp = document.getElementById('kitGlossarySearch');
    if (inp) {
      inp.addEventListener('input', (e) => renderTerms(e.target.value));
      inp.focus();
    }
  }

  function openRealityModal() {
    openModal(
      '🧪 Simulação Didática × Código Real (Transparência IDD)',
      'Separação clara entre o que você clica aqui, o que já roda no repositório e o que a IA NÃO faz por você',
      `
        <div class="kit-selo-grid">
          <div class="kit-selo-box sim">
            <h3>🧪 Simulação Didática (estas páginas HTML)</h3>
            <p>As telas de Captura, Motor, Cerca, Grafo e Cofrinho nas Aulas 01–06 são um <strong>laboratório visual no navegador</strong> para você entender o fluxo sem pagar API nem configurar servidor.</p>
          </div>
          <div class="kit-selo-box real">
            <h3>✅ O que já existe de verdade no código duro (idd-ide)</h3>
            <ul>
              <li>Motor CLI (<code>idd lint-ln</code>, <code>fase0 gate1/gate2</code>, <code>verify</code>, <code>verify --project</code>, <code>dictionary check</code>, <code>generate</code>, <code>review</code>);</li>
              <li>Cerca de mutação em TypeScript (<code>@idd/eslint-plugin</code> e servidor LSP);</li>
              <li>Domínio canônico auditado do <em>Racha de Conta Pix</em> e protótipo PWA visual.</li>
            </ul>
          </div>
          <div class="kit-selo-box fut">
            <h3>🔭 Ainda em desenvolvimento / futuro</h3>
            <p>Extensão visual completa no editor guiando leigos em 4 perguntas passo a passo, provas automáticas universais em todas as linguagens e IDE própria dedicada.</p>
          </div>
        </div>

        <div class="kit-alert-warn">
          <strong>⚠️ O que o IDD NÃO faz por você (Validação × Verificação)</strong>
          <p style="margin:0;font-size:13px;">
            O fiscal automático (<strong>Verificação</strong>) confere apenas se o código obedece <em>ao contrato que você aprovou</em>.
            <strong>Se o humano aprovar uma regra errada ou esquecer uma restrição</strong> (por exemplo, esquecer de impedir saque após encerrar o cofrinho),
            o fiscal vai dar <strong>selo verde 100%</strong> para um aplicativo errado!
          </p>
        </div>

        <div class="kit-alert-info">
          <strong>🚀 Posso aplicar o método IDD inteiro hoje mesmo sem a extensão?</strong>
          <p style="margin:4px 0 0;font-size:13px;">
            <strong>Sim.</strong> A <a href="./aula-07-idd-sem-extensao.html" style="color:#67e8f9;font-weight:700;">Aula 07 — Prática Completa Sem Extensão</a> entrega os 5 arquivos em texto simples, os 3 prompts prontos (inclusive auditoria em 2º chat limpo) e os 3 testes maldosos para você construir projetos reais com qualquer IA.
          </p>
        </div>
      `
    );
  }

  function openChallenge(aulaKey) {
    const data = AULA_DATA[aulaKey] || AULA_DATA['01'];
    const answeredCorrect = new Set();

    const noteHtml = data.note
      ? `<div class="kit-alert-info"><strong>ℹ️ Papel desta aula na trilha</strong><p style="margin:4px 0 0;font-size:12.8px;">${escapeHtml(data.note)}</p></div>`
      : '';

    const questionsHtml = data.questions.map((item, qIdx) => `
      <div class="kit-q-card" data-q="${qIdx}">
        <div class="kit-q-title">${escapeHtml(item.q)}</div>
        <div class="kit-opts">
          ${item.opts.map((opt, oIdx) => `
            <button type="button" class="kit-opt" data-q="${qIdx}" data-o="${oIdx}">${escapeHtml(opt)}</button>
          `).join('')}
        </div>
        <div class="kit-q-feedback hidden" id="kitFb-${qIdx}"></div>
      </div>
    `).join('');

    openModal(
      `🎯 ${data.title}`,
      'Compare "Sem IDD × Com IDD" e acerte o micro-desafio para registrar conclusão desta aula',
      `
        ${noteHtml}
        <div class="kit-compare">
          <div class="kit-compare-box bad">
            <h4>❌ Sem IDD (no escuro)</h4>
            <p>${escapeHtml(data.withoutIdd)}</p>
          </div>
          <div class="kit-compare-box good">
            <h4>✅ Com IDD (regra antes do código)</h4>
            <p>${escapeHtml(data.withIdd)}</p>
          </div>
        </div>
        <div id="kitQuizWrap" style="display:flex;flex-direction:column;gap:10px;">
          ${questionsHtml}
        </div>
        <div id="kitQuizStatus" style="font-size:13px;font-weight:700;color:#9eb0d6;"></div>
      `
    );

    const wrap = document.getElementById('kitQuizWrap');
    const statusEl = document.getElementById('kitQuizStatus');
    if (isChallengeDone(aulaKey)) {
      statusEl.style.color = '#86efac';
      statusEl.textContent = '✅ Você já concluiu o desafio desta aula (pode refazer sempre que quiser).';
    }

    wrap.addEventListener('click', (e) => {
      const btn = e.target.closest('.kit-opt');
      if (!btn) return;
      const qIdx = Number(btn.getAttribute('data-q'));
      const oIdx = Number(btn.getAttribute('data-o'));
      const item = data.questions[qIdx];
      const card = btn.closest('.kit-q-card');
      card.querySelectorAll('.kit-opt').forEach(b => b.classList.remove('ok', 'err'));
      const fb = document.getElementById(`kitFb-${qIdx}`);
      fb.classList.remove('hidden');

      if (oIdx === item.correct) {
        btn.classList.add('ok');
        fb.innerHTML = `<strong>✅ Correto!</strong> ${escapeHtml(item.explain)}`;
        answeredCorrect.add(qIdx);
      } else {
        btn.classList.add('err');
        fb.innerHTML = `<strong>❌ Quase!</strong> ${escapeHtml(item.explain)} Tente clicar na alternativa correta.`;
      }

      if (answeredCorrect.size === data.questions.length) {
        const prog = loadProgress();
        prog.challengeDone[aulaKey] = true;
        saveProgress(prog);
        statusEl.style.color = '#86efac';
        statusEl.textContent = `🎉 Desafio da Aula ${aulaKey} concluído! Progresso salvo no navegador.`;
        const topBtn = document.getElementById('kitChallengeBtn');
        if (topBtn) {
          topBtn.classList.add('done');
          topBtn.textContent = '🎯 Desafio ✓';
        }
      }
    });
  }

  function injectTopbarControls() {
    const topbar = document.querySelector('.topbar');
    if (!topbar) return;

    const brand = topbar.querySelector('.brand');
    if (brand && currentAula !== 'index' && !brand.querySelector('.kit-link')) {
      const trilha = document.createElement('a');
      trilha.className = 'kit-link';
      trilha.href = './index.html';
      trilha.title = 'Abrir mapa completo com as 7 aulas';
      trilha.textContent = '🏠 Trilha';
      brand.appendChild(trilha);
    }

    const topRight = topbar.querySelector('.top-right');
    if (!topRight) return;

    if (!document.getElementById('kitSimBtn')) {
      const simBtn = document.createElement('button');
      simBtn.type = 'button';
      simBtn.id = 'kitSimBtn';
      simBtn.className = 'kit-btn kit-btn-sim';
      simBtn.title = 'Ver o que é simulação didática, o que existe no código e limites do IDD';
      simBtn.textContent = '🧪 Simulação';
      simBtn.addEventListener('click', openRealityModal);
      topRight.insertBefore(simBtn, topRight.firstChild);
    }

    if (!document.getElementById('kitGlossaryBtn')) {
      const glBtn = document.createElement('button');
      glBtn.type = 'button';
      glBtn.id = 'kitGlossaryBtn';
      glBtn.className = 'kit-btn';
      glBtn.title = 'Abrir glossário em português simples';
      glBtn.textContent = '📖 Glossário';
      glBtn.addEventListener('click', openGlossary);
      topRight.insertBefore(glBtn, topRight.children[1] || null);
    }

    if (currentAula !== 'index' && AULA_DATA[currentAula] && !document.getElementById('kitChallengeBtn')) {
      const chBtn = document.createElement('button');
      chBtn.type = 'button';
      chBtn.id = 'kitChallengeBtn';
      const done = isChallengeDone(currentAula);
      chBtn.className = 'kit-btn kit-btn-quiz' + (done ? ' done' : '');
      chBtn.title = 'Comparar Sem IDD x Com IDD e fazer micro-desafio';
      chBtn.textContent = done ? '🎯 Desafio ✓' : '🎯 Desafio';
      chBtn.addEventListener('click', () => openChallenge(currentAula));
      topRight.insertBefore(chBtn, topRight.children[2] || null);
    }
  }

  function setupVoiceBanner() {
    if (currentAula === 'index') return;
    const topbar = document.querySelector('.topbar');
    if (!topbar) return;
    const checkVoices = () => {
      if (!('speechSynthesis' in window)) {
        showBanner('Seu navegador não possui leitor de voz integrado — você pode seguir toda a aula normalmente lendo os textos e cliques na tela.');
        return;
      }
      const list = window.speechSynthesis.getVoices();
      if (list && list.length > 0 && !list.some(v => /^pt/i.test(v.lang))) {
        showBanner('Nenhuma voz em Português (pt-BR) encontrada neste dispositivo — o áudio pode soar diferente ou mudo; use os quadros escritos normalmente.');
      }
    };
    const showBanner = (msg) => {
      if (document.getElementById('kitVoiceBanner')) return;
      const b = document.createElement('div');
      b.id = 'kitVoiceBanner';
      b.className = 'kit-voice-banner';
      b.innerHTML = `<span>🔇 ${escapeHtml(msg)}</span><button type="button">Ok</button>`;
      b.querySelector('button').addEventListener('click', () => b.classList.add('hidden'));
      topbar.insertAdjacentElement('afterend', b);
    };
    if ('speechSynthesis' in window && typeof window.speechSynthesis.addEventListener === 'function') {
      window.speechSynthesis.addEventListener('voiceschanged', checkVoices, { once: true });
    }
    setTimeout(checkVoices, 1200);
  }

  function boot() {
    markVisited(currentAula);
    injectTopbarControls();
    setupVoiceBanner();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  window.IDDAulasKit = {
    GLOSSARY,
    AULA_DATA,
    loadProgress,
    saveProgress,
    openGlossary,
    openRealityModal,
    openChallenge
  };
})();
