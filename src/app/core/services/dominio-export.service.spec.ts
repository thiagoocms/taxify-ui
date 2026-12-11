import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { DominioExportService, toDominioFilter } from './dominio-export.service';

describe('DominioExportService', () => {
  let service: DominioExportService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(DominioExportService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('começa desligado e lê a chave uma vez só', () => {
    expect(service.settings().enabled).toBeFalse();
    service.loadSettings();
    service.loadSettings();
    http.expectOne((r) => r.url.endsWith('/dominio-exports/settings')).flush({ enabled: true, maxDocuments: 5000, accumulatorRequired: true });
    expect(service.settings().enabled).toBeTrue();
  });

  it('falha na leitura mantém desligado e deixa tentar de novo', () => {
    service.loadSettings();
    http.expectOne((r) => r.url.endsWith('/settings')).flush({}, { status: 404, statusText: 'Not Found' });
    expect(service.settings().enabled).toBeFalse();
    service.loadSettings();
    http.expectOne((r) => r.url.endsWith('/settings')).flush({ enabled: false });
  });

  it('o corpo da exportação leva o filtro da lista sem tipo nem paginação', () => {
    const body = toDominioFilter(
      { companyId: 'c1', dataEmissaoInicio: '2026-11-01', dataEmissaoFim: '2026-11-30', cfops: ['5102'], documentTypes: ['NFE'], pagination: { page: 2, size: 10 } } as never,
      true,
    );
    expect(body).toEqual(jasmine.objectContaining({ companyId: 'c1', cfops: ['5102'], includeDivergent: true }));
    expect('documentTypes' in body).toBeFalse();
    expect('pagination' in body).toBeFalse();
  });

  it('prévia e exportação são POST com o mesmo corpo; a exportação pede blob e a resposta inteira', () => {
    const filter = toDominioFilter({ companyId: 'c1', dataEmissaoInicio: '2026-11-01', dataEmissaoFim: '2026-11-30' }, false);
    service.preview(filter).subscribe();
    const preview = http.expectOne((r) => r.url.endsWith('/dominio-exports/preview'));
    expect(preview.request.method).toBe('POST');
    expect(preview.request.body).toEqual(filter);
    preview.flush({});

    service.export(filter).subscribe();
    const exp = http.expectOne((r) => r.url.endsWith('/dominio-exports'));
    expect(exp.request.method).toBe('POST');
    expect(exp.request.responseType).toBe('blob');
    exp.flush(new Blob());
  });

  it('histórico usa companyId, page (base 0) e size', () => {
    service.history('c1', 0, 10).subscribe();
    const req = http.expectOne((r) => r.url.endsWith('/dominio-exports'));
    expect(req.request.params.get('companyId')).toBe('c1');
    expect(req.request.params.get('page')).toBe('0');
    expect(req.request.params.get('size')).toBe('10');
    req.flush({ content: [] });
  });

  it('acumuladores: lista com e sem empresa, cria, edita e exclui', () => {
    service.accumulators('c1').subscribe();
    const one = http.expectOne((r) => r.url.endsWith('/accumulators'));
    expect(one.request.params.get('companyId')).toBe('c1');
    one.flush([]);
    service.accumulators().subscribe();
    const all = http.expectOne((r) => r.url.endsWith('/accumulators'));
    expect(all.request.params.has('companyId')).toBeFalse();
    all.flush([]);

    service.createAccumulator({ companyId: null, entryCfop: '1556', accumulatorCode: '12' }).subscribe();
    const post = http.expectOne((r) => r.url.endsWith('/accumulators') && r.method === 'POST');
    expect(post.request.body).toEqual({ companyId: null, entryCfop: '1556', accumulatorCode: '12' });
    post.flush({});

    service.updateAccumulator('a1', '15').subscribe();
    const put = http.expectOne((r) => r.url.endsWith('/accumulators/a1'));
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ accumulatorCode: '15' });
    put.flush({});

    service.deleteAccumulator('a1').subscribe();
    const del = http.expectOne((r) => r.url.endsWith('/accumulators/a1') && r.method === 'DELETE');
    del.flush(null);
  });

  it('prévia XML manda o filtro com page/size (página começa em 0)', () => {
    const filter = { companyId: 'c1', dataEmissaoInicio: '2026-11-01', dataEmissaoFim: '2026-11-30', includeDivergent: false };
    service.xmlPreview(filter, 0, 50).subscribe();
    const req = http.expectOne((r) => r.url.endsWith('/dominio-exports/xml/preview'));
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ ...filter, page: 0, size: 50 });
    req.flush({});
  });

  it('exportação XML vai para /dominio-exports/xml e devolve a resposta inteira', () => {
    const filter = { companyId: 'c1', dataEmissaoInicio: '2026-11-01', dataEmissaoFim: '2026-11-30', includeDivergent: true };
    let status = 0;
    service.exportXml(filter).subscribe((r) => (status = r.status));
    const req = http.expectOne((r) => r.url.endsWith('/dominio-exports/xml'));
    expect(req.request.body).toEqual(filter);
    req.flush(new Blob(['zip']));
    expect(status).toBe(200);
  });
});
