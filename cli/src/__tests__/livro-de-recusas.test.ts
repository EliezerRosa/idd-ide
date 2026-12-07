// src/__tests__/livro-de-recusas.test.ts — Fixtures reprodutíveis do Livro de Recusas + teste semeado da Soma Zero
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { Mesa, Pagamento, calcularCrc16CcittFalse } from '../../../fase0/racha-conta/src/index.ts';

const CLI_DIST = path.resolve(__dirname, '../../dist/index.js');

function runCli(cwd: string, args: string[]) {
  return spawnSync(process.execPath, [CLI_DIST, ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, NO_COLOR: '1' },
  });
}

// cada recusa sobe um processo do CLI: o limite padrão de 5 s estoura com a suíte inteira rodando em paralelo
describe('Livro de Recusas — gates determinísticos (sem LLM, exit code != 0)', { timeout: 30_000 }, () => {
  let tmp: string;
  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'idd-recusa-'));
  });
  afterEach(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('Recusa #1: idd dictionary check --strict recusa contrato com termo fora do dicionário e sinônimo proibido (exit 1)', () => {
    fs.mkdirSync(path.join(tmp, '.intent'), { recursive: true });
    fs.writeFileSync(
      path.join(tmp, '.intent', 'ubiquitous-dictionary.json'),
      JSON.stringify({
        version: '1.0',
        terms: [
          {
            term: 'UserAccount',
            definition: 'Conta de acesso autenticada de um titular no sistema',
            kind: 'entity',
            aliases: ['Conta'],
            forbidden: ['usuario', 'user'],
          },
        ],
      }),
    );
    fs.writeFileSync(
      path.join(tmp, 'auth.intent.yaml'),
      [
        'version: "2.0"',
        'intent: "Bloquear o usuario após 5 falhas em GhostToken"',
        'module: auth/lockout',
        'target_class: UserAccount',
        'target_method: lock',
        'constraints:',
        '  - id: C-01',
        '    type: invariant',
        '    severity: critical',
        '    description: "UserAccount permanece bloqueada por 15 minutos"',
        'acceptance:',
        '  - given: "UserAccount ativa"',
        '    when: "5 falhas consecutivas"',
        '    then: "bloqueia a Conta"',
      ].join('\n'),
    );

    const res = runCli(tmp, ['dictionary', 'check', '--strict']);
    expect(res.status).toBe(1);
    expect(res.stdout + res.stderr).toMatch(/GhostToken|usuario/);
  });

  it('Recusa #2: idd verify --project recusa importação ilegal entre bounded contexts (exit 1)', () => {
    fs.writeFileSync(
      path.join(tmp, 'project.intent.yaml'),
      [
        'version: "2.0"',
        'name: demo',
        'bounded_contexts:',
        '  - name: core',
        '    path: packages/core/src',
        '    package: "@demo/core"',
        '    allowed_dependencies: []',
        '  - name: cli',
        '    path: cli/src',
        '    allowed_dependencies: [core]',
      ].join('\n'),
    );
    fs.mkdirSync(path.join(tmp, 'packages/core/src'), { recursive: true });
    fs.mkdirSync(path.join(tmp, 'cli/src'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'cli/src/index.ts'), 'export const cliHelper = 1;\n');
    // Violação: core (allowed_dependencies: []) importando cli
    fs.writeFileSync(
      path.join(tmp, 'packages/core/src/leak.ts'),
      'import { cliHelper } from "../../../cli/src/index.js";\nexport const v = cliHelper;\n',
    );

    const res = runCli(tmp, ['verify', '--project']);
    expect(res.status).toBe(1);
    expect(res.stdout + res.stderr).toMatch(/core.*cli/i);
  });

  it('Recusa #3: idd lint-ln recusa intenção com termo vago e termo ausente do dicionário (exit 1)', () => {
    const dicPath = path.join(tmp, 'dicionario.json');
    const intPath = path.join(tmp, 'intencoes.md');
    fs.writeFileSync(
      dicPath,
      JSON.stringify({
        version: '1.0',
        terms: [
          {
            term: 'Mesa',
            definition: 'Encontro de consumo cuja conta é dividida entre os participantes',
            kind: 'aggregate',
            aliases: [],
            forbidden: [],
          },
        ],
      }),
    );
    fs.writeFileSync(
      intPath,
      '# Intenções\n\n- **INT-001** O sistema deve fechar a [[Mesa]] de forma rápida com [[TaxaGarcom]].\n',
    );

    const res = runCli(tmp, ['lint-ln', intPath, `--dicionario=${dicPath}`]);
    expect(res.status).toBe(1);
    expect(res.stdout + res.stderr).toMatch(/TaxaGarcom|rápida/i);
  });

  it('Recusa #4: idd fase0 gate2 recusa modelo Mermaid com dependência transitiva que viola 3NF/BCNF (exit 1)', () => {
    const init = runCli(tmp, ['fase0', 'init', 'c']);
    expect(init.status).toBe(0);
    const casoDir = path.join(tmp, 'fase0', 'c');
    fs.writeFileSync(
      path.join(casoDir, 'dicionario.json'),
      JSON.stringify({
        version: '1.0',
        terms: [
          { term: 'Mesa', definition: 'Encontro de consumo com participantes e itens', kind: 'aggregate', aliases: [], forbidden: [] },
          { term: 'Participante', definition: 'Pessoa que integra uma mesa e paga a própria cota', kind: 'entity', aliases: [], forbidden: [] },
        ],
      }),
    );
    fs.appendFileSync(path.join(casoDir, 'intencoes.md'), '- **INT-001** O aplicativo deve exibir a [[Mesa]] ao [[Participante]].\n');
    fs.appendFileSync(path.join(casoDir, 'invariantes.md'), '- **INV-001** [integridade] Todo [[Participante]] sempre pertence a uma [[Mesa]].\n');
    fs.mkdirSync(path.join(casoDir, 'modelo'), { recursive: true });
    // Violação de 3NF: cep -> cidade em Participante (chave: id)
    fs.writeFileSync(
      path.join(casoDir, 'modelo', 'dominio.mmd'),
      [
        'classDiagram',
        '  class Mesa {',
        '    +uuid id PK',
        '  }',
        '  class Participante {',
        '    +uuid id PK',
        '    +uuid mesa_id FK(Mesa.id)',
        '    +string cep',
        '    +string cidade',
        '  }',
        '  Mesa "1" --> "N" Participante : reune',
        '  %% DF Participante: cep -> cidade',
      ].join('\n'),
    );

    const res = runCli(tmp, ['fase0', 'gate2', 'c']);
    expect(res.status).toBe(1);
    expect(res.stdout + res.stderr).toMatch(/2NF|3NF|BCNF|Participante/);
  });

  it('Recusa #5: idd verify --fail-on=critical recusa contrato v2 cujo critério A-02 não tem referência formal no teste (exit 1)', () => {
    fs.mkdirSync(path.join(tmp, 'src', 'billing'), { recursive: true });
    fs.mkdirSync(path.join(tmp, 'src', '__tests__'), { recursive: true });
    fs.writeFileSync(
      path.join(tmp, 'src', 'billing', 'calc.intent.yaml'),
      [
        'version: "2.0"',
        'module: billing/calc',
        'target_class: Mesa',
        'target_method: calcularCota',
        'intent: "Calcular a cota de cada participante em centavos inteiros sem sobra"',
        'constraints:',
        '  - id: INV-001',
        '    type: invariant',
        '    severity: critical',
        '    description: "A soma das cotas deve ser igual ao total da mesa"',
        'acceptance:',
        '  - id: A-01',
        '    given: "Mesa com 3 participantes"',
        '    when: "calcularCota é executado"',
        '    then: "soma das cotas bate no centavo"',
        '  - id: A-02',
        '    given: "Divisão com dízima"',
        '    when: "calcularCota distribui o resto"',
        '    then: "retorna cota em centavos inteiros"',
      ].join('\n'),
    );
    fs.writeFileSync(
      path.join(tmp, 'src', 'billing', 'calc.ts'),
      'export function calcularCota(): number { return 100; }\n',
    );
    // O teste referencia [A-01] e até contém as palavras de A-02 ("retorna cota em centavos inteiros"),
    // mas omite o identificador formal A-02 — a cerca v2 não aceita coincidência lexical.
    fs.writeFileSync(
      path.join(tmp, 'src', '__tests__', 'calc.test.ts'),
      'it("[A-01] soma das cotas bate no centavo e retorna cota em centavos inteiros", () => {});\n',
    );

    const res = runCli(tmp, ['verify', '--fail-on=critical']);
    expect(res.status).toBe(1);
    expect(res.stdout + res.stderr).toMatch(/\[A-02\]/);
  });

  it('Recusa #6: idd verify recusa mutação fora de allowed_fields e em campo read-only via AST (exit 1 com --fail-on=critical)', () => {
    // 1. Criar contrato com allowed_fields e read_only_fields
    fs.mkdirSync(path.join(tmp, 'conta'), { recursive: true });
    fs.mkdirSync(path.join(tmp, '__tests__'), { recursive: true });
    fs.writeFileSync(
      path.join(tmp, 'conta', 'fechamento.intent.yaml'),
      [
        'version: "2.0"',
        'intent: "Fechar a mesa registrando a data de encerramento"',
        'module: conta/fechamento',
        'target_class: Mesa',
        'target_method: fechar',
        'constraints:',
        '  - id: C-01',
        '    type: invariant',
        '    severity: critical',
        '    description: "Mesa fechada não pode ter o saldo alterado"',
        'behavioral_contract:',
        '  visibility: public',
        '  state_mutation:',
        '    allowed_fields: ["status", "fechada_em"]',
        '    read_only_fields: ["id", "saldoCentavos"]',
        'acceptance:',
        '  - id: A-01',
        '    given: "Mesa aberta"',
        '    when: "Responsável fechar"',
        '    then: "status passa para fechada"',
      ].join('\n'),
    );

    // 2. Criar teste para cobrir acceptance e isolar a recusa na cerca de mutação
    fs.writeFileSync(
      path.join(tmp, '__tests__', 'fechamento.test.ts'),
      'it("[A-01] status passa para fechada", () => {});\n'
    );

    // 3. Criar código que tenta violar: altera saldoCentavos (read-only) e campoEstranho (não autorizado)
    fs.writeFileSync(
      path.join(tmp, 'conta', 'fechamento.ts'),
      [
        'export class Mesa {',
        '  public id: string = "1";',
        '  public status: string = "aberta";',
        '  public fechada_em: Date | null = null;',
        '  public saldoCentavos: number = 0;',
        '  public campoEstranho: number = 0;',
        '',
        '  fechar() {',
        '    this.status = "fechada";',
        '    this.saldoCentavos = 999; // Violação INV-ENCAP-01 (read-only)',
        '    this.campoEstranho = 123; // Violação INV-UI-04 (fora de allowed_fields)',
        '  }',
        '}',
      ].join('\n'),
    );

    const res = runCli(tmp, ['verify', '--fail-on=critical']);
    expect(res.status).toBe(1);
    expect(res.stdout + res.stderr).toMatch(/INV-ENCAP-01|INV-UI-04/);
  });
});

/** PRNG determinístico (mulberry32) — sem relógio, sem rede. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('racha-conta (domínio canônico Fase 0) — Soma Zero, Rodízio Alfabético Contínuo e Fluxo Pix/Pagamento', () => {
  it('mantém INV-001, INV-002 e INV-005 em 50 mesas semeadas com centavos inteiros no domínio canônico Mesa', () => {
    const rand = mulberry32(0x20261029);
    const randInt = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
    const taxas = [0, 7, 10, 12.5, 13];

    for (let m = 1; m <= 50; m++) {
      const taxa = taxas[m % taxas.length];
      const mesa = Mesa.criar({
        nomeResponsavel: 'Participante 01',
        chavePix: `mesa-${m}@pix.exemplo`,
        taxaServicoPercentual: taxa,
        mesaId: `mesa-${m}`,
        responsavelId: 'p-01',
      });

      const numParticipantes = randInt(2, 11);
      const ids: string[] = ['p-01'];
      for (let p = 2; p <= numParticipantes; p++) {
        const id = `p-${String(p).padStart(2, '0')}`;
        ids.push(id);
        mesa.incluirParticipante(`Participante ${String(p).padStart(2, '0')}`, mesa.responsavel_id, id);
      }

      const numItens = randInt(1, 15);
      const consumiuAlgumItem = new Set<string>();
      for (let i = 1; i <= numItens; i++) {
        const precoCentavos = randInt(1, 50_000);
        // Subconjunto determinístico de pelo menos 1 consumidor
        const qtdConsumidores = randInt(1, numParticipantes);
        const consumidores = ids.slice(0, qtdConsumidores);
        for (const cId of consumidores) consumiuAlgumItem.add(cId);
        mesa.registrarItemConsumido({
          descricao: `Item ${i}`,
          precoCentavos,
          consumidoresIds: consumidores,
          itemId: `item-${i}`,
        });
      }

      const cotas = mesa.calcularCotas();
      const totalEsperado = mesa.totalComTaxaCentavos();

      for (const c of cotas) {
        // INV-005: inteiro de centavos >= 0
        expect(Number.isInteger(c.consumo_centavos)).toBe(true);
        expect(Number.isInteger(c.taxa_centavos)).toBe(true);
        expect(Number.isInteger(c.valor_centavos)).toBe(true);
        expect(c.valor_centavos).toBeGreaterThanOrEqual(0);
        expect(c.valor_centavos).toBe(c.consumo_centavos + c.taxa_centavos);

        // INV-002: participante que não consumiu nenhum item tem cota estritamente zero
        if (!consumiuAlgumItem.has(c.participante_id)) {
          expect(c.consumo_centavos).toBe(0);
          expect(c.taxa_centavos).toBe(0);
          expect(c.valor_centavos).toBe(0);
        }
      }

      // INV-001: diferença de exatamente zero centavos
      const soma = cotas.reduce((a, b) => a + b.valor_centavos, 0);
      expect(soma).toBe(totalEsperado);
      expect(mesa.validarInvarianteSomaZero(cotas, totalEsperado)).toBe(true);
    }
  });

  it('recusa divergência de 1 centavo em validarInvarianteSomaZero', () => {
    const mesa = Mesa.criar({
      nomeResponsavel: 'Ana',
      chavePix: 'ana@pix.exemplo',
      taxaServicoPercentual: 10,
      mesaId: 'm-1',
      responsavelId: 'p1',
    });
    mesa.incluirParticipante('Bruno', 'p1', 'p2');
    mesa.incluirParticipante('Carla', 'p1', 'p3');
    mesa.registrarItemConsumido({
      descricao: 'Porção',
      precoCentavos: 1000,
      consumidoresIds: ['p1', 'p2', 'p3'],
      itemId: 'i1',
    });

    const cotas = mesa.calcularCotas();
    expect(mesa.totalComTaxaCentavos()).toBe(1100);
    expect(mesa.validarInvarianteSomaZero(cotas, 1100)).toBe(true);
    expect(() => mesa.validarInvarianteSomaZero(cotas, 1101)).toThrow(/INVARIANTE DA SOMA ZERO VIOLADA/);
  });

  it('comprova divergência contra o algoritmo rejeitado de maior resto: rodízio alfabético contínuo (D-002, D-022) + arredondamento comercial (D-035) + continuidade para taxa (D-032, D-036)', () => {
    // Cenário A — Arredondamento comercial 100,5 -> 101 (D-035) + continuidade do cursor dos itens para a taxa (D-036)
    // 1005 centavos / 2 (Ana, Bruno) com taxa 10% => taxaTotal = 101, total = 1106.
    // Item 1: Ana=503 (cursor 0->1), Bruno=502.
    // Taxa (101): base Ana=50 (fração 0.550), Bruno=50 (fração 0.450), restoTaxa=1.
    // Maior resto (REJEITADO) daria +1 para Ana (554 / 552).
    // Rodízio contínuo (CANÔNICO) entrega o centavo da taxa para Bruno (cursor=1) => Ana=553, Bruno=553.
    const mesaA = Mesa.criar({
      nomeResponsavel: 'Bruno',
      chavePix: 'bruno@pix.exemplo',
      taxaServicoPercentual: 10,
      mesaId: 'mesa-div-a',
      responsavelId: 'b',
    });
    const anaA = mesaA.incluirParticipante('Ana', 'b', 'a');
    mesaA.registrarItemConsumido({
      descricao: 'Tábua',
      precoCentavos: 1005,
      consumidoresIds: [anaA.id, 'b'],
    });
    expect(mesaA.taxaServicoCentavos()).toBe(101);
    const cotasA = mesaA.calcularCotas();
    expect(cotasA.map(c => [c.nome, c.consumo_centavos, c.taxa_centavos, c.valor_centavos])).toEqual([
      ['Ana', 503, 50, 553],
      ['Bruno', 502, 51, 553],
    ]);

    // Cenário B — Múltiplos itens com restos + taxa proporcional entre Ana, Bruno e Carla:
    // Item 1 (1000 / 3): Ana +1 (cursor -> Bruno)
    // Item 2 (100 / 3): Bruno +1 (cursor -> Carla)
    // Subtotal = 1100, Taxa 10% = 110: bases (36, 36, 36), frações (0.7, 0.7, 0.6), restoTaxa = 2.
    // Maior resto (REJEITADO) entregaria +1 a Ana e +1 a Bruno (404, 404, 402).
    // Rodízio contínuo (CANÔNICO) retoma no cursor=Carla => Carla +1, Ana +1 (404, 403, 403).
    const mesaB = Mesa.criar({
      nomeResponsavel: 'Carla',
      chavePix: 'carla@pix.exemplo',
      taxaServicoPercentual: 10,
      mesaId: 'mesa-div-b',
      responsavelId: 'c',
    });
    const anaB = mesaB.incluirParticipante('Ana', 'c', 'a');
    const brunoB = mesaB.incluirParticipante('Bruno', 'c', 'b');
    mesaB.registrarItemConsumido({ descricao: 'Item 1', precoCentavos: 1000, consumidoresIds: ['c', anaB.id, brunoB.id] });
    mesaB.registrarItemConsumido({ descricao: 'Item 2', precoCentavos: 100, consumidoresIds: ['c', anaB.id, brunoB.id] });

    const cotasB = mesaB.calcularCotas();
    expect(cotasB.map(c => [c.nome, c.consumo_centavos, c.taxa_centavos, c.valor_centavos])).toEqual([
      ['Ana', 367, 37, 404],
      ['Bruno', 367, 36, 403],
      ['Carla', 366, 37, 403],
    ]);
    expect(mesaB.validarInvarianteSomaZero(cotasB, 1210)).toBe(true);
  });

  it('executa o fluxo completo Mesa + Pagamento (fechar, Pix com CRC-16, dispensa de cota zero D-041, substituição D-027, confirmação terminal D-045)', () => {
    const mesa = Mesa.criar({
      nomeResponsavel: 'Ana',
      chavePix: 'ana@pix.exemplo',
      taxaServicoPercentual: 10,
      mesaId: 'mesa-fluxo',
      responsavelId: 'resp-ana',
    });
    const bruno = mesa.incluirParticipante('Bruno', mesa.responsavel_id, 'part-bruno');
    const carla = mesa.incluirParticipante('Carla', mesa.responsavel_id, 'part-carla'); // cota zero

    mesa.registrarItemConsumido({
      descricao: 'Rodízio',
      precoCentavos: 2000,
      consumidoresIds: [mesa.responsavel_id, bruno.id],
    });

    // Fechamento definitivo (D-031, D-037)
    mesa.fechar(mesa.responsavel_id, '2026-12-03T19:30:00.000Z');
    expect(mesa.estado).toBe('Fechada');

    // Cobrança Pix para Bruno com CRC-16/CCITT-FALSE válido
    const cobrancaBruno = mesa.gerarCobrancaPix(bruno.id);
    expect(cobrancaBruno.valor_centavos).toBe(1100);
    expect(cobrancaBruno.chave_pix).toBe('ana@pix.exemplo');
    const crc = cobrancaBruno.pix_copia_e_cola.slice(-4);
    expect(calcularCrc16CcittFalse(cobrancaBruno.pix_copia_e_cola.slice(0, -4))).toBe(crc);

    // Dispensa de cota zero para Carla (D-041)
    expect(() => mesa.gerarCobrancaPix(carla.id)).toThrow(/D-041/);
    expect(() =>
      Pagamento.enviarComprovante({ mesa, participanteId: carla.id, comprovanteUrl: 'https://c/carla.png' }),
    ).toThrow(/D-041/);

    // Envio e substituição de comprovante antes da confirmação (D-027)
    const pag1 = Pagamento.enviarComprovante({
      mesa,
      participanteId: bruno.id,
      comprovanteUrl: 'https://c/bruno-rascunho.png',
      agora: '2026-12-03T19:35:00.000Z',
    });
    const pag2 = Pagamento.enviarComprovante({
      mesa,
      participanteId: bruno.id,
      comprovanteUrl: 'https://c/bruno-final.png',
      pagamentoAnterior: pag1,
      agora: '2026-12-03T19:36:00.000Z',
    });
    expect(pag2.id).toBe(pag1.id);
    expect(pag2.estado).toBe('Pendente');
    expect(mesa.estaTotalmenteQuitada([pag2])).toBe(false);

    // Confirmação definitiva pelo responsável (D-045) + quitação derivada (D-044)
    pag2.confirmar(mesa.responsavel_id, mesa.responsavel_id, '2026-12-03T19:40:00.000Z');
    expect(pag2.estado).toBe('Confirmado');
    expect(mesa.estaTotalmenteQuitada([pag2])).toBe(true);
    expect(() => pag2.confirmar(mesa.responsavel_id, mesa.responsavel_id)).toThrow(/D-045/);
    expect(() =>
      Pagamento.enviarComprovante({
        mesa,
        participanteId: bruno.id,
        comprovanteUrl: 'https://c/bruno-tardio.png',
        pagamentoAnterior: pag2,
      }),
    ).toThrow(/D-027/);
  });
});

