import { onlyDigits } from './document-mask';

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** R$ 1.234,56 — "—" quando não há valor. Formatador único de moeda do app. */
export function formatCurrency(value?: number | null): string {
  return value == null ? '—' : currency.format(value);
}

const currency4 = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 4, maximumFractionDigits: 4 });

/** R$ 14,7000 — valor exato com 4 casas (tooltip do preço unitário); nulo vira "—". */
export function formatCurrencyExact(value?: number | null): string {
  return value == null ? '—' : currency4.format(value);
}

const quantity = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 4 });

/** Quantidade com até 4 casas e sem zeros à direita: 100 → "100", 1.5 → "1,5"; nulo vira "—". */
export function formatQuantity(value?: number | null): string {
  return value == null ? '—' : quantity.format(value);
}

const RECIFE_TIME_ZONE = 'America/Recife';
const HAS_OFFSET = /(Z|[+-]\d{2}:?\d{2})$/;
const LOCAL_DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/;

const recifeDateTime = new Intl.DateTimeFormat('pt-BR', {
  timeZone: RECIFE_TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

interface DisplayParts {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
}

/**
 * Formatador central de data/hora (horário de exibição: America/Recife, UTC-3).
 * - com offset ou `Z` (instante, como a API manda os campos gravados): converte para Recife;
 * - sem offset (data-hora da própria nota/provedor, ou LocalDate): já é hora local, exibe como está, sem `Date`.
 * Retorna nulo quando a string não é data.
 */
export function displayParts(value?: string | null): DisplayParts | null {
  if (!value) return null;
  if (HAS_OFFSET.test(value) && value.includes('T')) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    const p = Object.fromEntries(recifeDateTime.formatToParts(date).map((part) => [part.type, part.value]));
    return { year: p['year'], month: p['month'], day: p['day'], hour: p['hour'], minute: p['minute'] };
  }
  const match = LOCAL_DATE_TIME.exec(value) ?? /^(\d{4})-(\d{2})-(\d{2})()()/.exec(value);
  return match ? { year: match[1], month: match[2], day: match[3], hour: match[4], minute: match[5] } : null;
}

/** "dd/mm/aaaa" (LocalDate ou data-hora; instante com offset vai para o dia de Recife); inválido volta como veio, vazio vira "—". */
export function formatLocalDate(value?: string | null): string {
  const p = displayParts(value);
  return p ? `${p.day}/${p.month}/${p.year}` : value || '—';
}

/** "dd/mm/aaaa HH:mm"; sem hora na string cai no `formatLocalDate`. Instante com offset é convertido para Recife. */
export function formatLocalDateTime(value?: string | null): string {
  const p = displayParts(value);
  return p?.hour ? `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}` : formatLocalDate(value);
}

/** "HH:mm" no horário de Recife; vazio ou sem hora vira "". */
export function formatLocalTime(value?: string | null): string {
  const p = displayParts(value);
  return p?.hour ? `${p.hour}:${p.minute}` : '';
}

/** "mm/aaaa" (competência). */
export function formatLocalMonthYear(value?: string | null): string {
  const p = displayParts(value);
  return p ? `${p.month}/${p.year}` : value || '—';
}

/** "dd/mm HH:mm" (sem ano, para resumos). */
export function formatLocalDayMonthTime(value?: string | null): string {
  const p = displayParts(value);
  return p?.hour ? `${p.day}/${p.month} ${p.hour}:${p.minute}` : p ? `${p.day}/${p.month}` : value || '—';
}

/** Máscara progressiva de telefone: (81) 9999-0000 ou (81) 99999-0000. */
export function maskPhone(value?: string | null): string {
  const digits = onlyDigits(value).slice(0, 11);
  if (digits.length <= 2) {
    return digits.length ? `(${digits}` : '';
  }
  const ddd = digits.slice(0, 2);
  const rest = digits.slice(2);
  if (rest.length <= 4) {
    return `(${ddd}) ${rest}`;
  }
  const split = digits.length === 11 ? 5 : 4;
  return `(${ddd}) ${rest.slice(0, split)}-${rest.slice(split)}`;
}

/** Telefone guardado só com dígitos → (81) 99999-0000; vazio vira "—". */
export function formatPhone(value?: string | null): string {
  const digits = onlyDigits(value);
  return digits.length === 10 || digits.length === 11 ? maskPhone(digits) : value || '—';
}

const percent = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 4 });

/** Percentual com vírgula, até 4 casas e sem zeros à direita: 0.9 → "0,9%", 11.3468 → "11,3468%"; nulo vira "—". */
export function formatPercent(value?: number | null): string {
  return value == null ? '—' : `${percent.format(value)}%`;
}

/** Alias de `formatLocalDateTime` (nome usado onde o campo é um instante da API). */
export function formatInstant(value?: string | null): string {
  return formatLocalDateTime(value);
}
