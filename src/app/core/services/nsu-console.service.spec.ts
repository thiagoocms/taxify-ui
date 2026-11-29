import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { CaptureProviderService } from './capture-provider.service';
import { CapturePanelService } from './capture-panel.service';
import { NsuConsoleService } from './nsu-console.service';

const API = environment.apiUrl;

describe('NsuConsoleService (parâmetros da consulta)', () => {
  let service: NsuConsoleService;
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(NsuConsoleService);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('saúde por escritório: página 0, ordem e só os filtros informados', () => {
    service.firms({ health: 'CRITICAL', mode: null, sort: 'lagNsu,desc', page: 0 }).subscribe();
    const request = controller.expectOne((r) => r.url === `${API}/platform/capture-panel/nsu/firms`);
    expect(request.request.params.keys().sort()).toEqual(['health', 'page', 'size', 'sort']);
    expect(request.request.params.get('page')).toBe('0');
    expect(request.request.params.get('sort')).toBe('lagNsu,desc');
    expect(request.request.params.get('health')).toBe('CRITICAL');
    request.flush({ content: [] });
  });

  it('erros de leitura: escritório, situação e motivo', () => {
    service.readFailures({ firmId: 'f1', status: 'STILL_FAILING', reason: null, page: 2 }).subscribe();
    const request = controller.expectOne((r) => r.url === `${API}/platform/capture-panel/nsu/read-failures`);
    expect(request.request.params.get('firmId')).toBe('f1');
    expect(request.request.params.get('status')).toBe('STILL_FAILING');
    expect(request.request.params.has('reason')).toBeFalse();
    expect(request.request.params.get('page')).toBe('2');
    request.flush({ content: [] });
  });

  it('resumo e reprocessamento: sem ids reprocessa todas as abertas do escritório', () => {
    service.readFailuresSummary(null).subscribe();
    const summary = controller.expectOne(`${API}/platform/capture-panel/nsu/read-failures/summary`);
    expect(summary.request.params.keys()).toEqual([]);
    summary.flush([]);

    service.reprocess('f1').subscribe();
    const all = controller.expectOne(`${API}/platform/capture-panel/nsu/read-failures/reprocess`);
    expect(all.request.method).toBe('POST');
    expect(all.request.body).toEqual({ firmId: 'f1' });
    all.flush({ queued: 3 });

    service.reprocess('f1', ['a']).subscribe();
    const one = controller.expectOne(`${API}/platform/capture-panel/nsu/read-failures/reprocess`);
    expect(one.request.body).toEqual({ firmId: 'f1', ids: ['a'] });
    one.flush({ queued: 1 });
  });
});

describe('CaptureProviderService (saída do paralelo)', () => {
  let service: CaptureProviderService;
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(CaptureProviderService);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('parallel-exit manda o tipo e o motivo da lista', () => {
    service.parallelExit('f 1', { kind: 'OVERRIDE', reason: 'OTHER' }).subscribe();
    const request = controller.expectOne(`${API}/platform/firms/f%201/capture-providers/parallel-exit`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ kind: 'OVERRIDE', reason: 'OTHER' });
    request.flush({});
  });

  it('relatório: `days` só quando informado; a verificação agora é um POST vazio', () => {
    service.parallelReport('f1').subscribe();
    const padrao = controller.expectOne(`${API}/platform/firms/f1/capture-providers/parallel-report`);
    expect(padrao.request.params.keys()).toEqual([]);
    padrao.flush({});
    service.parallelReport('f1', 90).subscribe();
    controller.expectOne((r) => r.url.endsWith('/parallel-report') && r.params.get('days') === '90').flush({});
    service.runParallelCheck('f1').subscribe();
    const run = controller.expectOne(`${API}/platform/firms/f1/capture-providers/parallel-check/run`);
    expect(run.request.method).toBe('POST');
    run.flush({ queued: true });
  });
});

describe('CapturePanelService.nsuParallel', () => {
  it('lê o relatório do próprio escritório, sem firmId', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const service = TestBed.inject(CapturePanelService);
    const controller = TestBed.inject(HttpTestingController);
    service.nsuParallel().subscribe();
    const request = controller.expectOne(`${API}/capture-panel/nsu-parallel`);
    expect(request.request.params.keys()).toEqual([]);
    request.flush({});
    service.nsuParallel(30).subscribe();
    controller.expectOne((r) => r.url.endsWith('/nsu-parallel') && r.params.get('days') === '30').flush({});
    controller.verify();
  });
});
