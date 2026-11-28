import {
  attemptAdd,
  AttemptConfig,
  counterText,
  DEFAULT_SEPARATORS,
  defaultDuplicateMessage,
  defaultLimitMessage,
  defaultNormalize,
  defaultValidate,
  filterStaticSuggestions,
  foldText,
  hasSeparator,
  splitBySeparators,
  summarizeRejections,
  visibleSuggestions,
} from './chips-input.utils';

const cfopConfig = (over: Partial<AttemptConfig> = {}): AttemptConfig => ({
  normalize: (raw) => raw.replace(/\D/g, ''),
  validate: (v) => (/^\d{4}$/.test(v) ? null : 'CFOP inválido: informe 4 dígitos.'),
  maxItems: null,
  allowDuplicates: false,
  duplicateMessage: (v) => `CFOP ${v} já está no filtro.`,
  limitMessage: (max) => `Limite de ${max} CFOPs no filtro.`,
  ...over,
});

describe('chips-input utils', () => {
  it('splitBySeparators quebra por vírgula, ponto e vírgula, espaço, quebra de linha e tab', () => {
    expect(splitBySeparators('1102, 5102;11 1102\n2102\t3102', DEFAULT_SEPARATORS)).toEqual([
      '1102', '5102', '11', '1102', '2102', '3102',
    ]);
  });

  it('hasSeparator ignora o espaço das pontas', () => {
    expect(hasSeparator(' 1102 ', DEFAULT_SEPARATORS)).toBeFalse();
    expect(hasSeparator('1102 5102', DEFAULT_SEPARATORS)).toBeTrue();
  });

  it('attemptAdd normaliza antes de validar (1.102 vira 1102)', () => {
    expect(attemptAdd('1.102', [], cfopConfig())).toEqual({ok: true, value: '1102'});
  });

  it('attemptAdd recusa inválido, duplicado e limite, nessa ordem', () => {
    expect(attemptAdd('11', [], cfopConfig())).toEqual(jasmine.objectContaining({ok: false, reason: 'invalid'}));
    expect(attemptAdd('1.102', ['1102'], cfopConfig())).toEqual(
      jasmine.objectContaining({reason: 'duplicate', message: 'CFOP 1102 já está no filtro.'}),
    );
    const full = Array.from({length: 20}, (_, i) => String(1000 + i));
    expect(attemptAdd('5102', full, cfopConfig({maxItems: 20}))).toEqual(
      jasmine.objectContaining({reason: 'limit', message: 'Limite de 20 CFOPs no filtro.'}),
    );
    expect(attemptAdd('11', full, cfopConfig({maxItems: 20}))).toEqual(jasmine.objectContaining({reason: 'invalid'}));
  });

  it('attemptAdd aceita duplicado quando allowDuplicates', () => {
    expect(attemptAdd('1102', ['1102'], cfopConfig({allowDuplicates: true}))).toEqual({ok: true, value: '1102'});
  });

  it('padrões: trim, valor vazio inválido e mensagens', () => {
    expect(defaultNormalize('  a ')).toBe('a');
    expect(defaultValidate('')).not.toBeNull();
    expect(defaultValidate('x')).toBeNull();
    expect(defaultDuplicateMessage('x')).toBe('x já foi adicionado.');
    expect(defaultLimitMessage(3)).toBe('Limite de 3 itens.');
  });

  it('summarizeRejections concorda no singular e no plural', () => {
    const r = (value: string, reason: 'invalid' | 'duplicate' | 'limit') => ({raw: value, value, reason, message: ''});
    expect(summarizeRejections([r('11', 'invalid'), r('1102', 'duplicate')])).toBe(
      '2 valores não entraram: 11 (inválido), 1102 (já adicionado)',
    );
    expect(summarizeRejections([r('11', 'invalid')])).toBe('1 valor não entrou: 11 (inválido)');
  });

  it('counterText só aparece com maxItems e pelo menos 1 chip', () => {
    expect(counterText(0, 20)).toBeNull();
    expect(counterText(3, null)).toBeNull();
    expect(counterText(20, 20)).toBe('20 de 20');
  });

  it('foldText tira acento e caixa', () => {
    expect(foldText('Comercialização')).toBe('comercializacao');
  });

  it('filterStaticSuggestions procura em value e label, sem acento', () => {
    const list = [{value: '1102', label: 'Compra para comercialização'}, {value: '5102'}];
    expect(filterStaticSuggestions(list, 'comercializacao').map((s) => s.value)).toEqual(['1102']);
    expect(filterStaticSuggestions(list, '51').map((s) => s.value)).toEqual(['5102']);
  });

  it('visibleSuggestions tira os já adicionados e limita', () => {
    const opts = [{value: '1102'}, {value: '2102'}, {value: '3102'}];
    const norm = (s: string) => s;
    expect(visibleSuggestions(opts, ['1102'], norm, false, 10).map((s) => s.value)).toEqual(['2102', '3102']);
    expect(visibleSuggestions(opts, ['1102'], norm, true, 2).map((s) => s.value)).toEqual(['1102', '2102']);
  });
});
