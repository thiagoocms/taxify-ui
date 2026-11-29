import { ParamMap, Params } from '@angular/router';
import { NsuComparisonFilter, NsuDocType, NsuSide } from '../../core/models/capture-panel.model';

/**
 * Filtros da comparação do paralelo na URL: `?mes=2026-11&empresa=…&tipo=NFE&lado=RECEIVED&page=1`. Valor desconhecido
 * usa o padrão (mês atual, sem empresa, todos os tipos e lados); a página começa em 0, como na API.
 */

export const NSU_COMPARISON_MAX_PAGE = 100000;

export function currentMonth(today: Date = new Date()): string {
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
}

export function isMonth(value: string | null | undefined): value is string {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value ?? '');
}

export function comparisonFilterFromParams(params: ParamMap, today: Date = new Date()): NsuComparisonFilter {
  const mes = params.get('mes');
  const tipo = params.get('tipo')?.toUpperCase();
  const lado = params.get('lado')?.toUpperCase();
  const page = Number(params.get('page'));
  return {
    period: isMonth(mes) ? mes : currentMonth(today),
    companyId: params.get('empresa')?.trim() || null,
    documentType: tipo === 'NFE' || tipo === 'NFCE' || tipo === 'NFSE' ? (tipo as NsuDocType) : null,
    side: lado === 'RECEIVED' || lado === 'ISSUED' ? (lado as NsuSide) : null,
    sort: null,
    page: Number.isInteger(page) && page > 0 && page <= NSU_COMPARISON_MAX_PAGE ? page : 0,
  };
}

/** O que está no padrão sai da URL (null remove com `queryParamsHandling: 'merge'`). */
export function comparisonParamsFromFilter(filter: NsuComparisonFilter, today: Date = new Date()): Params {
  return {
    mes: filter.period === currentMonth(today) ? null : filter.period,
    empresa: filter.companyId,
    tipo: filter.documentType,
    lado: filter.side,
    page: filter.page > 0 ? filter.page : null,
  };
}

export function sameComparisonFilter(a: NsuComparisonFilter, b: NsuComparisonFilter): boolean {
  return JSON.stringify(comparisonParamsFromFilter(a)) === JSON.stringify(comparisonParamsFromFilter(b));
}

/** Mensagem verdadeira para a lista vazia: o filtro pode ter escondido tudo, ou o escritório não tem NSU. */
export function comparisonEmptyText(filter: Pick<NsuComparisonFilter, 'companyId' | 'documentType' | 'side'>): string {
  return filter.companyId || filter.documentType || filter.side
    ? 'Nada a comparar com estes filtros neste mês. Limpe os filtros ou escolha outro mês.'
    : 'Nenhuma empresa ativa para comparar neste mês.';
}
