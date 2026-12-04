import { convertToParamMap } from '@angular/router';
import { EMPTY_FILTER, filterFromParams, hasActiveFilter, paramsFromFilter, toggleCompleteness, toggleStatus } from './capture-url';

describe('capture-url (filtros na URL, CP-RN-13)', () => {
  it('lê os filtros da URL e ignora valores desconhecidos', () => {
    const filter = filterFromParams(
      convertToParamMap({ situacao: ['ATRASADA', 'COM_ERRO', 'XYZ'], canal: 'SIEG', tipo: 'nada', page: '2', firmId: 'f1' }),
      'firm',
    );
    expect(filter.situacao).toEqual(['COM_ERRO', 'ATRASADA']); // ordem da CP-RN-08
    expect(filter.canal).toBe('SIEG');
    expect(filter.tipo).toBeNull();
    expect(filter.page).toBe(2);
    expect(filter.firmId).toBeNull(); // firmId só na plataforma
  });

  it('aceita situação separada por vírgula e firmId na plataforma', () => {
    const filter = filterFromParams(convertToParamMap({ situacao: 'EM_DIA,pendente', firmId: 'f1', page: '-3' }), 'platform');
    expect(filter.situacao).toEqual(['PENDENTE', 'EM_DIA']);
    expect(filter.firmId).toBe('f1');
    expect(filter.page).toBe(0);
    expect(filterFromParams(convertToParamMap({ page: '100001' }), 'firm').page).toBe(0); // a API daria 400
    expect(filterFromParams(convertToParamMap({ page: '100000' }), 'firm').page).toBe(100000);
  });

  it('o padrão sai da URL', () => {
    expect(paramsFromFilter(EMPTY_FILTER)).toEqual({
      situacao: null,
      completude: null,
      canal: null,
      tipo: null,
      busca: null,
      incluirInativas: null,
      semCertificado: null,
      sort: null,
      page: null,
      firmId: null,
      portal: null,
    });
    const params = paramsFromFilter({ ...EMPTY_FILTER, situacao: ['COM_ERRO'], canal: 'SIEG', incluirInativas: true, sort: 'name', page: 1 });
    expect(params['situacao']).toEqual(['COM_ERRO']);
    expect(params['incluirInativas']).toBe('true');
    expect(params['sort']).toBe('name');
    expect(params['page']).toBe(1);
  });

  it('completude na URL: repetida ou por vírgula, valor desconhecido ignorado, ordem do pior para o melhor', () => {
    const filter = filterFromParams(convertToParamMap({ completude: ['complete', 'MISSING', 'XYZ'] }), 'firm');
    expect(filter.completude).toEqual(['MISSING', 'COMPLETE']);
    expect(filterFromParams(convertToParamMap({ completude: 'NOT_GUARANTEED,NO_REFERENCE' }), 'firm').completude).toEqual(['NOT_GUARANTEED', 'NO_REFERENCE']);
    expect(filterFromParams(convertToParamMap({}), 'firm').completude).toEqual([]);
    expect(paramsFromFilter({ ...EMPTY_FILTER, completude: ['MISSING'] })['completude']).toEqual(['MISSING']);
    expect(hasActiveFilter({ ...EMPTY_FILTER, completude: ['MISSING'] })).toBeTrue();
    expect(toggleCompleteness(['COMPLETE'], 'MISSING')).toEqual(['MISSING', 'COMPLETE']);
    expect(toggleCompleteness(['MISSING'], 'MISSING')).toEqual([]);
  });

  it('cartão do resumo liga e desliga a situação', () => {
    expect(toggleStatus([], 'COM_ERRO')).toEqual(['COM_ERRO']);
    expect(toggleStatus(['COM_ERRO', 'PENDENTE'], 'COM_ERRO')).toEqual(['PENDENTE']);
    expect(hasActiveFilter(EMPTY_FILTER)).toBeFalse();
    expect(hasActiveFilter({ ...EMPTY_FILTER, page: 3 })).toBeFalse();
    expect(hasActiveFilter({ ...EMPTY_FILTER, busca: 'textil' })).toBeTrue();
  });

  it('semCertificado: vem da URL, é exclusivo com a situação e descarta canal=SIEG (a API recusa os dois)', () => {
    const only = filterFromParams(convertToParamMap({ semCertificado: 'true', situacao: ['COM_ERRO'], canal: 'SIEG' }), 'firm');
    expect(only.semCertificado).toBeTrue();
    expect(only.situacao).toEqual([]);
    expect(only.canal).toBeNull();
    expect(filterFromParams(convertToParamMap({ semCertificado: 'true', canal: 'SEFAZ' }), 'firm').canal).toBe('SEFAZ');
    expect(filterFromParams(convertToParamMap({ semCertificado: 'talvez' }), 'firm').semCertificado).toBeFalse();
    expect(paramsFromFilter({ ...EMPTY_FILTER, semCertificado: true })['semCertificado']).toBe('true');
    expect(hasActiveFilter({ ...EMPTY_FILTER, semCertificado: true })).toBeTrue();
  });

  it('aceita a situação NOT_CONFIGURED na URL', () => {
    expect(filterFromParams(convertToParamMap({ situacao: 'not_configured' }), 'firm').situacao).toEqual(['NOT_CONFIGURED']);
  });
});

describe('capture-url: canal SEFAZ_CTE (F-CTD-01)', () => {
  it('canal=SEFAZ_CTE vem da URL (também em minúsculas) e volta para ela', () => {
    const filter = filterFromParams(convertToParamMap({ canal: 'sefaz_cte' }), 'firm');
    expect(filter.canal).toBe('SEFAZ_CTE');
    expect(paramsFromFilter(filter)['canal']).toBe('SEFAZ_CTE');
  });

  it('situação do portal estadual na URL (portal=STALE); valor desconhecido vira o padrão', () => {
    expect(filterFromParams(convertToParamMap({ portal: 'stale' }), 'firm').statePortalStatus).toBe('STALE');
    expect(filterFromParams(convertToParamMap({ portal: 'XPTO' }), 'firm').statePortalStatus).toBeNull();
    const params = paramsFromFilter({ ...EMPTY_FILTER, statePortalStatus: 'NOT_LINKED' });
    expect(params['portal']).toBe('NOT_LINKED');
    expect(hasActiveFilter({ ...EMPTY_FILTER, statePortalStatus: 'STALE' })).toBeTrue();
  });
});
