import { Params } from '@angular/router';
import { apiErrorBody, apiErrorMessage, httpStatusOf } from '../../../core/models/api-error.model';
import { CAPTURE_ERRORS, CaptureEffectiveMode } from '../../../core/models/capture-provider.model';
import {
  NSU_CONSOLE_FIELD_LABELS,
  NSU_HEALTH_ORDER,
  NsuFirmHealthDTO,
  NsuFirmsFilter,
  NsuFirmsSort,
  NsuFirstLoadDTO,
  NsuHealth,
  NsuParallelSummaryDTO,
  NsuTodayDTO,
  READ_FAILURE_REASON_LABELS,
  READ_FAILURE_STATUS_LABELS,
  ReadFailureReason,
  ReadFailureStatus,
  ReadFailuresFilter,
} from '../../../core/models/nsu-health.model';
import { formatInstant } from '../../../shared/utils/format';

/**
 * Console "Captura NSU" (saúde por escritório e erros de leitura): filtros na URL e regras de exibição, todas funções
 * puras. A API é a fonte da verdade; a tela só escolhe o texto. A página da URL começa em 0, como na API.
 */

const nf = new Intl.NumberFormat('pt-BR');
const count = (value: number): string => nf.format(value);

export const MAX_PAGE = 100000;

export type NsuTab = 'saude' | 'leitura';

export function tabFromParam(value: string | null | undefined): NsuTab {
  return value === 'leitura' ? 'leitura' : 'saude';
}

// ------------------------------------------------------------------ Saúde por escritório

/** Valor da URL (`?ordem=`) → ordem da API. O padrão (pior primeiro) sai da URL. */
export const SORT_PARAMS: Record<string, NsuFirmsSort> = {
  saude: 'health,desc',
  atraso: 'lagNsu,desc',
  'atraso-asc': 'lagNsu,asc',
  nome: 'firmName,asc',
  'nome-desc': 'firmName,desc',
};

export const SORT_LABELS: Record<NsuFirmsSort, string> = {
  'health,desc': 'Pior saúde primeiro',
  'lagNsu,desc': 'Maior atraso primeiro',
  'lagNsu,asc': 'Menor atraso primeiro',
  'firmName,asc': 'Escritório (A a Z)',
  'firmName,desc': 'Escritório (Z a A)',
};

export const DEFAULT_SORT: NsuFirmsSort = 'health,desc';

const MODES: CaptureEffectiveMode[] = ['PERIOD', 'PARALLEL', 'NSU'];

function oneOf<T extends string>(value: string | null | undefined, allowed: readonly T[]): T | null {
  const normalized = value?.trim().toUpperCase() ?? '';
  return (allowed as readonly string[]).includes(normalized) ? (normalized as T) : null;
}

function pageOf(value: string | null | undefined): number {
  const page = Number(value);
  return Number.isInteger(page) && page > 0 && page <= MAX_PAGE ? page : 0;
}

export function firmsFilterFromParams(params: { get(name: string): string | null }): NsuFirmsFilter {
  const order = params.get('ordem')?.trim().toLowerCase() ?? '';
  return {
    health: oneOf(params.get('saude'), NSU_HEALTH_ORDER),
    mode: oneOf(params.get('modo'), MODES),
    sort: SORT_PARAMS[order] ?? DEFAULT_SORT,
    page: pageOf(params.get('page')),
  };
}

export function firmsParamsFromFilter(filter: NsuFirmsFilter): Params {
  const order = Object.entries(SORT_PARAMS).find(([, sort]) => sort === filter.sort)?.[0] ?? 'saude';
  return {
    saude: filter.health,
    modo: filter.mode,
    ordem: filter.sort === DEFAULT_SORT ? null : order,
    page: filter.page > 0 ? filter.page : null,
  };
}

export function hasFirmsRefinement(filter: NsuFirmsFilter): boolean {
  return !!(filter.health || filter.mode || filter.sort !== DEFAULT_SORT);
}

/** Mensagem verdadeira para a lista vazia: com filtro, ou nenhum escritório com NSU ainda. */
export function firmsEmptyText(filter: NsuFirmsFilter): string {
  return filter.health || filter.mode
    ? 'Nenhum escritório com estes filtros. Limpe os filtros para ver todos.'
    : 'Nenhum escritório com a captura por NSU ligada ainda. Ligue o NSU na ficha do escritório, em Plataforma > Escritórios.';
}

/** "Em dia", "1.250 NSU atrás" ou "Sem leitura ainda". */
export function lagLabel(lag: number | null | undefined): string {
  if (lag == null) return 'Sem leitura ainda';
  return lag <= 0 ? 'Em dia' : `${count(lag)} NSU atrás`;
}

/** "Faltam 12.500 NSU; fim previsto 30/11/2026 14:30" ou "Faltam 12.500 NSU; sem previsão ainda". */
export function firstLoadText(firstLoad: NsuFirstLoadDTO | null | undefined): string | null {
  if (!firstLoad) return null;
  const left = `Faltam ${count(firstLoad.remainingNsu)} NSU`;
  return firstLoad.estimatedEndAt ? `${left}; fim previsto ${formatInstant(firstLoad.estimatedEndAt)}` : `${left}; sem previsão ainda`;
}

export interface TodayView {
  /** Linha principal: "12 consultas · 600 documentos baixados · 580 novos". */
  main: string;
  /** Só o que aconteceu (zeros não aparecem): "20 sem empresa no Taxify · 2 erros de leitura". */
  extras: string[];
}

export function todayView(today: NsuTodayDTO | null | undefined): TodayView | null {
  if (!today) return null;
  const extras: string[] = [];
  if (today.unmatched > 0) extras.push(`${count(today.unmatched)} sem empresa no Taxify`);
  if (today.parseErrors > 0) extras.push(`${count(today.parseErrors)} ${today.parseErrors === 1 ? 'erro de leitura' : 'erros de leitura'}`);
  if (today.skippedNsu > 0) extras.push(`${count(today.skippedNsu)} NSU pulados`);
  if (today.discardedTooOld > 0) extras.push(`${count(today.discardedTooOld)} antigos demais, descartados`);
  return {
    main: `${count(today.requests)} ${today.requests === 1 ? 'consulta' : 'consultas'} · ${count(today.fetched)} baixados · ${count(today.storedNew)} novos`,
    extras,
  };
}

/** "12 de 30 dias" e o estado, sempre em texto. */
export function parallelLabel(parallel: NsuParallelSummaryDTO | null | undefined): { text: string; state: string | null } | null {
  if (!parallel) return null;
  const text = `${count(parallel.streakDays)} de ${count(parallel.requiredDays)} ${parallel.requiredDays === 1 ? 'dia' : 'dias'}`;
  if (parallel.overdue) return { text, state: 'Atrasado' };
  return { text, state: parallel.ready ? 'Pronto para encerrar' : null };
}

/** "NSU 1.250", "lote 1.200 a 1.250" ou os dois; o NSU só vem quando se sabe qual foi. */
export function failurePosition(row: { nsu: number | null; lotFrom: number; lotTo: number }): string {
  const lot = row.lotFrom === row.lotTo ? `lote ${count(row.lotFrom)}` : `lote ${count(row.lotFrom)} a ${count(row.lotTo)}`;
  return row.nsu != null ? `NSU ${count(row.nsu)} (${lot})` : lot;
}

export function healthRank(health: NsuHealth): number {
  return NSU_HEALTH_ORDER.indexOf(health);
}

/** Quantos escritórios há em cada saúde na página (para o resumo acima da lista). */
export function healthCounts(rows: Pick<NsuFirmHealthDTO, 'health'>[]): Partial<Record<NsuHealth, number>> {
  const counts: Partial<Record<NsuHealth, number>> = {};
  for (const row of rows) counts[row.health] = (counts[row.health] ?? 0) + 1;
  return counts;
}

// ------------------------------------------------------------------ Erros de leitura

const FAILURE_STATUSES = Object.keys(READ_FAILURE_STATUS_LABELS) as ReadFailureStatus[];
const FAILURE_REASONS = Object.keys(READ_FAILURE_REASON_LABELS) as ReadFailureReason[];

export function failuresFilterFromParams(params: { get(name: string): string | null }): ReadFailuresFilter {
  return {
    firmId: params.get('escritorio')?.trim() || null,
    status: oneOf(params.get('situacao'), FAILURE_STATUSES),
    reason: oneOf(params.get('motivo'), FAILURE_REASONS),
    page: pageOf(params.get('page')),
  };
}

export function failuresParamsFromFilter(filter: ReadFailuresFilter): Params {
  return { escritorio: filter.firmId, situacao: filter.status, motivo: filter.reason, page: filter.page > 0 ? filter.page : null };
}

export function hasFailuresRefinement(filter: ReadFailuresFilter): boolean {
  return !!(filter.firmId || filter.status || filter.reason);
}

export function failuresEmptyText(filter: ReadFailuresFilter): string {
  return hasFailuresRefinement(filter)
    ? 'Nenhum erro de leitura com estes filtros. Limpe os filtros para ver todos.'
    : 'Nenhum documento deixou de ser lido. Os erros de leitura aparecem aqui quando o leitor não entende um XML do NSU.';
}

/** Texto da confirmação do "Reprocessar": o que é pedido, sem prometer o resultado (o ciclo do NSU é quem reprocessa). */
export function reprocessConfirmationText(firmName: string, single: boolean): string {
  const what = single ? 'deste erro de leitura' : 'de todos os erros de leitura pendentes e que continuam falhando';
  return (
    `Pedir o reprocessamento ${what} de ${firmName}?\n\n` +
    'O pedido só marca os documentos: o ciclo do NSU do escritório baixa e lê de novo no próximo ciclo. ' +
    'O resultado aparece nesta lista depois, e um documento pode continuar falhando.'
  );
}

export function reprocessResultText(queued: number | null | undefined): string {
  if (queued == null) return 'Reprocessamento pedido.';
  if (queued === 0) return 'Nada para reprocessar: nenhum erro aberto.';
  return `${count(queued)} ${queued === 1 ? 'erro marcado' : 'erros marcados'} para o próximo ciclo do NSU.`;
}

// ------------------------------------------------------------------ Erros de carga

/** Texto do erro de uma carga: a `message` da API vence; o 400 aponta o campo; sem rede e 404 têm texto próprio. */
export function consoleLoadErrorText(error: unknown, what: string): string {
  const status = httpStatusOf(error);
  if (status === 0) return 'Não foi possível conectar ao servidor. Verifique sua conexão e tente de novo.';
  if (status === 404) return 'Escritório não encontrado. Atualize a lista.';
  const message = apiErrorMessage(error);
  const field = apiErrorBody(error)?.['invalidField'];
  if (apiErrorBody(error)?.['code'] === CAPTURE_ERRORS.filterInvalid && typeof field === 'string') {
    const label = NSU_CONSOLE_FIELD_LABELS[field];
    return `${message ?? 'Filtro inválido.'}${label ? ` Confira ${label}.` : ''}`;
  }
  return message ?? `Não foi possível carregar ${what}. Tente de novo.`;
}
