// fase0/racha-conta/src/Pagamento.ts
// Implementação canônica da entidade Pagamento (TN-07, TN-08) conforme contratos v2 e decisões D-024, D-027, D-028, D-041, D-045, D-048.
import { randomUUID } from 'node:crypto';
import type { EstadoPagamento } from './types.ts';
import type { Mesa } from './Mesa.ts';

/** Parâmetros para envio ou substituição de comprovante de pagamento (TN-07). */
export interface EnviarComprovanteParams {
  readonly mesa: Mesa;
  readonly participanteId: string;
  readonly comprovanteUrl: string;
  readonly pagamentoAnterior?: Pagamento | null;
  readonly agora?: string;
  readonly pagamentoId?: string;
}

export class Pagamento {
  public readonly id: string;
  public readonly participante_id: string;
  public readonly comprovante_url: string;
  public readonly valor_centavos: number;
  public readonly enviado_em: string;
  public confirmado_em: string | null;

  private constructor(
    id: string,
    participanteId: string,
    comprovanteUrl: string,
    valorCentavos: number,
    enviadoEm: string,
  ) {
    this.id = id;
    this.participante_id = participanteId;
    this.comprovante_url = comprovanteUrl;
    this.valor_centavos = valorCentavos;
    this.enviado_em = enviadoEm;
    this.confirmado_em = null;
  }

  public get estado(): EstadoPagamento {
    return this.confirmado_em === null ? 'Pendente' : 'Confirmado';
  }

  public get estaConfirmado(): boolean {
    return this.confirmado_em !== null;
  }

  /**
   * Registrar ou substituir o comprovante de pagamento da Cota de um Participante antes da confirmação pelo ResponsavelMesa.
   *
   * @intent Pagamento.enviarComprovante
   * @mutates nenhum
   */
  public static enviarComprovante(params: EnviarComprovanteParams): Pagamento {
    if (!params.mesa.estaFechada) {
      throw new Error('O comprovante só pode ser enviado após o fechamento da Mesa (C-01, D-031).');
    }

    const pertence = params.mesa.participantes.some(p => p.id === params.participanteId);
    if (!pertence) {
      throw new Error(`Participante '${params.participanteId}' não pertence à Mesa '${params.mesa.id}'.`);
    }

    if (params.participanteId === params.mesa.responsavel_id) {
      throw new Error('O ResponsavelMesa não envia comprovante de pagamento para si mesmo (C-01).');
    }

    const cotaCentavos = params.mesa.obterCotaParticipante(params.participanteId);
    if (!Number.isInteger(cotaCentavos) || cotaCentavos <= 0) {
      throw new Error('Participante com cota igual a zero está dispensado de comprovante de pagamento (C-01, D-041).');
    }

    const urlLimpa = params.comprovanteUrl?.trim() ?? '';
    if (!urlLimpa) {
      throw new Error('A URL ou referência do comprovante de pagamento é obrigatória.');
    }

    if (params.pagamentoAnterior) {
      if (params.pagamentoAnterior.participante_id !== params.participanteId) {
        throw new Error('O pagamento anterior informado pertence a outro Participante.');
      }
      if (params.pagamentoAnterior.confirmado_em !== null) {
        throw new Error('Pagamento já confirmado não pode ser substituído (C-01, D-027, D-045).');
      }
    }

    const enviadoEm = (params.agora ?? new Date().toISOString()).trim();
    if (!enviadoEm) {
      throw new Error('A data/hora de envio do comprovante é obrigatória.');
    }

    const id = params.pagamentoAnterior
      ? params.pagamentoAnterior.id
      : (params.pagamentoId?.trim() || randomUUID());

    return new Pagamento(id, params.participanteId, urlLimpa, cotaCentavos, enviadoEm);
  }

  /**
   * Confirmar definitivamente o recebimento do pagamento da Cota de um Participante a partir do comprovante enviado.
   *
   * @intent Pagamento.confirmar
   * @mutates confirmado_em
   * @readonly comprovante_url
   */
  public confirmar(
    atorId: string,
    responsavelMesaId: string,
    agora: string = new Date().toISOString(),
  ): void {
    if (atorId !== responsavelMesaId) {
      throw new Error('Somente o ResponsavelMesa pode confirmar o pagamento de um Participante (D-024).');
    }
    if (!this.comprovante_url || this.comprovante_url.trim().length === 0) {
      throw new Error('Não é possível confirmar pagamento sem comprovante enviado (C-01).');
    }
    if (this.confirmado_em !== null) {
      throw new Error('O pagamento já foi confirmado; a confirmação é definitiva (C-01, D-045).');
    }
    const timestamp = agora?.trim() ?? '';
    if (!timestamp) {
      throw new Error('A data/hora de confirmação é obrigatória.');
    }

    this.confirmado_em = timestamp;
  }
}
