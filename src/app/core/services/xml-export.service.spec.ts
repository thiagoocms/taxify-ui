import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { ExportLimitsService } from './export-limits.service';
import { FiscalXmlService } from './fiscal-xml.service';
import { ServiceInvoiceService } from './service-invoice.service';
import { TransportDocumentService } from './transport-document.service';

describe('serviços da exportação de XML (F-EXZ-01)', () => {
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('NF-e: POST /integrations/xmls/zip com o corpo da lista, sem a paginação, em blob com a resposta completa', () => {
    TestBed.inject(FiscalXmlService)
      .exportZip({ companyId: 'c1', documentTypes: ['NFE'], direction: 'OUTBOUND', cfops: ['5102'], pagination: { page: 3, size: 10 } })
      .subscribe((response) => expect(response.headers.get('X-Export-Total')).toBe('2'));
    const req = controller.expectOne(`${environment.apiUrl}/integrations/xmls/zip`);
    expect(req.request.method).toBe('POST');
    expect(req.request.responseType).toBe('blob');
    expect(req.request.body).toEqual({ companyId: 'c1', documentTypes: ['NFE'], direction: 'OUTBOUND', cfops: ['5102'] });
    req.flush(new Blob([]), { headers: { 'X-Export-Total': '2' } });
  });

  it('CT-e: GET /transport-documents/zip com os mesmos parâmetros do list, sem page, size e sort', () => {
    TestBed.inject(TransportDocumentService)
      .exportZip({ companyId: 'c1', issuedFrom: '2026-11-01', issuedTo: '2026-11-30', roles: ['TAKER', 'ISSUER'], status: 'CANCELED', nfeAccessKey: ' 1 ', search: ' alfa ' })
      .subscribe();
    const req = controller.expectOne((r) => r.url === `${environment.apiUrl}/transport-documents/zip`);
    expect(req.request.responseType).toBe('blob');
    expect(req.request.params.keys().sort()).toEqual(['companyId', 'issuedFrom', 'issuedTo', 'nfeAccessKey', 'roles', 'search', 'status']);
    expect(req.request.params.getAll('roles')).toEqual(['TAKER', 'ISSUER']);
    expect(req.request.params.get('search')).toBe('alfa');
    req.flush(new Blob([]));
  });

  it('NFS-e: POST /notas-servico/zip sem page e size', () => {
    TestBed.inject(ServiceInvoiceService)
      .exportZip({ companyId: 'c1', direction: 'TOMADA', somenteComRetencao: true, page: 2, size: 50 })
      .subscribe();
    const req = controller.expectOne(`${environment.apiUrl}/notas-servico/zip`);
    expect(req.request.body).toEqual({ companyId: 'c1', direction: 'TOMADA', somenteComRetencao: true });
    req.flush(new Blob([]));
  });

  it('limites: lê uma vez só por sessão', () => {
    const limits = TestBed.inject(ExportLimitsService);
    expect(limits.maxDocuments()).toBeNull();
    limits.load();
    limits.load();
    controller.expectOne(`${environment.apiUrl}/exports/xml/limits`).flush({ maxDocuments: 5000 });
    limits.load();
    expect(limits.maxDocuments()).toBe(5000);
  });

  it('limites: se a leitura falhar, não bloqueia e tenta de novo na próxima tela', () => {
    const limits = TestBed.inject(ExportLimitsService);
    limits.load();
    controller.expectOne(`${environment.apiUrl}/exports/xml/limits`).flush({}, { status: 500, statusText: 'x' });
    expect(limits.maxDocuments()).toBeNull();
    limits.load();
    controller.expectOne(`${environment.apiUrl}/exports/xml/limits`).flush({ maxDocuments: 10 });
    expect(limits.maxDocuments()).toBe(10);
  });
});
