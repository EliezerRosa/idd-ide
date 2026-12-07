// fase0/racha-conta/src/__tests__/Mesa.test.ts
import { describe, it, expect } from 'vitest';
import {
  Mesa,
  calcularCrc16CcittFalse,
  calcularTaxaComercialCentavos,
} from '../Mesa.ts';

describe('Mesa — Contratos v2 da Fase 0 (TN-01..TN-06)', () => {
  describe('Mesa.criar (TN-01)', () => {
    it('[A-01] cria Mesa aberta com ChavePix, taxa padrão 10% (ou customizada) e registra ResponsavelMesa como Participante', () => {
      const mesaPadrao = Mesa.criar({
        nomeResponsavel: 'Ana',
        chavePix: 'ana@pix.com.br',
      });

      expect(mesaPadrao.estado).toBe('Aberta');
      expect(mesaPadrao.estaFechada).toBe(false);
      expect(mesaPadrao.fechada_em).toBeNull();
      expect(mesaPadrao.chave_pix).toBe('ana@pix.com.br');
      expect(mesaPadrao.taxa_servico_percentual).toBe(10);
      expect(mesaPadrao.participantes).toHaveLength(1);
      expect(mesaPadrao.participantes[0]).toEqual({
        id: mesaPadrao.responsavel_id,
        mesa_id: mesaPadrao.id,
        nome: 'Ana',
      });

      const mesaCustom = Mesa.criar({
        nomeResponsavel: 'Carlos',
        chavePix: '+5511999990000',
        taxaServicoPercentual: 12.5,
        mesaId: 'mesa-custom',
        responsavelId: 'resp-1',
      });
      expect(mesaCustom.id).toBe('mesa-custom');
      expect(mesaCustom.responsavel_id).toBe('resp-1');
      expect(mesaCustom.taxa_servico_percentual).toBe(12.5);
    });

    it('recusa criação sem nome do responsável, sem chave Pix (D-003) ou com taxa inválida (D-023)', () => {
      expect(() => Mesa.criar({ nomeResponsavel: '   ', chavePix: 'pix@ok.com' })).toThrow(/nome/i);
      expect(() => Mesa.criar({ nomeResponsavel: 'Ana', chavePix: '' })).toThrow(/ChavePix/i);
      expect(() => Mesa.criar({ nomeResponsavel: 'Ana', chavePix: 'pix@ok.com', taxaServicoPercentual: -1 })).toThrow(/TaxaServico/i);
      expect(() => Mesa.criar({ nomeResponsavel: 'Ana', chavePix: 'pix@ok.com', taxaServicoPercentual: Number.NaN })).toThrow(/TaxaServico/i);
    });
  });

  describe('Mesa.incluirParticipante (TN-02)', () => {
    it('[A-01] inclui novo Participante com nome único pertencendo exatamente à Mesa aberta', () => {
      const mesa = Mesa.criar({ nomeResponsavel: 'Ana', chavePix: 'ana@pix.com' });
      const bruno = mesa.incluirParticipante('  Bruno  ');

      expect(bruno.mesa_id).toBe(mesa.id);
      expect(bruno.nome).toBe('Bruno');
      expect(mesa.participantes).toHaveLength(2);

      // Cópia defensiva: mutar a lista retornada não afeta estado interno (INV-ENCAP-02)
      const copia = mesa.participantes as Array<{ id: string; mesa_id: string; nome: string }>;
      copia.push({ id: 'intruso', mesa_id: mesa.id, nome: 'Intruso' });
      expect(mesa.participantes).toHaveLength(2);
    });

    it('recusa nome duplicado na mesa (D-026), ator não responsável (D-030) e mesa fechada (D-031)', () => {
      const mesa = Mesa.criar({ nomeResponsavel: 'Ana', chavePix: 'ana@pix.com' });
      const bruno = mesa.incluirParticipante('Bruno');

      expect(() => mesa.incluirParticipante('Ana')).toThrow(/D-026/);
      expect(() => mesa.incluirParticipante('  bruno ')).toThrow(/D-026/);
      expect(() => mesa.incluirParticipante('   ')).toThrow(/obrigatório/i);
      expect(() => mesa.incluirParticipante('Carla', bruno.id)).toThrow(/D-030/);

      mesa.fechar();
      expect(() => mesa.incluirParticipante('Carla')).toThrow(/fechada/i);
    });
  });

  describe('Mesa.registrarItemConsumido (TN-03)', () => {
    it('[A-01] atribui próxima ordem sequencial (1-based) e cria um Consumo por consumidor único da mesma Mesa', () => {
      const mesa = Mesa.criar({ nomeResponsavel: 'Ana', chavePix: 'ana@pix.com' });
      const bruno = mesa.incluirParticipante('Bruno');

      const r1 = mesa.registrarItemConsumido({
        descricao: 'Pizza Grande',
        precoCentavos: 6000,
        consumidoresIds: [mesa.responsavel_id, bruno.id, bruno.id],
      });
      const r2 = mesa.registrarItemConsumido({
        descricao: 'Água Cortesia',
        precoCentavos: 0,
        consumidoresIds: [bruno.id],
      });

      expect(r1.item.ordem).toBe(1);
      expect(r1.item.mesa_id).toBe(mesa.id);
      expect(r1.item.preco_centavos).toBe(6000);
      expect(r1.consumos).toEqual([
        { item_id: r1.item.id, participante_id: mesa.responsavel_id },
        { item_id: r1.item.id, participante_id: bruno.id },
      ]);
      expect(r2.item.ordem).toBe(2);
      expect(r2.consumos).toHaveLength(1);
      expect(mesa.itens).toHaveLength(2);
      expect(mesa.consumos).toHaveLength(3);
    });

    it('reforça INV-003 (mínimo 1 consumidor), INV-004 (mesma mesa), preço inteiro (C-02), D-030 e D-031', () => {
      const mesaA = Mesa.criar({ nomeResponsavel: 'Ana', chavePix: 'ana@pix.com' });
      const bruno = mesaA.incluirParticipante('Bruno');
      const mesaB = Mesa.criar({ nomeResponsavel: 'Diego', chavePix: 'diego@pix.com' });

      // INV-003: lista vazia
      expect(() =>
        mesaA.registrarItemConsumido({ descricao: 'Item vazio', precoCentavos: 100, consumidoresIds: [] }),
      ).toThrow(/INV-003/);

      // INV-004: participante de outra mesa
      expect(() =>
        mesaA.registrarItemConsumido({ descricao: 'Item externo', precoCentavos: 100, consumidoresIds: [mesaB.responsavel_id] }),
      ).toThrow(/INV-004/);

      // C-02: preço fracionário ou negativo
      expect(() =>
        mesaA.registrarItemConsumido({ descricao: 'Decimal', precoCentavos: 10.5, consumidoresIds: [bruno.id] }),
      ).toThrow(/inteiro/i);
      expect(() =>
        mesaA.registrarItemConsumido({ descricao: 'Negativo', precoCentavos: -10, consumidoresIds: [bruno.id] }),
      ).toThrow(/inteiro/i);

      // D-030: ator diferente do responsável
      expect(() =>
        mesaA.registrarItemConsumido({ descricao: 'Sem permissão', precoCentavos: 100, consumidoresIds: [bruno.id], atorId: bruno.id }),
      ).toThrow(/D-030/);

      // D-031: mesa fechada
      mesaA.fechar();
      expect(() =>
        mesaA.registrarItemConsumido({ descricao: 'Após fechar', precoCentavos: 100, consumidoresIds: [bruno.id] }),
      ).toThrow(/fechada/i);
    });
  });

  describe('Mesa.calcularCotas (TN-04)', () => {
    it('[A-01] calcula cotas inteiras >= 0 (INV-005) cuja soma iguala itens + taxa (INV-001), preservando INV-002 e D-039', () => {
      const mesa = Mesa.criar({ nomeResponsavel: 'Carla', chavePix: 'carla@pix.com', taxaServicoPercentual: 10 });
      const ana = mesa.incluirParticipante('Ana');
      const bruno = mesa.incluirParticipante('Bruno');
      const daniel = mesa.incluirParticipante('Daniel'); // não consome nada

      mesa.registrarItemConsumido({
        descricao: 'Porção',
        precoCentavos: 1000,
        consumidoresIds: [mesa.responsavel_id, ana.id, bruno.id],
      });

      // Consulta parcial com mesa ainda aberta (D-039)
      const cotasAbertas = mesa.calcularCotas();
      expect(cotasAbertas.map(c => c.nome)).toEqual(['Ana', 'Bruno', 'Carla', 'Daniel']);
      // Item 1 (1000 / 3): Ana=334 (cursor 0->1), Bruno=333, Carla=333, Daniel=0
      // Taxa total = 100: Ana=33, Bruno=33, Carla=33, Daniel=0 -> restoTaxa=1 -> cursor em Bruno (idx 1) => Bruno=+1
      expect(cotasAbertas).toEqual([
        { participante_id: ana.id, nome: 'Ana', consumo_centavos: 334, taxa_centavos: 33, valor_centavos: 367 },
        { participante_id: bruno.id, nome: 'Bruno', consumo_centavos: 333, taxa_centavos: 34, valor_centavos: 367 },
        { participante_id: mesa.responsavel_id, nome: 'Carla', consumo_centavos: 333, taxa_centavos: 33, valor_centavos: 366 },
        { participante_id: daniel.id, nome: 'Daniel', consumo_centavos: 0, taxa_centavos: 0, valor_centavos: 0 },
      ]);
      expect(mesa.validarInvarianteSomaZero(cotasAbertas)).toBe(true);

      // Definitiva após fechamento deve produzir resultado idêntico (D-039)
      mesa.fechar();
      expect(mesa.calcularCotas()).toEqual(cotasAbertas);
    });

    it('aplica arredondamento comercial exato na taxa (D-035: 100,5 -> 101) e continua rodízio alfabético dos itens para a taxa (D-002, D-022, D-032, D-036)', () => {
      // Arredondamento comercial exato sem erro IEEE-754
      expect(calcularTaxaComercialCentavos(1005, 10)).toBe(101);
      expect(calcularTaxaComercialCentavos(1004, 10)).toBe(100);
      expect(calcularTaxaComercialCentavos(1004, 12.5)).toBe(126);
      expect(calcularTaxaComercialCentavos(335, 10)).toBe(34);
      expect(calcularTaxaComercialCentavos(333, 10)).toBe(33);

      // Caso 1: 1005 centavos / 2 com 10% -> taxa 101 (D-035)
      // Item 1: Ana=503 (cursor 0->1), Bruno=502.
      // Taxa (101): base Ana=50, Bruno=50, restoTaxa=1 -> cursor em Bruno (D-036) => Ana=553, Bruno=553
      // (Maior resto teria dado +1 para Ana -> 554 e 552)
      const mesaHalfUp = Mesa.criar({ nomeResponsavel: 'Bruno', chavePix: 'b@pix.com', taxaServicoPercentual: 10 });
      const ana = mesaHalfUp.incluirParticipante('Ana');
      mesaHalfUp.registrarItemConsumido({
        descricao: 'Petisco',
        precoCentavos: 1005,
        consumidoresIds: [ana.id, mesaHalfUp.responsavel_id],
      });
      const cotasHalfUp = mesaHalfUp.calcularCotas();
      expect(mesaHalfUp.taxaServicoCentavos()).toBe(101);
      expect(mesaHalfUp.totalComTaxaCentavos()).toBe(1106);
      expect(cotasHalfUp.map(c => ({ nome: c.nome, consumo: c.consumo_centavos, taxa: c.taxa_centavos, total: c.valor_centavos }))).toEqual([
        { nome: 'Ana', consumo: 503, taxa: 50, total: 553 },
        { nome: 'Bruno', consumo: 502, taxa: 51, total: 553 },
      ]);

      // Caso 2: 2 itens com resto + taxa com resto 2 entre Ana, Bruno e Carla
      // Item 1 (1000 / 3): Ana +1 (cursor -> Bruno)
      // Item 2 (100 / 3): Bruno +1 (cursor -> Carla)
      // Taxa (110 sobre 1100): bases 36, 36, 36; restoTaxa = 2 -> cursor em Carla => Carla +1, Ana +1
      const mesa3 = Mesa.criar({ nomeResponsavel: 'Ana', chavePix: 'a@pix.com', taxaServicoPercentual: 10 });
      const b3 = mesa3.incluirParticipante('Bruno');
      const c3 = mesa3.incluirParticipante('Carla');
      mesa3.registrarItemConsumido({ descricao: 'Item 1', precoCentavos: 1000, consumidoresIds: [mesa3.responsavel_id, b3.id, c3.id] });
      mesa3.registrarItemConsumido({ descricao: 'Item 2', precoCentavos: 100, consumidoresIds: [mesa3.responsavel_id, b3.id, c3.id] });

      const cotas3 = mesa3.calcularCotas();
      expect(cotas3.map(c => ({ nome: c.nome, consumo: c.consumo_centavos, taxa: c.taxa_centavos, total: c.valor_centavos }))).toEqual([
        { nome: 'Ana', consumo: 367, taxa: 37, total: 404 },
        { nome: 'Bruno', consumo: 367, taxa: 36, total: 403 },
        { nome: 'Carla', consumo: 366, taxa: 37, total: 403 },
      ]);
      expect(mesa3.validarInvarianteSomaZero(cotas3)).toBe(true);
    });

    it('pula participante que não consumiu item no rodízio, garantindo estritamente INV-002', () => {
      const mesa = Mesa.criar({ nomeResponsavel: 'Ana', chavePix: 'a@pix.com', taxaServicoPercentual: 0 });
      const bruno = mesa.incluirParticipante('Bruno');
      const carla = mesa.incluirParticipante('Carla');

      // Item 1: [Ana, Bruno, Carla], 100 -> Ana=34 (cursor -> Bruno), Bruno=33, Carla=33
      mesa.registrarItemConsumido({ descricao: 'Compartilhado', precoCentavos: 100, consumidoresIds: [mesa.responsavel_id, bruno.id, carla.id] });
      // Item 2: [Ana, Carla] (sem Bruno), 101 -> cursor estava em Bruno, pula Bruno (INV-002) e dá +1 a Carla (cursor -> Ana)
      mesa.registrarItemConsumido({ descricao: 'Sem Bruno', precoCentavos: 101, consumidoresIds: [mesa.responsavel_id, carla.id] });

      const cotas = mesa.calcularCotas();
      expect(cotas.map(c => ({ nome: c.nome, total: c.valor_centavos }))).toEqual([
        { nome: 'Ana', total: 84 },
        { nome: 'Bruno', total: 33 },
        { nome: 'Carla', total: 84 },
      ]);
    });

    it('recusa calcularCotas quando não há nenhum ItemConsumido registrado (C-01)', () => {
      const mesa = Mesa.criar({ nomeResponsavel: 'Ana', chavePix: 'a@pix.com' });
      expect(() => mesa.calcularCotas()).toThrow(/ao menos um ItemConsumido/i);
    });
  });

  describe('Mesa.fechar (TN-05)', () => {
    it('[A-01] preenche Mesa.fechada_em e transita definitivamente para Fechada, inclusive sem itens (D-037, D-040)', () => {
      const mesa = Mesa.criar({ nomeResponsavel: 'Ana', chavePix: 'a@pix.com' });
      const bruno = mesa.incluirParticipante('Bruno');

      // Apenas responsável fecha (D-031)
      expect(() => mesa.fechar(bruno.id)).toThrow(/ResponsavelMesa/i);

      // Pode fechar com 0 itens (D-040)
      mesa.fechar(mesa.responsavel_id, '2026-12-03T19:00:00.000Z');
      expect(mesa.estado).toBe('Fechada');
      expect(mesa.estaFechada).toBe(true);
      expect(mesa.fechada_em).toBe('2026-12-03T19:00:00.000Z');

      // Fechamento definitivo (D-037)
      expect(() => mesa.fechar()).toThrow(/D-037/);
    });
  });

  describe('Mesa.gerarCobrancaPix (TN-06)', () => {
    it('[A-01] gera Pix Copia e Cola e QR Code EMVCo/BR Code com CRC-16/CCITT-FALSE válido para a ChavePix da Mesa fechada', () => {
      // Vetor padrão internacional CRC-16/CCITT-FALSE
      expect(calcularCrc16CcittFalse('123456789')).toBe('29B1');

      const mesa = Mesa.criar({
        nomeResponsavel: 'Ana Clara',
        chavePix: 'ana.clara@pix.com.br',
        taxaServicoPercentual: 10,
        mesaId: 'mesa-pix-01',
      });
      const bruno = mesa.incluirParticipante('Bruno', mesa.responsavel_id, 'part-bruno');
      mesa.registrarItemConsumido({
        descricao: 'Jantar',
        precoCentavos: 2000,
        consumidoresIds: [mesa.responsavel_id, bruno.id],
      });
      mesa.fechar(mesa.responsavel_id, '2026-12-03T20:00:00.000Z');

      const cobranca = mesa.gerarCobrancaPix(bruno.id);
      expect(cobranca.participante_id).toBe(bruno.id);
      expect(cobranca.valor_centavos).toBe(1100); // 1000 + 100
      expect(cobranca.chave_pix).toBe('ana.clara@pix.com.br');
      expect(cobranca.pix_copia_e_cola).toContain('000201');
      expect(cobranca.pix_copia_e_cola).toContain('br.gov.bcb.pix');
      expect(cobranca.pix_copia_e_cola).toContain('ana.clara@pix.com.br');
      expect(cobranca.pix_copia_e_cola).toContain('5303986');
      expect(cobranca.pix_copia_e_cola).toContain('540511.00');
      expect(cobranca.pix_copia_e_cola).toMatch(/6304[0-9A-F]{4}$/);
      expect(cobranca.qr_code).toBe(cobranca.pix_copia_e_cola);

      // Validação criptográfica/checksum do CRC-16 embutido
      const corpo = cobranca.pix_copia_e_cola.slice(0, -4);
      const crcRecebido = cobranca.pix_copia_e_cola.slice(-4);
      expect(calcularCrc16CcittFalse(corpo)).toBe(crcRecebido);
    });

    it('recusa cobrança Pix em mesa aberta (C-01), para o responsável (C-02) e para cota zero (C-03, D-041)', () => {
      const mesa = Mesa.criar({ nomeResponsavel: 'Ana', chavePix: 'ana@pix.com', taxaServicoPercentual: 10 });
      const bruno = mesa.incluirParticipante('Bruno');
      const carla = mesa.incluirParticipante('Carla'); // cota zero
      mesa.registrarItemConsumido({ descricao: 'Suco', precoCentavos: 1000, consumidoresIds: [bruno.id] });

      // C-01: mesa aberta
      expect(() => mesa.gerarCobrancaPix(bruno.id)).toThrow(/fechamento/i);

      mesa.fechar();
      // C-02: responsável
      expect(() => mesa.gerarCobrancaPix(mesa.responsavel_id)).toThrow(/C-02/);
      // C-03 / D-041: cota zero
      expect(() => mesa.gerarCobrancaPix(carla.id)).toThrow(/D-041/);
      // Participante inexistente
      expect(() => mesa.gerarCobrancaPix('desconhecido')).toThrow(/não pertence/i);

      // Mesa fechada sem itens (D-040 + D-041)
      const mesaVazia = Mesa.criar({ nomeResponsavel: 'Ana', chavePix: 'ana@pix.com' });
      const convidado = mesaVazia.incluirParticipante('Bruno');
      mesaVazia.fechar();
      expect(() => mesaVazia.gerarCobrancaPix(convidado.id)).toThrow(/D-041/);
    });
  });
});
