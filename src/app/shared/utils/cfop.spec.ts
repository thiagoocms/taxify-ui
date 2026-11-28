import { CFOP_MAX_ITEMS, cfopsToParam, normalizeCfop, parseCfopsParam, validateCfop } from './cfop';

describe('cfop utils', () => {
  it('normalizes to digits only', () => {
    expect(normalizeCfop('1.102')).toBe('1102');
    expect(normalizeCfop(' 5102 ')).toBe('5102');
  });

  it('validates exactly 4 digits', () => {
    expect(validateCfop('1102')).toBeNull();
    expect(validateCfop('11')).not.toBeNull();
    expect(validateCfop('11022')).not.toBeNull();
    expect(validateCfop('')).not.toBeNull();
  });

  it('parses the URL param dropping invalid and duplicated values silently (CT-29)', () => {
    expect(parseCfopsParam('1102,11,1.102,2102')).toEqual(['1102', '2102']);
    expect(parseCfopsParam(null)).toEqual([]);
    expect(parseCfopsParam('')).toEqual([]);
    expect(parseCfopsParam('abc,,')).toEqual([]);
  });

  it('keeps the order of the URL and at most 20 values', () => {
    const many = Array.from({ length: 30 }, (_, i) => String(1100 + i)).join(',');
    const parsed = parseCfopsParam(many);
    expect(parsed.length).toBe(CFOP_MAX_ITEMS);
    expect(parsed[0]).toBe('1100');
    expect(parseCfopsParam('5102,1102')).toEqual(['5102', '1102']);
  });

  it('serializes to the param, null when empty', () => {
    expect(cfopsToParam(['1102', '5102'])).toBe('1102,5102');
    expect(cfopsToParam([])).toBeNull();
  });
});
