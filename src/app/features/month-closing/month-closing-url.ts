import { ParamMap, Params } from '@angular/router';
import { BoardFilter, ObligationStatus, OBLIGATION_STATUS_ORDER } from '../../core/models/month-closing.model';
import { TAX_REGIME_LABELS, TaxRegime } from '../../core/models/tax-assessment.model';

/**
 * Filtros do painel na URL: `?mes=2026-11&situacao=OVERDUE,DUE_SOON&obrigacao=PGDAS_D&regime=SIMPLES_NACIONAL&busca=x&page=2`
 * (nomes em pt, valores como na API, página começando em 0). Valor desconhecido usa o padrão.
 */

export const MAX_PAGE = 100000;
export const REGIME_ORDER = Object.keys(TAX_REGIME_LABELS) as TaxRegime[];

export const EMPTY_BOARD_FILTER: BoardFilter = { status: [], obligationCode: [], regime: [], search: '', page: 0 };

function values(params: ParamMap, name: string): string[] {
  return params
    .getAll(name)
    .flatMap((value) => (value ?? '').split(','))
    .map((value) => value.trim())
    .filter(Boolean);
}

function listOf<T extends string>(params: ParamMap, name: string, order: readonly T[]): T[] {
  const wanted = new Set(values(params, name).map((value) => value.toUpperCase()));
  return order.filter((item) => wanted.has(item));
}

/** Códigos de obrigação: letras, dígitos e `_`/`-` (sem lista fechada: o catálogo vem da API). */
function codesOf(params: ParamMap, name: string): string[] {
  const seen = new Set<string>();
  for (const value of values(params, name)) {
    const code = value.toUpperCase();
    if (/^[A-Z0-9_-]{1,40}$/.test(code)) seen.add(code);
  }
  return [...seen];
}

export function filterFromParams(params: ParamMap): BoardFilter {
  const page = Number(params.get('page'));
  return {
    status: listOf<ObligationStatus>(params, 'situacao', OBLIGATION_STATUS_ORDER),
    obligationCode: codesOf(params, 'obrigacao'),
    regime: listOf<TaxRegime>(params, 'regime', REGIME_ORDER),
    search: (params.get('busca') ?? '').slice(0, 100),
    page: Number.isInteger(page) && page > 0 && page <= MAX_PAGE ? page : 0,
  };
}

/** O que está no padrão sai da URL (null remove com `queryParamsHandling: 'merge'`). */
export function paramsFromFilter(filter: BoardFilter): Params {
  return {
    situacao: filter.status.length ? filter.status.join(',') : null,
    obrigacao: filter.obligationCode.length ? filter.obligationCode.join(',') : null,
    regime: filter.regime.length ? filter.regime.join(',') : null,
    busca: filter.search.trim() || null,
    page: filter.page > 0 ? filter.page : null,
  };
}

export function sameFilter(a: BoardFilter, b: BoardFilter): boolean {
  return JSON.stringify(paramsFromFilter(a)) === JSON.stringify(paramsFromFilter(b));
}

export function hasActiveFilter(filter: BoardFilter): boolean {
  return !!(filter.status.length || filter.obligationCode.length || filter.regime.length || filter.search.trim());
}

/** Liga ou desliga um valor de uma lista de filtro, mantendo a ordem dada (ou a de entrada, sem ordem). */
export function toggleValue<T extends string>(current: T[], value: T, order?: readonly T[]): T[] {
  const set = new Set(current);
  if (set.has(value)) set.delete(value);
  else set.add(value);
  return order ? order.filter((item) => set.has(item)) : [...set];
}

/** Última página (índice) para o total e o tamanho; mínimo 0. */
export function lastPageIndex(totalElements: number, size: number): number {
  return Math.max(0, Math.ceil(totalElements / Math.max(1, size)) - 1);
}
