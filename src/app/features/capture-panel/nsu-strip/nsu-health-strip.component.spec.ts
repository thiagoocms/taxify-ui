import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { CaptureNsuDTO } from '../../../core/models/capture-panel.model';
import { ParallelReportDTO } from '../../../core/models/capture-provider.model';
import { NsuHealthStripComponent } from './nsu-health-strip.component';

const URL = `${environment.apiUrl}/capture-panel/nsu-parallel`;
const NSU: CaptureNsuDTO = {
  lagNsu: 0, lastSuccessAt: null, gap: null, parallel: null, health: 'ATTENTION', reasons: ['SKIPPED_NSU'], readFailuresPending: 0, healthMessage: null,
  firstLoad: { remainingNsu: 5000, estimatedEndAt: null },
};
const REPORT: ParallelReportDTO = {
  firmId: 'f1', effectiveMode: 'PARALLEL', parallelUntil: '2026-12-28', overdue: false, ready: false, streakDays: 3, requiredDays: 30, crossesMonthTurn: false, days: [],
};

describe('NsuHealthStripComponent', () => {
  let fixture: ComponentFixture<NsuHealthStripComponent>;
  let controller: HttpTestingController;

  function create(mode: 'PERIOD' | 'PARALLEL' | 'NSU', admin: boolean, nsu: CaptureNsuDTO | null = NSU): void {
    fixture = TestBed.createComponent(NsuHealthStripComponent);
    fixture.componentRef.setInput('nsu', nsu);
    fixture.componentRef.setInput('mode', mode);
    fixture.componentRef.setInput('admin', admin);
    fixture.detectChanges();
  }
  const text = (): string => fixture.nativeElement.textContent as string;
  const toggle = (): HTMLButtonElement | undefined =>
    (Array.from(fixture.nativeElement.querySelectorAll('app-button button')) as HTMLButtonElement[]).find((item) => item.textContent?.includes('relatório do paralelo'));

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [NsuHealthStripComponent], providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('mostra a saúde com texto, motivo e a primeira carga', () => {
    create('NSU', false);
    expect(text()).toContain('NSU: Atenção');
    expect(text()).toContain('NSU pulados hoje');
    expect(text()).toContain('faltam 5.000 NSU; ainda sem previsão');
  });

  it('sem saúde no payload nada é mostrado', () => {
    create('PERIOD', false, null);
    expect(text().trim()).toBe('');
  });

  it('FISCAL (não admin) não vê o relatório do paralelo', () => {
    create('PARALLEL', false);
    expect(toggle()).toBeUndefined();
  });

  it('ADMIN em paralelo abre o relatório (uma consulta) e vê o link da comparação', () => {
    create('PARALLEL', true);
    expect(toggle()).toBeDefined();
    toggle()!.click();
    controller.expectOne(URL).flush(REPORT);
    fixture.detectChanges();
    expect(text()).toContain('3 de 30 dias');
    expect(fixture.nativeElement.querySelector('a[href="/captura/comparacao"]')).not.toBeNull();
    toggle()!.click();
    toggle()!.click();
    fixture.detectChanges();
    expect(text()).toContain('3 de 30 dias');
  });

  it('403 do relatório: explica que é do administrador, sem toast', () => {
    create('PARALLEL', true);
    toggle()!.click();
    controller.expectOne(URL).flush({ code: 'error.access.denied' }, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(text()).toContain('Só o administrador do escritório');
  });
});
