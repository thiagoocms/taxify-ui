import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { environment } from '../../../../../environments/environment';
import { PlanAssignmentDTO, PlanChangeDTO, PlanQuoteResponseDTO } from '../../../../core/models/firm-plan.model';
import { PlanCardDTO } from '../../../../core/models/plan-catalog.model';
import { FirmPlanFormComponent } from './firm-plan-form.component';

// Dados fictícios.
const FIXED: PlanCardDTO = {
  id: 'p1', code: 'FIXO', name: 'Fixo Teste', description: null, versionNumber: 2, priceStatus: 'PROVISIONAL', pricingModel: 'FIXED',
  limits: { maxCompanies: 10, maxUsers: 2 }, modules: [], tiers: null, annualEnabled: true, annualDiscountPercent: 10, fitsUsage: true, quote: null, versionId: 'v-p1',
};
const TIERED: PlanCardDTO = {
  ...FIXED, id: 'p2', code: 'FAIXA', name: 'Faixa Teste', pricingModel: 'TIERED_BY_COMPANIES', versionId: 'v-p2',
  tiers: [
    { fromCompanies: 1, toCompanies: 50, monthlyAmount: 100 },
    { fromCompanies: 51, toCompanies: 100, monthlyAmount: 180 },
  ],
};

function assignment(over: Partial<PlanAssignmentDTO> = {}): PlanAssignmentDTO {
  return {
    id: null, planId: 'p1', planCode: 'FIXO', planName: 'Fixo Teste', currentPlanName: 'Fixo Teste', versionId: 'v-p1', versionNumber: 2,
    priceStatus: 'PROVISIONAL', pricingModel: 'FIXED', cycle: 'MONTHLY', startsOn: '2026-11-30', endsOn: null, recordedAt: null, endedAt: null,
    endReason: null, kind: 'INITIAL', direction: null, tier: null, tierChosen: false, calculatedTier: null, monthlyAmount: 123.45, annualGross: null,
    annualDiscountPercent: 10, cycleAmount: 123.45, limits: { maxCompanies: 10, maxUsers: 2 }, modules: [], companiesCounted: 4, usersCounted: 1,
    overLimitAtAssignment: false, memory: ['Plano Fixo Teste, versão 2 (preço provisório).'], note: null, reason: null, contactRequestId: null, createdBy: null, ...over,
  };
}

const quoteResponse = (over: Partial<PlanQuoteResponseDTO> = {}): PlanQuoteResponseDTO => ({
  quote: assignment(), warnings: { overLimit: null, versionChanged: false }, ...over,
});

describe('FirmPlanFormComponent', () => {
  let fixture: ComponentFixture<FirmPlanFormComponent>;
  let controller: HttpTestingController;
  const base = `${environment.apiUrl}/platform`;
  const host = () => fixture.nativeElement as HTMLElement;

  function create(inputs: Record<string, unknown> = {}): void {
    TestBed.configureTestingModule({ imports: [FirmPlanFormComponent], providers: [provideHttpClient(), provideHttpClientTesting()] });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    controller = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(FirmPlanFormComponent);
    fixture.componentRef.setInput('firmId', 'f1');
    Object.entries(inputs).forEach(([key, value]) => fixture.componentRef.setInput(key, value));
    fixture.detectChanges();
    controller.expectOne((req) => req.url === `${base}/plans/preview` && req.params.get('firmId') === 'f1').flush({
      usage: { companiesInUse: 4, usersInUse: 1 }, plans: [FIXED, TIERED, { ...FIXED, id: 'p3', name: 'Sem preço', priceStatus: 'TO_DEFINE' }],
    });
    fixture.detectChanges();
  }

  function choose(select: string, value: string): void {
    const element = host().querySelector(`#${select}`) as HTMLSelectElement;
    element.value = value;
    element.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  const submitButton = () => host().querySelector('button[type="submit"]') as HTMLButtonElement;

  afterEach(() => controller.verify());

  it('lista só os planos com preço e cota a cada mudança (debounce de 300 ms), sem enviar antes', fakeAsync(() => {
    create();
    const options = [...host().querySelectorAll('#plan-form-plan option')].map((option) => option.textContent?.trim());
    expect(options).toEqual(['Escolha o plano', 'Fixo Teste (versão 2)', 'Faixa Teste (versão 2)']);
    choose('plan-form-plan', 'p1');
    tick(299);
    controller.expectNone(`${base}/firms/f1/plan/quote`);
    tick(1);
    const quote = controller.expectOne(`${base}/firms/f1/plan/quote`);
    expect(quote.request.method).toBe('POST');
    expect(quote.request.body.planId).toBe('p1');
    expect(quote.request.body.planVersionId).toBe('v-p1');
    expect(quote.request.body.cycle).toBe('MONTHLY');
    quote.flush(quoteResponse());
    fixture.detectChanges();
    expect(host().textContent).toContain('Vínculo inicial');
    expect((host().textContent ?? '').replace(/ /g, ' ')).toContain('R$ 123,45');
    expect(host().textContent).toContain('Preço provisório');
  }));

  it('clicar em "Vincular plano" (submit pelo DOM) grava com PUT e avisa quem hospeda', fakeAsync(() => {
    create();
    const saved: PlanChangeDTO[] = [];
    fixture.componentInstance.saved.subscribe((change) => saved.push(change));
    choose('plan-form-plan', 'p1');
    tick(300);
    controller.expectOne(`${base}/firms/f1/plan/quote`).flush(quoteResponse());
    fixture.detectChanges();
    expect(submitButton().textContent).toContain('Vincular plano');
    submitButton().click();
    const put = controller.expectOne(`${base}/firms/f1/plan`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual(jasmine.objectContaining({ planId: 'p1', planVersionId: 'v-p1', cycle: 'MONTHLY', expectedCurrentAssignmentId: null, acknowledgeOverLimit: false }));
    put.flush({ current: assignment({ id: 'a1' }), previous: null });
    expect(saved.length).toBe(1);
  }));

  it('troca sem motivo não envia: marca o campo e explica', fakeAsync(() => {
    create({ currentAssignmentId: 'a0', currentStartsOn: '2026-11-01' });
    choose('plan-form-plan', 'p1');
    tick(300);
    controller.expectOne(`${base}/firms/f1/plan/quote`).flush(quoteResponse({ quote: assignment({ kind: 'PLAN_CHANGE', direction: 'UP' }) }));
    fixture.detectChanges();
    expect(submitButton().textContent).toContain('Trocar plano');
    submitButton().click();
    fixture.detectChanges();
    controller.expectNone(`${base}/firms/f1/plan`);
    expect(host().textContent).toContain('Informe o motivo da troca');
    expect(fixture.componentInstance.form.controls.reason.hasError('server')).toBeTrue();
  }));

  it('acima do limite: o botão vira "Vincular mesmo assim" e só envia acknowledgeOverLimit com o reconhecimento explícito', fakeAsync(() => {
    create();
    choose('plan-form-plan', 'p1');
    tick(300);
    controller.expectOne(`${base}/firms/f1/plan/quote`).flush(
      quoteResponse({ warnings: { overLimit: { companiesInUse: 12, maxCompanies: 10, usersInUse: 1, maxUsers: 2 }, versionChanged: false } }),
    );
    fixture.detectChanges();
    expect(host().textContent).toContain('O escritório tem 12 empresas em uso e o plano permite 10. Nada será apagado');
    expect(submitButton().textContent).toContain('Vincular mesmo assim');
    // Sem o reconhecimento explícito (interruptor) não envia, como no diálogo de liberar.
    submitButton().click();
    controller.expectNone(`${base}/firms/f1/plan`);
    expect(fixture.componentInstance.submitError()).toContain('Vincular mesmo assim');
    fixture.componentInstance.acknowledgeControl.setValue(true);
    fixture.detectChanges();
    submitButton().click();
    const put = controller.expectOne(`${base}/firms/f1/plan`);
    expect(put.request.body.acknowledgeOverLimit).toBeTrue();
    put.flush({ current: assignment({ id: 'a1', overLimitAtAssignment: true }), previous: null });
  }));

  it('409 de versão nova: mostra o aviso, relê a versão publicada e cota de novo', fakeAsync(() => {
    create();
    choose('plan-form-plan', 'p1');
    tick(300);
    controller.expectOne(`${base}/firms/f1/plan/quote`).flush(quoteResponse());
    fixture.detectChanges();
    submitButton().click();
    controller.expectOne(`${base}/firms/f1/plan`).flush(
      { status: 409, code: 'error.platform.plan.assignment.version.changed', currentVersionId: 'v-p1b', currentVersionNumber: 3 },
      { status: 409, statusText: 'Conflict' },
    );
    controller.expectOne((req) => req.url === `${base}/plans/preview`).flush({
      usage: { companiesInUse: 4, usersInUse: 1 }, plans: [{ ...FIXED, versionId: 'v-p1b', versionNumber: 3 }, TIERED],
    });
    const requote = controller.expectOne(`${base}/firms/f1/plan/quote`);
    expect(requote.request.body.planVersionId).toBe('v-p1b');
    requote.flush(quoteResponse());
    fixture.detectChanges();
    expect(host().textContent).toContain('Uma versão nova deste plano foi publicada');
  }));

  it('plano por faixa: só faixas iguais ou acima da calculada; vazio = a calculada', fakeAsync(() => {
    create();
    choose('plan-form-plan', 'p2');
    tick(300);
    controller.expectOne(`${base}/firms/f1/plan/quote`).flush(
      quoteResponse({ quote: assignment({ planId: 'p2', pricingModel: 'TIERED_BY_COMPANIES', tier: { from: 1, to: 50 }, calculatedTier: { from: 1, to: 50 } }) }),
    );
    fixture.detectChanges();
    expect(fixture.componentInstance.tierOptions().map((o) => o.value)).toEqual(['', '1', '51']);
    choose('plan-form-tier', '51');
    tick(300);
    expect(controller.expectOne(`${base}/firms/f1/plan/quote`).request.body.tierFromCompanies).toBe(51);
  }));

  it('modo embutido (diálogo de liberar): prepare() devolve o corpo e exige confirmar o acima do limite', fakeAsync(() => {
    create({ mode: 'embedded', prefill: { planId: 'p1', planVersionId: 'v-antiga', planVersionNumber: 1, quotedAmount: 1333.26, cycle: 'ANNUAL', contactRequestId: 'r1' } });
    tick(300);
    const quote = controller.expectOne(`${base}/firms/f1/plan/quote`);
    expect(quote.request.body.cycle).toBe('ANNUAL');
    expect(quote.request.body.contactRequestId).toBe('r1');
    expect((host().textContent ?? '').replace(/\u00a0/g, ' ')).toContain('O pedido foi feito na versão 1; a vigente é a versão 2 (valor cotado no pedido: R$ 1.333,26)');
    quote.flush(quoteResponse({ warnings: { overLimit: { companiesInUse: 12, maxCompanies: 10, usersInUse: 1, maxUsers: 2 }, versionChanged: false } }));
    fixture.detectChanges();
    expect(host().querySelector('button[type="submit"]')).toBeNull();
    expect(fixture.componentInstance.prepare()).toBeNull();
    expect(fixture.componentInstance.submitError()).toContain('Vincular mesmo assim');
    fixture.componentInstance.acknowledgeControl.setValue(true);
    expect(fixture.componentInstance.prepare()?.acknowledgeOverLimit).toBeTrue();
  }));

  it('plano do pedido que saiu da lista: abre sem plano e avisa', () => {
    create({ prefill: { planId: 'pX', cycle: 'MONTHLY' } });
    expect(fixture.componentInstance.form.controls.planId.value).toBe('');
    expect(host().textContent).toContain('O plano do pedido não está mais disponível para vincular');
  });
});
