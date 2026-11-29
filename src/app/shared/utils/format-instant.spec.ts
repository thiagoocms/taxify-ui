import { formatInstant } from './format';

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
