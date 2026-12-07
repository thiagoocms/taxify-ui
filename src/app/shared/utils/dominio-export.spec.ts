import { HttpErrorResponse, HttpHeaders, HttpResponse } from '@angular/common/http';
import {
  cfopsWithoutAccumulator,
  dominioButton,
  dominioDisabledReason,
  dominioErrorMessage,
  dominioErrorText,
  dominioExportToast,
  formatAmountText,
  periodDays,
  reasonLabel,
  warningLine,
  toDominioZipResult,
  validateAccumulatorCode,
  validateEntryCfop,
} from './dominio-export';

const ready = { companyId: 'c1', searched: true, loading: false, periodStart: '2026-11-01', periodEnd: '2026-11-30', exporting: false };

describe('dominio-export utils', () => {
  it('conta os dias do período com as duas pontas', () => {
    expect(periodDays('2026-12-01', '2026-12-31')).toBe(31);
    expect(periodDays('2026-11-01', '2026-12-15')).toBe(45);
    expect(periodDays('2026-12-05', '2026-12-01')).toBeNull();
    expect(periodDays('', '2026-12-01')).toBeNull();
  });

  it('desabilita com o motivo certo, na ordem da spec', () => {
    expect(dominioDisabledReason({ ...ready, companyId: null })).toBe('Escolha a empresa para exportar.');
    expect(dominioDisabledReason({ ...ready, searched: false })).toBe('Busque antes de exportar.');
    expect(dominioDisabledReason({ ...ready, periodEnd: '2026-12-15' })).toBe('Escolha um período de até 31 dias.');
    expect(dominioDisabledReason({ ...ready, periodStart: undefined })).toBe('Escolha um período de até 31 dias.');
    expect(dominioDisabledReason({ ...ready, exporting: true })).toBe('Exportando...');
    expect(dominioDisabledReason(ready)).toBeNull();
  });

  it('o botão só aparece com a chave ligada e fora de NFC-e, e não é de escrita', () => {
    const on = { ...ready, enabled: true, invoiceType: 'NFE' };
    expect(dominioButton(on, () => {}).isShow).toBeTrue();
    expect(dominioButton({ ...on, enabled: false }, () => {}).isShow).toBeFalse();
    expect(dominioButton({ ...on, invoiceType: 'NFCE' }, () => {}).isShow).toBeFalse();
    expect(dominioButton(on, () => {}).write).toBeUndefined();
  });

  it('valida o CFOP de entrada (4 dígitos, 1 a 3) e o código do acumulador', () => {
    expect(validateEntryCfop('1556')).toBeNull();
    expect(validateEntryCfop('3102')).toBeNull();
    expect(validateEntryCfop('5102')).not.toBeNull();
    expect(validateEntryCfop('155')).not.toBeNull();
    expect(validateAccumulatorCode('30')).toBeNull();
    expect(validateAccumulatorCode('A1')).not.toBeNull();
    expect(validateAccumulatorCode('12345678901')).not.toBeNull();
  });

  it('destaca os CFOPs sem acumulador e dá texto a todo motivo conhecido', () => {
    const cfops = [
      { cfop: '1556', notes: 1, items: 1, productsAmount: '10', accumulatorCode: null, accumulatorScope: null },
      { cfop: '1102', notes: 1, items: 1, productsAmount: '10', accumulatorCode: '30', accumulatorScope: 'FIRM' as const },
    ];
    expect(cfopsWithoutAccumulator(cfops).map((c) => c.cfop)).toEqual(['1556']);
    for (const r of ['CANCELADA', 'EMISSAO_PROPRIA', 'RESUMO_SEM_XML_COMPLETO', 'SEM_XML', 'DIVERGENTE', 'SEM_REGRA', 'REGRA_INVALIDA', 'SEM_IDDEST', 'SEM_ACUMULADOR', 'XML_ILEGIVEL']) {
      expect(reasonLabel(r)).not.toBe(r);
    }
    expect(reasonLabel('OUTRO')).toBe('OUTRO');
  });

  it('texto dos avisos da prévia', () => {
    expect(warningLine('SOMA_DIFERENTE_VNF', 2)).toContain('soma difere do valor da nota');
    expect(warningLine('NOTA_DIVIDIDA_EM_CFOPS', 2)).toMatch(/^2 nota/);
  });

  it('formata o valor em reais e lê os cabeçalhos do ZIP', () => {
    expect(formatAmountText('1234.5')).toBe('R$ 1.234,50');
    expect(formatAmountText(null)).toBe('R$ 0,00');
    const response = new HttpResponse<Blob>({
      body: new Blob(['x']),
      headers: new HttpHeaders({
        'Content-Disposition': 'attachment; filename="dominio-entradas-1-20261101-a-20261130.zip"',
        'X-Export-Id': 'e1', 'X-Export-Notes': '12', 'X-Export-Items': '40', 'X-Export-Excluded': '3',
      }),
    });
    const result = toDominioZipResult(response);
    expect(result).toEqual(jasmine.objectContaining({ filename: 'dominio-entradas-1-20261101-a-20261130.zip', exportId: 'e1', notes: 12, items: 40, excluded: 3 }));
    expect(dominioExportToast(result).type).toBe('warning');
    expect(dominioExportToast(result).text).toContain('_fora-da-exportacao.csv');
    expect(dominioExportToast({ ...result, excluded: 0 }).type).toBe('success');
  });

  it('o texto do erro usa a message da API, o reserva do code e os números do topo', () => {
    const http = (status: number, body: object) => new HttpErrorResponse({ status, error: body });
    expect(dominioErrorText(http(422, { code: 'error.dominioExport.empty', message: 'Nada aqui.' }))).toBe('Nada aqui.');
    expect(dominioErrorText(http(422, { code: 'error.dominioExport.too.many', total: 5001, limit: 5000 }))).toContain('5.001');
    expect(dominioErrorText(http(409, { code: 'error.dominioExport.accumulator.duplicate' }))).toContain('Já existe');
    expect(dominioErrorText(http(429, {}))).toContain('em andamento');
    expect(dominioErrorText(new HttpErrorResponse({ status: 0 }))).toContain('Tente de novo');
  });

  it('a homologação tem texto fixo, mesmo com outra message do servidor', () => {
    const err = new HttpErrorResponse({ status: 503, error: { code: 'error.dominioExport.layout.notConfigured', message: 'Fale com o administrador.' } });
    expect(dominioErrorText(err)).toBe('A exportação para o Domínio ainda está em homologação: faltam os códigos do leiaute');
  });

  it('lê o erro em blob', async () => {
    const blob = new Blob([JSON.stringify({ code: 'error.dominioExport.empty' })], { type: 'application/json' });
    const err = new HttpErrorResponse({ status: 422, error: blob });
    expect(await dominioErrorMessage(err)).toContain('Nenhuma nota de entrada');
  });
});
