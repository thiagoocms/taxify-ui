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

/**
 * "aaaa-mm-dd" (LocalDate) → "dd/mm/aaaa", sem passar por Date: `new Date('2026-12-09')` é meia-noite UTC e no
 * fuso de Recife viraria 08/12.
 */
export function formatLocalDate(value?: string | null): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '');
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value || '—';
}

/** "aaaa-mm-ddTHH:mm[:ss]" (LocalDateTime, horário de Recife) → "dd/mm/aaaa HH:mm", sem conversão de fuso. */
export function formatLocalDateTime(value?: string | null): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(value ?? '');
  return match ? `${match[3]}/${match[2]}/${match[1]} ${match[4]}:${match[5]}` : formatLocalDate(value);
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

const recifeDateTime = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Recife',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/**
 * Instante com fuso (ISO com `Z` ou offset, como o `OffsetDateTime` da API) → "dd/mm/aaaa HH:mm" no horário de Recife.
 * Sem fuso na string, cai no `formatLocalDateTime` (já é horário de Recife).
 */
export function formatInstant(value?: string | null): string {
  if (!value) return '—';
  if (!/(Z|[+-]\d{2}:?\d{2})$/.test(value)) return formatLocalDateTime(value);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const parts = Object.fromEntries(recifeDateTime.formatToParts(date).map((part) => [part.type, part.value]));
  return `${parts['day']}/${parts['month']}/${parts['year']} ${parts['hour']}:${parts['minute']}`;
}
