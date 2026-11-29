import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { ComponentFixture, fakeAsync, flushMicrotasks, TestBed, tick } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { ToastrService } from 'ngx-toastr';
import { environment } from '../../../../environments/environment';
import { FirmPlanDTO } from '../../../core/models/firm-plan.model';
import { PlatformFirmRowDTO } from '../../../core/models/platform-firm.model';
import { PlanCardDTO } from '../../../core/models/plan-catalog.model';
import { ConfirmDialogService } from '../../../shared/components/confirm-dialog/confirm-dialog.service';
import { PlatformFirmsComponent } from './platform-firms.component';

// Dados fictícios.
const ROW: PlatformFirmRowDTO = {
  id: 'f1', name: 'Contábil Exemplo Ltda', documentNumber: null, createdDate: '2026-01-10T09:00:00', status: 'TRIAL', exempt: false, readOnly: false,
  reason: null, trialEndsOn: '2026-12-10', accessUntil: null, blockedSince: null, migrated: false, reviewed: true, reviewedAt: null, reviewedBy: null,
  companiesInUse: 4, companiesInactive: 0, usersInUse: 1, contactPhone: null, billingEmail: null, admins: [], currentPlan: null,
};

const CARD: PlanCardDTO = {
  id: 'p1', code: 'FIXO', name: 'Fixo Teste', description: null, versionNumber: 2, priceStatus: 'PROVISIONAL', pricingModel: 'FIXED',
  limits: { maxCompanies: 10, maxUsers: 2 }, modules: [], tiers: null, annualEnabled: true, annualDiscountPercent: 10, fitsUsage: true, quote: null, versionId: 'v2',
};

const EMPTY_PLAN: FirmPlanDTO = {
  current: null, usage: { companiesInUse: 4, usersInUse: 1 }, overLimit: { companies: false, users: false }, tierMismatch: null,
  assignable: false, notAssignableReason: 'error.platform.plan.assignment.status', limitsEnforced: false,
};

describe('PlatformFirmsComponent (plano do escritório)', () => {
  let fixture: ComponentFixture<PlatformFirmsComponent>;
  let controller: HttpTestingController;
  let confirm: jasmine.Spy;
  const api = environment.apiUrl;
  const host = () => fixture.nativeElement as HTMLElement;

  async function create(queryParams: Record<string, string>): Promise<void> {
    TestBed.configureTestingModule({
      imports: [PlatformFirmsComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToastrService, useValue: jasmine.createSpyObj('ToastrService', ['success', 'warning', 'error']) },
      ],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    confirm = spyOn(TestBed.inject(ConfirmDialogService), 'ask').and.resolveTo(true);
    controller = TestBed.inject(HttpTestingController);
    await TestBed.inject(Router).navigate([], { queryParams });
    fixture = TestBed.createComponent(PlatformFirmsComponent);
    fixture.detectChanges();
  }

  const firstOf = (match: (req: TestRequest['request']) => boolean): TestRequest => controller.expectOne((req) => match(req));

  afterEach(() => {
    controller.match(() => true);
  });

  it('o filtro "Plano" vem da URL, vai para a API e a coluna mostra "Sem plano", o plano e o selo de acima do limite', async () => {
    await create({ plano: 'NONE', busca: 'Exemplo', pagina: '1' });
    const list = firstOf((req) => req.url === `${api}/platform/firms`);
    expect(list.request.params.get('plan')).toBe('NONE');
    expect(list.request.params.get('q')).toBe('Exemplo');
    expect(list.request.params.get('page')).toBe('1');
    list.flush({
      content: [
        ROW,
        { ...ROW, id: 'f2', name: 'Outro Escritório', status: 'ACTIVE', currentPlan: { planName: 'Fixo Teste', versionNumber: 1, cycle: 'MONTHLY', overLimit: true } },
      ],
      totalPages: 3, totalElements: 120,
    });
    firstOf((req) => req.url === `${api}/platform/plans`).flush([{ id: 'p1', name: 'Fixo Teste' }]);
    fixture.detectChanges();
    const text = (host().querySelector('app-table')?.textContent ?? '').replace(/\s+/g, ' ');
    expect(text).toContain('Sem plano');
    expect(text).toContain('Fixo Teste · Mensal');
    expect(text).toContain('Acima do limite');
    const options = [...host().querySelectorAll('#platform-plan option')].map((option) => option.textContent?.trim());
    expect(options).toEqual(['Todos os planos', 'Sem plano', 'Com plano (qualquer)', 'Fixo Teste']);
    expect((host().querySelector('#platform-plan') as HTMLSelectElement).value).toBe('NONE');
  });

  it('"Liberar com este plano": abre o escritório com o diálogo de liberar e o plano do pedido; o submit pelo DOM manda `plan` no release', fakeAsync(() => {
    TestBed.configureTestingModule({
      imports: [PlatformFirmsComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToastrService, useValue: jasmine.createSpyObj('ToastrService', ['success', 'warning', 'error']) },
      ],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    confirm = spyOn(TestBed.inject(ConfirmDialogService), 'ask').and.resolveTo(true);
    controller = TestBed.inject(HttpTestingController);
    TestBed.inject(Router).navigate([], { queryParams: { busca: 'Contábil', abrir: 'f1', planoPedido: 'p1', cicloPedido: 'ANNUAL', pedido: 'r1' } });
    tick();
    fixture = TestBed.createComponent(PlatformFirmsComponent);
    fixture.detectChanges();
    firstOf((req) => req.url === `${api}/platform/firms`).flush({ content: [ROW], totalPages: 1, totalElements: 1 });
    firstOf((req) => req.url === `${api}/platform/plans`).flush([]);
    fixture.detectChanges();

    // Seção "Plano" (teste: só vincula junto com "Liberar") e o formulário embutido no diálogo de liberar.
    controller.expectOne(`${api}/platform/firms/f1/events`).flush([]);
    controller.expectOne(`${api}/platform/firms/f1/capture-providers`).flush({
      firmId: 'f1', providerKey: 'SIEG', mode: 'PERIOD', enabled: false, validFrom: null, parallelUntil: null, effectiveMode: 'PERIOD', nsuEnabledInEnvironment: true, parallelDays: 30,
    });
    controller.expectOne(`${api}/platform/firms/f1/plan`).flush(EMPTY_PLAN);
    controller.expectOne((req) => req.url === `${api}/platform/firms/f1/plan/history`).flush({ content: [], totalPages: 0 });
    fixture.detectChanges();
    controller.expectOne((req) => req.url === `${api}/platform/plans/preview` && req.params.get('firmId') === 'f1').flush({
      usage: { companiesInUse: 4, usersInUse: 1 }, plans: [CARD],
    });
    fixture.detectChanges();
    tick(300);
    const quote = controller.expectOne(`${api}/platform/firms/f1/plan/quote`);
    expect(quote.request.body).toEqual(jasmine.objectContaining({ planId: 'p1', planVersionId: 'v2', cycle: 'ANNUAL', contactRequestId: 'r1' }));
    quote.flush({
      quote: {
        id: null, planId: 'p1', planCode: 'FIXO', planName: 'Fixo Teste', currentPlanName: 'Fixo Teste', versionId: 'v2', versionNumber: 2, priceStatus: 'PROVISIONAL',
        pricingModel: 'FIXED', cycle: 'ANNUAL', startsOn: '2026-11-30', endsOn: null, recordedAt: null, endedAt: null, endReason: null, kind: 'INITIAL', direction: null,
        tier: null, tierChosen: false, calculatedTier: null, monthlyAmount: 123.45, annualGross: 1481.4, annualDiscountPercent: 10, cycleAmount: 1333.26,
        limits: { maxCompanies: 10, maxUsers: 2 }, modules: [], companiesCounted: 4, usersCounted: 1, overLimitAtAssignment: false, memory: ['linha'], note: null,
        reason: null, contactRequestId: 'r1', createdBy: null,
      },
      warnings: { overLimit: null, versionChanged: false },
    });
    fixture.detectChanges();
    expect(host().ownerDocument.body.textContent).toContain('Vincular plano agora');
    expect((host().ownerDocument.body.textContent ?? '').replace(/ /g, ' ')).toContain('R$ 1.333,26');

    // O botão de submit do formulário de ação, clicado de verdade.
    const submit = host().ownerDocument.querySelector('form.action-form button[type="submit"]') as HTMLButtonElement;
    expect(submit.textContent).toContain('Liberar');
    submit.click();
    flushMicrotasks();
    expect(confirm).toHaveBeenCalled();
    expect(confirm.calls.mostRecent().args[0]).toContain('Plano: Fixo Teste (versão 2), Anual');
    const release = controller.expectOne(`${api}/platform/firms/f1/access/release`);
    expect(release.request.body.plan).toEqual(jasmine.objectContaining({ planId: 'p1', planVersionId: 'v2', cycle: 'ANNUAL', contactRequestId: 'r1', expectedCurrentAssignmentId: null }));
    release.flush({ ...ROW, status: 'ACTIVE', currentPlan: { planName: 'Fixo Teste', versionNumber: 2, cycle: 'ANNUAL', overLimit: false } });
    controller.match(() => true);
  }));
});
