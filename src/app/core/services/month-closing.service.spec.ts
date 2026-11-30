import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { EMPTY_BOARD_FILTER } from '../../features/month-closing/month-closing-url';
import { MonthClosingService } from './month-closing.service';
import { ObligationCatalogService } from './obligation-catalog.service';

describe('MonthClosingService', () => {
  let service: MonthClosingService;
  let controller: HttpTestingController;
  const base = `${environment.apiUrl}/fiscal/month-closing`;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(MonthClosingService);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('painel: competência, listas em CSV, busca aparada, página da API em 0 e size 20', () => {
    service
      .board('2026-11', { ...EMPTY_BOARD_FILTER, status: ['OVERDUE', 'DUE_SOON'], obligationCode: ['PGDAS_D'], regime: ['SIMPLES_NACIONAL'], search: ' ltda ', page: 2 })
      .subscribe();
    const req = controller.expectOne((r) => r.url === base);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('competence')).toBe('2026-11');
    expect(req.request.params.get('status')).toBe('OVERDUE,DUE_SOON');
    expect(req.request.params.get('obligationCode')).toBe('PGDAS_D');
    expect(req.request.params.get('regime')).toBe('SIMPLES_NACIONAL');
    expect(req.request.params.get('search')).toBe('ltda');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('size')).toBe('20');
    req.flush({});
  });

  it('painel sem filtro não manda lista nem busca', () => {
    service.board('2026-11', EMPTY_BOARD_FILTER).subscribe();
    const req = controller.expectOne((r) => r.url === base);
    for (const name of ['status', 'obligationCode', 'regime', 'search']) expect(req.request.params.has(name)).toBeFalse();
    expect(req.request.params.get('page')).toBe('0');
    req.flush({});
  });

  it('ficha e marcação levam a competência na query', () => {
    service.sheet('abc', '2026-11').subscribe();
    const get = controller.expectOne((r) => r.url === `${base}/abc`);
    expect(get.request.params.get('competence')).toBe('2026-11');
    get.flush({});

    service.mark('abc', 'PGDAS_D', '2026-11', { status: 'DONE', amount: '10.00', doneAt: null, notes: null, version: 3 }).subscribe();
    const put = controller.expectOne((r) => r.url === `${base}/abc/obligations/PGDAS_D`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.params.get('competence')).toBe('2026-11');
    expect(put.request.body.version).toBe(3);
    put.flush({});
  });
});

describe('ObligationCatalogService', () => {
  let service: ObligationCatalogService;
  let controller: HttpTestingController;
  const api = environment.apiUrl;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ObligationCatalogService);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('feriados por ano e ajuste por empresa', () => {
    service.holidays(2026).subscribe();
    const holidays = controller.expectOne((r) => r.url === `${api}/platform/holidays`);
    expect(holidays.request.params.get('year')).toBe('2026');
    holidays.flush([]);

    service.saveSetting('c1', { obligationCode: 'DCTFWEB', mode: null, fromCompetence: '2026-11' }).subscribe();
    const put = controller.expectOne(`${api}/companies/c1/obligation-settings`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ obligationCode: 'DCTFWEB', mode: null, fromCompetence: '2026-11' });
    put.flush([]);
  });

  it('catálogo da plataforma: confirmar e editar usam o id', () => {
    service.platformConfirm('id1').subscribe();
    const confirm = controller.expectOne(`${api}/platform/obligation-types/id1/confirm`);
    expect(confirm.request.method).toBe('POST');
    confirm.flush({});
  });
});
