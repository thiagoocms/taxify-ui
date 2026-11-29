import { convertToParamMap } from '@angular/router';
import {
  cteFilterFromParams,
  cteParamsFromFilter,
  EMPTY_CTE_FILTER,
  hasCteRefinement,
  nfeKeyError,
  periodError,
  periodRange,
  toggleRole,
} from './cte-filter';

const today = new Date(2026, 10, 28); // 28/11/2026

describe('cte-filter (filtros do CT-e na URL e período)', () => {
  it('lê a URL e usa o padrão para valor desconhecido', () => {
    const filter = cteFilterFromParams(
      convertToParamMap({ empresa: 'c1', periodo: 'xyz', papel: ['TAKER', 'ISSUER', 'NADA'], situacao: 'canceled', ordem: 'banana', page: '3' }),
    );
    expect(filter.companyId).toBe('c1');
    expect(filter.period).toBe('current-month');
    expect(filter.roles).toEqual(['ISSUER', 'TAKER']); // ordem fixa
    expect(filter.status).toBe('CANCELED');
    expect(filter.sort).toBe('issueDate,desc');
    expect(filter.page).toBe(3);
  });

  it('página: negativa, fracionada ou acima do teto volta para 0 (a API começa em 0)', () => {
    for (const page of ['-1', '1.5', 'abc', '100001', '']) {
      expect(cteFilterFromParams(convertToParamMap({ page })).page).toBe(0);
    }
    expect(cteFilterFromParams(convertToParamMap({})).page).toBe(0);
  });

  it('datas só valem no período personalizado e se existirem no calendário', () => {
    expect(cteFilterFromParams(convertToParamMap({ periodo: 'custom', de: '2026-02-30', ate: '2026-03-10' })).from).toBe('');
    const custom = cteFilterFromParams(convertToParamMap({ periodo: 'custom', de: '2026-01-01', ate: '2026-03-10' }));
    expect([custom.from, custom.to]).toEqual(['2026-01-01', '2026-03-10']);
    expect(cteFilterFromParams(convertToParamMap({ periodo: 'last-month', de: '2026-01-01' })).from).toBe('');
  });

  it('a chave de NF-e da URL guarda só dígitos, no máximo 44', () => {
    const key = '3'.repeat(50);
    expect(cteFilterFromParams(convertToParamMap({ chave: `ab${key}` })).nfeAccessKey).toBe('3'.repeat(44));
  });

  it('o padrão sai da URL', () => {
    const params = cteParamsFromFilter(EMPTY_CTE_FILTER);
    expect(Object.values(params).every((value) => value === null)).toBeTrue();
    const full = cteParamsFromFilter({
      ...EMPTY_CTE_FILTER,
      companyId: 'c1',
      period: 'custom',
      from: '2026-01-01',
      to: '2026-02-01',
      roles: ['TAKER'],
      status: 'AUTHORIZED',
      search: ' alfa ',
      sort: 'number,asc',
      page: 2,
    });
    expect(full).toEqual(
      jasmine.objectContaining({ empresa: 'c1', periodo: 'custom', de: '2026-01-01', papel: ['TAKER'], busca: 'alfa', ordem: 'number,asc', page: 2 }),
    );
  });

  it('calcula o período pelo calendário', () => {
    expect(periodRange({ period: 'current-month', from: '', to: '' }, today)).toEqual({ from: '2026-11-01', to: '2026-11-28' });
    expect(periodRange({ period: 'last-month', from: '', to: '' }, today)).toEqual({ from: '2026-10-01', to: '2026-10-31' });
    expect(periodRange({ period: 'last-90', from: '', to: '' }, today)).toEqual({ from: '2026-08-31', to: '2026-11-28' });
    expect(periodRange({ period: 'custom', from: '2026-01-01', to: '2026-01-31' }, today)).toEqual({ from: '2026-01-01', to: '2026-01-31' });
  });

  it('período: obrigatório, em ordem e até 366 dias', () => {
    expect(periodError({ from: '', to: '2026-01-01' })).toContain('duas datas');
    expect(periodError({ from: '2026-02-30', to: '2026-03-01' })).toContain('válidas');
    expect(periodError({ from: '2026-03-02', to: '2026-03-01' })).toContain('anterior');
    expect(periodError({ from: '2025-01-01', to: '2025-12-31' })).toBeNull(); // 365 dias
    expect(periodError({ from: '2024-01-01', to: '2024-12-31' })).toBeNull(); // 366 dias (ano bissexto)
    expect(periodError({ from: '2026-01-01', to: '2027-01-02' })).toContain('366');
  });

  it('chave de NF-e: vazia vale; senão 44 dígitos', () => {
    expect(nfeKeyError('')).toBeNull();
    expect(nfeKeyError('1'.repeat(44))).toBeNull();
    expect(nfeKeyError('1'.repeat(43))).toBeTruthy();
    expect(nfeKeyError('1'.repeat(44) + 'a')).toBeTruthy();
  });

  it('liga e desliga papéis na ordem fixa; papel, situação e busca contam como refinamento', () => {
    expect(toggleRole([], 'TAKER')).toEqual(['TAKER']);
    expect(toggleRole(['TAKER'], 'ISSUER')).toEqual(['ISSUER', 'TAKER']);
    expect(toggleRole(['ISSUER', 'TAKER'], 'TAKER')).toEqual(['ISSUER']);
    expect(hasCteRefinement(EMPTY_CTE_FILTER)).toBeFalse();
    expect(hasCteRefinement({ ...EMPTY_CTE_FILTER, page: 4, companyId: 'c1' })).toBeFalse();
    expect(hasCteRefinement({ ...EMPTY_CTE_FILTER, status: 'CANCELED' })).toBeTrue();
  });
});

describe('filtro de origem do CT-e (F-CTD-03)', () => {
  it('lê origem da URL (sem diferenciar maiúsculas); valor desconhecido usa o padrão (sem filtro)', () => {
    expect(cteFilterFromParams(convertToParamMap({ origem: 'sefaz_dfe' })).source).toBe('SEFAZ_DFE');
    expect(cteFilterFromParams(convertToParamMap({ origem: 'XYZ' })).source).toBeNull();
    expect(cteFilterFromParams(convertToParamMap({})).source).toBeNull();
  });

  it('volta para a URL só quando há origem, e conta como refinamento (Limpar filtros)', () => {
    const filter = { ...EMPTY_CTE_FILTER, source: 'UPLOAD' as const };
    expect(cteParamsFromFilter(filter)['origem']).toBe('UPLOAD');
    expect(cteParamsFromFilter(EMPTY_CTE_FILTER)['origem']).toBeNull();
    expect(hasCteRefinement(filter)).toBeTrue();
  });
});
