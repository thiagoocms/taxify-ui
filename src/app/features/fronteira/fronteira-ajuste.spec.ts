import { HttpErrorResponse } from '@angular/common/http';
import { FronteiraAjuste, FronteiraAjusteEvento, FronteiraItemCalcDTO, FronteiraNoteCalcDTO } from '../../core/models/fronteira.model';
import {
  acaoLabel, ajusteErrorText, ajusteSelo, ajustesResumoText, ajustesTotais, calculoMudouText, canAdjustItem, canAdjustNote,
  eventoValorText, noteCalculado, noteSelo, parseAjusteValor, validateAjuste, versaoAtualOf,
} from './fronteira-ajuste';

const ajuste = (over: Partial<FronteiraAjuste> = {}): FronteiraAjuste => ({
  id: 'a1', versao: 0, nivel: 'NOTA', numeroItem: null, modo: 'ZERAR', valorAjustado: 0, valorCalculadoNoAjuste: 550, valorCalculadoAtual: 550,
  calculoMudou: false, selo: 'Zerado manualmente', motivo: 'Benefício fiscal (fictício)', criadoPor: 'Fiscal Um', criadoEm: '', ajustadoPor: 'Fiscal Um', ajustadoEm: '', ...over,
});

/** Intl usa espaço sem quebra depois de R$. */
const n = (text: string | null): string => (text ?? '').replace(/\u00a0/g, ' ');
const err = (status: number, body: object) => new HttpErrorResponse({ status, error: body });

describe('fronteira ajuste: valor digitado', () => {
  it('reads pt-BR and plain decimals', () => {
    expect(parseAjusteValor('1.234,56')).toBe(1234.56);
    expect(parseAjusteValor('R$ 40,5')).toBe(40.5);
    expect(parseAjusteValor('40.50')).toBe(40.5);
    expect(parseAjusteValor('1.234')).toBe(1234);
    expect(parseAjusteValor('0')).toBe(0);
    expect(parseAjusteValor('999999999,99')).toBe(999999999.99);
  });

  it('refuses negative, 3 decimals, junk, empty and above the limit', () => {
    for (const bad of ['-1', '10,005', 'abc', '', '  ', '1.000.000.000,00', '1,2,3']) {
      expect(parseAjusteValor(bad)).withContext(bad).toBeNull();
    }
  });
});

describe('fronteira ajuste: formulário', () => {
  const motivo = 'Benefício fiscal: crédito presumido';
  it('ZERAR needs only the reason (10 to 500 after trim)', () => {
    expect(validateAjuste('ZERAR', '', motivo)).toEqual({});
    expect(validateAjuste('ZERAR', '', '   curto  ').motivo).toBeTruthy();
    expect(validateAjuste('ZERAR', '', 'x'.repeat(501)).motivo).toBeTruthy();
    expect(validateAjuste('ZERAR', '', 'x'.repeat(500))).toEqual({});
  });

  it('VALOR needs a valid value', () => {
    expect(validateAjuste('VALOR', '', motivo).valor).toBeTruthy();
    expect(validateAjuste('VALOR', '40,00', motivo)).toEqual({});
  });
});

describe('fronteira ajuste: textos de erro', () => {
  it('picks the not.allowed text by motivo, ignoring the generic message', () => {
    const body = (motivo: string) => err(409, { code: 'error.fronteira.adjustment.not.allowed', message: 'genérica', motivo });
    expect(ajusteErrorText(body('NOTA_CANCELADA'))).toContain('cancelada');
    expect(ajusteErrorText(body('SEM_CALCULO'))).toContain('sem cálculo');
    expect(ajusteErrorText(body('SEM_REGRA'))).toContain('sem regra');
  });

  it('picks the level.conflict text by nivelExistente', () => {
    const e = (nivelExistente: string) => err(409, { code: 'error.fronteira.adjustment.level.conflict', message: 'genérica', nivelExistente });
    expect(ajusteErrorText(e('ITEM'))).toContain('em itens');
    expect(ajusteErrorText(e('NOTA'))).toContain('na nota');
  });

  it('uses the API message for field errors and the pt fallback without it', () => {
    expect(ajusteErrorText(err(400, { code: 'error.fronteira.adjustment.same.value', message: 'Texto da API' }))).toBe('Texto da API');
    expect(ajusteErrorText(err(400, { code: 'error.fronteira.adjustment.reason.required' }))).toContain('10 a 500');
  });

  it('reads versaoAtual at the top of the body', () => {
    expect(versaoAtualOf(err(409, { versaoAtual: 3 }))).toBe(3);
    expect(versaoAtualOf(err(409, { versaoAtual: null }))).toBeNull();
    expect(versaoAtualOf(err(409, {}))).toBeUndefined();
  });
});

describe('fronteira ajuste: exibição', () => {
  it('names the badge by the adjusted value', () => {
    expect(ajusteSelo({ valorAjustado: 0, selo: '' })).toBe('Zerado manualmente');
    expect(ajusteSelo({ valorAjustado: 40, selo: '' })).toBe('Ajustado manualmente');
    expect(ajusteSelo(ajuste())).toBe('Zerado manualmente');
  });

  it('builds the row badge, with item count when only items are adjusted', () => {
    const base = { valor: 0, minimo: 0, maximo: 0, conferido: true, semRegra: false, itens: [] } as FronteiraNoteCalcDTO;
    expect(noteSelo(base)).toBeNull();
    expect(noteSelo({ ...base, ajustado: true, selo: 'Ajustado manualmente · 1 item', itensAjustados: 1 })).toBe('Ajustado manualmente · 1 item');
    expect(noteSelo({ ...base, ajustado: true, itensAjustados: 2 })).toBe('Ajustado manualmente · 2 itens');
    expect(noteSelo({ ...base, ajuste: ajuste() })).toBe('Zerado manualmente');
  });

  it('warns that the calculation changed, or that the rule is gone', () => {
    expect(calculoMudouText(ajuste())).toBeNull();
    expect(n(calculoMudouText(ajuste({ calculoMudou: true, valorCalculadoAtual: 560 })))).toBe('O cálculo mudou desde o ajuste: era R$ 550,00, agora R$ 560,00.');
    expect(calculoMudouText(ajuste({ calculoMudou: true, valorCalculadoAtual: null }))).toContain('agora sem regra');
  });

  it('summarizes the month (CT-03) and sums both blocks', () => {
    const linhas = { notas: 2, itens: 1, icmsCalculadoOriginal: 850, icmsAjustado: 240, diferenca: -610, calculoMudou: 0 };
    const zero = { notas: 0, itens: 0, icmsCalculadoOriginal: 0, icmsAjustado: 0, diferenca: 0, calculoMudou: 0 };
    expect(n(ajustesResumoText(linhas))).toBe('2 nota(s) · 1 item · cálculo R$ 850,00 → ajustado R$ 240,00 (−R$ 610,00)');
    expect(ajustesTotais({ linhas, semCobranca: zero })?.diferenca).toBe(-610);
    expect(ajustesTotais({ linhas: zero, semCobranca: zero })).toBeNull();
    expect(ajustesTotais(null)).toBeNull();
  });

  it('formats history events, handling the null adjusted value of DESFEITO', () => {
    const e = (over: Partial<FronteiraAjusteEvento>) => ({ acao: 'CRIADO', valorCalculado: 550, valorAjustado: 0, valorAjustadoAnterior: null, ...over }) as FronteiraAjusteEvento;
    expect(n(eventoValorText(e({ acao: 'DESFEITO', valorAjustado: null, valorAjustadoAnterior: 0 })))).toBe('R$ 0,00 removido · volta ao cálculo R$ 550,00');
    expect(n(eventoValorText(e({ acao: 'ALTERADO', valorAjustadoAnterior: 0, valorAjustado: 40 })))).toBe('R$ 0,00 → R$ 40,00');
    expect(n(eventoValorText(e({})))).toBe('cálculo R$ 550,00 → R$ 0,00');
    expect(acaoLabel('DESFEITO')).toBe('Desfeito');
  });

  it('decides when the buttons make sense', () => {
    const note = { valor: 10, minimo: 10, maximo: 10, conferido: true, semRegra: false, itens: [{}] } as FronteiraNoteCalcDTO;
    expect(canAdjustNote(note)).toBeTrue();
    expect(canAdjustNote(note, true)).toBeFalse();
    expect(canAdjustNote({ ...note, semRegra: true })).toBeFalse();
    expect(canAdjustNote({ ...note, semRegra: true, ajuste: ajuste() })).toBeTrue();
    expect(canAdjustNote(null)).toBeFalse();
    expect(canAdjustItem({ tratamento: 'SEM_REGRA' } as FronteiraItemCalcDTO)).toBeFalse();
    expect(canAdjustItem({ tratamento: 'ST' } as FronteiraItemCalcDTO)).toBeTrue();
  });

  it('uses the original calculation field, falling back to the value without adjustment', () => {
    expect(noteCalculado({ valor: 0, valorCalculado: 550, semRegra: false } as FronteiraNoteCalcDTO)).toBe(550);
    expect(noteCalculado({ valor: 12, semRegra: false } as FronteiraNoteCalcDTO)).toBe(12);
    expect(noteCalculado({ valor: 0, semRegra: true } as FronteiraNoteCalcDTO)).toBeNull();
  });
});
