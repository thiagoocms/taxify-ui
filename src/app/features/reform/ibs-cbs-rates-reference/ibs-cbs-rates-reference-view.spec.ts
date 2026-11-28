import { formatRateValue, generatesFindingsLabel, officialActUrl } from './ibs-cbs-rates-reference-view';

describe('ibs-cbs-rates-reference-view', () => {
  it('alíquota com 4 casas e vírgula, nula como traço', () => {
    expect(formatRateValue(0.9)).toBe('0,9000');
    expect(formatRateValue(0.1)).toBe('0,1000');
    expect(formatRateValue(0)).toBe('0,0000');
    expect(formatRateValue(8.8)).toBe('8,8000');
    expect(formatRateValue(null)).toBe('—');
    expect(formatRateValue(undefined)).toBe('—');
  });

  it('"Gera achado" só traduz o booleano do backend', () => {
    expect(generatesFindingsLabel(true)).toBe('Sim');
    expect(generatesFindingsLabel(false)).toBe('Não');
  });

  it('o link do ato só vale com https', () => {
    expect(officialActUrl('https://exemplo.test/ato')).toBe('https://exemplo.test/ato');
    expect(officialActUrl('http://exemplo.test/ato')).toBeNull();
    expect(officialActUrl('javascript:alert(1)')).toBeNull();
    expect(officialActUrl(null)).toBeNull();
    expect(officialActUrl('  ')).toBeNull();
  });
});
