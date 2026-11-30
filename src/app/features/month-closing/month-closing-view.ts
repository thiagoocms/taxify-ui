import {
  BlockDTO,
  BoardRowDTO,
  BoardSummaryDTO,
  MarkRequestDTO,
  MarkStatus,
  MONTH_CLOSING_ERROR_FALLBACKS,
  NOTES_MAX,
  ObligationStatus,
  OBLIGATION_STATUS_ORDER,
  SheetBlocksDTO,
  SheetObligationDTO,
} from '../../core/models/month-closing.model';
import { apiErrorBody, apiErrorCode, apiErrorMessage } from '../../core/models/api-error.model';
import { formatCurrency, formatLocalDate, formatPercent } from '../../shared/utils/format';

/** Regras de exibição do fechamento do mês: funções puras (a tela só desenha). Nenhuma regra fiscal é calculada aqui. */

export type StatusTone = 'danger' | 'warning' | 'neutral' | 'success' | 'muted' | 'info';

export const STATUS_LABELS: Record<ObligationStatus, string> = {
  OVERDUE: 'Vencida',
  DUE_SOON: 'Vence em breve',
  PENDING: 'Pendente',
  DONE: 'Feita',
  NOT_APPLICABLE: 'Não se aplica',
  NO_DEADLINE: 'Sem prazo',
  PAID_AT_SOURCE: 'Paga no extrato',
};

export const STATUS_HINTS: Record<ObligationStatus, string> = {
  OVERDUE: 'O prazo passou e a obrigação não foi baixada.',
  DUE_SOON: 'O prazo está perto: poucos dias úteis.',
  PENDING: 'No prazo, ainda sem baixa.',
  DONE: 'Marcada como feita por alguém do escritório.',
  NOT_APPLICABLE: 'Marcada como não aplicável neste mês.',
  NO_DEADLINE: 'O prazo vem do extrato do e-Fisco e não há extrato do mês.',
  PAID_AT_SOURCE: 'Sugestão: o extrato do e-Fisco mostra o ICMS pago. Marque como feita para encerrar.',
};

const STATUS_TONES: Record<ObligationStatus, StatusTone> = {
  OVERDUE: 'danger',
  DUE_SOON: 'warning',
  PENDING: 'neutral',
  DONE: 'success',
  NOT_APPLICABLE: 'muted',
  NO_DEADLINE: 'muted',
  PAID_AT_SOURCE: 'info',
};

export function statusLabel(status: ObligationStatus | string): string {
  return STATUS_LABELS[status as ObligationStatus] ?? status;
}

export function statusTone(status: ObligationStatus | string): StatusTone {
  return STATUS_TONES[status as ObligationStatus] ?? 'neutral';
}

/** Cartões do resumo, na ordem canônica; o número é de obrigações (a soma não é o número de empresas). */
export interface SummaryCard {
  status: ObligationStatus;
  label: string;
  count: number;
}

export function summaryCards(summary: BoardSummaryDTO): SummaryCard[] {
  const counts: Record<ObligationStatus, number> = {
    OVERDUE: summary.overdue,
    DUE_SOON: summary.dueSoon,
    PENDING: summary.pending,
    NO_DEADLINE: summary.noDeadline,
    PAID_AT_SOURCE: summary.paidAtSource,
    DONE: summary.done,
    NOT_APPLICABLE: summary.notApplicable,
  };
  return OBLIGATION_STATUS_ORDER.map((status) => ({ status, label: STATUS_LABELS[status], count: counts[status] ?? 0 }));
}

/** Texto decimal da API ("1983.75") → número só para formatar; nulo ou inválido → null. */
export function decimalOf(text: string | null | undefined): number | null {
  if (text == null || text.trim() === '') return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

/** "R$ 1.983,75" ou "—". */
export function formatMoney(text: string | null | undefined): string {
  return formatCurrency(decimalOf(text));
}

/** "13,225%" (percentual da API em texto) ou "—". */
export function formatRateText(text: string | null | undefined): string {
  return formatPercent(decimalOf(text));
}

/** Prazo "21/12/2026" ou "Sem prazo". */
export function dueLabel(dueDate: string | null | undefined): string {
  return dueDate ? formatLocalDate(dueDate) : 'Sem prazo';
}

/** A situação mais urgente das obrigações da empresa (para o selo da linha). */
export function worstStatus(row: Pick<BoardRowDTO, 'obligations'>): ObligationStatus | null {
  for (const status of OBLIGATION_STATUS_ORDER) {
    if (row.obligations.some((obligation) => obligation.status === status)) return status;
  }
  return null;
}

export function obligationsSummaryText(row: Pick<BoardRowDTO, 'obligations'>): string {
  const total = row.obligations.length;
  if (!total) return 'Nenhuma obrigação aplicável neste mês';
  const open = row.obligations.filter((o) => o.status !== 'DONE' && o.status !== 'NOT_APPLICABLE').length;
  return open ? `${open} de ${total} em aberto` : `${total} ${total === 1 ? 'concluída' : 'concluídas'}`;
}

// ---------------------------------------------------------------- Ficha

export const ORIGIN_LABELS: Record<string, string> = {
  ASSESSMENT: 'Pelas notas (apuração do mês)',
  RETENTIONS: 'Retenções das notas do mês',
  EFISCO_EXTRACT: 'Extrato do e-Fisco',
};

export function originLabel(origin: string): string {
  return ORIGIN_LABELS[origin] ?? origin;
}

/** Bloco que ainda não é valor oficial: tudo que não vem do extrato, ou o extrato ausente (com aviso). */
export function isPreviewBlock(block: BlockDTO): boolean {
  return block.origin !== 'EFISCO_EXTRACT' || block.warnings.length > 0;
}

export interface SheetBlockView {
  key: keyof SheetBlocksDTO;
  title: string;
  block: BlockDTO;
}

const BLOCK_TITLES: [keyof SheetBlocksDTO, string][] = [
  ['simples', 'Simples Nacional (PGDAS-D/DAS)'],
  ['presumido', 'Lucro Presumido (PIS e COFINS)'],
  ['retentions', 'Retenções a recolher'],
  ['fronteira', 'Fronteira PE (DAE)'],
];

/** Só os blocos que se aplicam à empresa (nulo = não se aplica), na ordem da ficha. */
export function sheetBlocks(blocks: SheetBlocksDTO | null | undefined): SheetBlockView[] {
  if (!blocks) return [];
  return BLOCK_TITLES.flatMap(([key, title]) => (blocks[key] ? [{ key, title, block: blocks[key] as BlockDTO }] : []));
}

/** Aviso de feriados: o texto da API vence; sem ele, o texto fixo, só quando os feriados não estão cadastrados. */
export function holidaysNotice(loaded: boolean, apiText: string | null | undefined, fallback: string): string | null {
  if (loaded) return null;
  return apiText?.trim() ? apiText : fallback;
}

/** Link da fonte só com http(s). */
export function safeSourceUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- Marcação

export type AmountParse = { ok: true; value: string | null } | { ok: false };

/**
 * Valor digitado ("1.983,75", "1983,75", "1983.75") → texto decimal da API ("1983.75"). Vazio vale "sem valor".
 * Mais de 2 casas ou negativo é recusado (o backend também recusa e não arredonda).
 */
export function parseAmountInput(text: string | null | undefined): AmountParse {
  const raw = (text ?? '').trim().replace(/^R\$\s*/, '');
  if (!raw) return { ok: true, value: null };
  let normalized: string;
  if (raw.includes(',')) {
    normalized = raw.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(raw)) {
    normalized = raw.replace(/\./g, '');
  } else {
    normalized = raw;
  }
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return { ok: false };
  return { ok: true, value: normalized.replace(/^0+(?=\d)/, '') };
}

/** "1983.75" → "1983,75" para o campo. */
export function amountToInput(text: string | null | undefined): string {
  return text ? text.replace('.', ',') : '';
}

export interface MarkDraft {
  status: MarkStatus;
  amount: string;
  doneAt: string;
  notes: string;
}

export type MarkField = 'amount' | 'doneAt' | 'notes';

export type MarkBuild = { ok: true; body: MarkRequestDTO } | { ok: false; field: MarkField; message: string };

/** Monta o corpo do PUT; `today` ("aaaa-mm-dd", Recife) é o limite da data (não pode ser futura). */
export function buildMarkRequest(draft: MarkDraft, version: number | null, today: string): MarkBuild {
  if (draft.status === 'PENDING') {
    return { ok: true, body: { status: 'PENDING', amount: null, doneAt: null, notes: null, version } };
  }
  const amount = parseAmountInput(draft.amount);
  if (!amount.ok) {
    return { ok: false, field: 'amount', message: MONTH_CLOSING_ERROR_FALLBACKS['error.obligation.amount.invalid'] };
  }
  if (draft.doneAt && draft.doneAt > today) {
    return { ok: false, field: 'doneAt', message: MONTH_CLOSING_ERROR_FALLBACKS['error.obligation.done.date.invalid'] };
  }
  if (draft.notes.length > NOTES_MAX) {
    return { ok: false, field: 'notes', message: MONTH_CLOSING_ERROR_FALLBACKS['error.obligation.notes.invalid'] };
  }
  return {
    ok: true,
    body: {
      status: draft.status,
      amount: draft.status === 'DONE' ? amount.value : null,
      doneAt: draft.status === 'DONE' ? draft.doneAt || null : null,
      notes: draft.notes.trim() || null,
      version,
    },
  };
}

/** O rascunho que abre o modal: o que já está marcado, ou "feita" com a data de hoje. */
export function draftFor(obligation: SheetObligationDTO, today: string): MarkDraft {
  const marked = obligation.status === 'DONE' || obligation.status === 'NOT_APPLICABLE';
  return {
    status: marked ? (obligation.status as MarkStatus) : 'DONE',
    amount: amountToInput(obligation.amount),
    doneAt: obligation.doneAt ?? today,
    notes: obligation.notes ?? '',
  };
}

/** Há marcação gravada do usuário (e portanto algo a desfazer)? */
export function hasMark(obligation: Pick<SheetObligationDTO, 'status' | 'version'>): boolean {
  return obligation.version != null && (obligation.status === 'DONE' || obligation.status === 'NOT_APPLICABLE');
}

/** 409 `error.obligation.conflict`: a versão gravada (null = a marcação nasceu em paralelo); undefined = não é conflito. */
export function conflictVersion(error: unknown): number | null | undefined {
  if (apiErrorCode(error) !== 'error.obligation.conflict') return undefined;
  const value = apiErrorBody(error)?.['currentVersion'];
  return typeof value === 'number' ? value : null;
}

/** Texto do erro: a `message` da API vence; sem ela, o texto de reserva pelo `code`. */
export function errorText(error: unknown, fallbacks: Record<string, string>, generic: string): string {
  const code = apiErrorCode(error);
  return apiErrorMessage(error) ?? (code ? fallbacks[code] : undefined) ?? generic;
}

/** 404 de funcionalidade desligada. */
export function isFeatureOff(error: unknown): boolean {
  return apiErrorCode(error) === 'error.feature.not.available';
}

/** Classe do selo (`state-badge`) pelo tom: o texto da situação sempre acompanha, nunca só a cor. */
export function badgeClass(tone: StatusTone): string {
  switch (tone) {
    case 'danger':
      return 'danger';
    case 'warning':
      return 'warn';
    case 'success':
      return 'ok';
    case 'info':
      return 'info';
    default:
      return '';
  }
}

export function statusBadge(status: ObligationStatus | string): string {
  return badgeClass(statusTone(status));
}

/** "aaaa-mm-dd" de hoje no horário de Recife (o prazo e a data da baixa são de Recife). */
export function todayRecife(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Recife', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  return parts;
}

export function statusHint(status: ObligationStatus | string): string {
  return STATUS_HINTS[status as ObligationStatus] ?? '';
}
