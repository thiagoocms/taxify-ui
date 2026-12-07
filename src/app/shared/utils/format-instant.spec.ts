import { formatInstant, formatLocalDate, formatLocalDateTime, formatLocalDayMonthTime, formatLocalMonthYear, formatLocalTime } from './format';

describe('formatInstant', () => {
  it('converte o instante para o horário de Recife', () => {
    expect(formatInstant('2026-11-30T17:30:00Z')).toBe('30/11/2026 14:30');
    expect(formatInstant('2026-11-30T14:30:00-03:00')).toBe('30/11/2026 14:30');
    expect(formatInstant('2026-12-01T01:00:00Z')).toBe('30/11/2026 22:00');
  });

  it('sem fuso já é horário de Recife; vazio vira traço', () => {
    expect(formatInstant('2026-11-30T14:30:00')).toBe('30/11/2026 14:30');
    expect(formatInstant(null)).toBe('—');
  });
});

describe('formatadores de data/hora em Recife', () => {
  it('campo com offset: -03:00 mantém a hora; UTC converte', () => {
    expect(formatLocalDateTime('2026-12-07T10:35:00-03:00')).toBe('07/12/2026 10:35');
    expect(formatLocalDateTime('2026-12-07T13:35:00Z')).toBe('07/12/2026 10:35');
    expect(formatLocalDateTime('2026-12-07T13:35:00+00:00')).toBe('07/12/2026 10:35');
  });

  it('campo sem offset (SOURCE): exibe como está, sem conversão', () => {
    expect(formatLocalDateTime('2026-12-07T10:35:00')).toBe('07/12/2026 10:35');
    expect(formatLocalDateTime('2026-12-07T23:59:00')).toBe('07/12/2026 23:59');
  });

  it('virada de dia: instante UTC de madrugada cai no dia anterior em Recife', () => {
    expect(formatLocalDateTime('2026-12-08T01:30:00Z')).toBe('07/12/2026 22:30');
    expect(formatLocalDate('2026-12-08T01:30:00Z')).toBe('07/12/2026');
    expect(formatLocalDate('2026-12-08T01:30:00')).toBe('08/12/2026');
  });

  it('data pura não muda de dia e hora/dia-mês saem no mesmo fuso', () => {
    expect(formatLocalDate('2026-12-09')).toBe('09/12/2026');
    expect(formatLocalTime('2026-12-08T01:30:00Z')).toBe('22:30');
    expect(formatLocalDayMonthTime('2026-12-08T01:30:00Z')).toBe('07/12 22:30');
    expect(formatLocalMonthYear('2026-12-01')).toBe('12/2026');
    expect(formatLocalDateTime(null)).toBe('—');
  });
});
