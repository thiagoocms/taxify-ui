import { EMPTY_HOLIDAY_FORM, buildHolidayBody, emptyYearText, scopeText, sortHolidays, validateHolidayForm } from './holiday-view';

describe('holiday-view', () => {
  it('escopo em texto, com UF ou município', () => {
    expect(scopeText({ scope: 'NATIONAL', uf: null, cityCode: null })).toBe('Nacional');
    expect(scopeText({ scope: 'UF', uf: 'PE', cityCode: null })).toBe('Estadual (PE)');
    expect(scopeText({ scope: 'CITY', uf: null, cityCode: '2611606' })).toBe('Municipal (2611606)');
  });

  it('ordena por data', () => {
    const base = { id: '', scope: 'NATIONAL' as const, uf: null, cityCode: null, sourceReference: null };
    const sorted = sortHolidays([{ ...base, date: '2026-12-25', name: 'B' }, { ...base, date: '2026-01-01', name: 'A' }]);
    expect(sorted.map((h) => h.date)).toEqual(['2026-01-01', '2026-12-25']);
  });

  it('ano sem feriado: o prazo considera só fim de semana', () => {
    expect(emptyYearText(2027)).toBe('Nenhum feriado cadastrado em 2027: os prazos desse ano consideram só fim de semana.');
  });

  it('valida data do ano mostrado, nome, UF e município', () => {
    expect(Object.keys(validateHolidayForm(EMPTY_HOLIDAY_FORM, 2026)).sort()).toEqual(['date', 'name']);
    expect(validateHolidayForm({ ...EMPTY_HOLIDAY_FORM, date: '2027-01-01', name: 'x' }, 2026).date).toContain('2026');
    expect(validateHolidayForm({ ...EMPTY_HOLIDAY_FORM, date: '2026-12-25', name: 'Natal', scope: 'UF' }, 2026).uf).toBeTruthy();
    expect(validateHolidayForm({ ...EMPTY_HOLIDAY_FORM, date: '2026-12-25', name: 'x', scope: 'CITY', cityCode: '123' }, 2026).cityCode).toBeTruthy();
    expect(validateHolidayForm({ ...EMPTY_HOLIDAY_FORM, date: '2026-12-25', name: 'Natal' }, 2026)).toEqual({});
  });

  it('corpo: nacional sem UF/município; estadual só uf; municipal só cityCode', () => {
    const form = { ...EMPTY_HOLIDAY_FORM, date: '2026-12-25', name: ' Natal ', uf: 'pe', cityCode: '2611606' };
    expect(buildHolidayBody(form)).toEqual({ date: '2026-12-25', scope: 'NATIONAL', uf: null, cityCode: null, name: 'Natal', sourceReference: null });
    expect(buildHolidayBody({ ...form, scope: 'UF' })).toEqual(jasmine.objectContaining({ uf: 'PE', cityCode: null }));
    expect(buildHolidayBody({ ...form, scope: 'CITY' })).toEqual(jasmine.objectContaining({ uf: null, cityCode: '2611606' }));
  });
});
