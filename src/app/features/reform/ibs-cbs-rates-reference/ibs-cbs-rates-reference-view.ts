/**
 * Regras de exibição da consulta de alíquotas IBS/CBS (spec do menu, MENU-RN-10). O front só exibe o que o backend
 * mandou: nada aqui calcula alíquota nem decide se o ano gera achado.
 */

export const RATES_LOAD_ERROR = 'Não foi possível carregar as alíquotas. Tente de novo.';

const rateFormat = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 4, maximumFractionDigits: 4 });

/** Alíquota em % com 4 casas e vírgula, como veio (0.9 vira "0,9000"); nula vira "—". Sem o símbolo: a coluna diz "(%)". */
export function formatRateValue(value: number | null | undefined): string {
  return value == null ? '—' : rateFormat.format(value);
}

/** "Sim" / "Não", do `generatesFindings` que o backend calculou. */
export function generatesFindingsLabel(value: boolean): string {
  return value ? 'Sim' : 'Não';
}

/** Link do ato oficial só se for https (o backend também exige); qualquer outra coisa não vira link. */
export function officialActUrl(url: string | null | undefined): string | null {
  const value = url?.trim();
  return value && value.startsWith('https://') ? value : null;
}
