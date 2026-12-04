import { Params } from '@angular/router';
import { StatePortalCoverageFilter, StatePortalModel, StatePortalStatus } from '../../core/models/state-portal.model';
import { STATUS_ORDER } from './state-portal-view';

/**
 * Estado da tela na URL: `?aba=cobertura&situacao=STALE&modelo=55&empresa=…&page=2&runsPage=1`. Valor desconhecido
 * vira o padrão; a página na URL começa em 0, como na API.
 */

export type StatePortalTab = 'cobertura' | 'importar' | 'historico' | 'coletor' | 'guia';
export const STATE_PORTAL_TABS: { id: StatePortalTab; label: string }[] = [
  { id: 'cobertura', label: 'Cobertura' },
  { id: 'importar', label: 'Importar ZIP do e-Fisco' },
  { id: 'coletor', label: 'Extensão do Chrome' },
  { id: 'historico', label: 'Histórico' },
  { id: 'guia', label: 'Guia do Fiscal' },
];

const MAX_PAGE = 100000;
type ParamReader = { get(name: string): string | null };

export function tabFromParams(params: ParamReader): StatePortalTab {
  const value = params.get('aba')?.trim().toLowerCase() ?? '';
  return STATE_PORTAL_TABS.some((tab) => tab.id === value) ? (value as StatePortalTab) : 'cobertura';
}

export function pageFrom(value: string | null): number {
  const page = Number(value);
  return Number.isInteger(page) && page > 0 && page <= MAX_PAGE ? page : 0;
}

export function coverageFilterFromParams(params: ParamReader): StatePortalCoverageFilter {
  const status = params.get('situacao')?.trim().toUpperCase() ?? '';
  const model = params.get('modelo')?.trim() ?? '';
  return {
    status: (STATUS_ORDER as string[]).includes(status) ? (status as StatePortalStatus) : null,
    model: model === '55' || model === '65' ? (model as StatePortalModel) : null,
    companyId: params.get('empresa')?.trim() || null,
    page: pageFrom(params.get('page')),
  };
}

/** O que está no padrão sai da URL (null remove com `queryParamsHandling: 'merge'`). */
export function coverageParamsFromFilter(filter: StatePortalCoverageFilter): Params {
  return {
    situacao: filter.status,
    modelo: filter.model,
    empresa: filter.companyId,
    page: filter.page > 0 ? filter.page : null,
  };
}

/** Lista vazia com mensagem verdadeira: página além do fim, filtro, ou nenhuma empresa de PE. */
export function coverageEmptyText(filter: StatePortalCoverageFilter, totalElements: number): string {
  if (filter.page > 0 && totalElements > 0) return 'Esta página não existe mais. Volte para a primeira página.';
  if (filter.status || filter.model || filter.companyId) return 'Nenhuma empresa com estes filtros. Limpe os filtros para ver todas.';
  return 'Nenhuma empresa de PE para acompanhar. As empresas aparecem aqui quando têm UF PE no cadastro.';
}
