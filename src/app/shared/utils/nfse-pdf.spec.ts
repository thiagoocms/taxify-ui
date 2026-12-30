import { HttpErrorResponse } from '@angular/common/http';
import { asPdf, nfsePdfErrorText, reportParams } from './nfse-pdf';

const err = (status: number, body: unknown) => new HttpErrorResponse({ status, error: body });

describe('nfse-pdf utils', () => {
  it('usa a message da API quando vier', () => {
    expect(nfsePdfErrorText(err(409, { code: 'error.nfse.pdf.xml.unavailable', message: 'Sem XML.' }))).toBe('Sem XML.');
  });

  it('texto de reserva por code', () => {
    expect(nfsePdfErrorText(err(409, { code: 'error.nfse.pdf.xml.unavailable' }))).toContain('não está guardado');
    expect(nfsePdfErrorText(err(422, { code: 'error.nfse.pdf.unreadable' }))).toContain('não pôde ser lido');
    expect(nfsePdfErrorText(err(400, { code: 'error.nfse.report.period.required' }))).toContain('empresa e o período');
    expect(nfsePdfErrorText(err(429, { code: 'error.nfse.report.busy' }))).toContain('instantes');
    expect(nfsePdfErrorText(err(429, null))).toContain('instantes');
    expect(nfsePdfErrorText(err(0, null))).toContain('Não deu para concluir');
  });

  it('limite de notas usa count e max do topo do corpo', () => {
    expect(nfsePdfErrorText(err(422, { code: 'error.nfse.report.too.large', count: 12000, max: 5000 }))).toBe(
      'São 12.000 notas neste período e o relatório comporta até 5.000. Reduza o período.',
    );
    expect(nfsePdfErrorText(err(422, { code: 'error.nfse.report.too.large' }))).toContain('notas demais');
  });

  it('reportParams exige empresa e as duas datas', () => {
    expect(reportParams('c1', { inicio: '2026-12-01', fim: '2026-12-31' })).toEqual({ companyId: 'c1', inicio: '2026-12-01', fim: '2026-12-31' });
    expect(reportParams(null, { inicio: '2026-12-01', fim: '2026-12-31' })).toBeNull();
    expect(reportParams('c1', { inicio: '', fim: '' })).toBeNull();
  });

  it('asPdf marca o tipo quando falta', () => {
    expect(asPdf(new Blob(['x'])).type).toBe('application/pdf');
  });
});
