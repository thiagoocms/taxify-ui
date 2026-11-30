import {
  CAPTURE_COMPLETENESS_HINTS,
  CAPTURE_COMPLETENESS_ICONS,
  CAPTURE_COMPLETENESS_LABELS,
  CAPTURE_COMPLETENESS_TONES,
  CaptureCompleteness,
  CaptureCompletenessDTO,
  CaptureSideDTO,
  COMPLETENESS_ORIGIN_LABELS,
  COMPLETENESS_TYPE_LABELS,
  CompletenessRowDTO,
  CompletenessSignalDTO,
} from '../../core/models/capture-panel.model';
import { shortDateTime, shortMonth } from './capture-format';

/**
 * Completude da empresa ("tudo o que preciso está aqui?", spec CMP). Só exibição: o estado, o texto e as contas vêm do
 * backend; aqui entram rótulos, ordem e textos de reserva. Com a chave desligada os campos vêm nulos e nada aparece.
 */

export interface CompletenessBadgeView {
  status: CaptureCompleteness;
  label: string;
  tone: string;
  icon: string;
  /** Frase para tooltip/cabeçalho: a do backend; sem ela, a explicação do estado. */
  text: string;
  /** "Contado às 08:12" / "Contado em 29/11 às 08:12"; nulo quando a API manda nulo (contado agora). */
  counted: string | null;
}

/** Hora da recontagem: só a hora se for de hoje, senão dia e hora. Sem hora (nulo), nada a mostrar. */
export function countedText(countedAt: string | null | undefined, now: Date = new Date()): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(countedAt ?? '');
  if (!match) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const time = `${match[4]}:${match[5]}`;
  return `${match[1]}-${match[2]}-${match[3]}` === today ? `Contado às ${time}` : `Contado em ${match[3]}/${match[2]} às ${time}`;
}

export function completenessBadge(
  completeness: CaptureCompletenessDTO | null | undefined,
  now: Date = new Date(),
): CompletenessBadgeView | null {
  if (!completeness?.status || !(completeness.status in CAPTURE_COMPLETENESS_LABELS)) {
    return null;
  }
  const status = completeness.status;
  return {
    status,
    label: CAPTURE_COMPLETENESS_LABELS[status],
    tone: CAPTURE_COMPLETENESS_TONES[status],
    icon: CAPTURE_COMPLETENESS_ICONS[status],
    text: completeness.text?.trim() || CAPTURE_COMPLETENESS_HINTS[status],
    counted: countedText(completeness.countedAt, now),
  };
}

/** Coluna "NF-e (no Taxify / total SIEG)": o presente de qualquer origem; sem ele (chave desligada), as vindas do SIEG. */
export function nfeCountOf(side: CaptureSideDTO | null | undefined): number | null {
  if (!side) return null;
  return side.present ?? side.imported ?? null;
}

/** Algum lado traz o presente: o título da coluna e a legenda passam a falar "no Taxify". */
export function usesPresent(sides: (CaptureSideDTO | null | undefined)[]): boolean {
  return sides.some((side) => side?.present != null);
}

export interface CompletenessMonthGroup {
  month: string;
  label: string;
  rows: CompletenessRowDTO[];
}

/** Agrupa a matriz por mês, mantendo a ordem da API (mês corrente primeiro). */
export function groupByMonth(rows: CompletenessRowDTO[] | null | undefined): CompletenessMonthGroup[] {
  const groups: CompletenessMonthGroup[] = [];
  for (const row of rows ?? []) {
    let group = groups.find((item) => item.month === row.month);
    if (!group) {
      group = { month: row.month, label: shortMonth(row.month), rows: [] };
      groups.push(group);
    }
    group.rows.push(row);
  }
  return groups;
}

/** "NF-e recebidas", "CT-e (emitidos + recebidos)", "Outras participações…". */
export function rowTitle(row: CompletenessRowDTO): string {
  const type = COMPLETENESS_TYPE_LABELS[row.type] ?? row.type;
  switch (row.side) {
    case 'RECEIVED':
      return `${type} recebidas`;
    case 'ISSUED':
      return `${type} emitidas`;
    case 'OTHER_ROLES':
      return 'Outras participações (transportador, autorizado no XML…)';
    default:
      return `${type} (emitidas + recebidas)`;
  }
}

export interface CompletenessRowView {
  title: string;
  /** Linha só informativa (outros papéis): sem referência, sem falta, sem selo. */
  info: boolean;
  present: string;
  reference: string;
  /** "Faltam 2" / "Nada falta" / "—". */
  gap: string;
  badge: CompletenessBadgeView | null;
  origins: string;
  notice: string | null;
  stale: boolean;
  memory: string | null;
}

export function originsText(row: CompletenessRowDTO): string {
  const list = (row.bySource ?? []).filter((item) => item.count > 0);
  if (!list.length) return '—';
  return list.map((item) => `${COMPLETENESS_ORIGIN_LABELS[item.source] ?? item.source} ${item.count}`).join(' · ');
}

export function rowView(row: CompletenessRowDTO): CompletenessRowView {
  const info = row.side === 'OTHER_ROLES' || row.status == null;
  const badge = info ? null : completenessBadge({ status: row.status!, text: null, missingTotal: null, signals: null, rows: null });
  let reference: string;
  let gap: string;
  if (info) {
    reference = 'Não se compara com o SIEG';
    gap = '—';
  } else if (row.reference) {
    reference = row.reference.countedAt ? `${row.reference.total} (${shortDateTime(row.reference.countedAt)})` : String(row.reference.total);
    gap = (row.missing ?? 0) > 0 ? `Faltam ${row.missing}` : 'Nada falta';
  } else {
    reference = row.reason?.trim() || 'Sem total de referência';
    gap = '—';
  }
  return {
    title: rowTitle(row),
    info,
    present: row.present == null ? '—' : String(row.present),
    reference,
    gap,
    badge,
    origins: originsText(row),
    notice: row.notice?.trim() || null,
    stale: row.referenceStale === true,
    memory: row.memory?.trim() || null,
  };
}

const SIGNAL_CHANNEL_LABELS: Record<string, string> = {
  SIEG_NSU: 'NSU do SIEG',
  SEFAZ: 'SEFAZ NF-e',
  SEFAZ_CTE: 'SEFAZ CT-e',
};

const SIGNAL_FALLBACKS: Record<string, string> = {
  GAP: 'Lacuna de NSU sem recuperação: pode faltar nota desta empresa.',
  READ_FAILURES: 'Há documentos do NSU que não puderam ser lidos.',
  UP_TO_DATE: 'Fila em dia.',
  BEHIND: 'Fila da SEFAZ com NSU a buscar.',
  UNKNOWN: 'Não dá para saber se a fila está em dia.',
};

export interface CompletenessSignalView {
  channel: string;
  text: string;
  tone: string;
  icon: string;
}

/** Sinal por canal em texto: o do backend; sem ele, uma frase pelo tipo. A cor nunca vai sozinha. */
export function signalView(signal: CompletenessSignalDTO): CompletenessSignalView {
  const channel = SIGNAL_CHANNEL_LABELS[signal.channel] ?? signal.channel;
  const text = signal.text?.trim() || SIGNAL_FALLBACKS[signal.signal] || signal.signal;
  switch (signal.signal) {
    case 'GAP':
    case 'READ_FAILURES':
      return { channel, text, tone: 'warn', icon: 'triangle-exclamation' };
    case 'BEHIND':
      return { channel, text, tone: 'info', icon: 'clock' };
    case 'UP_TO_DATE':
      return { channel, text, tone: 'ok', icon: 'circle-check' };
    default:
      return { channel, text, tone: '', icon: 'circle-minus' };
  }
}

export const COUNT_NOTE =
  'A lista é recontada a cada poucos minutos; o detalhe conta na hora. Por isso os números podem diferir um pouco entre os dois.';

export const ORIGIN_NOTE = 'Uma nota pode ter vindo de mais de uma origem; o total "No Taxify" é sem repetição.';
