import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { ToastrService } from 'ngx-toastr';
import { environment } from '../../../../../environments/environment';
import { FirmPlanDTO, PlanAssignmentDTO } from '../../../../core/models/firm-plan.model';
import { PlatformFirmRowDTO } from '../../../../core/models/platform-firm.model';
import { ConfirmDialogService } from '../../../../shared/components/confirm-dialog/confirm-dialog.service';
import { FirmPlanComponent } from './firm-plan.component';

// Dados fictícios.
const FIRM = { id: 'f1', name: 'Contábil Exemplo Ltda', status: 'ACTIVE', exempt: false } as PlatformFirmRowDTO;

function assignment(over: Partial<PlanAssignmentDTO> = {}): PlanAssignmentDTO {
  return {
    id: 'a1', planId: 'p1', planCode: 'FIXO', planName: 'Fixo Teste', currentPlanName: 'Fixo Teste', versionId: 'v1', versionNumber: 1, priceStatus: 'PROVISIONAL',
    pricingModel: 'FIXED', cycle: 'MONTHLY', startsOn: '2026-11-01', endsOn: null, recordedAt: '2026-11-29T10:00:00-03:00', endedAt: null, endReason: null,
    kind: 'INITIAL', direction: null, tier: null, tierChosen: false, calculatedTier: null, monthlyAmount: 123.45, annualGross: null, annualDiscountPercent: 10,
    cycleAmount: 123.45, limits: { maxCompanies: 10, maxUsers: 2 }, modules: [{ code: 'SIEG_INTEGRATION', label: 'Integração SIEG' }], companiesCounted: 4, usersCounted: 1,
    overLimitAtAssignment: false, memory: ['Plano Fixo Teste, versão 1 (preço provisório).'], note: 'Negociado pelo comercial.', reason: null, contactRequestId: null,
    createdBy: 'plataforma@exemplo.test', ...over,
  };
}

const plan = (over: Partial<FirmPlanDTO> = {}): FirmPlanDTO => ({
  current: assignment(), usage: { companiesInUse: 12, usersInUse: 1 }, overLimit: { companies: true, users: false }, tierMismatch: null, assignable: true,
  notAssignableReason: null, limitsEnforced: false, ...over,
});

describe('FirmPlanComponent', () => {
  let fixture: ComponentFixture<FirmPlanComponent>;
  let controller: HttpTestingController;
  let confirm: jasmine.Spy;
  const base = `${environment.apiUrl}/platform/firms/f1/plan`;
  const host = () => fixture.nativeElement as HTMLElement;
  const text = () => (host().textContent ?? '').replace(/\s+/g, ' ').replace(/ /g, ' ');
  const button = (label: string) => [...host().querySelectorAll('button')].find((b) => b.textContent?.trim() === label) as HTMLButtonElement | undefined;

  function create(firmPlan: FirmPlanDTO, history: PlanAssignmentDTO[] = []): void {
    TestBed.configureTestingModule({
      imports: [FirmPlanComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: ToastrService, useValue: jasmine.createSpyObj('ToastrService', ['success', 'warning', 'error']) }],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    confirm = spyOn(TestBed.inject(ConfirmDialogService), 'ask').and.resolveTo(true);
    controller = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(FirmPlanComponent);
    fixture.componentRef.setInput('firm', FIRM);
    fixture.detectChanges();
    controller.expectOne(base).flush(firmPlan);
    controller.expectOne((req) => req.url === `${base}/history`).flush({ content: history, totalPages: history.length ? 1 : 0 });
    fixture.detectChanges();
  }

  afterEach(() => controller.verify());

  it('sem vínculo: "Sem plano", e o botão "Vincular plano" fica desabilitado com o motivo quando o escritório não aceita', () => {
    create(plan({ current: null, assignable: false, notAssignableReason: 'error.platform.plan.assignment.status', overLimit: { companies: false, users: false } }));
    expect(text()).toContain('Sem plano');
    expect(button('Vincular plano')?.disabled).toBeTrue();
    expect(text()).toContain('Só dá para vincular plano a escritório ativo');
    expect(text()).toContain('vincule junto com "Liberar"');
    expect(text()).toContain('Nenhum vínculo ainda.');
  });

  it('com vínculo: resumo com valor, memória, observação e aviso de acima do limite; botões Trocar e Encerrar; histórico', () => {
    create(plan(), [assignment(), assignment({ id: 'a0', kind: 'PLAN_CHANGE', direction: 'UP', endedAt: '2026-11-01T09:00:00-03:00', endsOn: '2026-10-31', startsOn: '2026-10-01', endReason: 'REPLACED' })]);
    const out = text();
    expect(out).toContain('Fixo Teste');
    expect(out).toContain('R$ 123,45');
    expect(out).toContain('Negociado pelo comercial.');
    expect(out).toContain('Seu escritório tem 12 empresas em uso e o plano Fixo Teste permite 10');
    expect(out).toContain('Como chegamos neste valor');
    expect(button('Trocar plano')?.disabled).toBeFalse();
    expect(button('Encerrar vínculo')).toBeDefined();
    expect(out).toContain('Histórico de planos');
    expect(out).toContain('Troca de plano · valor sobe');
    expect(out).toContain('01/10/2026 a 31/10/2026');
    expect(out).toContain('Substituído por outro vínculo');
  });

  it('encerrar: exige o motivo; com ele, confirma e manda o id do vínculo esperado (submit pelo DOM)', async () => {
    create(plan());
    button('Encerrar vínculo')!.click();
    fixture.detectChanges();
    const form = host().querySelector('form.end-form') as HTMLFormElement;
    (form.querySelector('button[type="submit"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(text()).toContain('Informe o motivo');
    expect(confirm).not.toHaveBeenCalled();
    controller.expectNone(`${base}/end`);

    fixture.componentInstance.endReason.setValue('Escritório pediu para sair');
    (form.querySelector('button[type="submit"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(confirm).toHaveBeenCalled();
    const end = controller.expectOne(`${base}/end`);
    expect(end.request.body).toEqual({ reason: 'Escritório pediu para sair', expectedCurrentAssignmentId: 'a1' });
    end.flush({ ended: assignment({ endedAt: '2026-11-29T10:00:00-03:00', endReason: 'ENDED' }) });
    controller.expectOne(base).flush(plan({ current: null }));
    controller.expectOne((req) => req.url === `${base}/history`).flush({ content: [], totalPages: 0 });
  });

  it('erro ao carregar: mensagem e "Tentar de novo"', () => {
    TestBed.configureTestingModule({
      imports: [FirmPlanComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: ToastrService, useValue: jasmine.createSpyObj('ToastrService', ['success']) }],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    controller = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(FirmPlanComponent);
    fixture.componentRef.setInput('firm', FIRM);
    fixture.detectChanges();
    controller.expectOne(base).flush({ status: 500, message: 'Falha interna.' }, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();
    expect(text()).toContain('Falha interna.');
    expect(button('Tentar de novo')).toBeDefined();
  });
});
