import { PeriodPreset, WorkPeriod } from '../../core/models/work-context.model';
import { monthLabel, shiftMonth, toMonth } from '../../features/assessment/assessment-format';
import { isValidIsoDate, PeriodKey, periodRange, toIsoDate } from './period-filter';

/**
 * Regras de exibição do contexto de trabalho (CTX-RN-04, 14, 16): converte o período entre telas de intervalo
 * (chips) e telas mensais. Funções puras; `today` entra por parâmetro para o teste.
 */

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
const PRESETS: readonly string[] = ['current-month', 'last-month', 'last-90', 'all'];

/** Período do contexto que a tela de intervalo aplica. `from`/`to` vazios = sem limite (todo o período). */
export interface IntervalPeriod {
  key: PeriodKey;
  from: string;
  to: string;
}

export interface IntervalOptions {
  /** A tela tem "Todo o período"? Sem ele, `all` vira o padrão (este mês), sem aviso. */
  allowAll: boolean;
  /** Limite de dias do intervalo (CT-e: 366); acima, vira o padrão com aviso. */
  maxDays?: number;
}

export interface IntervalResolution {
  period: IntervalPeriod;
  notice: string | null;
}

export interface MonthResolution {
  month: string;
  notice: string | null;
}

export function isWorkMonth(value: string | null | undefined): value is string {
  return !!value && MONTH_PATTERN.test(value);
}

/** Valida o que veio do storage ou da URL; devolve null se não for um período possível. */
export function parseWorkPeriod(value: unknown): WorkPeriod | null {
  if (!value || typeof value !== 'object') {
    return null;
  }
  const raw = value as Record<string, unknown>;
  if (raw['kind'] === 'preset' && typeof raw['preset'] === 'string' && PRESETS.includes(raw['preset'])) {
    return { kind: 'preset', preset: raw['preset'] as PeriodPreset };
  }
  if (raw['kind'] === 'month' && typeof raw['month'] === 'string' && isWorkMonth(raw['month'])) {
    return { kind: 'month', month: raw['month'] };
  }
  if (
    raw['kind'] === 'range' &&
    typeof raw['from'] === 'string' &&
    typeof raw['to'] === 'string' &&
    isValidIsoDate(raw['from']) &&
    isValidIsoDate(raw['to']) &&
    raw['from'] <= raw['to']
  ) {
    return { kind: 'range', from: raw['from'], to: raw['to'] };
  }
  return null;
}

function dayNumber(value: string): number {
  const [year, month, day] = value.split('-').map(Number);
  return Math.round(Date.UTC(year, month - 1, day) / 86_400_000);
}

function formatBr(iso: string): string {
  const [year, month, day] = iso.split('-');
  return `${day}/${month}/${year}`;
}

function sentenceCase(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Dia 1 e último dia do mês "AAAA-MM" (ano bissexto incluído). */
export function monthBounds(month: string): { from: string; to: string } {
  const [year, value] = month.split('-').map(Number);
  return { from: toIsoDate(new Date(year, value - 1, 1)), to: toIsoDate(new Date(year, value, 0)) };
}

/** O mês de uma tela mensal; null quando o período cruza meses (sem conversão, CTX-RN-14). */
export function monthOf(period: WorkPeriod, today: Date = new Date()): string | null {
  switch (period.kind) {
    case 'month':
      return period.month;
    case 'preset':
      if (period.preset === 'current-month') {
        return toMonth(today);
      }
      return period.preset === 'last-month' ? shiftMonth(toMonth(today), -1) : null;
    case 'range':
      return period.from.slice(0, 7) === period.to.slice(0, 7) ? period.from.slice(0, 7) : null;
  }
}

/** Texto do período para o indicador do cabeçalho e para os avisos. */
export function periodLabel(period: WorkPeriod): string {
  switch (period.kind) {
    case 'month':
      return sentenceCase(monthLabel(period.month));
    case 'range':
      return `${formatBr(period.from)} a ${formatBr(period.to)}`;
    case 'preset':
      switch (period.preset) {
        case 'current-month':
          return 'Este mês';
        case 'last-month':
          return 'Mês anterior';
        case 'last-90':
          return 'Últimos 90 dias';
        default:
          return 'Todo o período';
      }
  }
}

/** Aviso de não conversão (CTX-RN-15) para a tela mensal que ficou no próprio padrão. */
export function monthNotice(period: WorkPeriod, shownMonth: string): string {
  const shown = monthLabel(shownMonth);
  if (period.kind === 'preset' && period.preset === 'all') {
    return `Todo o período não se aplica aqui. Mostrando ${shown}.`;
  }
  return `O período escolhido (${periodLabel(period)}) tem mais de um mês. Mostrando ${shown}.`;
}

/**
 * O que a tela mensal mostra: o mês do contexto ou, se não converte, o padrão dela (com o aviso).
 * Sem período no contexto, o padrão, sem aviso.
 */
export function resolveMonth(period: WorkPeriod | null, defaultMonth: string, today: Date = new Date()): MonthResolution {
  if (!period) {
    return { month: defaultMonth, notice: null };
  }
  const month = monthOf(period, today);
  return month ? { month, notice: null } : { month: defaultMonth, notice: monthNotice(period, defaultMonth) };
}

function presetInterval(preset: PeriodPreset, today: Date): IntervalPeriod {
  const range = periodRange(preset, today)!;
  return { key: preset, from: range.inicio, to: range.fim };
}

/**
 * O que a tela de intervalo aplica (CTX-RN-16): o mês vira "Este mês", "Mês anterior" ou o mês inteiro em
 * "Personalizado"; presets e intervalos valem como estão. Sem período, `null` (a tela usa o padrão).
 */
export function resolveInterval(
  period: WorkPeriod | null,
  options: IntervalOptions,
  today: Date = new Date(),
): IntervalResolution | null {
  if (!period) {
    return null;
  }
  switch (period.kind) {
    case 'month': {
      const current = toMonth(today);
      if (period.month === current) {
        return { period: presetInterval('current-month', today), notice: null };
      }
      if (period.month === shiftMonth(current, -1)) {
        return { period: presetInterval('last-month', today), notice: null };
      }
      const { from, to } = monthBounds(period.month);
      return { period: { key: 'custom', from, to }, notice: null };
    }
    case 'preset':
      if (period.preset === 'all' && !options.allowAll) {
        return { period: presetInterval('current-month', today), notice: null };
      }
      return { period: presetInterval(period.preset, today), notice: null };
    case 'range': {
      const days = dayNumber(period.to) - dayNumber(period.from) + 1;
      if (options.maxDays && days > options.maxDays) {
        return {
          period: presetInterval('current-month', today),
          notice: `O período escolhido passa de ${options.maxDays} dias. Mostrando este mês.`,
        };
      }
      return { period: { key: 'custom', from: period.from, to: period.to }, notice: null };
    }
  }
}

/** O que a tela de intervalo escolheu, como período do contexto; null = personalizado incompleto (não escreve). */
export function periodFromInterval(key: PeriodKey, from: string, to: string): WorkPeriod | null {
  if (key !== 'custom') {
    return { kind: 'preset', preset: key };
  }
  return from && to && isValidIsoDate(from) && isValidIsoDate(to) && from <= to ? { kind: 'range', from, to } : null;
}

/**
 * O período que a URL pede (CTX-RN-10): `mes=AAAA-MM` ou `periodo=<preset>` (com `de`/`ate` no personalizado).
 * Parâmetro ausente ou inválido = null (vale o contexto); o `mes` vence o `periodo`.
 */
export function periodFromParams(get: (name: string) => string | null): WorkPeriod | null {
  const month = get('mes');
  if (isWorkMonth(month)) {
    return { kind: 'month', month };
  }
  const key = get('periodo');
  if (key && PRESETS.includes(key)) {
    return { kind: 'preset', preset: key as PeriodPreset };
  }
  return key === 'custom' ? parseWorkPeriod({ kind: 'range', from: get('de'), to: get('ate') }) : null;
}

/** Mesmo período na prática? O mês de hoje e "Este mês" são o mesmo; `null` só combina com `null` (CTX-RN-12). */
export function samePeriod(a: WorkPeriod | null, b: WorkPeriod | null, today: Date = new Date()): boolean {
  if (!a || !b) {
    return a === b;
  }
  const left = resolveInterval(a, { allowAll: true }, today)!.period;
  const right = resolveInterval(b, { allowAll: true }, today)!.period;
  // Presets pela chave; o personalizado pelas datas (um mês inteiro escolhido à mão vale o mesmo mês do contexto).
  if (left.key === right.key && left.key !== 'custom') {
    return true;
  }
  return left.from === right.from && left.to === right.to;
}
