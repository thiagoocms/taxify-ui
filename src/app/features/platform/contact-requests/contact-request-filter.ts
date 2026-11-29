import { ContactRequestStatus } from '../../../core/models/plan-catalog.model';

/** Filtro da lista de pedidos de contratação na URL: `?situacao=tratados&page=2` (a página da API começa em 0). */
export interface ContactRequestFilter {
  status: ContactRequestStatus | '';
  page: number;
}

/** Padrão: só os abertos (é o que o time precisa tratar). Valor desconhecido usa o padrão. */
export const DEFAULT_CONTACT_REQUEST_FILTER: ContactRequestFilter = { status: 'OPEN', page: 0 };

export function contactRequestFilterFromParams(params: { get(name: string): string | null }): ContactRequestFilter {
  const status = params.get('situacao');
  const page = Number(params.get('page'));
  return {
    status: status === 'tratados' ? 'HANDLED' : status === 'todos' ? '' : 'OPEN',
    page: Number.isInteger(page) && page > 0 && page <= 100000 ? page : 0,
  };
}

export function contactRequestParamsFromFilter(filter: ContactRequestFilter): Record<string, string | number | null> {
  return {
    situacao: filter.status === 'HANDLED' ? 'tratados' : filter.status === '' ? 'todos' : null,
    page: filter.page > 0 ? filter.page : null,
  };
}

/** Texto verdadeiro para a lista vazia: página fora do intervalo, filtro ou nenhum pedido. */
export function contactRequestEmptyText(filter: ContactRequestFilter, totalElements: number): string {
  if (filter.page > 0 && totalElements > 0) return 'Esta página não existe mais. Volte para a primeira.';
  if (filter.status === 'OPEN') return 'Nenhum pedido aberto. Quando um escritório pedir a contratação, ele aparece aqui.';
  if (filter.status === 'HANDLED') return 'Nenhum pedido tratado ainda.';
  return 'Nenhum pedido de contratação até agora.';
}
