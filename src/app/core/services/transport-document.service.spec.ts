import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { TransportDocumentService } from './transport-document.service';

describe('TransportDocumentService', () => {
  let service: TransportDocumentService;
  let controller: HttpTestingController;
  const base = `${environment.apiUrl}/transport-documents`;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(TransportDocumentService);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('lista: empresa, datas, página (0) e tamanho sempre; o resto só quando informado', () => {
    service.list({ companyId: 'c1', issuedFrom: '2026-11-01', issuedTo: '2026-11-28', page: 0, size: 20 }).subscribe();
    const minimal = controller.expectOne((r) => r.url === base);
    expect(minimal.request.params.keys().sort()).toEqual(['companyId', 'issuedFrom', 'issuedTo', 'page', 'size']);
    expect(minimal.request.params.get('page')).toBe('0');
    minimal.flush({});
  });

  it('lista: papéis repetidos, situação, chave, busca sem espaços nas pontas e ordenação', () => {
    service
      .list({
        companyId: 'c1',
        issuedFrom: '2026-11-01',
        issuedTo: '2026-11-28',
        roles: ['TAKER', 'ISSUER'],
        status: 'CANCELED',
        nfeAccessKey: ' ' + '1'.repeat(44) + ' ',
        search: '  alfa ',
        page: 2,
        size: 20,
        sort: 'serviceTotal,desc',
        source: 'SEFAZ_DFE',
      })
      .subscribe();
    const req = controller.expectOne((r) => r.url === base);
    expect(req.request.params.getAll('roles')).toEqual(['TAKER', 'ISSUER']);
    expect(req.request.params.get('status')).toBe('CANCELED');
    expect(req.request.params.get('source')).toBe('SEFAZ_DFE');
    expect(req.request.params.get('nfeAccessKey')).toBe('1'.repeat(44));
    expect(req.request.params.get('search')).toBe('alfa');
    expect(req.request.params.get('sort')).toBe('serviceTotal,desc');
    expect(req.request.params.get('page')).toBe('2');
    req.flush({});
  });

  it('lista: busca em branco e papéis vazios não vão na query', () => {
    service.list({ companyId: 'c1', issuedFrom: 'a', issuedTo: 'b', roles: [], search: '   ', nfeAccessKey: '', page: 0, size: 20 }).subscribe();
    const req = controller.expectOne((r) => r.url === base);
    expect(req.request.params.has('roles')).toBeFalse();
    expect(req.request.params.has('search')).toBeFalse();
    expect(req.request.params.has('nfeAccessKey')).toBeFalse();
    req.flush({});
  });

  it('detalhe e CT-e da nota usam as rotas da spec', () => {
    service.getById('t1').subscribe();
    controller.expectOne(`${base}/t1`).flush({});
    service.ofNote('n1').subscribe();
    controller.expectOne(`${environment.apiUrl}/integrations/xmls/n1/transport-documents`).flush([]);
  });
});
