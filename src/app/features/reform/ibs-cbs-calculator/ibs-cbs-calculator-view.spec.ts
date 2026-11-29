import { HttpErrorResponse } from '@angular/common/http';
import { IbsCbsRateDTO } from '../../../core/models/ibs-cbs-rate.model';
import { IbsCbsSimulationDTO } from '../../../core/models/ibs-cbs-simulation.model';
import {
  amountError,
  buildRequest,
  classCodeError,
  dateWithinYear,
  defaultYear,
  digitsOnly,
  formatRate4,
  httpsLink,
  maskAmountInput,
  memoryText,
  ncmError,
  parseAmount,
  pasteAmountText,
  periodLabel,
  periodStartInYear,
  reasonTexts,
  resultBadge,
  simulationErrorView,
  splitWarnings,
  yearBounds,
  yearOptions,
} from './ibs-cbs-calculator-view';

function simulation(overrides: Partial<IbsCbsSimulationDTO> = {}): IbsCbsSimulationDTO {
  return {
    year: 2026,
    amount: 1000,
    classCode: '200010',
    ncm: null,
    operationDate: '2026-03-10',
    outcome: 'CALCULATED',
    reasons: [],
    resultType: 'OFFICIAL',
    rate: null,
    classification: null,
    ncmInfo: null,
    taxes: [],
    totals: null,
    calculationSteps: [
      { order: 2, label: 'CBS', formula: '1.000,00 × 0,9000% × (1 − 60,0000%) = 1.000,00 × 0,3600%', value: 'R$ 3,60' },
      { order: 1, label: 'Base de cálculo', formula: 'Valor informado', value: 'R$ 1.000,00' },
    ],
    warnings: [
      { code: 'TEST_YEAR', text: '2026 é ano de teste.' },
      { code: 'SIMULATION_ONLY', text: 'Simulação: não considera Imposto Seletivo.' },
    ],
    calculatedAt: '2026-11-28T10:15:00-03:00',
    ...overrides,
  };
}

function httpError(status: number, body: object | null): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: body });
}

describe('entrada da Calculadora', () => {
  it('máscara de moeda: os dígitos entram pela direita, sem zeros à esquerda', () => {
    expect(maskAmountInput('')).toBe('');
    expect(maskAmountInput('1')).toBe('0,01');
    expect(maskAmountInput('123')).toBe('1,23');
    expect(maskAmountInput('123456')).toBe('1.234,56');
    expect(maskAmountInput('1.234,56a')).toBe('1.234,56');
    expect(maskAmountInput('0,05')).toBe('0,05');
    expect(maskAmountInput('99999999999999')).toBe('9.999.999.999,99');
  });

  it('parseAmount lê o texto digitado e recusa o que não é valor', () => {
    expect(parseAmount('1.234,56')).toBe(1234.56);
    expect(parseAmount('12,5')).toBe(12.5);
    expect(parseAmount('1000')).toBe(1000);
    expect(parseAmount('10,005')).toBeNull();
    expect(parseAmount('1.23,45')).toBeNull();
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
  });

  it('colagem: leitura estrita, nunca centavos; mais de 2 casas é recusada no campo', () => {
    expect(pasteAmountText('1.000,5')).toBe('1.000,50');
    expect(pasteAmountText('1000')).toBe('1.000,00');
    expect(pasteAmountText(' R$ 1.234,56 ')).toBe('1.234,56');
    expect(pasteAmountText('10,005')).toBe('10,005');
    expect(amountError(pasteAmountText('10,005'))).toContain('2 casas');
    expect(pasteAmountText('0')).toBe('0');
    expect(amountError(pasteAmountText('abc'))).not.toBeNull();
  });

  it('validação do valor, cClassTrib e NCM (o backend confere de novo)', () => {
    expect(amountError('')).toContain('Valor inválido');
    expect(amountError('0,00')).toContain('Valor inválido');
    expect(amountError('0,01')).toBeNull();
    expect(classCodeError('')).toBeNull();
    expect(classCodeError('20001')).toBe('cClassTrib inválido: informe 6 dígitos.');
    expect(classCodeError('200010')).toBeNull();
    expect(ncmError('1006302')).toBe('NCM inválido: informe 8 dígitos.');
    expect(ncmError('10063021')).toBeNull();
  });

  it('digitsOnly tira pontos e corta no tamanho (NCM colado com pontos)', () => {
    expect(digitsOnly('1006.30.21', 8)).toBe('10063021');
    expect(digitsOnly('1234567890', 6)).toBe('123456');
  });

  it('buildRequest manda vazio como nulo e o valor como número', () => {
    expect(buildRequest({ year: '2026', amount: '1.000,00', classCode: '', ncm: '10063021', operationDate: '' })).toEqual({
      year: 2026,
      amount: 1000,
      classCode: null,
      ncm: '10063021',
      operationDate: null,
    });
    expect(buildRequest({ year: '2026', amount: '', classCode: '', ncm: '', operationDate: '' })).toBeNull();
  });

  it('anos: cadastrados com o status; sem resposta, a faixa do backend; ano inicial', () => {
    const rates = [
      { year: 2026, status: 'LAW' },
      { year: 2027, status: 'ESTIMATE' },
    ] as IbsCbsRateDTO[];
    const options = yearOptions(rates);
    expect(options.map((option) => option.label)).toEqual(['2026 (Lei)', '2027 (Estimativa)']);
    const fallback = yearOptions(null);
    expect(fallback.length).toBe(15);
    expect(fallback[0].value).toBe('2026');
    expect(defaultYear(options, 2026)).toBe('2026');
    expect(defaultYear(options, 2025)).toBe('2026');
    expect(defaultYear(options, 2030)).toBe('2027');
  });

  it('a data só vale dentro do ano; limites do campo de data', () => {
    expect(dateWithinYear('2026-03-10', '2026')).toBe('2026-03-10');
    expect(dateWithinYear('2026-03-10', '2027')).toBe('');
    expect(dateWithinYear('', '2027')).toBe('');
    expect(yearBounds('2027')).toEqual({ min: '2027-01-01', max: '2027-12-31' });
  });
});

describe('exibição do resultado', () => {
  it('formata alíquota com 4 casas e vírgula; nulo vira traço', () => {
    expect(formatRate4(0.9)).toBe('0,9000%');
    expect(formatRate4(60)).toBe('60,0000%');
    expect(formatRate4(0)).toBe('0,0000%');
    expect(formatRate4(null)).toBe('—');
  });

  it('selo: Oficial, Referência e sem selo quando não calculou', () => {
    expect(resultBadge(simulation())?.label).toBe('Oficial');
    expect(resultBadge(simulation({ resultType: 'REFERENCE' }))).toEqual(
      jasmine.objectContaining({ label: 'Referência', tone: 'warn' }),
    );
    expect(resultBadge(simulation({ outcome: 'NOT_CALCULATED', resultType: null }))).toBeNull();
  });

  it('motivos: o texto do backend; sem texto, o de reserva', () => {
    expect(reasonTexts(simulation({ outcome: 'NOT_CALCULATED', reasons: [{ code: 'CLASS_TABLE_MISSING', text: 'Tabela ausente.' }] }))).toEqual([
      'Tabela ausente.',
    ]);
    expect(reasonTexts(simulation({ outcome: 'NOT_CALCULATED', reasons: [] }))).toEqual(['Não foi possível calcular esta simulação.']);
  });

  it('o aviso fixo SIMULATION_ONLY vai para o rodapé; os outros mantêm a ordem', () => {
    expect(splitWarnings(simulation())).toEqual({
      main: ['2026 é ano de teste.'],
      footnote: 'Simulação: não considera Imposto Seletivo.',
    });
  });

  it('memória para copiar: selo, passos em ordem e avisos, com os textos do backend', () => {
    const text = memoryText(simulation());
    expect(text.split('\n')).toEqual([
      'Simulação IBS/CBS 2026 - resultado oficial',
      '1. Base de cálculo: Valor informado · R$ 1.000,00',
      '2. CBS: 1.000,00 × 0,9000% × (1 − 60,0000%) = 1.000,00 × 0,3600% → R$ 3,60',
      'Aviso: 2026 é ano de teste.',
      'Aviso: Simulação: não considera Imposto Seletivo.',
    ]);
  });

  it('memória de uma simulação de referência diz "referência"; sem cálculo traz o motivo', () => {
    expect(memoryText(simulation({ resultType: 'REFERENCE' })).split('\n')[0]).toBe('Simulação IBS/CBS 2026 - resultado referência');
    const none = memoryText(
      simulation({ outcome: 'NOT_CALCULATED', resultType: null, reasons: [{ code: 'CLASS_CODE_UNKNOWN', text: 'cClassTrib 999999 não existe.' }] }),
    );
    expect(none).toContain('Simulação IBS/CBS 2026 - não calculada');
    expect(none).toContain('Motivo: cClassTrib 999999 não existe.');
  });

  it('memória sem cálculo não repete o motivo que já é um passo; sem passo, ele entra', () => {
    const reason = { code: 'CLASS_CODE_UNKNOWN', text: 'cClassTrib 999999 não existe na tabela TESTE v1.' };
    const withStep = memoryText(
      simulation({
        outcome: 'NOT_CALCULATED', resultType: null, reasons: [reason],
        calculationSteps: [{ order: 3, label: 'Classificação', formula: reason.text, value: 'não calculado' }],
      }),
    );
    expect(withStep).not.toContain('Motivo:');
    expect(withStep).toContain('3. Classificação: cClassTrib 999999 não existe na tabela TESTE v1. · não calculado');
  });

  it('link só https', () => {
    expect(httpsLink('https://www.planalto.gov.br/x')).toBe('https://www.planalto.gov.br/x');
    expect(httpsLink('javascript:alert(1)')).toBeNull();
    expect(httpsLink('http://x.test')).toBeNull();
    expect(httpsLink(null)).toBeNull();
  });
});

describe('linhas do ano (400 date.required)', () => {
  const period = { validFrom: '2026-01-01', validTo: '2026-06-30', cst: '200', ibsReduction: 40, cbsReduction: 60 };

  it('texto da linha com vigência, CST e reduções', () => {
    expect(periodLabel(period)).toBe('01/01/2026 a 30/06/2026 · CST 200 · redução IBS 40,0000% · redução CBS 60,0000%');
    expect(periodLabel({ ...period, validTo: null })).toContain('sem data final');
  });

  it('data sugerida: o início da vigência dentro do ano', () => {
    expect(periodStartInYear({ ...period, validFrom: '2026-07-01' }, '2026')).toBe('2026-07-01');
    expect(periodStartInYear({ ...period, validFrom: '2025-01-01' }, '2026')).toBe('2026-01-01');
  });
});

describe('erro da API em visão da tela', () => {
  it('400 de campo: message da API e o campo do invalidField', () => {
    const view = simulationErrorView(
      httpError(400, { status: 400, code: 'error.reform.simulation.amount.invalid', message: 'Valor inválido do servidor.', invalidField: 'amount' }),
    );
    expect(view).toEqual({ kind: 'field', message: 'Valor inválido do servidor.', fields: ['amount'], periods: [] });
  });

  it('sem message, usa o texto de reserva por code', () => {
    const view = simulationErrorView(httpError(400, { code: 'error.reform.simulation.ncm.invalid', invalidField: 'ncm' }));
    expect(view.message).toBe('NCM inválido: informe 8 dígitos.');
    expect(view.fields).toEqual(['ncm']);
  });

  it('code.required marca os dois códigos', () => {
    const view = simulationErrorView(httpError(400, { code: 'error.reform.simulation.code.required' }));
    expect(view.fields).toEqual(['classCode', 'ncm']);
  });

  it('date.required traz as linhas do ano do topo do corpo', () => {
    const periods = [{ validFrom: '2026-01-01', validTo: '2026-06-30', cst: '200', ibsReduction: 40, cbsReduction: 60 }];
    const view = simulationErrorView(httpError(400, { code: 'error.reform.simulation.date.required', message: 'Informe a data.', periods }));
    expect(view.kind).toBe('dateRequired');
    expect(view.fields).toEqual(['operationDate']);
    expect(view.periods).toEqual(periods);
  });

  it('404 de recurso desligado', () => {
    expect(simulationErrorView(httpError(404, { code: 'error.reform.simulation.disabled' })).kind).toBe('disabled');
  });

  it('erro de rede ou 5xx: genérico, com a message quando vier', () => {
    expect(simulationErrorView(httpError(0, null))).toEqual(
      jasmine.objectContaining({ kind: 'generic', message: 'Não foi possível calcular agora. Tente de novo.' }),
    );
    expect(simulationErrorView(httpError(500, { message: 'Falhou.' })).message).toBe('Falhou.');
  });
});
