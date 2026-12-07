// fase0/racha-conta/src/types.ts
// Tipos canônicos do domínio Racha de Conta Pix, derivados de modelo/dominio.mmd e modelo/estados.yaml.

/** Estados canônicos da máquina de estados de Mesa (D-044: sem LIQUIDADA; quitação total é derivada). */
export type EstadoMesa = 'Aberta' | 'Fechada';

/** Estados canônicos da máquina de estados de Pagamento (D-045: Confirmado é estado terminal). */
export type EstadoPagamento = 'Pendente' | 'Confirmado';

/** Entidade Participante conforme modelo/dominio.mmd (DF: mesa_id, nome -> id). */
export interface Participante {
  readonly id: string;
  readonly mesa_id: string;
  readonly nome: string;
}

/** Entidade ItemConsumido conforme modelo/dominio.mmd (DF: mesa_id, ordem -> id). */
export interface ItemConsumido {
  readonly id: string;
  readonly mesa_id: string;
  readonly ordem: number;
  readonly descricao: string;
  readonly preco_centavos: number;
}

/** Entidade associativa Consumo conforme modelo/dominio.mmd (PK composta: item_id, participante_id). */
export interface Consumo {
  readonly item_id: string;
  readonly participante_id: string;
}

/** Value-object Cota: valor em centavos inteiros >= 0 (INV-005). */
export interface Cota {
  readonly participante_id: string;
  readonly nome: string;
  readonly consumo_centavos: number;
  readonly taxa_centavos: number;
  readonly valor_centavos: number;
}

/** Payload de cobrança Pix retornado por Mesa.gerarCobrancaPix (TN-06, D-015). */
export interface CobrancaPix {
  readonly participante_id: string;
  readonly valor_centavos: number;
  readonly chave_pix: string;
  readonly pix_copia_e_cola: string;
  readonly qr_code: string;
}

/** Parâmetros para criação de Mesa (TN-01, D-003, D-016, D-023). */
export interface CriarMesaParams {
  readonly nomeResponsavel: string;
  readonly chavePix: string;
  readonly taxaServicoPercentual?: number;
  readonly mesaId?: string;
  readonly responsavelId?: string;
}

/** Parâmetros para registro de ItemConsumido (TN-03, INV-003, INV-004). */
export interface RegistrarItemConsumidoParams {
  readonly descricao: string;
  readonly precoCentavos: number;
  readonly consumidoresIds: readonly string[];
  readonly atorId?: string;
  readonly itemId?: string;
}

/** Retorno do registro de ItemConsumido e seus vínculos de Consumo (TN-03). */
export interface RegistroItemConsumidoResultado {
  readonly item: ItemConsumido;
  readonly consumos: ReadonlyArray<Consumo>;
}

/**
 * Repositório em memória das entidades filhas associadas à Mesa (Participante, ItemConsumido, Consumo).
 * Mantém correspondência 1-a-1 entre os atributos próprios de Mesa e as colunas de modelo/dominio.mmd,
 * devolvendo sempre cópias defensivas (ReadonlyArray) para preservar [INV-ENCAP-02].
 */
export class RegistroEntidadesMesa {
  private readonly participantesInternos: Participante[] = [];
  private readonly itensInternos: ItemConsumido[] = [];
  private readonly consumosInternos: Consumo[] = [];

  public adicionarParticipante(participante: Participante): void {
    this.participantesInternos.push({ ...participante });
  }

  public listarParticipantes(): ReadonlyArray<Participante> {
    return this.participantesInternos.map(p => ({ ...p }));
  }

  public buscarParticipantePorId(participanteId: string): Participante | undefined {
    const encontrado = this.participantesInternos.find(p => p.id === participanteId);
    return encontrado ? { ...encontrado } : undefined;
  }

  public existeParticipanteComNomeNormalizado(
    nomeNormalizado: string,
    normalizar: (nome: string) => string,
  ): boolean {
    return this.participantesInternos.some(p => normalizar(p.nome) === nomeNormalizado);
  }

  public adicionarItem(item: ItemConsumido): void {
    this.itensInternos.push({ ...item });
  }

  public listarItens(): ReadonlyArray<ItemConsumido> {
    return this.itensInternos.map(i => ({ ...i }));
  }

  public existeItemComId(itemId: string): boolean {
    return this.itensInternos.some(i => i.id === itemId);
  }

  public quantidadeItens(): number {
    return this.itensInternos.length;
  }

  public adicionarConsumo(consumo: Consumo): void {
    this.consumosInternos.push({ ...consumo });
  }

  public listarConsumos(): ReadonlyArray<Consumo> {
    return this.consumosInternos.map(c => ({ ...c }));
  }

  public listarConsumosPorItem(itemId: string): ReadonlyArray<Consumo> {
    return this.consumosInternos
      .filter(c => c.item_id === itemId)
      .map(c => ({ ...c }));
  }
}
