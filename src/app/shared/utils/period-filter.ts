/**
 * Período de emissão das listas de notas (NF-e, NFS-e): os atalhos "Este mês", "Mês anterior", "Últimos 90 dias",
 * "Todo o período" e "Personalizado". Funções puras; `today` entra por parâmetro para o teste.
 */
export type PeriodKey = 'current-month' | 'last-month' | 'last-90' | 'all' | 'custom';

export interface PeriodOption {
  key: PeriodKey;
  label: string;
}

export const PERIOD_OPTIONS: readonly PeriodOption[] = [
  { key: 'current-month', label: 'Este mês' },
  { key: 'last-month', label: 'Mês anterior' },
  { key: 'last-90', label: 'Últimos 90 dias' },
  { key: 'all', label: 'Todo o período' },
  { key: 'custom', label: 'Personalizado' },
];

export const DEFAULT_PERIOD: PeriodKey = 'current-month';

/** Datas "aaaa-mm-dd" enviadas para a API; vazias = sem limite. */
export interface DateRange {
  inicio: string;
  fim: string;
}

/** yyyy-MM-dd no horário local, como os filtros LocalDate da API esperam. */
export function toIsoDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** As datas de cada atalho; `null` no personalizado (as datas vêm do usuário). */
export function periodRange(key: PeriodKey, today: Date = new Date()): DateRange | null {
  switch (key) {
    case 'current-month':
      return { inicio: toIsoDate(new Date(today.getFullYear(), today.getMonth(), 1)), fim: toIsoDate(today) };
    case 'last-month':
      return {
        inicio: toIsoDate(new Date(today.getFullYear(), today.getMonth() - 1, 1)),
        fim: toIsoDate(new Date(today.getFullYear(), today.getMonth(), 0)),
      };
    case 'last-90': {
      const start = new Date(today);
      start.setDate(start.getDate() - 89);
      return { inicio: toIsoDate(start), fim: toIsoDate(today) };
    }
    case 'all':
      return { inicio: '', fim: '' };
    default:
      return null;
  }
}

/** Valor desconhecido (URL editada à mão) usa o padrão. */
export function parsePeriodKey(value: string | null | undefined): PeriodKey {
  return PERIOD_OPTIONS.find((option) => option.key === value)?.key ?? DEFAULT_PERIOD;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** "aaaa-mm-dd" que existe no calendário. */
export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) {
    return false;
  }
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

/** Mensagem do intervalo personalizado inválido (null = vale). As duas pontas são opcionais, como na API. */
export function customRangeError(range: DateRange): string | null {
  if ((range.inicio && !isValidIsoDate(range.inicio)) || (range.fim && !isValidIsoDate(range.fim))) {
    return 'Informe datas de emissão válidas.';
  }
  if (range.inicio && range.fim && range.fim < range.inicio) {
    return 'A data final não pode ser anterior à inicial.';
  }
  return null;
}
