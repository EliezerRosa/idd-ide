// fase0/racha-conta/src/Mesa.ts
// Implementação canônica do agregado raiz Mesa (TN-01..TN-06) conforme contratos v2 e decisões D-001..D-053.
import { randomUUID } from 'node:crypto';
import {
  RegistroEntidadesMesa,
  type CobrancaPix,
  type Consumo,
  type Cota,
  type CriarMesaParams,
  type EstadoMesa,
  type ItemConsumido,
  type Participante,
  type RegistrarItemConsumidoParams,
  type RegistroItemConsumidoResultado,
} from './types.ts';

/** Normalização canônica para unicidade de nome de participante na mesa (D-026). */
export function normalizarNomeParticipante(nome: string): string {
  return nome.trim().normalize('NFC').toLocaleLowerCase('pt-BR');
}

/** Comparação alfabética total e determinística em pt-BR para o rodízio de centavos (D-022). */
export function compararNomesAlfabeticamente(a: string, b: string): number {
  const cmp = a.localeCompare(b, 'pt-BR');
  if (cmp !== 0) return cmp;
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Converte percentual finito >= 0 em fração exata `num / den` em BigInt,
 * eliminando erro de ponto flutuante IEEE-754 (ex.: 10 -> 10/100; 12.5 -> 125/1000).
 */
function taxaPercentualParaFracaoExata(taxaPercentual: number): { num: bigint; den: bigint } {
  if (!Number.isFinite(taxaPercentual) || taxaPercentual < 0) {
    throw new Error('A taxa de serviço deve ser um número finito maior ou igual a zero.');
  }
  if (taxaPercentual === 0) {
    return { num: 0n, den: 100n };
  }

  const raw = taxaPercentual.toString().toLowerCase();
  let mantissa = raw;
  let exp = 0;
  const eIdx = raw.indexOf('e');
  if (eIdx !== -1) {
    mantissa = raw.slice(0, eIdx);
    exp = Number.parseInt(raw.slice(eIdx + 1), 10);
  }

  const [intPart, fracPart = ''] = mantissa.split('.');
  const digits = (intPart + fracPart).replace(/^0+/, '') || '0';
  const shiftPercentual = exp - fracPart.length - 2;

  if (shiftPercentual >= 0) {
    return { num: BigInt(digits) * (10n ** BigInt(shiftPercentual)), den: 1n };
  }
  return { num: BigInt(digits), den: 10n ** BigInt(-shiftPercentual) };
}

/**
 * Calcula o total da taxa de serviço em centavos inteiros com arredondamento comercial
 * half-up (meio centavo ou mais sobe: 100,5 -> 101), em aritmética inteira exata (D-035).
 */
export function calcularTaxaComercialCentavos(
  subtotalCentavos: number,
  taxaServicoPercentual: number,
): number {
  if (!Number.isInteger(subtotalCentavos) || subtotalCentavos < 0) {
    throw new Error('O subtotal em centavos deve ser um número inteiro maior ou igual a zero.');
  }
  if (!Number.isFinite(taxaServicoPercentual) || taxaServicoPercentual < 0) {
    throw new Error('A taxa de serviço deve ser um número finito maior ou igual a zero.');
  }
  if (subtotalCentavos === 0 || taxaServicoPercentual === 0) {
    return 0;
  }

  const { num, den } = taxaPercentualParaFracaoExata(taxaServicoPercentual);
  const numerador = BigInt(subtotalCentavos) * num;
  const arredondado = (2n * numerador + den) / (2n * den);

  if (arredondado > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error('O valor calculado da taxa de serviço excede Number.MAX_SAFE_INTEGER.');
  }
  return Number(arredondado);
}

/** Calcula checksum CRC-16/CCITT-FALSE (polinômio 0x1021, inicial 0xFFFF) em 4 dígitos hex maiúsculos. */
export function calcularCrc16CcittFalse(payload: string): string {
  const bytes = new TextEncoder().encode(payload);
  let crc = 0xffff;
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function formatarTlvEmv(id: string, valor: string): string {
  if (valor.length > 99) {
    throw new Error(`Campo EMVCo '${id}' excede o limite máximo de 99 caracteres.`);
  }
  return `${id}${String(valor.length).padStart(2, '0')}${valor}`;
}

function sanitizarTextoEmv(texto: string, maxLen: number, fallback: string): string {
  const limpo = texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase()
    .slice(0, maxLen);
  return limpo || fallback;
}

function sanitizarTxidEmv(valor: string): string {
  const limpo = valor.replace(/[^A-Za-z0-9]/g, '').slice(0, 25);
  return limpo || '***';
}

function formatarCentavosParaValorEmv(valorCentavos: number): string {
  const reais = Math.floor(valorCentavos / 100);
  const centavos = valorCentavos % 100;
  return `${reais}.${String(centavos).padStart(2, '0')}`;
}

/** Gera payload EMVCo/BR Code Pix determinístico com CRC-16/CCITT-FALSE real (campo 6304 + 4 hex). */
export function montarBrCodePix(params: {
  readonly chavePix: string;
  readonly valorCentavos: number;
  readonly nomeRecebedor: string;
  readonly txid?: string;
}): string {
  const merchantAccountInfo =
    formatarTlvEmv('00', 'br.gov.bcb.pix')
    + formatarTlvEmv('01', params.chavePix);

  const additionalData = formatarTlvEmv('05', sanitizarTxidEmv(params.txid ?? '***'));

  const payloadSemCrc =
    formatarTlvEmv('00', '01')
    + formatarTlvEmv('26', merchantAccountInfo)
    + formatarTlvEmv('52', '0000')
    + formatarTlvEmv('53', '986')
    + formatarTlvEmv('54', formatarCentavosParaValorEmv(params.valorCentavos))
    + formatarTlvEmv('58', 'BR')
    + formatarTlvEmv('59', sanitizarTextoEmv(params.nomeRecebedor, 25, 'RESPONSAVEL MESA'))
    + formatarTlvEmv('60', 'BRASIL')
    + formatarTlvEmv('62', additionalData)
    + '6304';

  const crc = calcularCrc16CcittFalse(payloadSemCrc);
  return `${payloadSemCrc}${crc}`;
}

export class Mesa {
  public readonly id: string;
  public readonly responsavel_id: string;
  public readonly chave_pix: string;
  public readonly taxa_servico_percentual: number;
  public fechada_em: string | null;
  private readonly entidades: RegistroEntidadesMesa;

  private constructor(
    id: string,
    responsavelId: string,
    chavePix: string,
    taxaServicoPercentual: number,
  ) {
    this.id = id;
    this.responsavel_id = responsavelId;
    this.chave_pix = chavePix;
    this.taxa_servico_percentual = taxaServicoPercentual;
    this.fechada_em = null;
    this.entidades = new RegistroEntidadesMesa();
  }

  public get estado(): EstadoMesa {
    return this.fechada_em === null ? 'Aberta' : 'Fechada';
  }

  public get estaFechada(): boolean {
    return this.fechada_em !== null;
  }

  public get participantes(): ReadonlyArray<Participante> {
    return this.entidades.listarParticipantes();
  }

  public get itens(): ReadonlyArray<ItemConsumido> {
    return this.entidades.listarItens();
  }

  public get consumos(): ReadonlyArray<Consumo> {
    return this.entidades.listarConsumos();
  }

  /**
   * Criar uma Mesa aberta com a ChavePix e a TaxaServico do ResponsavelMesa, registrando-o como Participante.
   *
   * @intent Mesa.criar
   * @mutates nenhum
   */
  public static criar(params: CriarMesaParams): Mesa {
    const nomeResponsavel = params.nomeResponsavel?.trim() ?? '';
    if (!nomeResponsavel) {
      throw new Error('O nome do ResponsavelMesa é obrigatório para criar a Mesa (C-01).');
    }

    const chavePix = params.chavePix?.trim() ?? '';
    if (!chavePix) {
      throw new Error('A ChavePix do ResponsavelMesa é obrigatória na criação da Mesa (D-003, C-01).');
    }

    const taxa = params.taxaServicoPercentual ?? 10;
    if (typeof taxa !== 'number' || !Number.isFinite(taxa) || taxa < 0) {
      throw new Error('A TaxaServico percentual deve ser um número finito maior ou igual a zero (D-023).');
    }

    const mesaId = params.mesaId?.trim() || randomUUID();
    const responsavelId = params.responsavelId?.trim() || randomUUID();

    const mesa = new Mesa(mesaId, responsavelId, chavePix, taxa);
    mesa.entidades.adicionarParticipante({
      id: responsavelId,
      mesa_id: mesaId,
      nome: nomeResponsavel,
    });

    return mesa;
  }

  /**
   * Incluir um novo Participante com nome único em uma Mesa aberta.
   *
   * @intent Mesa.incluirParticipante
   * @mutates nenhum
   * @readonly fechada_em
   */
  public incluirParticipante(
    nome: string,
    atorId: string = this.responsavel_id,
    participanteId?: string,
  ): Participante {
    if (this.fechada_em !== null) {
      throw new Error('A Mesa está fechada e não aceita inclusão de novos Participantes (C-01, D-031).');
    }
    if (atorId !== this.responsavel_id) {
      throw new Error('Somente o ResponsavelMesa pode incluir Participantes na Mesa (D-030).');
    }

    const nomeLimpo = nome?.trim() ?? '';
    if (!nomeLimpo) {
      throw new Error('O nome do Participante é obrigatório.');
    }

    const chaveNome = normalizarNomeParticipante(nomeLimpo);
    if (this.entidades.existeParticipanteComNomeNormalizado(chaveNome, normalizarNomeParticipante)) {
      throw new Error(`Já existe um Participante com o nome '${nomeLimpo}' nesta Mesa (C-02, D-026).`);
    }

    const id = participanteId?.trim() || randomUUID();
    if (this.entidades.buscarParticipantePorId(id)) {
      throw new Error(`Já existe um Participante com o identificador '${id}' nesta Mesa.`);
    }

    const novoParticipante: Participante = {
      id,
      mesa_id: this.id,
      nome: nomeLimpo,
    };
    this.entidades.adicionarParticipante(novoParticipante);
    return { ...novoParticipante };
  }

  /**
   * Registrar um ItemConsumido na próxima ordem da Mesa aberta e associar os Participantes que o consumiram.
   *
   * @intent Mesa.registrarItemConsumido
   * @mutates nenhum
   * @readonly fechada_em
   * @invariant INV-003 [integridade] Todo ItemConsumido deve ter no mínimo um Participante entre os consumidores.
   * @invariant INV-004 [integridade] Todo Participante associado a um ItemConsumido deve pertencer à mesma Mesa do ItemConsumido.
   */
  public registrarItemConsumido(params: RegistrarItemConsumidoParams): RegistroItemConsumidoResultado {
    if (this.fechada_em !== null) {
      throw new Error('A Mesa está fechada e não aceita novos itens ou alterações de consumo (C-01, D-031).');
    }

    const atorId = params.atorId ?? this.responsavel_id;
    if (atorId !== this.responsavel_id) {
      throw new Error('Somente o ResponsavelMesa pode registrar ItemConsumido na Mesa (D-030).');
    }

    const descricaoLimpa = params.descricao?.trim() ?? '';
    if (!descricaoLimpa) {
      throw new Error('A descrição do ItemConsumido é obrigatória.');
    }

    if (!Number.isInteger(params.precoCentavos) || params.precoCentavos < 0) {
      throw new Error('O preço do ItemConsumido deve ser um número inteiro de centavos >= 0 (C-02).');
    }

    if (!Array.isArray(params.consumidoresIds) || params.consumidoresIds.length === 0) {
      throw new Error('INV-003 violada: todo ItemConsumido deve ter no mínimo um Participante entre os consumidores.');
    }

    const consumidoresUnicos: string[] = [];
    const vistos = new Set<string>();
    for (const consumidorId of params.consumidoresIds) {
      if (!consumidorId || !this.entidades.buscarParticipantePorId(consumidorId)) {
        throw new Error(`INV-004 violada: o Participante '${consumidorId}' não pertence à Mesa '${this.id}'.`);
      }
      if (!vistos.has(consumidorId)) {
        vistos.add(consumidorId);
        consumidoresUnicos.push(consumidorId);
      }
    }

    const itemId = params.itemId?.trim() || randomUUID();
    if (this.entidades.existeItemComId(itemId)) {
      throw new Error(`Já existe um ItemConsumido com o identificador '${itemId}' nesta Mesa.`);
    }

    const ordem = this.entidades.quantidadeItens() + 1;
    const item: ItemConsumido = {
      id: itemId,
      mesa_id: this.id,
      ordem,
      descricao: descricaoLimpa,
      preco_centavos: params.precoCentavos,
    };
    this.entidades.adicionarItem(item);

    const consumosCriados: Consumo[] = [];
    for (const participanteId of consumidoresUnicos) {
      const consumo: Consumo = {
        item_id: item.id,
        participante_id: participanteId,
      };
      this.entidades.adicionarConsumo(consumo);
      consumosCriados.push(consumo);
    }

    return {
      item: { ...item },
      consumos: consumosCriados.map(c => ({ ...c })),
    };
  }

  /**
   * Calcular a Cota em centavos inteiros de cada Participante da Mesa com rateio proporcional da TaxaServico e rodízio alfabético contínuo dos centavos indivisíveis.
   *
   * @intent Mesa.calcularCotas
   * @mutates nenhum
   * @readonly taxa_servico_percentual
   * @invariant INV-001 [cálculo] A soma das cotas de todos os participantes de uma Mesa deve ser exatamente igual à soma dos preços dos ItemConsumido mais a TaxaServico, com diferença de zero centavos.
   * @invariant INV-002 [integridade] A Cota de um Participante nunca inclui valor de um ItemConsumido que esse Participante não consumiu.
   * @invariant INV-005 [cálculo] Toda Cota deve ser um número inteiro de centavos, com valor ≥ 0.
   */
  public calcularCotas(): ReadonlyArray<Cota> {
    const itensOrdenados = [...this.entidades.listarItens()].sort((a, b) => a.ordem - b.ordem);
    if (itensOrdenados.length === 0) {
      throw new Error('A Mesa deve possuir ao menos um ItemConsumido para calcular as cotas (C-01).');
    }

    const participantesOrdenados = [...this.entidades.listarParticipantes()].sort((a, b) =>
      compararNomesAlfabeticamente(a.nome, b.nome),
    );
    const totalParticipantes = participantesOrdenados.length;

    const consumoPorParticipante = new Map<string, number>();
    const taxaPorParticipante = new Map<string, number>();
    for (const p of participantesOrdenados) {
      consumoPorParticipante.set(p.id, 0);
      taxaPorParticipante.set(p.id, 0);
    }

    // Cursor contínuo de rodízio sobre os participantes em ordem alfabética (D-002, D-022).
    let cursorRodizio = 0;

    for (const item of itensOrdenados) {
      const consumidoresDoItem = new Set(
        this.entidades.listarConsumosPorItem(item.id).map(c => c.participante_id),
      );
      const qtdConsumidores = consumidoresDoItem.size;
      if (qtdConsumidores === 0) {
        throw new Error(`INV-003 violada: ItemConsumido '${item.id}' não possui consumidores associados.`);
      }

      const base = Math.floor(item.preco_centavos / qtdConsumidores);
      let resto = item.preco_centavos % qtdConsumidores;

      for (const participanteId of consumidoresDoItem) {
        consumoPorParticipante.set(
          participanteId,
          (consumoPorParticipante.get(participanteId) ?? 0) + base,
        );
      }

      if (resto > 0) {
        let ultimoContemplado = cursorRodizio;
        for (let passo = 0; passo < totalParticipantes && resto > 0; passo++) {
          const idx = (cursorRodizio + passo) % totalParticipantes;
          const candidato = participantesOrdenados[idx];
          if (consumidoresDoItem.has(candidato.id)) {
            consumoPorParticipante.set(
              candidato.id,
              (consumoPorParticipante.get(candidato.id) ?? 0) + 1,
            );
            resto -= 1;
            ultimoContemplado = idx;
          }
        }
        cursorRodizio = (ultimoContemplado + 1) % totalParticipantes;
      }
    }

    // Total da taxa de serviço com arredondamento comercial exato (D-035).
    const subtotalCentavos = itensOrdenados.reduce((acc, item) => acc + item.preco_centavos, 0);
    const taxaTotalCentavos = calcularTaxaComercialCentavos(
      subtotalCentavos,
      this.taxa_servico_percentual,
    );

    // Rateio proporcional da taxa com continuidade exata do cursorRodizio dos itens (D-013, D-032, D-036).
    if (subtotalCentavos > 0 && taxaTotalCentavos > 0) {
      const subtotalBig = BigInt(subtotalCentavos);
      const taxaTotalBig = BigInt(taxaTotalCentavos);
      let somaTaxaBase = 0;

      for (const p of participantesOrdenados) {
        const consumoP = consumoPorParticipante.get(p.id) ?? 0;
        if (consumoP === 0) {
          taxaPorParticipante.set(p.id, 0);
          continue;
        }
        const taxaBase = Number((BigInt(consumoP) * taxaTotalBig) / subtotalBig);
        taxaPorParticipante.set(p.id, taxaBase);
        somaTaxaBase += taxaBase;
      }

      let restoTaxa = taxaTotalCentavos - somaTaxaBase;
      if (restoTaxa > 0) {
        let ultimoContemplado = cursorRodizio;
        for (let passo = 0; passo < totalParticipantes && restoTaxa > 0; passo++) {
          const idx = (cursorRodizio + passo) % totalParticipantes;
          const candidato = participantesOrdenados[idx];
          if ((consumoPorParticipante.get(candidato.id) ?? 0) > 0) {
            taxaPorParticipante.set(
              candidato.id,
              (taxaPorParticipante.get(candidato.id) ?? 0) + 1,
            );
            restoTaxa -= 1;
            ultimoContemplado = idx;
          }
        }
        cursorRodizio = (ultimoContemplado + 1) % totalParticipantes;
      }
    }

    const cotas: Cota[] = participantesOrdenados.map(p => {
      const consumoCentavos = consumoPorParticipante.get(p.id) ?? 0;
      const taxaCentavos = taxaPorParticipante.get(p.id) ?? 0;
      const valorCentavos = consumoCentavos + taxaCentavos;
      if (!Number.isInteger(valorCentavos) || valorCentavos < 0) {
        throw new Error(`INV-005 violada: cota inválida (${valorCentavos}) para Participante '${p.id}'.`);
      }
      return {
        participante_id: p.id,
        nome: p.nome,
        consumo_centavos: consumoCentavos,
        taxa_centavos: taxaCentavos,
        valor_centavos: valorCentavos,
      };
    });

    const totalEsperado = subtotalCentavos + taxaTotalCentavos;
    const somaCalculada = cotas.reduce((acc, c) => acc + c.valor_centavos, 0);
    if (somaCalculada !== totalEsperado) {
      throw new Error(
        `INVARIANTE DA SOMA ZERO VIOLADA: Total esperado ${totalEsperado} != Soma calculada ${somaCalculada}`,
      );
    }

    return cotas;
  }

  /**
   * Encerrar definitivamente os lançamentos da Mesa, registrando a data de fechamento e habilitando o pagamento das Cotas.
   *
   * @intent Mesa.fechar
   * @mutates fechada_em
   */
  public fechar(
    atorId: string = this.responsavel_id,
    agora: string = new Date().toISOString(),
  ): void {
    if (this.fechada_em !== null) {
      throw new Error('A Mesa já está fechada; o fechamento é definitivo (C-01, D-037).');
    }
    if (atorId !== this.responsavel_id) {
      throw new Error('Somente o ResponsavelMesa pode fechar a Mesa (D-031).');
    }
    const timestamp = agora?.trim() ?? '';
    if (!timestamp) {
      throw new Error('A data/hora de fechamento é obrigatória.');
    }

    this.fechada_em = timestamp;
  }

  /**
   * Gerar o código Pix Copia e Cola e o QR Code da Cota de um Participante para a ChavePix da Mesa fechada.
   *
   * @intent Mesa.gerarCobrancaPix
   * @mutates nenhum
   * @readonly fechada_em, chave_pix
   * @invariant INV-005 [cálculo] Toda Cota deve ser um número inteiro de centavos, com valor ≥ 0.
   */
  public gerarCobrancaPix(participanteId: string): CobrancaPix {
    if (this.fechada_em === null) {
      throw new Error('A cobrança Pix só pode ser gerada após o fechamento da Mesa (C-01, D-031).');
    }

    const participante = this.entidades.buscarParticipantePorId(participanteId);
    if (!participante) {
      throw new Error(`Participante '${participanteId}' não pertence à Mesa '${this.id}'.`);
    }

    if (participanteId === this.responsavel_id) {
      throw new Error('O ResponsavelMesa não gera cobrança Pix para a própria cota (C-02).');
    }

    const valorCentavos = this.obterCotaParticipante(participanteId);
    if (!Number.isInteger(valorCentavos) || valorCentavos < 0) {
      throw new Error(`INV-005 violada: cota inválida (${valorCentavos}) para Participante '${participanteId}'.`);
    }
    if (valorCentavos === 0) {
      throw new Error('Participante com cota igual a zero está dispensado de cobrança Pix (C-03, D-041).');
    }

    const responsavel = this.entidades.buscarParticipantePorId(this.responsavel_id);
    const brCode = montarBrCodePix({
      chavePix: this.chave_pix,
      valorCentavos,
      nomeRecebedor: responsavel?.nome ?? 'RESPONSAVEL MESA',
      txid: `M${this.id.slice(0, 12)}P${participanteId.slice(0, 10)}`,
    });

    return {
      participante_id: participanteId,
      valor_centavos: valorCentavos,
      chave_pix: this.chave_pix,
      pix_copia_e_cola: brCode,
      qr_code: brCode,
    };
  }

  /** Soma bruta dos preços dos itens registrados em centavos inteiros. */
  public subtotalItensCentavos(): number {
    return this.entidades.listarItens().reduce((acc, item) => acc + item.preco_centavos, 0);
  }

  /** Valor total da taxa de serviço em centavos inteiros com arredondamento comercial (D-035). */
  public taxaServicoCentavos(): number {
    return calcularTaxaComercialCentavos(this.subtotalItensCentavos(), this.taxa_servico_percentual);
  }

  /** Total de referência da mesa: soma dos itens mais a taxa de serviço (D-001). */
  public totalComTaxaCentavos(): number {
    return this.subtotalItensCentavos() + this.taxaServicoCentavos();
  }

  /**
   * Obtém a cota inteira em centavos de um Participante da Mesa.
   * Retorna 0 quando a mesa não possui itens (D-040, D-041).
   */
  public obterCotaParticipante(participanteId: string): number {
    if (!this.entidades.buscarParticipantePorId(participanteId)) {
      throw new Error(`Participante '${participanteId}' não pertence à Mesa '${this.id}'.`);
    }
    if (this.entidades.quantidadeItens() === 0) {
      return 0;
    }
    const cota = this.calcularCotas().find(c => c.participante_id === participanteId);
    return cota ? cota.valor_centavos : 0;
  }

  /** Validação em tempo de execução da Invariante da Soma Zero (INV-001). */
  public validarInvarianteSomaZero(
    cotas?: ReadonlyArray<Cota>,
    totalInformadoCentavos?: number,
  ): boolean {
    const cotasAvaliadas = cotas ?? (this.entidades.quantidadeItens() === 0 ? [] : this.calcularCotas());
    const totalEsperado = totalInformadoCentavos ?? this.totalComTaxaCentavos();
    const somaCalculada = cotasAvaliadas.reduce((acc, c) => acc + c.valor_centavos, 0);

    if (somaCalculada !== totalEsperado) {
      throw new Error(
        `INVARIANTE DA SOMA ZERO VIOLADA: Total esperado ${totalEsperado} != Soma calculada ${somaCalculada}`,
      );
    }
    return true;
  }

  /**
   * Derivação de quitação total da mesa a partir dos pagamentos confirmados (D-044).
   * Participantes com cota zero e o próprio responsável são dispensados de pagamento (D-041).
   */
  public estaTotalmenteQuitada(
    pagamentos: ReadonlyArray<{ readonly participante_id: string; readonly confirmado_em: string | null }>,
  ): boolean {
    if (this.fechada_em === null) return false;
    if (this.entidades.quantidadeItens() === 0) return true;

    const confirmados = new Set(
      pagamentos.filter(p => p.confirmado_em !== null).map(p => p.participante_id),
    );
    const cotas = this.calcularCotas();
    for (const cota of cotas) {
      if (cota.participante_id === this.responsavel_id) continue;
      if (cota.valor_centavos === 0) continue;
      if (!confirmados.has(cota.participante_id)) return false;
    }
    return true;
  }
}
