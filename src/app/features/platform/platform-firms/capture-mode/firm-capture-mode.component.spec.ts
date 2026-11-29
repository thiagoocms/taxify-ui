import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { ToastrService } from 'ngx-toastr';
import { environment } from '../../../../../environments/environment';
import { CaptureProviderDTO } from '../../../../core/models/capture-provider.model';
import { ConfirmDialogService } from '../../../../shared/components/confirm-dialog/confirm-dialog.service';
import { todayIso } from '../platform-actions';
import { addDaysIso } from './capture-mode';
import { FirmCaptureModeComponent } from './firm-capture-mode.component';

const URL = `${environment.apiUrl}/platform/firms/f1/capture-providers`;
const PERIOD: CaptureProviderDTO = {
  firmId: 'f1', providerKey: 'SIEG', mode: 'PERIOD', enabled: false, validFrom: null, parallelUntil: null, effectiveMode: 'PERIOD',
  nsuEnabledInEnvironment: true, parallelDays: 45, parallelExit: null, overdue: false, ready: false, streakDays: 0, requiredDays: 30,
  credential: null, preconditions: [],
};

describe('FirmCaptureModeComponent', () => {
  let fixture: ComponentFixture<FirmCaptureModeComponent>;
  let component: FirmCaptureModeComponent;
  let controller: HttpTestingController;
  let confirm: jasmine.Spy;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [FirmCaptureModeComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToastrService, useValue: jasmine.createSpyObj('ToastrService', ['success', 'warning', 'error']) },
      ],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    confirm = spyOn(TestBed.inject(ConfirmDialogService), 'ask').and.resolveTo(true);
    controller = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(FirmCaptureModeComponent);
    fixture.componentRef.setInput('firmId', 'f1');
    fixture.componentRef.setInput('firmName', 'Escritório Fictício');
    fixture.detectChanges();
  });

  afterEach(() => controller.verify());

  function loadWith(provider: CaptureProviderDTO): void {
    controller.expectOne(URL).flush(provider);
    fixture.detectChanges();
    if (provider.effectiveMode === 'PARALLEL') {
      controller.expectOne(`${URL}/parallel-report`).flush({
        firmId: 'f1', effectiveMode: 'PARALLEL', parallelUntil: provider.parallelUntil, overdue: false, ready: false, streakDays: 0,
        requiredDays: 30, crossesMonthTurn: false, days: [],
      });
    }
    fixture.detectChanges();
  }

  it('mostra carregando e depois o modo em vigor', () => {
    expect(fixture.nativeElement.textContent).toContain('Carregando o modo de captura');
    loadWith({ ...PERIOD, mode: 'NSU', enabled: true, parallelUntil: '2026-12-28', effectiveMode: 'PARALLEL' });
    expect(fixture.nativeElement.textContent).toContain('Paralelo até 28/12/2026');
    expect(fixture.nativeElement.textContent).not.toContain('desligado no ambiente');
  });

  it('mostra o erro com "tentar de novo"', () => {
    controller.expectOne(URL).flush({ code: 'x' }, { status: 500, statusText: 'err' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Não foi possível carregar o modo de captura');
    (fixture.nativeElement.querySelector('app-button button') as HTMLButtonElement).click();
    controller.expectOne(URL).flush(PERIOD);
    fixture.detectChanges();
    expect(fixture.componentInstance.modeText()).toBe('Por período');
  });

  it('liga o NSU em paralelo com a data padrão (hoje + 30) depois da confirmação', async () => {
    loadWith(PERIOD);
    const component = fixture.componentInstance;
    component.pick('PARALLEL');
    const until = addDaysIso(todayIso(), 45);
    expect(component.dateControl.value).toBe(until);
    await component.save();
    expect(confirm).toHaveBeenCalled();
    const request = controller.expectOne(URL);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ providerKey: 'SIEG', mode: 'NSU', parallelUntil: until });
    request.flush({ ...PERIOD, mode: 'NSU', enabled: true, parallelUntil: until, effectiveMode: 'PARALLEL' });
    expect(component.provider()?.effectiveMode).toBe('PARALLEL');
    expect(component.choice()).toBeNull();
  });

  it('não envia se o admin não confirmar', async () => {
    loadWith(PERIOD);
    confirm.and.resolveTo(false);
    fixture.componentInstance.pick('NSU');
    await fixture.componentInstance.save();
    controller.expectNone(URL);
  });

  it('recusa data do paralelo anterior a hoje sem chamar a API', async () => {
    loadWith(PERIOD);
    const component = fixture.componentInstance;
    component.pick('PARALLEL');
    component.dateControl.setValue('2020-01-01');
    await component.save();
    expect(component.formError()).toContain('anterior a hoje');
    expect(confirm).not.toHaveBeenCalled();
  });

  it('avisa do ambiente desligado e mostra o que está gravado', () => {
    loadWith({ ...PERIOD, mode: 'NSU', enabled: true, parallelUntil: '2999-01-01', effectiveMode: 'PERIOD', nsuEnabledInEnvironment: false });
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('NSU desligado no ambiente');
    expect(text).toContain('Gravado: paralelo até 01/01/2999');
    expect(text).not.toContain('TAXIFY_');
  });

  it('NSU direto manda parallel:false sem parallelUntil', async () => {
    loadWith(PERIOD);
    fixture.componentInstance.pick('NSU');
    await fixture.componentInstance.save();
    const request = controller.expectOne(URL);
    expect(request.request.body).toEqual({ providerKey: 'SIEG', mode: 'NSU', parallel: false });
    request.flush({ ...PERIOD, mode: 'NSU', enabled: true, effectiveMode: 'NSU' });
  });

  it('põe o foco no formulário ao escolher e de volta no botão ao cancelar', async () => {
    loadWith(PERIOD);
    fixture.componentInstance.pick('NSU');
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve));
    expect(document.activeElement?.tagName).toBe('FORM');
    fixture.componentInstance.cancel();
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve));
    expect(document.activeElement?.tagName).toBe('BUTTON');
  });

  it('mostra o 400 de campo e o 404 no formulário', async () => {
    loadWith(PERIOD);
    const component = fixture.componentInstance;
    component.pick('PARALLEL');
    await component.save();
    controller.expectOne(URL).flush(
      { status: 400, code: 'error.capture.filter.invalid', message: 'Filtro inválido.', invalidField: 'parallelUntil' },
      { status: 400, statusText: 'Bad Request' },
    );
    expect(component.formError()).toContain('Filtro inválido.');
    expect(component.formError()).toContain('data final do paralelo');
    await component.save();
    controller.expectOne(URL).flush({ status: 404 }, { status: 404, statusText: 'Not Found' });
    expect(component.formError()).toContain('Escritório não encontrado');
  });

  it('o formulário do modo envia pelo submit do DOM (sem submit nativo)', async () => {
    loadWith(PERIOD);
    fixture.componentInstance.pick('NSU');
    fixture.detectChanges();
    const form = fixture.nativeElement.querySelector('form.action-form') as HTMLFormElement;
    const event = new Event('submit', { cancelable: true });
    form.dispatchEvent(event);
    await fixture.whenStable();
    expect(event.defaultPrevented).toBeTrue();
    expect(confirm).toHaveBeenCalled();
    const request = controller.expectOne(URL);
    expect(request.request.method).toBe('PUT');
    request.flush({ ...PERIOD, mode: 'NSU', enabled: true, effectiveMode: 'NSU' });
  });
});
