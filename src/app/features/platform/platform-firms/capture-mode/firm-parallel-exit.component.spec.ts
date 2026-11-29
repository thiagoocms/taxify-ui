import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { provideRouter } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { environment } from '../../../../../environments/environment';
import { CaptureProviderDTO, ParallelReportDTO } from '../../../../core/models/capture-provider.model';
import { ConfirmDialogService } from '../../../../shared/components/confirm-dialog/confirm-dialog.service';
import { FirmParallelExitComponent } from './firm-parallel-exit.component';

const BASE = `${environment.apiUrl}/platform/firms/f1/capture-providers`;

const PROVIDER: CaptureProviderDTO = {
  firmId: 'f1', providerKey: 'SIEG', mode: 'NSU', enabled: true, validFrom: '2026-11-01', parallelUntil: '2026-12-28', effectiveMode: 'PARALLEL',
  nsuEnabledInEnvironment: true, parallelDays: 30, parallelExit: null, overdue: false, ready: false, streakDays: 12, requiredDays: 30,
  credential: null, preconditions: [],
};

const REPORT: ParallelReportDTO = {
  firmId: 'f1', effectiveMode: 'PARALLEL', parallelUntil: '2026-12-28', overdue: true, ready: false, streakDays: 12, requiredDays: 30, crossesMonthTurn: false,
  days: [
    {
      checkDate: '2026-11-28', result: 'FAILED', failingChecks: ['C1'],
      checks: {
        onlyPeriod: 2, onlyPeriodByType: { NFE: 1, NFCE: 0, NFSE: 1 }, countShortfall: 0, countShortfallByType: { NFE: 0, NFCE: 0 }, countsMissing: 0,
        cteCountDiff: 0, periodEventsFound: 0, streamHealthy: true, upToDateRatio: 0.9812, pendingReadFailures: 0,
      },
    },
  ],
};

describe('FirmParallelExitComponent', () => {
  let fixture: ComponentFixture<FirmParallelExitComponent>;
  let component: FirmParallelExitComponent;
  let controller: HttpTestingController;
  let confirm: jasmine.Spy;
  let emitted: CaptureProviderDTO[];

  function create(provider: CaptureProviderDTO, report: ParallelReportDTO = REPORT): void {
    fixture = TestBed.createComponent(FirmParallelExitComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('firmId', 'f1');
    fixture.componentRef.setInput('firmName', 'Escritório Fictício');
    fixture.componentRef.setInput('provider', provider);
    emitted = [];
    component.providerChange.subscribe((value) => emitted.push(value));
    fixture.detectChanges();
    if (provider.effectiveMode === 'PARALLEL') {
      controller.expectOne(`${BASE}/parallel-report`).flush(report);
      fixture.detectChanges();
    }
  }

  const text = (): string => fixture.nativeElement.textContent as string;
  const button = (label: string): HTMLButtonElement | undefined =>
    (Array.from(fixture.nativeElement.querySelectorAll('app-button button')) as HTMLButtonElement[]).find((item) => item.textContent?.includes(label));

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [FirmParallelExitComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ToastrService, useValue: jasmine.createSpyObj('ToastrService', ['success', 'warning', 'error', 'info']) },
      ],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    confirm = spyOn(TestBed.inject(ConfirmDialogService), 'ask').and.resolveTo(true);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('em paralelo mostra a data-alvo, o atraso, a sequência, as verificações do dia e a tabela', () => {
    create(PROVIDER);
    expect(text()).toContain('12 de 30 dias');
    expect(text()).toContain('28/12/2026');
    expect(text()).toContain('Atrasado');
    expect(text()).toContain('Verificações do dia 28/11/2026');
    expect(text()).toContain('C1 · Notas só no período');
    expect(text()).toContain('Reprovou');
    expect(text()).toContain('✗ 2');
  });

  it('"Encerrar paralelo" fica desabilitado sem `ready` e explica o porquê', () => {
    create(PROVIDER);
    const exit = button('Encerrar paralelo')!;
    expect(exit.disabled).toBeTrue();
    expect(text()).toContain('a sequência está em 12 de 30 dias');
  });

  it('com `ready`, encerra com CRITERIA_MET depois da confirmação e avisa o pai', async () => {
    create({ ...PROVIDER, ready: true, streakDays: 30 }, { ...REPORT, ready: true, streakDays: 30, crossesMonthTurn: true });
    expect(button('Encerrar paralelo')!.disabled).toBeFalse();
    const promise = component.exit();
    await Promise.resolve();
    const request = controller.expectOne(`${BASE}/parallel-exit`);
    expect(confirm).toHaveBeenCalled();
    expect(request.request.body).toEqual({ kind: 'CRITERIA_MET' });
    const approved = { ...PROVIDER, effectiveMode: 'NSU' as const };
    request.flush(approved);
    await promise;
    expect(emitted).toEqual([approved]);
  });

  it('"Encerrar mesmo assim" exige o motivo da lista e manda OVERRIDE', async () => {
    create(PROVIDER);
    button('Encerrar mesmo assim')!.click();
    fixture.detectChanges();
    await component.exitAnyway();
    fixture.detectChanges();
    expect(text()).toContain('Escolha o motivo da exceção');
    expect(confirm).not.toHaveBeenCalled();

    component.reasonControl.setValue('EXPLAINED_READ_FAILURE');
    const promise = component.exitAnyway();
    await Promise.resolve();
    const request = controller.expectOne(`${BASE}/parallel-exit`);
    expect(request.request.body).toEqual({ kind: 'OVERRIDE', reason: 'EXPLAINED_READ_FAILURE' });
    request.flush({ ...PROVIDER, effectiveMode: 'NSU' });
    await promise;
    expect(emitted.length).toBe(1);
  });

  it('409 not.ready: mostra a sequência e o que reprovou e recarrega o relatório', async () => {
    create({ ...PROVIDER, ready: true });
    const promise = component.exit();
    await Promise.resolve();
    controller
      .expectOne(`${BASE}/parallel-exit`)
      .flush(
        { code: 'error.capture.nsu.parallel.not.ready', message: 'O paralelo ainda não cumpriu o critério de saída (12 de 30 dias).', streakDays: 12, requiredDays: 30, failingChecks: ['C1'] },
        { status: 409, statusText: 'Conflict' },
      );
    await promise;
    fixture.detectChanges();
    expect(text()).toContain('12 de 30 dias');
    expect(text()).toContain('Reprovaram: C1 (notas só no período)');
    controller.expectOne(`${BASE}/parallel-report`).flush(REPORT);
    expect(emitted).toEqual([]);
  });

  it('"Rodar verificação agora" pede a rodada (202) e avisa que sai no próximo minuto', () => {
    create(PROVIDER);
    button('Rodar verificação agora')!.click();
    const request = controller.expectOne(`${BASE}/parallel-check/run`);
    expect(request.request.method).toBe('POST');
    request.flush({ queued: true }, { status: 202, statusText: 'Accepted' });
    expect(TestBed.inject(ToastrService).info).toHaveBeenCalled();
  });

  it('falha ao carregar o relatório: erro com "Tentar de novo"', () => {
    fixture = TestBed.createComponent(FirmParallelExitComponent);
    fixture.componentRef.setInput('firmId', 'f1');
    fixture.componentRef.setInput('firmName', 'Escritório Fictício');
    fixture.componentRef.setInput('provider', PROVIDER);
    fixture.detectChanges();
    controller.expectOne(`${BASE}/parallel-report`).flush({ message: 'Falha de teste.' }, { status: 500, statusText: 'err' });
    fixture.detectChanges();
    expect(text()).toContain('Falha de teste.');
    expect(button('Tentar de novo')).toBeDefined();
    button('Tentar de novo')!.click();
    controller.expectOne(`${BASE}/parallel-report`).flush(REPORT);
  });

  it('fora do paralelo mostra só a aprovação registrada, sem relatório', () => {
    create({
      ...PROVIDER,
      effectiveMode: 'NSU',
      parallelExit: { approvedAt: '2026-12-02T15:00:00Z', approvedBy: 'admin', kind: 'OVERRIDE', reason: 'OTHER' },
    });
    expect(text()).toContain('aprovada em 02/12/2026 12:00 por admin');
    expect(button('Encerrar paralelo')).toBeUndefined();
  });

  it('o formulário do "Encerrar mesmo assim" envia pelo submit do DOM (sem submit nativo)', async () => {
    create(PROVIDER);
    component.openOverride();
    component.reasonControl.setValue('OTHER');
    fixture.detectChanges();
    const form = fixture.nativeElement.querySelector('form.override-form') as HTMLFormElement;
    const event = new Event('submit', { cancelable: true });
    form.dispatchEvent(event);
    await fixture.whenStable();
    expect(event.defaultPrevented).toBeTrue();
    const request = controller.expectOne(`${BASE}/parallel-exit`);
    expect(request.request.body).toEqual({ kind: 'OVERRIDE', reason: 'OTHER' });
    request.flush({ ...PROVIDER, effectiveMode: 'NSU' });
  });
});
