import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PlatformContactRequestService, PlatformPlanService } from './platform-plan.service';
import { TaxifyBillingService } from './taxify-billing.service';

describe('serviços do catálogo e da vitrine: parâmetros das consultas', () => {
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('lista de planos: active e visibility só quando informados', () => {
    const service = TestBed.inject(PlatformPlanService);
    service.list({ active: false, visibility: 'PRIVATE' }).subscribe();
    const req = controller.expectOne((r) => r.url.endsWith('/platform/plans'));
    expect(req.request.params.get('active')).toBe('false');
    expect(req.request.params.get('visibility')).toBe('PRIVATE');
    req.flush([]);

    service.list().subscribe();
    const all = controller.expectOne((r) => r.url.endsWith('/platform/plans'));
    expect(all.request.params.keys()).toEqual([]);
    all.flush([]);
  });

  it('pré-visualização: firmId, includeDrafts e companies', () => {
    TestBed.inject(PlatformPlanService).preview({ firmId: 'f1', includeDrafts: true, companies: 37 }).subscribe();
    const req = controller.expectOne((r) => r.url.endsWith('/platform/plans/preview'));
    expect(req.request.params.get('firmId')).toBe('f1');
    expect(req.request.params.get('includeDrafts')).toBe('true');
    expect(req.request.params.get('companies')).toBe('37');
    req.flush({ usage: { companiesInUse: 37, usersInUse: 1 }, plans: [] });
  });

  it('publicar leva o motivo; histórico pede a página (a API começa em 0)', () => {
    const service = TestBed.inject(PlatformPlanService);
    service.publish('p1', 'v1', 'Primeira versão').subscribe();
    const publish = controller.expectOne((r) => r.url.endsWith('/platform/plans/p1/versions/v1/publish'));
    expect(publish.request.method).toBe('POST');
    expect(publish.request.body).toEqual({ reason: 'Primeira versão' });
    publish.flush({});

    service.history('p1', 0).subscribe();
    const history = controller.expectOne((r) => r.url.endsWith('/platform/plans/p1/history'));
    expect(history.request.params.get('page')).toBe('0');
    expect(history.request.params.get('size')).toBe('20');
    history.flush({});
  });

  it('pedidos de contratação: status e página; "tratado" leva a nota', () => {
    const service = TestBed.inject(PlatformContactRequestService);
    service.list('OPEN', 2).subscribe();
    const list = controller.expectOne((r) => r.url.endsWith('/platform/billing/contact-requests'));
    expect(list.request.params.get('status')).toBe('OPEN');
    expect(list.request.params.get('page')).toBe('2');
    list.flush({});

    service.list('', 0).subscribe();
    const all = controller.expectOne((r) => r.url.endsWith('/platform/billing/contact-requests'));
    expect(all.request.params.has('status')).toBeFalse();
    all.flush({});

    service.handle('r1', ' Proposta enviada ').subscribe();
    const handle = controller.expectOne((r) => r.url.endsWith('/platform/billing/contact-requests/r1/handle'));
    expect(handle.request.body).toEqual({ note: 'Proposta enviada' });
    handle.flush({});
  });

  it('vitrine do escritório: companies só na simulação; pedido sem plano vai com corpo vazio', () => {
    const service = TestBed.inject(TaxifyBillingService);
    service.plans().subscribe();
    const current = controller.expectOne((r) => r.url.endsWith('/billing-taxify/plans'));
    expect(current.request.params.has('companies')).toBeFalse();
    current.flush({});

    service.plans(120).subscribe();
    const simulated = controller.expectOne((r) => r.url.endsWith('/billing-taxify/plans'));
    expect(simulated.request.params.get('companies')).toBe('120');
    simulated.flush({});

    service.contactRequest().subscribe();
    const request = controller.expectOne((r) => r.url.endsWith('/billing-taxify/contact-request'));
    expect(request.request.body).toEqual({});
    request.flush({ id: 'x', createdAt: '', alreadyOpen: false });
  });
});
