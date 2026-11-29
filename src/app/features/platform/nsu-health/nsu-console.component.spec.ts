import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { environment } from '../../../../environments/environment';
import { NsuFirmHealthDTO, ReadFailureDTO } from '../../../core/models/nsu-health.model';
import { ConfirmDialogService } from '../../../shared/components/confirm-dialog/confirm-dialog.service';
import { NsuConsoleComponent } from './nsu-console.component';

const NSU = `${environment.apiUrl}/platform/capture-panel/nsu`;

const FIRM: NsuFirmHealthDTO = {
  firmId: 'f1', firmName: 'Escritório Fictício A', effectiveMode: 'PARALLEL', health: 'CRITICAL', reasons: ['CREDENTIAL_MISSING', 'STALE_CRITICAL'],
  lagNsu: 1250, lastUpToDateAt: null, lastSuccessAt: '2026-11-29T10:00:00-03:00', consecutiveFailures: 7, failureCode: 'CREDENTIAL_MISSING', warningCode: null,
  firstLoad: { remainingNsu: 12500, estimatedEndAt: null },
  today: { requests: 12, fetched: 600, storedNew: 580, unmatched: 20, parseErrors: 1, skippedNsu: 0, discardedTooOld: 0 },
  readFailuresPending: 3, parallel: { streakDays: 12, requiredDays: 30, ready: false, overdue: true },
};

const FAILURE: ReadFailureDTO = {
  id: 'r1', firmId: 'f1', firmName: 'Escritório Fictício A', lotFrom: 1201, lotTo: 1250, nsu: 1230, reason: 'UNKNOWN_ROOT', rootElement: 'mdfeProc',
  status: 'STILL_FAILING', attempts: 3, detectedAt: '2026-11-28T12:00:00-03:00', lastAttemptAt: null, readerVersion: 4,
};

const page = <T>(content: T[], totalPages = 1, totalElements = content.length) => ({ content, totalPages, totalElements });

describe('NsuConsoleComponent', () => {
  let fixture: ComponentFixture<NsuConsoleComponent>;
  let controller: HttpTestingController;
  let queryParams: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let router: Router;
  let confirm: jasmine.Spy;

  function create(params: Record<string, string>): void {
    queryParams = new BehaviorSubject(convertToParamMap(params));
    TestBed.configureTestingModule({
      imports: [NsuConsoleComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToastrService, useValue: jasmine.createSpyObj('ToastrService', ['success', 'warning', 'error', 'info']) },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: queryParams.value }, queryParamMap: queryParams } },
      ],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    confirm = spyOn(TestBed.inject(ConfirmDialogService), 'ask').and.resolveTo(true);
    controller = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(NsuConsoleComponent);
    fixture.detectChanges();
  }

  const text = (): string => fixture.nativeElement.textContent as string;

  afterEach(() => controller.verify());

  it('saúde: pede a página 0 com os filtros da URL e mostra saúde com texto, motivos e atraso', () => {
    create({ saude: 'CRITICAL', ordem: 'atraso' });
    const request = controller.expectOne((r) => r.url === `${NSU}/firms`);
    expect(request.request.params.get('health')).toBe('CRITICAL');
    expect(request.request.params.get('sort')).toBe('lagNsu,desc');
    expect(request.request.params.get('page')).toBe('0');
    request.flush(page([FIRM]));
    fixture.detectChanges();
    expect(text()).toContain('Escritório Fictício A');
    expect(text()).toContain('Crítico');
    expect(text()).toContain('Sem chave do SIEG');
    expect(text()).toContain('7 falhas seguidas');
    expect(text()).toContain('1.250 NSU atrás');
    expect(text()).toContain('Faltam 12.500 NSU; sem previsão ainda');
    expect(text()).toContain('12 de 30 dias');
    expect(text()).toContain('Atrasado');
    expect(text()).toContain('3 abertos');
    expect(text()).toContain('1 escritório');
  });

  it('lista vazia com filtro diz isso, sem afirmar que não há escritório', () => {
    create({ modo: 'NSU' });
    controller.expectOne((r) => r.url === `${NSU}/firms`).flush(page([], 0, 0));
    fixture.detectChanges();
    expect(text()).toContain('Nenhum escritório com estes filtros');
    expect(text()).not.toContain('Nenhum escritório com a captura por NSU ligada ainda');
  });

  it('página fora do intervalo volta para a última página', () => {
    create({ page: '9' });
    controller.expectOne((r) => r.url === `${NSU}/firms`).flush(page([], 3, 120));
    expect(router.navigate).toHaveBeenCalledWith([], jasmine.objectContaining({ queryParams: jasmine.objectContaining({ page: 2 }) }));
  });

  it('erro mostra a message da API e "Tentar de novo" refaz a consulta', () => {
    create({});
    controller.expectOne((r) => r.url === `${NSU}/firms`).flush({ message: 'Servidor indisponível.' }, { status: 500, statusText: 'err' });
    fixture.detectChanges();
    expect(text()).toContain('Servidor indisponível.');
    const retry = Array.from(fixture.nativeElement.querySelectorAll('app-button button') as NodeListOf<HTMLButtonElement>).find((item) => item.textContent?.includes('Tentar de novo'))!;
    retry.click();
    controller.expectOne((r) => r.url === `${NSU}/firms`).flush(page([FIRM]));
  });

  it('erros de leitura: resumo, lista e reprocessar todos com confirmação (só com escritório escolhido)', async () => {
    create({ aba: 'leitura', escritorio: 'f1' });
    controller.expectOne((r) => r.url === `${environment.apiUrl}/platform/firms` || r.url.includes('/platform/firms')).flush(page([{ id: 'f1', name: 'Escritório Fictício A' }]));
    controller.expectOne((r) => r.url === `${NSU}/read-failures`).flush(page([FAILURE]));
    controller
      .expectOne((r) => r.url === `${NSU}/read-failures/summary`)
      .flush([
        { reason: 'UNKNOWN_ROOT', rootElement: 'mdfeProc', status: 'STILL_FAILING', count: 5 },
        { reason: 'NOT_DELIVERED', rootElement: 'nfeProc', status: 'RESOLVED', count: 2 },
      ]);
    fixture.detectChanges();
    expect(text()).toContain('Tipo de XML que o leitor não conhece');
    expect(text()).toContain('mdfeProc');
    expect(text()).toContain('Não entregue pelo SIEG (em reconsulta)');
    expect(text()).toContain('Continua falhando');
    expect(text()).toContain('NSU 1.230 (lote 1.201 a 1.250)');
    expect(text()).toContain('5 abertos');

    const all = Array.from(fixture.nativeElement.querySelectorAll('app-button button') as NodeListOf<HTMLButtonElement>).find((item) =>
      item.textContent?.includes('Reprocessar abertos do escritório'),
    )!;
    expect(all.disabled).toBeFalse();
    all.click();
    await fixture.whenStable();
    const request = controller.expectOne(`${NSU}/read-failures/reprocess`);
    expect(confirm).toHaveBeenCalled();
    expect(request.request.body).toEqual({ firmId: 'f1' });
    request.flush({ queued: 5 }, { status: 202, statusText: 'Accepted' });
    expect(TestBed.inject(ToastrService).success).toHaveBeenCalledWith('5 erros marcados para o próximo ciclo do NSU.', 'Escritório Fictício A');
  });

  it('sem escritório escolhido o "Reprocessar abertos" fica desabilitado e a lista vazia diz a verdade', () => {
    create({ aba: 'leitura' });
    controller.expectOne((r) => r.url.includes('/platform/firms')).flush(page([]));
    controller.expectOne((r) => r.url === `${NSU}/read-failures`).flush(page([], 0, 0));
    controller.expectOne((r) => r.url === `${NSU}/read-failures/summary`).flush([]);
    fixture.detectChanges();
    const all = Array.from(fixture.nativeElement.querySelectorAll('app-button button') as NodeListOf<HTMLButtonElement>).find((item) =>
      item.textContent?.includes('Reprocessar abertos do escritório'),
    )!;
    expect(all.disabled).toBeTrue();
    expect(text()).toContain('Nenhum documento deixou de ser lido');
  });
});
