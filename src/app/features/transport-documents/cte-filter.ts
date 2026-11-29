import { ParamMap, Params } from '@angular/router';
import { FiscalDocumentStatus } from '../../core/models/fiscal-xml.model';
import { CTE_ROLES, CTE_SOURCES, CTE_STATUSES, CteRole, CteSortDirection, CteSortField, CteSource } from '../../core/models/transport-document.model';

/**
 * Filtros da lista de CT-e na URL: `?empresa=…&periodo=last-month&papel=TAKER&papel=ISSUER&situacao=CANCELED
 * &origem=SEFAZ_DFE&chave=…&busca=…&ordem=serviceTotal,desc&page=2`. A URL é a fonte da verdade; valor desconhecido usa o padrão e a
 * página começa em 0 (como na API). O período é obrigatório e cabe em 366 dias (a API recusa fora disso).
 */

export type CtePeriodKey = 'current-month' | 'last-month' | 'last-90' | 'custom';

export const CTE_PERIOD_OPTIONS: { key: CtePeriodKey; label: string }[] = [
  { key: 'current-month', label: 'Este mês' },
  { key: 'last-month', label: 'Mês anterior' },
  { key: 'last-90', label: 'Últimos 90 dias' },
  { key: 'custom', label: 'Personalizado' },
];

export const CTE_MAX_DAYS = 366;
export const CTE_PAGE_SIZE = 20;
/** Acima disso a API responde 400: a página da URL volta para a primeira. */
export const CTE_MAX_PAGE = 100000;

export interface CteSortOption {
  value: string;
  label: string;
  field: CteSortField;
  direction: CteSortDirection;
}

export const CTE_SORT_OPTIONS: readonly CteSortOption[] = [
  { value: 'issueDate,desc', label: 'Emissão: mais recentes primeiro', field: 'issueDate', direction: 'desc' },
  { value: 'issueDate,asc', label: 'Emissão: mais antigos primeiro', field: 'issueDate', direction: 'asc' },
  { value: 'serviceTotal,desc', label: 'Valor do frete: maior primeiro', field: 'serviceTotal', direction: 'desc' },
  { value: 'serviceTotal,asc', label: 'Valor do frete: menor primeiro', field: 'serviceTotal', direction: 'asc' },
  { value: 'number,asc', label: 'Número: crescente', field: 'number', direction: 'asc' },
  { value: 'number,desc', label: 'Número: decrescente', field: 'number', direction: 'desc' },
];

export const DEFAULT_CTE_SORT = 'issueDate,desc';

export interface CteListFilter {
  companyId: string | null;
  period: CtePeriodKey;
  /** Só no período personalizado ("aaaa-mm-dd"). */
  from: string;
  to: string;
  roles: CteRole[];
  status: FiscalDocumentStatus | null;
  source: CteSource | null;
  nfeAccessKey: string;
  search: string;
  sort: string;
  page: number;
}

export const EMPTY_CTE_FILTER: CteListFilter = {
  companyId: null,
  period: 'current-month',
  from: '',
  to: '',
  roles: [],
  status: null,
  source: null,
  nfeAccessKey: '',
  search: '',
  sort: DEFAULT_CTE_SORT,
  page: 0,
};

const pad = (value: number): string => String(value).padStart(2, '0');

/** yyyy-MM-dd no horário local (a data que o usuário vê). */
export function isoDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** As datas enviadas para a API. `today` entra por parâmetro para o teste. */
export function periodRange(
  filter: Pick<CteListFilter, 'period' | 'from' | 'to'>,
  today: Date = new Date(),
): { from: string; to: string } {
  switch (filter.period) {
    case 'last-month':
      return {
        from: isoDate(new Date(today.getFullYear(), today.getMonth() - 1, 1)),
        to: isoDate(new Date(today.getFullYear(), today.getMonth(), 0)),
      };
    case 'last-90': {
      const start = new Date(today);
      start.setDate(start.getDate() - 89);
      return { from: isoDate(start), to: isoDate(today) };
    }
    case 'custom':
      return { from: filter.from, to: filter.to };
    default:
      return { from: isoDate(new Date(today.getFullYear(), today.getMonth(), 1)), to: isoDate(today) };
  }
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function validDate(value: string): boolean {
  if (!DATE.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

function dayNumber(value: string): number {
  const [year, month, day] = value.split('-').map(Number);
  return Math.round(Date.UTC(year, month - 1, day) / 86_400_000);
}

/** Mensagem do período inválido (null = vale). Confere antes de gastar uma chamada que a API recusaria. */
export function periodError(range: { from: string; to: string }): string | null {
  if (!range.from || !range.to) return 'Informe as duas datas de emissão.';
  if (!validDate(range.from) || !validDate(range.to)) return 'Informe datas de emissão válidas.';
  if (dayNumber(range.to) < dayNumber(range.from)) return 'A data final não pode ser anterior à inicial.';
  if (dayNumber(range.to) - dayNumber(range.from) + 1 > CTE_MAX_DAYS) {
    return `Escolha um período de no máximo ${CTE_MAX_DAYS} dias.`;
  }
  return null;
}

/** Chave de NF-e do filtro: vazia (sem filtro) ou 44 dígitos. */
export function nfeKeyError(value: string): string | null {
  if (!value.trim()) return null;
  const compact = value.trim().replace(/\s/g, '');
  return /^\d{44}$/.test(compact) ? null : 'A chave tem 44 dígitos.';
}

function oneOf<T extends string>(value: string | null, allowed: readonly T[]): T | null {
  const normalized = value?.trim() ?? '';
  return (allowed as readonly string[]).includes(normalized) ? (normalized as T) : null;
}

export function cteFilterFromParams(params: ParamMap): CteListFilter {
  const roles = new Set(params.getAll('papel').flatMap((value) => value.split(',')).map((value) => value.trim().toUpperCase()));
  const page = Number(params.get('page'));
  const period = oneOf(params.get('periodo'), CTE_PERIOD_OPTIONS.map((option) => option.key)) ?? 'current-month';
  const from = params.get('de') ?? '';
  const to = params.get('ate') ?? '';
  const sort = CTE_SORT_OPTIONS.find((option) => option.value === params.get('ordem'))?.value ?? DEFAULT_CTE_SORT;
  return {
    companyId: params.get('empresa')?.trim() || null,
    period,
    from: period === 'custom' && validDate(from) ? from : '',
    to: period === 'custom' && validDate(to) ? to : '',
    roles: CTE_ROLES.filter((role) => roles.has(role)),
    status: oneOf(params.get('situacao')?.toUpperCase() ?? null, CTE_STATUSES),
    source: oneOf(params.get('origem')?.toUpperCase() ?? null, CTE_SOURCES),
    nfeAccessKey: (params.get('chave') ?? '').replace(/\D/g, '').slice(0, 44),
    search: (params.get('busca') ?? '').slice(0, 100),
    sort,
    page: Number.isInteger(page) && page > 0 && page <= CTE_MAX_PAGE ? page : 0,
  };
}

/** Query params do filtro: o que está no padrão sai da URL (null remove com `queryParamsHandling: 'merge'`). */
export function cteParamsFromFilter(filter: CteListFilter): Params {
  const custom = filter.period === 'custom';
  return {
    empresa: filter.companyId,
    periodo: filter.period === 'current-month' ? null : filter.period,
    de: custom && filter.from ? filter.from : null,
    ate: custom && filter.to ? filter.to : null,
    papel: filter.roles.length ? filter.roles : null,
    situacao: filter.status,
    origem: filter.source,
    chave: filter.nfeAccessKey.trim() || null,
    busca: filter.search.trim() || null,
    ordem: filter.sort !== DEFAULT_CTE_SORT ? filter.sort : null,
    page: filter.page > 0 ? filter.page : null,
  };
}

export function sameCteFilter(a: CteListFilter, b: CteListFilter): boolean {
  return JSON.stringify(cteParamsFromFilter(a)) === JSON.stringify(cteParamsFromFilter(b));
}

/** Algum filtro além de empresa, período e página (mensagem de lista vazia e "Limpar filtros"). */
export function hasCteRefinement(filter: CteListFilter): boolean {
  return filter.roles.length > 0 || !!filter.status || !!filter.source || !!filter.nfeAccessKey.trim() || !!filter.search.trim();
}

/** Liga ou desliga um papel no filtro, na ordem fixa. */
export function toggleRole(current: CteRole[], role: CteRole): CteRole[] {
  const set = new Set(current);
  if (set.has(role)) set.delete(role);
  else set.add(role);
  return CTE_ROLES.filter((item) => set.has(item));
}
