import { convertToParamMap } from '@angular/router';
import { EMPTY_BOARD_FILTER, filterFromParams, hasActiveFilter, lastPageIndex, paramsFromFilter, sameFilter, toggleValue } from './month-closing-url';

describe('month-closing-url', () => {
  it('lê os filtros da URL (CSV ou repetido) em ordem canônica', () => {
    const filter = filterFromParams(
      convertToParamMap({ situacao: ['DUE_SOON,OVERDUE', 'overdue'], obrigacao: 'pgdas_d,DESTDA_PE', regime: 'SIMPLES_NACIONAL', busca: 'ltda', page: '3' }),
    );
    expect(filter).toEqual({ status: ['OVERDUE', 'DUE_SOON'], obligationCode: ['PGDAS_D', 'DESTDA_PE'], regime: ['SIMPLES_NACIONAL'], search: 'ltda', page: 3 });
  });

  it('valor desconhecido usa o padrão', () => {
    const filter = filterFromParams(convertToParamMap({ situacao: 'XPTO', regime: 'NADA', obrigacao: '<script>', page: '-2' }));
    expect(filter).toEqual(EMPTY_BOARD_FILTER);
    expect(filterFromParams(convertToParamMap({ page: 'abc' })).page).toBe(0);
  });

  it('o padrão sai da URL e a página da API começa em 0', () => {
    expect(paramsFromFilter(EMPTY_BOARD_FILTER)).toEqual({ situacao: null, obrigacao: null, regime: null, busca: null, page: null });
    expect(paramsFromFilter({ ...EMPTY_BOARD_FILTER, status: ['OVERDUE'], page: 1 })).toEqual(jasmine.objectContaining({ situacao: 'OVERDUE', page: 1 }));
    expect(sameFilter(EMPTY_BOARD_FILTER, { ...EMPTY_BOARD_FILTER, search: '  ' })).toBeTrue();
  });

  it('filtro ativo ignora a página', () => {
    expect(hasActiveFilter({ ...EMPTY_BOARD_FILTER, page: 4 })).toBeFalse();
    expect(hasActiveFilter({ ...EMPTY_BOARD_FILTER, search: 'a' })).toBeTrue();
  });

  it('liga e desliga um valor mantendo a ordem', () => {
    expect(toggleValue(['DUE_SOON'], 'OVERDUE', ['OVERDUE', 'DUE_SOON', 'PENDING'])).toEqual(['OVERDUE', 'DUE_SOON']);
    expect(toggleValue(['OVERDUE'], 'OVERDUE')).toEqual([]);
  });

  it('última página para o total (página fora do intervalo)', () => {
    expect(lastPageIndex(42, 20)).toBe(2);
    expect(lastPageIndex(40, 20)).toBe(1);
    expect(lastPageIndex(0, 20)).toBe(0);
  });
});
