// fase0/racha-conta/src/index.ts
// Re-exportações canônicas do domínio Racha de Conta Pix (Fase 0 -> Código verificado).
export {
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
  type EstadoPagamento,
} from './types.ts';

export {
  Mesa,
  calcularCrc16CcittFalse,
  calcularTaxaComercialCentavos,
  compararNomesAlfabeticamente,
  montarBrCodePix,
  normalizarNomeParticipante,
} from './Mesa.ts';

export {
  Pagamento,
  type EnviarComprovanteParams,
} from './Pagamento.ts';
