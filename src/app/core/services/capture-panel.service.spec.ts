import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { EMPTY_FILTER } from '../../features/capture-panel/capture-url';
import { CapturePanelService } from './capture-panel.service';

describe('CapturePanelService', () => {
  let service: CapturePanelService;
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(CapturePanelService);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('só os filtros informados vão na query; firmId só na plataforma', () => {
    const filter = { ...EMPTY_FILTER, situacao: ['COM_ERRO' as const], busca: '  textil ', firmId: 'f1' };
    service.list('firm', filter).subscribe();
    const firm = controller.expectOne((r) => r.url === `${environment.apiUrl}/capture-panel`);
    expect(firm.request.params.keys().sort()).toEqual(['busca', 'page', 'situacao', 'size']);
    expect(firm.request.params.get('busca')).toBe('textil');
    firm.flush({});
    service.list('platform', filter).subscribe();
    const platform = controller.expectOne((r) => r.url === `${environment.apiUrl}/platform/capture-panel`);
    expect(platform.request.params.get('firmId')).toBe('f1');
    platform.flush({});
  });

  it('completude vai repetida (`completude=A&completude=B`) e só quando escolhida', () => {
    service.list('firm', { ...EMPTY_FILTER, completude: ['MISSING', 'NOT_GUARANTEED'] }).subscribe();
    const req = controller.expectOne((r) => r.url === `${environment.apiUrl}/capture-panel`);
    expect(req.request.params.getAll('completude')).toEqual(['MISSING', 'NOT_GUARANTEED']);
    req.flush({});
    service.list('firm', EMPTY_FILTER).subscribe();
    const none = controller.expectOne((r) => r.url === `${environment.apiUrl}/capture-panel`);
    expect(none.request.params.has('completude')).toBeFalse();
    none.flush({});
  });

  it('não sonda a visão da plataforma: o menu usa a flag do /firm-access', () => {
    expect((service as unknown as Record<string, unknown>)['ensurePlatformChecked']).toBeUndefined();
    controller.expectNone((r) => r.url.includes('/platform/capture-panel'));
  });

  it('comparação do NSU: período obrigatório, só os filtros informados e a página começa em 0', () => {
    service.nsuComparison({ period: '2026-11', companyId: null, documentType: null, side: null, sort: null, page: 0 }).subscribe();
    const minimal = controller.expectOne((r) => r.url === `${environment.apiUrl}/capture-panel/nsu-comparison`);
    expect(minimal.request.params.keys().sort()).toEqual(['page', 'period', 'size']);
    expect(minimal.request.params.get('page')).toBe('0');
    minimal.flush({});

    service.nsuComparison({ period: '2026-10', companyId: 'c1', documentType: 'NFCE', side: 'ISSUED', sort: 'onlyNsu,desc', page: 2 }).subscribe();
    const full = controller.expectOne((r) => r.url === `${environment.apiUrl}/capture-panel/nsu-comparison`);
    expect(full.request.params.get('companyId')).toBe('c1');
    expect(full.request.params.get('documentType')).toBe('NFCE');
    expect(full.request.params.get('side')).toBe('ISSUED');
    expect(full.request.params.get('sort')).toBe('onlyNsu,desc');
    expect(full.request.params.get('page')).toBe('2');
    full.flush({});
  });

  it('chaves da comparação: empresa e `kind` sempre; tipo e lado só se houver', () => {
    service.nsuComparisonKeys({ companyId: 'c1', period: '2026-11', documentType: null, side: null, kind: 'ONLY_NSU', page: 1 }).subscribe();
    const req = controller.expectOne((r) => r.url === `${environment.apiUrl}/capture-panel/nsu-comparison/keys`);
    expect(req.request.params.keys().sort()).toEqual(['companyId', 'kind', 'page', 'period', 'size']);
    expect(req.request.params.get('kind')).toBe('ONLY_NSU');
    req.flush({});
  });

  it('pedidos de período: filtros só quando informados', () => {
    service.periodRequests({ companyId: null, status: null, origin: null, page: 0 }).subscribe();
    const bare = controller.expectOne((r) => r.url === `${environment.apiUrl}/capture-panel/period-requests`);
    expect(bare.request.params.keys().sort()).toEqual(['page', 'size']);
    bare.flush({});
    service.periodRequests({ companyId: 'c1', status: 'PENDING', origin: 'NSU_GAP', page: 3 }).subscribe();
    const full = controller.expectOne((r) => r.url === `${environment.apiUrl}/capture-panel/period-requests`);
    expect(full.request.params.get('status')).toBe('PENDING');
    expect(full.request.params.get('origin')).toBe('NSU_GAP');
    expect(full.request.params.get('companyId')).toBe('c1');
    full.flush({});
  });
});
