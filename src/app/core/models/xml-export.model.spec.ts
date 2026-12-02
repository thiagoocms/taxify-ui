import { HttpHeaders, HttpResponse } from '@angular/common/http';
import { filenameFromDisposition, toZipResult } from './xml-export.model';

describe('xml-export.model', () => {
  it('nome do Content-Disposition: com aspas, sem aspas, filename* e vazio', () => {
    expect(filenameFromDisposition('attachment; filename="nfe-11222333000181-20261101-a-20261130.zip"')).toBe('nfe-11222333000181-20261101-a-20261130.zip');
    expect(filenameFromDisposition('attachment; filename=cte-1.zip')).toBe('cte-1.zip');
    expect(filenameFromDisposition("attachment; filename*=UTF-8''nfse-1%20a.zip")).toBe('nfse-1 a.zip');
    expect(filenameFromDisposition(null)).toBeNull();
    expect(filenameFromDisposition('attachment')).toBeNull();
  });

  it('o nome nunca leva pasta', () => {
    expect(filenameFromDisposition('attachment; filename="../../x.zip"')).toBe('x.zip');
  });

  it('cabeçalhos de total: número, ausente vira 0 faltantes e total nulo', () => {
    const headers = new HttpHeaders({ 'X-Export-Total': '5', 'X-Export-Without-Xml': '2' });
    expect(toZipResult(new HttpResponse({ body: new Blob(), headers }))).toEqual(jasmine.objectContaining({ total: 5, withoutXml: 2, filename: null }));
    expect(toZipResult(new HttpResponse({ body: new Blob() }))).toEqual(jasmine.objectContaining({ total: null, withoutXml: 0 }));
  });
});
