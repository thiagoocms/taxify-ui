import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { PlatformFirmService } from './platform-firm.service';
import { PlatformFirmPlanService } from './platform-firm-plan.service';

describe('PlatformFirmPlanService', () => {
  let service: PlatformFirmPlanService;
  let controller: HttpTestingController;
  const base = `${environment.apiUrl}/platform/firms`;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(PlatformFirmPlanService);
    controller = TestBed.inject(HttpTestingController);
  });
  afterEach(() => controller.verify());

  it('usa as rotas do contrato e a página do histórico começa em 0', () => {
    service.get('f1').subscribe();
    expect(controller.expectOne(`${base}/f1/plan`).request.method).toBe('GET');
    service.history('f1').subscribe();
    const history = controller.expectOne((req) => req.url === `${base}/f1/plan/history`);
    expect(history.request.params.get('page')).toBe('0');
    expect(history.request.params.get('size')).toBe('10');
    service.quote('f1', { planId: 'p', planVersionId: 'v', cycle: 'MONTHLY', startsOn: '2026-11-30' }).subscribe();
    expect(controller.expectOne(`${base}/f1/plan/quote`).request.method).toBe('POST');
    service.assign('f1', { planId: 'p', planVersionId: 'v', cycle: 'MONTHLY', startsOn: '2026-11-30' }).subscribe();
    expect(controller.expectOne(`${base}/f1/plan`).request.method).toBe('PUT');
    service.end('f1', { reason: 'Pediu para sair', expectedCurrentAssignmentId: 'a1' }).subscribe();
    const end = controller.expectOne(`${base}/f1/plan/end`);
    expect(end.request.body).toEqual({ reason: 'Pediu para sair', expectedCurrentAssignmentId: 'a1' });
  });

  it('a lista de escritórios manda o filtro plan (NONE, ANY ou o id) e não manda vazio', () => {
    const firms = TestBed.inject(PlatformFirmService);
    firms.getAll({ page: 0, size: 50 }, { plan: 'NONE' }).subscribe();
    expect(controller.expectOne((req) => req.url === base).request.params.get('plan')).toBe('NONE');
    firms.getAll({ page: 0, size: 50 }, { plan: '' }).subscribe();
    expect(controller.expectOne((req) => req.url === base).request.params.has('plan')).toBeFalse();
  });
});
