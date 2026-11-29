import { convertToParamMap } from '@angular/router';
import {
  EMPTY_SERVICE_INVOICE_FILTER,
  hasServiceRefinement,
  sameServiceFilter,
  serviceApiFilter,
  serviceEmptyText,
  serviceFilterFromParams,
  serviceParamsFromFilter,
  serviceScopeText,
  siegFetchLabel,
  siegFetchRange,
} from './service-invoice-filter';

describe('service-invoice-filter', () => {
  const today = new Date(2026, 10, 28);

  it('URL vazia ou valor desconhecido usa o padrão (este mês, página 0)', () => {
    expect(serviceFilterFromParams(convertToParamMap({}))).toEqual(EMPTY_SERVICE_INVOICE_FILTER);
    const f = serviceFilterFromParams(convertToParamMap({ periodo: 'zzz', sentido: 'x', fonte: 'y', page: '-3', de: '2026-01-01' }));
    expect(f).toEqual(EMPTY_SERVICE_INVOICE_FILTER);
  });

  it('lê e escreve todos os filtros na URL, tirando o que está no padrão', () => {
    const params = {
      empresa: 'c1', periodo: 'custom', de: '2026-10-01', ate: '2026-10-31', numero: '12', participante: 'acme',
      sentido: 'TOMADA', retencao: '1', fonte: 'SO_SIEG', page: '2',
    };
    const filter = serviceFilterFromParams(convertToParamMap(params));
    expect(filter.page).toBe(2);
    expect(serviceParamsFromFilter(filter)).toEqual({ ...params, page: 2 });
    expect(serviceParamsFromFilter(EMPTY_SERVICE_INVOICE_FILTER)).toEqual(
      jasmine.objectContaining({ empresa: null, periodo: null, de: null, ate: null, sentido: null, retencao: null, page: null }),
    );
  });

  it('datas de/ate só valem no período personalizado', () => {
    const f = serviceFilterFromParams(convertToParamMap({ periodo: 'last-90', de: '2026-10-01', ate: '2026-10-31' }));
    expect(f.from).toBe('');
    expect(f.to).toBe('');
  });

  it('sameServiceFilter ignora diferenças que a URL não guarda', () => {
    expect(sameServiceFilter({ ...EMPTY_SERVICE_INVOICE_FILTER, numero: ' ' }, EMPTY_SERVICE_INVOICE_FILTER)).toBeTrue();
    expect(sameServiceFilter({ ...EMPTY_SERVICE_INVOICE_FILTER, page: 1 }, EMPTY_SERVICE_INVOICE_FILTER)).toBeFalse();
  });

  it('corpo da consulta: datas de emissão do atalho e só os filtros preenchidos', () => {
    const base = { ...EMPTY_SERVICE_INVOICE_FILTER, companyId: 'c1' };
    expect(serviceApiFilter(base, today)).toEqual({
      companyId: 'c1', dataEmissaoInicio: '2026-11-01', dataEmissaoFim: '2026-11-28', direction: undefined,
      participant: undefined, numero: undefined, somenteComRetencao: undefined, fonte: undefined,
    });
    const all = serviceApiFilter({ ...base, period: 'all', direction: 'PRESTADA', onlyRetained: true, participant: ' ab ', numero: '9' }, today);
    expect(all.dataEmissaoInicio).toBeUndefined();
    expect(all.dataEmissaoFim).toBeUndefined();
    expect(all).toEqual(jasmine.objectContaining({ direction: 'PRESTADA', somenteComRetencao: true, participant: 'ab', numero: '9' }));
  });

  it('hasServiceRefinement: empresa, período e página não contam', () => {
    expect(hasServiceRefinement({ ...EMPTY_SERVICE_INVOICE_FILTER, companyId: 'c1', page: 3 })).toBeFalse();
    expect(hasServiceRefinement({ ...EMPTY_SERVICE_INVOICE_FILTER, onlyRetained: true })).toBeTrue();
  });

  it('texto do período e do estado vazio dizem a verdade, sem falar de empresa', () => {
    expect(serviceScopeText({ inicio: '2026-11-01', fim: '2026-11-28' })).toBe('emissão de 01/11/2026 a 28/11/2026');
    expect(serviceScopeText({ inicio: '', fim: '' })).toBe('todo o período');
    expect(serviceScopeText({ inicio: '2026-10-01', fim: '' })).toBe('emissão a partir de 01/10/2026');
    expect(serviceEmptyText(true, { inicio: '', fim: '' })).toContain('com estes filtros');
    const plain = serviceEmptyText(false, { inicio: '2026-11-01', fim: '2026-11-28' });
    expect(plain).toContain('emissão de 01/11/2026 a 28/11/2026');
    expect(plain.toLowerCase()).not.toContain('nenhuma empresa');
  });

  it('Buscar no SIEG: precisa das duas datas; Todo o período e personalizado aberto não buscam', () => {
    const base = { ...EMPTY_SERVICE_INVOICE_FILTER };
    expect(siegFetchRange(base, today)).toEqual({ inicio: '2026-11-01', fim: '2026-11-28' });
    expect(siegFetchRange({ ...base, period: 'last-month' }, today)).toEqual({ inicio: '2026-10-01', fim: '2026-10-31' });
    expect(siegFetchRange({ ...base, period: 'all' }, today)).toBeNull();
    expect(siegFetchRange({ ...base, period: 'custom', from: '2026-10-01', to: '' }, today)).toBeNull();
    expect(siegFetchRange({ ...base, period: 'custom', from: '2026-10-10', to: '2026-10-01' }, today)).toBeNull();
    expect(siegFetchRange({ ...base, period: 'custom', from: '2026-10-01', to: '2026-10-31' }, today)).toEqual({ inicio: '2026-10-01', fim: '2026-10-31' });
  });

  it('rótulo do botão: mês nos atalhos de mês, período nos outros', () => {
    expect(siegFetchLabel('current-month')).toBe('Buscar este mês no SIEG');
    expect(siegFetchLabel('last-month')).toBe('Buscar este mês no SIEG');
    expect(siegFetchLabel('last-90')).toBe('Buscar este período no SIEG');
  });
});
