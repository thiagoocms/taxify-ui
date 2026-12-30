import { UF_LIST, normalizeUf, parseUfsParam, ufsToParam, validateUf } from './uf';

describe('uf utils', () => {
  it('tem as 27 siglas', () => expect(UF_LIST.length).toBe(27));
  it('normaliza e valida', () => {
    expect(normalizeUf(' mg ')).toBe('MG');
    expect(validateUf('MG')).toBeNull();
    expect(validateUf('EX')).toContain('inválida');
  });
  it('lê ?ufs= descartando inválidos e repetidos, na ordem da URL', () => {
    expect(parseUfsParam('rn,XX,MG, rn,')).toEqual(['RN', 'MG']);
    expect(parseUfsParam(null)).toEqual([]);
  });
  it('volta para o parâmetro; vazio sai da URL', () => {
    expect(ufsToParam(['MG', 'RN'])).toBe('MG,RN');
    expect(ufsToParam([])).toBeNull();
  });
});
