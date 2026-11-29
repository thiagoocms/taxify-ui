import { ParamMap, Params } from '@angular/router';
import { ServiceInvoiceFilter } from '../../core/models/service-invoice.model';
import { formatLocalDate } from '../../shared/utils/format';
import {
  customRangeError,
  DateRange,
  DEFAULT_PERIOD,
  isValidIsoDate,
  parsePeriodKey,
  PeriodKey,
  periodRange,
} from '../../shared/utils/period-filter';

/**
 * Filtros da lista de NFS-e na URL: `?empresa=…&periodo=last-90&numero=123&participante=acme&sentido=TOMADA
 * &retencao=1&fonte=SO_SIEG&page=2`. A URL é a fonte da verdade; valor desconhecido usa o padrão e a página começa
 * em 0 (como na API). O período é sempre pela data de emissão (`dataEmissaoInicio`/`dataEmissaoFim`).
 */
export type ServiceDirection = '' | 'PRESTADA' | 'TOMADA';
export type ServiceSource = '' | 'SO_SIEG' | 'SO_ADN';

export const SERVICE_INVOICE_PAGE_SIZE = 50;
/** Acima disso a página da URL é lixo: volta para a primeira. */
const MAX_PAGE = 100000;

export interface ServiceInvoiceListFilter {
  companyId: string | null;
  period: PeriodKey;
  /** Só no período personalizado ("aaaa-mm-dd"; vazio = sem limite naquela ponta). */
  from: string;
  to: string;
  numero: string;
  participant: string;
  direction: ServiceDirection;
  onlyRetained: boolean;
  source: ServiceSource;
  page: number;
}

export const EMPTY_SERVICE_INVOICE_FILTER: ServiceInvoiceListFilter = {
  companyId: null,
  period: DEFAULT_PERIOD,
  from: '',
  to: '',
  numero: '',
  participant: '',
  direction: '',
  onlyRetained: false,
  source: '',
  page: 0,
};

const DIRECTIONS: readonly ServiceDirection[] = ['PRESTADA', 'TOMADA'];
const SOURCES: readonly ServiceSource[] = ['SO_SIEG', 'SO_ADN'];

function oneOf<T extends string>(value: string | null, allowed: readonly T[], fallback: T): T {
  const normalized = value?.trim().toUpperCase() ?? '';
  return allowed.find((item) => item === normalized) ?? fallback;
}

export function serviceFilterFromParams(params: ParamMap): ServiceInvoiceListFilter {
  const period = parsePeriodKey(params.get('periodo'));
  const from = params.get('de') ?? '';
  const to = params.get('ate') ?? '';
  const page = Number(params.get('page'));
  return {
    companyId: params.get('empresa')?.trim() || null,
    period,
    from: period === 'custom' && isValidIsoDate(from) ? from : '',
    to: period === 'custom' && isValidIsoDate(to) ? to : '',
    numero: (params.get('numero') ?? '').slice(0, 30),
    participant: (params.get('participante') ?? '').slice(0, 100),
    direction: oneOf(params.get('sentido'), DIRECTIONS, ''),
    onlyRetained: params.get('retencao') === '1',
    source: oneOf(params.get('fonte'), SOURCES, ''),
    page: Number.isInteger(page) && page > 0 && page <= MAX_PAGE ? page : 0,
  };
}

/** Query params do filtro: o que está no padrão sai da URL (null remove com `queryParamsHandling: 'merge'`). */
export function serviceParamsFromFilter(filter: ServiceInvoiceListFilter): Params {
  const custom = filter.period === 'custom';
  return {
    empresa: filter.companyId,
    periodo: filter.period === DEFAULT_PERIOD ? null : filter.period,
    de: custom && filter.from ? filter.from : null,
    ate: custom && filter.to ? filter.to : null,
    numero: filter.numero.trim() || null,
    participante: filter.participant.trim() || null,
    sentido: filter.direction || null,
    retencao: filter.onlyRetained ? '1' : null,
    fonte: filter.source || null,
    page: filter.page > 0 ? filter.page : null,
  };
}

export function sameServiceFilter(a: ServiceInvoiceListFilter, b: ServiceInvoiceListFilter): boolean {
  return JSON.stringify(serviceParamsFromFilter(a)) === JSON.stringify(serviceParamsFromFilter(b));
}

/** As datas de emissão enviadas à API (vazias = sem limite). */
export function serviceDateRange(
  filter: Pick<ServiceInvoiceListFilter, 'period' | 'from' | 'to'>,
  today: Date = new Date(),
): DateRange {
  return periodRange(filter.period, today) ?? { inicio: filter.from, fim: filter.to };
}

export function serviceRangeError(filter: Pick<ServiceInvoiceListFilter, 'period' | 'from' | 'to'>): string | null {
  return filter.period === 'custom' ? customRangeError({ inicio: filter.from, fim: filter.to }) : null;
}

/** Corpo da consulta: o mesmo para a lista e para os totais (que ignoram só a página). */
export function serviceApiFilter(
  filter: ServiceInvoiceListFilter,
  today: Date = new Date(),
): Omit<ServiceInvoiceFilter, 'page' | 'size'> {
  const range = serviceDateRange(filter, today);
  return {
    companyId: filter.companyId!,
    dataEmissaoInicio: range.inicio || undefined,
    dataEmissaoFim: range.fim || undefined,
    direction: filter.direction || undefined,
    participant: filter.participant.trim() || undefined,
    numero: filter.numero.trim() || undefined,
    somenteComRetencao: filter.onlyRetained || undefined,
    fonte: filter.source || undefined,
  };
}

/** Algum filtro além de empresa, período e página (mensagem de lista vazia e "Limpar filtros"). */
export function hasServiceRefinement(filter: ServiceInvoiceListFilter): boolean {
  return !!filter.direction || filter.onlyRetained || !!filter.source || !!filter.numero.trim() || !!filter.participant.trim();
}

/** "01/11/2026 a 28/11/2026"; com uma ponta aberta diz só a que existe. */
export function serviceRangeText(range: DateRange): string {
  if (!range.inicio && !range.fim) return 'todo o período';
  if (range.inicio && range.fim) return `${formatLocalDate(range.inicio)} a ${formatLocalDate(range.fim)}`;
  return range.inicio ? `a partir de ${formatLocalDate(range.inicio)}` : `até ${formatLocalDate(range.fim)}`;
}

/** Linha de contagem da lista: "emissão de 01/11/2026 a 28/11/2026" ou "todo o período". */
export function serviceScopeText(range: DateRange): string {
  return !range.inicio && !range.fim ? 'todo o período' : `emissão ${range.inicio && range.fim ? 'de ' : ''}${serviceRangeText(range)}`;
}

/** Mensagem do estado vazio: verdadeira para a causa (filtro ou período), nunca "nenhuma empresa". */
export function serviceEmptyText(refined: boolean, range: DateRange): string {
  if (refined) {
    return 'Nenhuma NFS-e com estes filtros no período. Limpe os filtros ou ajuste o período.';
  }
  const when = range.inicio && range.fim ? `de ${serviceRangeText(range)}` : serviceRangeText(range);
  return (
    `Nenhuma NFS-e desta empresa com emissão ${when}. Elas chegam do SIEG uma vez por dia (os últimos 35 dias); ` +
    'para um período anterior use "Buscar no SIEG", ou importe o XML pela tela de NF-e.'
  );
}

/** Período que "Buscar no SIEG" pede: precisa das duas datas (a API exige início e fim). */
export function siegFetchRange(
  filter: Pick<ServiceInvoiceListFilter, 'period' | 'from' | 'to'>,
  today: Date = new Date(),
): DateRange | null {
  const range = serviceDateRange(filter, today);
  return range.inicio && range.fim && !serviceRangeError(filter) ? range : null;
}

/** "Buscar este mês no SIEG" nos atalhos de mês; "Buscar este período no SIEG" nos demais. */
export function siegFetchLabel(period: PeriodKey): string {
  return period === 'current-month' || period === 'last-month' ? 'Buscar este mês no SIEG' : 'Buscar este período no SIEG';
}

/**
 * Dica do "Buscar no SIEG" no modo NSU: o mês corrente e o anterior (alcance padrão do NSU) chegam sozinhos; o pedido só
 * baixa o que faltar. Só para os atalhos de mês: o alcance é configurável no servidor, então não se adivinha para datas livres.
 */
export function nsuReachHint(period: PeriodKey, nsuMode: boolean): string | null {
  if (!nsuMode || (period !== 'current-month' && period !== 'last-month')) return null;
  return 'Este mês chega sozinho pelo NSU; o pedido só baixa o que faltar.';
}
