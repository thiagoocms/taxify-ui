import { contextCompanyName, contextPeriodText, contextSummary } from './work-context-display';

describe('work-context-display', () => {
  it('CT-36: nome com 60 caracteres vira 32 mais reticências', () => {
    const name = 'A'.repeat(60);
    expect(contextCompanyName(name)).toBe(`${'A'.repeat(32)}…`);
    expect(contextCompanyName('ALFA COMERCIO LTDA')).toBe('ALFA COMERCIO LTDA');
    expect(contextCompanyName(null)).toBe('');
  });

  it('o resumo lido pelo leitor de tela cita só o que existe', () => {
    expect(contextSummary('ALFA COMERCIO LTDA', { kind: 'month', month: '2026-10' })).toBe('Empresa ALFA COMERCIO LTDA, período outubro de 2026');
    expect(contextSummary('ALFA COMERCIO LTDA', null)).toBe('Empresa ALFA COMERCIO LTDA');
    expect(contextSummary(null, { kind: 'preset', preset: 'all' })).toBe('período todo o período');
    expect(contextPeriodText(null)).toBe('');
  });
});
