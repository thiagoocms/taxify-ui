import {
  AJUSTE_ERRORS,
  AJUSTE_ERROR_FALLBACKS,
  AJUSTE_MOTIVO_MAX,
  AJUSTE_MOTIVO_MIN,
  AJUSTE_VALOR_MAX,
  FronteiraAjuste,
  FronteiraAjusteAcao,
  FronteiraAjusteEvento,
  FronteiraAjusteModo,
  FronteiraAjusteTotais,
  FronteiraItemCalcDTO,
  FronteiraNoteCalcDTO,
} from '../../core/models/fronteira.model';
import { apiErrorBody, apiErrorCode, apiErrorMessage } from '../../core/models/api-error.model';
import { formatCurrency } from '../../shared/utils/format';

/** Só exibição: o texto digitado ("1.234,56", "1234,5", "0") vira número; mais de 2 casas ou negativo é recusado. */
export function parseAjusteValor(text: string | null | undefined): number | null {
  const raw = (text ?? '').replace(/R\$|\s/g, '');
  if (!raw || raw.startsWith('-')) {
    return null;
  }
  let normalized: string;
  if (raw.includes(',')) {
    // pt-BR: ponto separa milhar, vírgula separa os centavos.
    if (!/^\d{1,3}(\.\d{3})*,\d{1,2}$|^\d+,\d{1,2}$/.test(raw)) {
      return null;
    }
    normalized = raw.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(raw)) {
    normalized = raw.replace(/\./g, '');
  } else if (/^\d+(\.\d{1,2})?$/.test(raw)) {
    normalized = raw;
  } else {
    return null;
  }
  const value = Number(normalized);
  return Number.isFinite(value) && value <= AJUSTE_VALOR_MAX ? value : null;
}

/** O motivo como o backend conta: sem espaços nas pontas. */
export function motivoLength(motivo: string | null | undefined): number {
  return (motivo ?? '').trim().length;
}

export interface AjusteFormErrors {
  valor?: string;
  motivo?: string;
}

/** Validação do formulário antes de enviar (o backend valida de novo). */
export function validateAjuste(modo: FronteiraAjusteModo, valorText: string, motivo: string): AjusteFormErrors {
  const errors: AjusteFormErrors = {};
  if (modo === 'VALOR' && parseAjusteValor(valorText) == null) {
    errors.valor = AJUSTE_ERROR_FALLBACKS[AJUSTE_ERRORS.valueInvalid];
  }
  const length = motivoLength(motivo);
  if (length < AJUSTE_MOTIVO_MIN || length > AJUSTE_MOTIVO_MAX) {
    errors.motivo = AJUSTE_ERROR_FALLBACKS[AJUSTE_ERRORS.reasonRequired];
  }
  return errors;
}

const MOTIVO_NOT_ALLOWED: Record<string, string> = {
  NOTA_CANCELADA: 'Esta nota não pode ser ajustada: está cancelada.',
  SEM_CALCULO: 'Esta nota não pode ser ajustada: ainda sem cálculo (falta o XML completo).',
  SEM_REGRA: 'Esta nota não pode ser ajustada: tem item sem regra. Cadastre a regra primeiro.',
};

/** O texto do erro do ajuste: nunca a message genérica de not.allowed e level.conflict (o front escolhe pelos campos). */
export function ajusteErrorText(error: unknown): string {
  const code = apiErrorCode(error);
  const body = apiErrorBody(error);
  if (code === AJUSTE_ERRORS.notAllowed) {
    return MOTIVO_NOT_ALLOWED[String(body?.['motivo'])] ?? 'Esta nota não pode ser ajustada.';
  }
  if (code === AJUSTE_ERRORS.levelConflict) {
    return body?.['nivelExistente'] === 'ITEM'
      ? 'Esta nota já tem ajuste em itens. Desfaça-o antes de ajustar a nota.'
      : 'Esta nota já tem ajuste na nota. Desfaça-o antes de ajustar os itens.';
  }
  if (code === AJUSTE_ERRORS.versionConflict) {
    return 'Outro usuário alterou este ajuste agora há pouco. Recarregue a nota e confira.';
  }
  return apiErrorMessage(error) ?? (code ? AJUSTE_ERROR_FALLBACKS[code] : undefined) ?? 'Não foi possível salvar o ajuste. Tente de novo.';
}

/** `versaoAtual` do 409 de concorrência: número, null (o ajuste foi desfeito) ou undefined (o corpo não trouxe). */
export function versaoAtualOf(error: unknown): number | null | undefined {
  const value = apiErrorBody(error)?.['versaoAtual'];
  return typeof value === 'number' ? value : value === null ? null : undefined;
}

/** "Zerado manualmente" / "Ajustado manualmente" (o backend manda o `selo`; este é o texto de reserva). */
export function ajusteSelo(ajuste: Pick<FronteiraAjuste, 'valorAjustado' | 'selo'>): string {
  return ajuste.selo || (ajuste.valorAjustado === 0 ? 'Zerado manualmente' : 'Ajustado manualmente');
}

/** Selo da linha da nota: o do ajuste da nota ou "Ajustado manualmente · n item(ns)". Null sem ajuste. */
export function noteSelo(calc?: FronteiraNoteCalcDTO | null): string | null {
  if (!calc?.ajustado && !calc?.ajuste) {
    return null;
  }
  if (calc.selo) {
    return calc.selo;
  }
  if (calc.ajuste) {
    return ajusteSelo(calc.ajuste);
  }
  const n = calc.itensAjustados ?? 0;
  return `Ajustado manualmente${n ? ` · ${n} ${n === 1 ? 'item' : 'itens'}` : ''}`;
}

/** "Cálculo do Taxify R$ 550,00 → ajustado R$ 0,00. Motivo: ..." */
export function ajusteTooltip(ajuste: FronteiraAjuste, calculado?: number | null): string {
  const original = calculado ?? ajuste.valorCalculadoNoAjuste;
  return `Cálculo do Taxify ${formatCurrency(original)} → ajustado ${formatCurrency(ajuste.valorAjustado)}. Motivo: ${ajuste.motivo}`;
}

/** Tooltip do selo da linha: o do ajuste da nota ou a lista dos itens ajustados. */
export function noteSeloTitle(calc?: FronteiraNoteCalcDTO | null): string {
  if (!calc) {
    return '';
  }
  if (calc.ajuste) {
    return ajusteTooltip(calc.ajuste, calc.valorCalculado);
  }
  return (calc.itens ?? []).filter((item) => item.ajuste).map((item) => `Item ${item.numeroItem}: ${ajusteTooltip(item.ajuste!, item.valorCalculado)}`).join('\n');
}

/** "O cálculo mudou desde o ajuste: era R$ 550,00, agora R$ 560,00." */
export function calculoMudouText(ajuste?: FronteiraAjuste | null): string | null {
  if (!ajuste?.calculoMudou) {
    return null;
  }
  const now = ajuste.valorCalculadoAtual == null ? 'agora sem regra' : `agora ${formatCurrency(ajuste.valorCalculadoAtual)}`;
  return `O cálculo mudou desde o ajuste: era ${formatCurrency(ajuste.valorCalculadoNoAjuste)}, ${now}.`;
}

/** O card "Ajustes manuais": "2 nota(s) · cálculo R$ 850,00 → ajustado R$ 240,00 (−R$ 610,00)". */
export function ajustesResumoText(totais: FronteiraAjusteTotais): string {
  const sign = totais.diferenca < 0 ? '−' : totais.diferenca > 0 ? '+' : '';
  const itens = totais.itens ? ` · ${totais.itens} ${totais.itens === 1 ? 'item' : 'itens'}` : '';
  return `${totais.notas} nota(s)${itens} · cálculo ${formatCurrency(totais.icmsCalculadoOriginal)} → ajustado ${formatCurrency(totais.icmsAjustado)} (${sign}${formatCurrency(Math.abs(totais.diferenca))})`;
}

/** Soma os dois blocos do relatório; null quando não há ajuste no mês. */
export function ajustesTotais(
  ajustes?: { linhas: FronteiraAjusteTotais; semCobranca: FronteiraAjusteTotais } | null,
): FronteiraAjusteTotais | null {
  if (!ajustes) {
    return null;
  }
  const a = ajustes.linhas;
  const b = ajustes.semCobranca;
  const total: FronteiraAjusteTotais = {
    notas: a.notas + b.notas,
    itens: a.itens + b.itens,
    icmsCalculadoOriginal: round2(a.icmsCalculadoOriginal + b.icmsCalculadoOriginal),
    icmsAjustado: round2(a.icmsAjustado + b.icmsAjustado),
    diferenca: round2(a.diferenca + b.diferenca),
    calculoMudou: a.calculoMudou + b.calculoMudou,
  };
  return total.notas > 0 || total.itens > 0 ? total : null;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Pode ajustar: tem cálculo, não está cancelada e não está sem regra (P-01). */
export function canAdjustNote(calc?: FronteiraNoteCalcDTO | null, cancelada = false): boolean {
  // Sem regra só edita ajuste que já existe; criar novo continua bloqueado.
  return !!calc && !cancelada && (!calc.semRegra || !!calc.ajuste) && calc.itens.length > 0;
}

export function canAdjustItem(item: FronteiraItemCalcDTO, cancelada = false): boolean {
  return !cancelada && (item.tratamento !== 'SEM_REGRA' || !!item.ajuste);
}

/** O cálculo do Taxify sem ajuste: o campo novo ou, sem ajuste, o próprio valor. */
export function noteCalculado(calc: FronteiraNoteCalcDTO): number | null {
  if (calc.valorCalculado !== undefined) {
    return calc.valorCalculado;
  }
  return calc.semRegra ? null : calc.valor;
}

export function itemCalculado(item: FronteiraItemCalcDTO): number | null {
  if (item.valorCalculado !== undefined) {
    return item.valorCalculado;
  }
  return item.tratamento === 'SEM_REGRA' ? null : item.valor;
}

const ACAO_LABELS: Record<FronteiraAjusteAcao, string> = { CRIADO: 'Criado', ALTERADO: 'Alterado', DESFEITO: 'Desfeito' };

export function acaoLabel(acao: FronteiraAjusteAcao): string {
  return ACAO_LABELS[acao] ?? acao;
}

/** Uma linha do histórico: "R$ 550,00 → R$ 0,00" (alterado), "R$ 0,00 removido" (desfeito; valorAjustado vem null). */
export function eventoValorText(evento: FronteiraAjusteEvento): string {
  if (evento.acao === 'DESFEITO') {
    return `${formatCurrency(evento.valorAjustadoAnterior)} removido · volta ao cálculo ${formatCurrency(evento.valorCalculado)}`;
  }
  if (evento.acao === 'ALTERADO') {
    return `${formatCurrency(evento.valorAjustadoAnterior)} → ${formatCurrency(evento.valorAjustado)}`;
  }
  return `cálculo ${formatCurrency(evento.valorCalculado)} → ${formatCurrency(evento.valorAjustado)}`;
}

export function eventoAlvo(evento: Pick<FronteiraAjusteEvento, 'nivel' | 'numeroItem'>): string {
  return evento.nivel === 'ITEM' ? `Item ${evento.numeroItem}` : 'Nota';
}
