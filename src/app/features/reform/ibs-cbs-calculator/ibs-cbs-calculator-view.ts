import { ApiErrorBody, apiErrorBody, apiErrorCode, apiErrorMessage, httpStatusOf } from '../../../core/models/api-error.model';
import { IbsCbsRateDTO, IBS_CBS_RATE_STATUS_LABELS } from '../../../core/models/ibs-cbs-rate.model';
import {
  IBS_CBS_REASON_FALLBACK,
  IBS_CBS_RESULT_TYPE_HINTS,
  IBS_CBS_RESULT_TYPE_LABELS,
  IBS_CBS_SIMULATION_ERROR_MESSAGES,
  IBS_CBS_SIMULATION_ERRORS,
  IBS_CBS_SIMULATION_LIMITS,
  IbsCbsSimulationDTO,
  IbsCbsSimulationField,
  IbsCbsSimulationPeriodDTO,
  IbsCbsSimulationRequestDTO,
} from '../../../core/models/ibs-cbs-simulation.model';
import { formatCurrency, formatLocalDate, formatLocalDateTime } from '../../../shared/utils/format';
import { SelectOption } from '../../../shared/components/input/input';

/**
 * Regras de exibição da Calculadora de IBS/CBS (spec 2026-11-28, F-CA-01). Funções puras: entrada do formulário
 * (máscara e leitura do valor digitado), erro da API em visão da tela, texto da memória para copiar e formatação.
 * Nenhuma conta fiscal: o que chega do backend só é formatado.
 */

// ------------------------------------------------------------ Entrada --

/** Só dígitos, no máximo `max` (cClassTrib e NCM; "1006.30.21" vira "10063021"). */
export function digitsOnly(text: string | null | undefined, max: number): string {
  return (text ?? '').replace(/\D/g, '').slice(0, max);
}

/** Máscara de moeda enquanto digita: os dígitos entram pela direita (1234 → "12,34"; 123456 → "1.234,56"). */
export function maskAmountInput(text: string | null | undefined): string {
  const digits = digitsOnly(text, IBS_CBS_SIMULATION_LIMITS.amountMaxDigits).replace(/^0+(?=\d)/, '');
  if (!digits) return '';
  const padded = digits.padStart(3, '0');
  const cents = padded.slice(-2);
  const integer = padded.slice(0, -2).replace(/^0+(?=\d)/, '');
  return `${integer.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${cents}`;
}

/** Texto pt-BR do campo ("1.234,56" ou "1234,5") → número; só leitura do que foi digitado. Inválido vira nulo. */
export function parseAmount(text: string | null | undefined): number | null {
  const value = (text ?? '').trim();
  if (!/^(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/.test(value)) return null;
  const parsed = Number(value.replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : null;
}

const amountDisplay = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Texto colado no campo valor: lido com `parseAmount` (estrito) e mostrado como "1.000,50". Se não for um valor
 * válido (mais de 2 casas, letras), devolve o texto limpo para o campo marcar o erro; nunca vira centavos.
 */
export function pasteAmountText(text: string | null | undefined): string {
  const cleaned = (text ?? '').replace(/R\$|\s/g, '');
  const parsed = parseAmount(cleaned);
  return parsed !== null && parsed > 0 ? amountDisplay.format(parsed) : cleaned.slice(0, 20);
}

/** Mensagem do campo valor antes de enviar; nulo = ok. O backend confere de novo (CA-RN-02). */
export function amountError(text: string | null | undefined): string | null {
  const parsed = parseAmount(text);
  if (parsed === null || parsed <= 0) return IBS_CBS_SIMULATION_ERROR_MESSAGES[IBS_CBS_SIMULATION_ERRORS.amountInvalid];
  return null;
}

export function classCodeError(text: string | null | undefined): string | null {
  const value = text ?? '';
  if (!value) return null;
  return value.length === IBS_CBS_SIMULATION_LIMITS.classCodeLength
    ? null
    : IBS_CBS_SIMULATION_ERROR_MESSAGES[IBS_CBS_SIMULATION_ERRORS.classCodeInvalid];
}

export function ncmError(text: string | null | undefined): string | null {
  const value = text ?? '';
  if (!value) return null;
  return value.length === IBS_CBS_SIMULATION_LIMITS.ncmLength
    ? null
    : IBS_CBS_SIMULATION_ERROR_MESSAGES[IBS_CBS_SIMULATION_ERRORS.ncmInvalid];
}

export interface CalculatorFormValue {
  year: number | string | null;
  amount: string;
  classCode: string;
  ncm: string;
  operationDate: string;
}

/** Corpo do POST a partir do formulário; vazio vira nulo. Nulo = formulário incompleto (a tela marca os campos). */
export function buildRequest(value: CalculatorFormValue): IbsCbsSimulationRequestDTO | null {
  const year = Number(value.year);
  const amount = parseAmount(value.amount);
  if (!Number.isInteger(year) || amount === null) return null;
  return {
    year,
    amount,
    classCode: value.classCode.trim() || null,
    ncm: value.ncm.trim() || null,
    operationDate: value.operationDate.trim() || null,
  };
}

/** Anos do seletor: os cadastrados (`GET /reform/ibs-cbs-rates`) com o status; sem resposta, a faixa aceita pelo backend. */
export function yearOptions(rates: IbsCbsRateDTO[] | null | undefined): SelectOption[] {
  if (rates?.length) {
    return rates.map((rate) => ({ value: String(rate.year), label: `${rate.year} (${IBS_CBS_RATE_STATUS_LABELS[rate.status]})` }));
  }
  const { minYear, maxYear } = IBS_CBS_SIMULATION_LIMITS;
  return Array.from({ length: maxYear - minYear + 1 }, (_, index) => ({ value: String(minYear + index), label: String(minYear + index) }));
}

/** Ano inicial: o corrente se estiver na lista; senão o primeiro posterior; senão o último. */
export function defaultYear(options: SelectOption[], currentYear: number): string {
  const years = options.map((option) => Number(option.value));
  const pick = years.includes(currentYear) ? currentYear : (years.find((year) => year > currentYear) ?? years[years.length - 1]);
  return String(pick ?? currentYear);
}

/** A data da operação só vale dentro do ano escolhido (CA-RN-02): fora dele, o campo esvazia. */
export function dateWithinYear(date: string | null | undefined, year: number | string | null): string {
  return date && year != null && date.startsWith(`${year}-`) ? date : '';
}

export function yearBounds(year: number | string | null): { min: string | null; max: string | null } {
  const value = Number(year);
  return Number.isInteger(value) ? { min: `${value}-01-01`, max: `${value}-12-31` } : { min: null, max: null };
}

// ----------------------------------------------------------- Formatação --

const rate4 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 4, maximumFractionDigits: 4 });

/** Alíquota ou redução com 4 casas e vírgula, como veio: 0.9 → "0,9000%"; nulo → "—". */
export function formatRate4(value: number | null | undefined): string {
  return value == null ? '—' : `${rate4.format(value)}%`;
}

export function formatMoney(value: number | null | undefined): string {
  return formatCurrency(value);
}

export function formatDay(value: string | null | undefined): string {
  return value ? formatLocalDate(value) : '—';
}

export function formatCalculatedAt(value: string | null | undefined): string {
  return value ? formatLocalDateTime(value) : '—';
}

/** Link só se for https (a tabela e o ato vêm do cadastro do admin da plataforma). */
export function httpsLink(url: string | null | undefined): string | null {
  const value = url?.trim();
  return value && value.startsWith('https://') ? value : null;
}

// -------------------------------------------------------------- Resultado --

export type BadgeTone = 'ok' | 'warn' | 'info';

export interface ResultBadge {
  label: string;
  tone: BadgeTone;
  hint: string;
}

/** Selo do resultado: Oficial (status Lei) ou Referência; sem selo quando não calculou. */
export function resultBadge(simulation: IbsCbsSimulationDTO): ResultBadge | null {
  if (simulation.outcome !== 'CALCULATED' || !simulation.resultType) return null;
  return {
    label: IBS_CBS_RESULT_TYPE_LABELS[simulation.resultType],
    tone: simulation.resultType === 'OFFICIAL' ? 'ok' : 'warn',
    hint: IBS_CBS_RESULT_TYPE_HINTS[simulation.resultType],
  };
}

/** Motivos de não cálculo em texto (o backend manda `text`; sem ele, o texto de reserva). */
export function reasonTexts(simulation: IbsCbsSimulationDTO): string[] {
  const reasons = simulation.reasons ?? [];
  return reasons.length ? reasons.map((reason) => reason.text || IBS_CBS_REASON_FALLBACK) : [IBS_CBS_REASON_FALLBACK];
}

/** O aviso fixo `SIMULATION_ONLY` fica por último e menos destacado; os demais mantêm a ordem do backend. */
export function splitWarnings(simulation: IbsCbsSimulationDTO): { main: string[]; footnote: string | null } {
  const warnings = simulation.warnings ?? [];
  const note = warnings.find((warning) => warning.code === 'SIMULATION_ONLY');
  return {
    main: warnings.filter((warning) => warning.code !== 'SIMULATION_ONLY').map((warning) => warning.text),
    footnote: note?.text ?? null,
  };
}

/**
 * Texto puro para colar em e-mail ou planilha: o selo (para a referência não virar valor oficial), os passos da
 * memória em ordem e os avisos. Os textos dos passos são os do backend, sem reescrita.
 */
export function memoryText(simulation: IbsCbsSimulationDTO): string {
  const badge = resultBadge(simulation);
  const header = `Simulação IBS/CBS ${simulation.year} - ${badge ? `resultado ${badge.label.toLowerCase()}` : 'não calculada'}`;
  const steps = [...(simulation.calculationSteps ?? [])].sort((a, b) => a.order - b.order);
  // Passo com conta: "label: formula → value"; passo sem conta: "label: formula · value" (nada que pareça equação).
  const stepLines = steps.map((step) => {
    const separator = /[×=]/.test(step.formula) ? '→' : '·';
    return `${step.order}. ${step.label}: ${step.formula} ${separator} ${step.value}`;
  });
  const lines = [header, ...stepLines];
  if (simulation.outcome === 'NOT_CALCULATED') {
    // O motivo só entra se a memória ainda não o disser (o backend pode mandá-lo como passo).
    const said = (text: string) => steps.some((step) => [step.label, step.formula, step.value].some((part) => part.includes(text)));
    lines.push(...reasonTexts(simulation).filter((text) => !said(text)).map((text) => `Motivo: ${text}`));
  }
  lines.push(...(simulation.warnings ?? []).map((warning) => `Aviso: ${warning.text}`));
  return lines.join('\n');
}

// ----------------------------------------------------------------- Data --

/** Texto de uma linha do ano (400 `date.required`): vigência, CST e reduções, como vieram. */
export function periodLabel(period: IbsCbsSimulationPeriodDTO): string {
  const range = `${formatDay(period.validFrom)} a ${period.validTo ? formatDay(period.validTo) : 'sem data final'}`;
  return `${range} · CST ${period.cst ?? '—'} · redução IBS ${formatRate4(period.ibsReduction)} · redução CBS ${formatRate4(period.cbsReduction)}`;
}

/** Data sugerida para a linha: o início da vigência, ou 01/01 do ano se ela começou antes dele. */
export function periodStartInYear(period: IbsCbsSimulationPeriodDTO, year: number | string | null): string {
  const start = `${year}-01-01`;
  const from = period.validFrom ?? start;
  return from > start ? from : start;
}

// ---------------------------------------------------------------- Erros --

export type SimulationErrorKind = 'field' | 'dateRequired' | 'disabled' | 'generic';

export interface SimulationErrorView {
  kind: SimulationErrorKind;
  message: string;
  /** Campos a marcar (`invalidField`; `code.required` marca os dois códigos). */
  fields: IbsCbsSimulationField[];
  periods: IbsCbsSimulationPeriodDTO[];
}

const GENERIC_ERROR = 'Não foi possível calcular agora. Tente de novo.';

function isField(value: unknown): value is IbsCbsSimulationField {
  return value === 'year' || value === 'amount' || value === 'classCode' || value === 'ncm' || value === 'operationDate';
}

function periodsOf(body: ApiErrorBody | null): IbsCbsSimulationPeriodDTO[] {
  const periods = body?.['periods'];
  return Array.isArray(periods) ? (periods as IbsCbsSimulationPeriodDTO[]) : [];
}

/** O erro do POST em visão da tela: `message` da API quando vier, texto de reserva por `code`, campo pelo `invalidField`. */
export function simulationErrorView(error: unknown): SimulationErrorView {
  const status = httpStatusOf(error);
  const code = apiErrorCode(error);
  const body = apiErrorBody(error);
  const reserve = code ? IBS_CBS_SIMULATION_ERROR_MESSAGES[code] : undefined;
  const message = apiErrorMessage(error) ?? reserve ?? GENERIC_ERROR;

  if (status === 404 && code === IBS_CBS_SIMULATION_ERRORS.disabled) {
    return { kind: 'disabled', message, fields: [], periods: [] };
  }
  if (status === 400 && code === IBS_CBS_SIMULATION_ERRORS.dateRequired) {
    return { kind: 'dateRequired', message, fields: ['operationDate'], periods: periodsOf(body) };
  }
  if (status === 400 && code === IBS_CBS_SIMULATION_ERRORS.codeRequired) {
    return { kind: 'field', message, fields: ['classCode', 'ncm'], periods: [] };
  }
  if (status === 400 && code && reserve) {
    const field = body?.['invalidField'];
    return { kind: 'field', message, fields: isField(field) ? [field] : [], periods: [] };
  }
  return { kind: 'generic', message: apiErrorMessage(error) ?? GENERIC_ERROR, fields: [], periods: [] };
}
