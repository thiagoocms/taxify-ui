import { customRangeError, isValidIsoDate, parsePeriodKey, periodRange, toIsoDate } from './period-filter';

describe('period-filter', () => {
  const today = new Date(2026, 10, 28); // 28/11/2026

  it('toIsoDate usa o dia local, com zero à esquerda', () => {
    expect(toIsoDate(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  it('Este mês: do dia 1 até hoje', () => {
    expect(periodRange('current-month', today)).toEqual({ inicio: '2026-11-01', fim: '2026-11-28' });
  });

  it('Mês anterior: o mês fechado, também na virada do ano', () => {
    expect(periodRange('last-month', today)).toEqual({ inicio: '2026-10-01', fim: '2026-10-31' });
    expect(periodRange('last-month', new Date(2026, 0, 10))).toEqual({ inicio: '2025-12-01', fim: '2025-12-31' });
  });

  it('Últimos 90 dias: 90 dias contando hoje', () => {
    expect(periodRange('last-90', today)).toEqual({ inicio: '2026-08-31', fim: '2026-11-28' });
  });

  it('Todo o período: sem datas; Personalizado: null (as datas vêm do usuário)', () => {
    expect(periodRange('all', today)).toEqual({ inicio: '', fim: '' });
    expect(periodRange('custom', today)).toBeNull();
  });

  it('parsePeriodKey: valor desconhecido usa o padrão', () => {
    expect(parsePeriodKey('last-90')).toBe('last-90');
    expect(parsePeriodKey('xyz')).toBe('current-month');
    expect(parsePeriodKey(null)).toBe('current-month');
  });

  it('isValidIsoDate recusa data que não existe', () => {
    expect(isValidIsoDate('2026-02-28')).toBeTrue();
    expect(isValidIsoDate('2026-02-30')).toBeFalse();
    expect(isValidIsoDate('01/11/2026')).toBeFalse();
  });

  it('customRangeError: pontas opcionais, mas válidas e em ordem', () => {
    expect(customRangeError({ inicio: '', fim: '' })).toBeNull();
    expect(customRangeError({ inicio: '2026-10-01', fim: '' })).toBeNull();
    expect(customRangeError({ inicio: '2026-10-10', fim: '2026-10-01' })).toContain('anterior');
    expect(customRangeError({ inicio: '2026-13-01', fim: '' })).toContain('válidas');
  });
});
