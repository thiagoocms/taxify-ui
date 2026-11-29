import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { PlatformFeatureService } from './platform-feature.service';

describe('PlatformFeatureService', () => {
  let service: PlatformFeatureService;
  let controller: HttpTestingController;
  const base = `${environment.apiUrl}/platform/features`;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(PlatformFeatureService);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('lista: página da API começa em 0, filtros só quando preenchidos, busca sem espaços nas pontas', () => {
    service.list({ application: 'taxify', stage: 'PILOT', q: '  cte ' }, 0, 50).subscribe();
    const request = controller.expectOne((r) => r.url === base);
    expect(request.request.params.get('page')).toBe('0');
    expect(request.request.params.get('size')).toBe('50');
    expect(request.request.params.get('application')).toBe('taxify');
    expect(request.request.params.get('stage')).toBe('PILOT');
    expect(request.request.params.get('q')).toBe('cte');
    request.flush({});

    service.list({ application: '', stage: '', q: '   ' }).subscribe();
    const empty = controller.expectOne((r) => r.url === base);
    expect(empty.request.params.has('application')).toBeFalse();
    expect(empty.request.params.has('stage')).toBeFalse();
    expect(empty.request.params.has('q')).toBeFalse();
    empty.flush({});
  });

  it('detalhe e histórico: a chave vai codificada na rota; histórico com página', () => {
    service.getByKey('taxify.menu.cte').subscribe();
    controller.expectOne(`${base}/taxify.menu.cte`).flush({});
    service.events('taxify.menu.cte', 2, 20).subscribe();
    const request = controller.expectOne((r) => r.url === `${base}/taxify.menu.cte/events`);
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('size')).toBe('20');
    request.flush({});
  });

  it('gravações: PUT com o motivo aparado e a versão lida', () => {
    service.changeStage('taxify.menu.cte', 'PILOT', ' motivo do piloto ', 3).subscribe();
    const stage = controller.expectOne(`${base}/taxify.menu.cte/stage`);
    expect(stage.request.method).toBe('PUT');
    expect(stage.request.body).toEqual({ stage: 'PILOT', reason: 'motivo do piloto', version: 3 });
    stage.flush({});

    service.changeKillSwitch('taxify.menu.cte', true, 'incidente em producao', 4).subscribe();
    const kill = controller.expectOne(`${base}/taxify.menu.cte/kill-switch`);
    expect(kill.request.body).toEqual({ active: true, reason: 'incidente em producao', version: 4 });
    kill.flush({});

    service.replaceFirms('taxify.menu.cte', ['f1', 'f2'], 'piloto com dois escritorios', 5).subscribe();
    const firms = controller.expectOne(`${base}/taxify.menu.cte/firms`);
    expect(firms.request.body).toEqual({ firmIds: ['f1', 'f2'], reason: 'piloto com dois escritorios', version: 5 });
    firms.flush({});
  });
});
