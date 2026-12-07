// fase0/racha-conta/src/__tests__/Pagamento.test.ts
import { describe, it, expect } from 'vitest';
import { Mesa } from '../Mesa.ts';
import { Pagamento } from '../Pagamento.ts';

describe('Pagamento — Contratos v2 da Fase 0 (TN-07, TN-08)', () => {
  describe('Pagamento.enviarComprovante (TN-07)', () => {
    it('[A-01] registra Pagamento em estado Pendente com comprovante_url, valor_centavos da cota (D-028) e permite substituição antes da confirmação (D-027)', () => {
      const mesa = Mesa.criar({ nomeResponsavel: 'Ana', chavePix: 'ana@pix.com', taxaServicoPercentual: 10 });
      const bruno = mesa.incluirParticipante('Bruno');
      mesa.registrarItemConsumido({
        descricao: 'Churrasco',
        precoCentavos: 2000,
        consumidoresIds: [mesa.responsavel_id, bruno.id],
      });
      mesa.fechar(mesa.responsavel_id, '2026-12-03T20:00:00.000Z');

      const primeiro = Pagamento.enviarComprovante({
        mesa,
        participanteId: bruno.id,
        comprovanteUrl: 'https://comprovantes.exemplo/pix-1.png',
        agora: '2026-12-03T20:05:00.000Z',
        pagamentoId: 'pag-bruno-1',
      });

      expect(primeiro.id).toBe('pag-bruno-1');
      expect(primeiro.participante_id).toBe(bruno.id);
      expect(primeiro.comprovante_url).toBe('https://comprovantes.exemplo/pix-1.png');
      expect(primeiro.valor_centavos).toBe(1100);
      expect(primeiro.enviado_em).toBe('2026-12-03T20:05:00.000Z');
      expect(primeiro.confirmado_em).toBeNull();
      expect(primeiro.estado).toBe('Pendente');
      expect(primeiro.estaConfirmado).toBe(false);

      // D-027: substituição de comprovante antes da confirmação preserva id
      const substituido = Pagamento.enviarComprovante({
        mesa,
        participanteId: bruno.id,
        comprovanteUrl: 'https://comprovantes.exemplo/pix-2-corrigido.png',
        pagamentoAnterior: primeiro,
        agora: '2026-12-03T20:08:00.000Z',
      });

      expect(substituido.id).toBe(primeiro.id);
      expect(substituido.comprovante_url).toBe('https://comprovantes.exemplo/pix-2-corrigido.png');
      expect(substituido.enviado_em).toBe('2026-12-03T20:08:00.000Z');
      expect(substituido.valor_centavos).toBe(1100);
      expect(substituido.estado).toBe('Pendente');
    });

    it('recusa envio com mesa aberta, pelo responsável, com cota zero (D-041), comprovante vazio ou após confirmação (D-027, D-045)', () => {
      const mesa = Mesa.criar({ nomeResponsavel: 'Ana', chavePix: 'ana@pix.com', taxaServicoPercentual: 10 });
      const bruno = mesa.incluirParticipante('Bruno');
      const carla = mesa.incluirParticipante('Carla'); // cota zero
      mesa.registrarItemConsumido({ descricao: 'Prato', precoCentavos: 1000, consumidoresIds: [bruno.id] });

      // Mesa aberta
      expect(() =>
        Pagamento.enviarComprovante({ mesa, participanteId: bruno.id, comprovanteUrl: 'https://c/1.png' }),
      ).toThrow(/fechamento/i);

      mesa.fechar();

      // Responsável
      expect(() =>
        Pagamento.enviarComprovante({ mesa, participanteId: mesa.responsavel_id, comprovanteUrl: 'https://c/1.png' }),
      ).toThrow(/ResponsavelMesa/i);

      // Cota zero (D-041)
      expect(() =>
        Pagamento.enviarComprovante({ mesa, participanteId: carla.id, comprovanteUrl: 'https://c/1.png' }),
      ).toThrow(/D-041/);

      // Participante fora da mesa
      expect(() =>
        Pagamento.enviarComprovante({ mesa, participanteId: 'inexistente', comprovanteUrl: 'https://c/1.png' }),
      ).toThrow(/não pertence/i);

      // Comprovante vazio
      expect(() =>
        Pagamento.enviarComprovante({ mesa, participanteId: bruno.id, comprovanteUrl: '   ' }),
      ).toThrow(/obrigatória/i);

      // Pagamento já confirmado não pode ser substituído (D-027, D-045)
      const pag = Pagamento.enviarComprovante({ mesa, participanteId: bruno.id, comprovanteUrl: 'https://c/1.png' });
      pag.confirmar(mesa.responsavel_id, mesa.responsavel_id, '2026-12-03T20:10:00.000Z');
      expect(() =>
        Pagamento.enviarComprovante({
          mesa,
          participanteId: bruno.id,
          comprovanteUrl: 'https://c/2.png',
          pagamentoAnterior: pag,
        }),
      ).toThrow(/D-027/);

      // Mesa fechada sem itens (D-040 + D-041)
      const mesaVazia = Mesa.criar({ nomeResponsavel: 'Ana', chavePix: 'ana@pix.com' });
      const convidado = mesaVazia.incluirParticipante('Bruno');
      mesaVazia.fechar();
      expect(() =>
        Pagamento.enviarComprovante({ mesa: mesaVazia, participanteId: convidado.id, comprovanteUrl: 'https://c/x.png' }),
      ).toThrow(/D-041/);
    });
  });

  describe('Pagamento.confirmar (TN-08)', () => {
    it('[A-01] preenche Pagamento.confirmado_em pelo ResponsavelMesa, transita definitivamente para Confirmado e deriva quitação total da Mesa (D-044, D-045)', () => {
      const mesa = Mesa.criar({ nomeResponsavel: 'Ana', chavePix: 'ana@pix.com', taxaServicoPercentual: 10 });
      const bruno = mesa.incluirParticipante('Bruno');
      const carla = mesa.incluirParticipante('Carla'); // cota zero (D-041)
      mesa.registrarItemConsumido({
        descricao: 'Almoço',
        precoCentavos: 2000,
        consumidoresIds: [mesa.responsavel_id, bruno.id],
      });
      mesa.fechar(mesa.responsavel_id, '2026-12-03T20:00:00.000Z');

      const pagamentoBruno = Pagamento.enviarComprovante({
        mesa,
        participanteId: bruno.id,
        comprovanteUrl: 'https://comprovantes.exemplo/bruno.png',
        agora: '2026-12-03T20:05:00.000Z',
      });

      expect(mesa.estaTotalmenteQuitada([pagamentoBruno])).toBe(false);
      expect(mesa.obterCotaParticipante(carla.id)).toBe(0);

      // Somente ResponsavelMesa pode confirmar (D-024)
      expect(() => pagamentoBruno.confirmar(bruno.id, mesa.responsavel_id)).toThrow(/ResponsavelMesa/i);

      // Confirmação definitiva pelo ResponsavelMesa
      pagamentoBruno.confirmar(mesa.responsavel_id, mesa.responsavel_id, '2026-12-03T20:10:00.000Z');
      expect(pagamentoBruno.estado).toBe('Confirmado');
      expect(pagamentoBruno.estaConfirmado).toBe(true);
      expect(pagamentoBruno.confirmado_em).toBe('2026-12-03T20:10:00.000Z');
      expect(pagamentoBruno.comprovante_url).toBe('https://comprovantes.exemplo/bruno.png');

      // D-044 + D-041: quitação total derivada dos pagamentos confirmados (cota zero dispensada)
      expect(mesa.estado).toBe('Fechada');
      expect(mesa.estaTotalmenteQuitada([pagamentoBruno])).toBe(true);

      // D-045: Confirmado é estado terminal
      expect(() => pagamentoBruno.confirmar(mesa.responsavel_id, mesa.responsavel_id)).toThrow(/D-045/);
    });
  });
});
