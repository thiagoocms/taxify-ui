import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { StatePortalService } from './state-portal.service';

describe('StatePortalService', () => {
  let service: StatePortalService;
  let http: HttpTestingController;
  const base = `${environment.apiUrl}/integrations/state-portal`;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(StatePortalService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('cobertura: uf, página (0) e tamanho sempre; filtros só quando informados', () => {
    service.coverage({ status: null, model: null, companyId: null, page: 0 }).subscribe();
    const plain = http.expectOne((req) => req.url === `${base}/coverage`);
    expect(plain.request.params.keys().sort()).toEqual(['page', 'size', 'uf']);
    expect(plain.request.params.get('uf')).toBe('PE');
    expect(plain.request.params.get('page')).toBe('0');
    plain.flush({ content: [], page: 0, size: 50, totalElements: 0, summary: {} });

    service.coverage({ status: 'STALE', model: '65', companyId: 'c1', page: 2 }).subscribe();
    const filtered = http.expectOne((req) => req.url === `${base}/coverage`);
    expect(filtered.request.params.get('status')).toBe('STALE');
    expect(filtered.request.params.get('model')).toBe('65');
    expect(filtered.request.params.get('companyId')).toBe('c1');
    expect(filtered.request.params.get('page')).toBe('2');
    filtered.flush({ content: [], page: 2, size: 50, totalElements: 0, summary: {} });
  });

  it('importação: multipart com todos os arquivos no campo files, na rota da UF', () => {
    const files = [new File(['a'], 'downloadNotas_20261201.zip'), new File(['b'], 'downloadNotas_20261202.zip')];
    service.importFiles(files).subscribe();
    const req = http.expectOne(`${base}/PE/imports`);
    expect(req.request.method).toBe('POST');
    const body = req.request.body as FormData;
    expect(body.getAll('files').length).toBe(2);
    expect(req.request.reportProgress).toBeTrue();
    req.flush({});
  });

  it('histórico, execuções, vinculadas e token do coletor', () => {
    service.importHistory(1).subscribe();
    const history = http.expectOne((req) => req.url === `${base}/imports`);
    expect(history.request.params.get('page')).toBe('1');
    expect(history.request.params.get('size')).toBe('20');
    history.flush({ content: [], page: 1, size: 20, totalElements: 0 });

    service.collectionRuns(0).subscribe();
    http.expectOne((req) => req.url === `${base}/collection-runs`).flush({ content: [], page: 0, size: 20, totalElements: 0 });

    service.linked().subscribe();
    http.expectOne(`${base}/PE/linked`).flush({});
    service.refreshLinked().subscribe();
    expect(http.expectOne(`${base}/PE/linked/refresh`).request.method).toBe('POST');

    service.issueCollectorToken().subscribe();
    expect(http.expectOne(`${base}/PE/collector-token`).request.method).toBe('POST');
    service.revokeCollectorToken().subscribe();
    expect(http.expectOne(`${base}/PE/collector-token`).request.method).toBe('DELETE');
  });
});
