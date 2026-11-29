import { convertToParamMap } from '@angular/router';
import { comparisonEmptyText, comparisonFilterFromParams, comparisonParamsFromFilter, currentMonth, isMonth, sameComparisonFilter } from './nsu-comparison-url';

const today = new Date(2026, 10, 28);

describe('nsu-comparison-url', () => {
  it('padrão: mês atual, sem filtros, página 0', () => {
    expect(comparisonFilterFromParams(convertToParamMap({}), today)).toEqual({
      period: '2026-11',
      companyId: null,
      documentType: null,
      side: null,
      sort: null,
      page: 0,
    });
  });

  it('lê a URL e ignora o que não conhece', () => {
    const filter = comparisonFilterFromParams(
      convertToParamMap({ mes: '2026-10', empresa: 'c1', tipo: 'nfce', lado: 'ISSUED', page: '2' }),
      today,
    );
    expect(filter).toEqual({ period: '2026-10', companyId: 'c1', documentType: 'NFCE', side: 'ISSUED', sort: null, page: 2 });
    const bad = comparisonFilterFromParams(convertToParamMap({ mes: '2026-13', tipo: 'CTE', lado: 'X', page: '-1' }), today);
    expect([bad.period, bad.documentType, bad.side, bad.page]).toEqual(['2026-11', null, null, 0]);
  });

  it('valida o mês e o teto da página', () => {
    expect(isMonth('2026-02')).toBeTrue();
    expect(isMonth('2026-00')).toBeFalse();
    expect(isMonth('26-02')).toBeFalse();
    expect(isMonth(null)).toBeFalse();
    expect(comparisonFilterFromParams(convertToParamMap({ page: '100001' }), today).page).toBe(0);
    expect(currentMonth(new Date(2026, 0, 5))).toBe('2026-01');
  });

  it('o padrão sai da URL e a comparação ignora a ordem das chaves', () => {
    const base = comparisonFilterFromParams(convertToParamMap({}), today);
    expect(Object.values(comparisonParamsFromFilter(base, today)).every((v) => v === null)).toBeTrue();
    expect(comparisonParamsFromFilter({ ...base, period: '2026-10', page: 1 }, today)).toEqual(
      jasmine.objectContaining({ mes: '2026-10', page: 1 }),
    );
    expect(sameComparisonFilter(base, { ...base })).toBeTrue();
    expect(sameComparisonFilter(base, { ...base, side: 'RECEIVED' })).toBeFalse();
  });

  it('lista vazia: a mensagem diz a causa', () => {
    expect(comparisonEmptyText({ companyId: null, documentType: null, side: null })).toContain('Nenhuma empresa ativa');
    expect(comparisonEmptyText({ companyId: 'c1', documentType: null, side: null })).toContain('estes filtros');
  });
});
