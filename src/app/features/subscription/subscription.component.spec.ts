import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { faCircleQuestion } from '@fortawesome/free-solid-svg-icons';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { CurrentPlanDTO, PlanCardDTO, PlanShowcaseDTO, TaxifyBillingDTO } from '../../core/models/plan-catalog.model';
import { TaxifyBillingService } from '../../core/services/taxify-billing.service';
import { SubscriptionComponent } from './subscription.component';

function card(over: Partial<PlanCardDTO>): PlanCardDTO {
  return {
    id: 'p1', code: 'ESS', name: 'Essencial', description: 'Para começar.', versionNumber: 1, priceStatus: 'PROVISIONAL', pricingModel: 'FIXED',
    limits: { maxCompanies: 50, maxUsers: null }, modules: [{ code: 'SIEG_INTEGRATION', label: 'Integração SIEG' }], tiers: null,
    annualEnabled: true, annualDiscountPercent: 10, fitsUsage: true,
    quote: { companiesCounted: 4, tier: null, monthlyAmount: 100, annualAmount: 1080, memory: ['Empresas contadas: 4'] }, ...over,
  };
}

const showcase = (plans: PlanCardDTO[]): PlanShowcaseDTO => ({ usage: { companiesInUse: 4, usersInUse: 2 }, plans });

function billing(over: Partial<TaxifyBillingDTO> = {}): TaxifyBillingDTO {
  return {
    firmStatus: 'TRIAL', readOnly: false, blockedReason: null, isAdmin: true, checkoutEnabled: false, methods: [], subscription: null,
    openContactRequest: null, billingData: { documentNumberMasked: '12.345.***/0001-**', billingEmail: 'c@exemplo.test', contactPhoneMasked: null, missing: ['contactPhone'] },
    canSubscribe: true, ...over,
  };
}

describe('SubscriptionComponent', () => {
  let service: jasmine.SpyObj<TaxifyBillingService>;

  function render(status: TaxifyBillingDTO, plans: PlanCardDTO[]): { el: HTMLElement; component: SubscriptionComponent; fixture: ReturnType<typeof TestBed.createComponent<SubscriptionComponent>> } {
    service.status.and.returnValue(of(status));
    service.plans.and.returnValue(of(showcase(plans)));
    const fixture = TestBed.createComponent(SubscriptionComponent);
    fixture.detectChanges();
    return { el: fixture.nativeElement as HTMLElement, component: fixture.componentInstance, fixture };
  }

  const text = (el: HTMLElement) => (el.textContent ?? '').replace(/\s+/g, ' ');
  const buttonByText = (el: HTMLElement, label: string) =>
    [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === label) as HTMLButtonElement | undefined;

  beforeEach(() => {
    service = jasmine.createSpyObj<TaxifyBillingService>('TaxifyBillingService', ['status', 'plans', 'contactRequest']);
    TestBed.configureTestingModule({ imports: [SubscriptionComponent], providers: [provideRouter([]), { provide: TaxifyBillingService, useValue: service }] });
    TestBed.inject(FaIconLibrary).addIcons(faCircleQuestion);
  });

  it('mostra os cards com valor, selo de provisório e "Cabe no seu uso"', () => {
    const { el } = render(billing(), [card({})]);
    const out = text(el);
    expect(out).toContain('Essencial');
    expect(out).toContain('R$ 100,00');
    expect(out).toContain('Preço provisório');
    expect(out).toContain('Cabe no seu uso');
    expect(out).toContain('Formas de pagamento a definir');
  });

  it('preço a definir aparece como tal, sem valor', () => {
    const { el } = render(billing(), [card({ priceStatus: 'TO_DEFINE', quote: null })]);
    expect(text(el)).toContain('Preço a definir');
    expect(text(el)).not.toContain('R$');
  });

  it('catálogo vazio: "Planos em definição"', () => {
    const { el } = render(billing(), []);
    expect(text(el)).toContain('Planos em definição');
  });

  it('FISCAL: vê os planos, sem botão de escolher nem de contratar', () => {
    const { el } = render(billing({ isAdmin: false, canSubscribe: false }), [card({})]);
    expect(text(el)).toContain('Peça ao administrador do escritório para contratar');
    expect(buttonByText(el, 'Escolher este plano')).toBeUndefined();
    expect(buttonByText(el, 'Quero contratar')).toBeUndefined();
  });

  it('suspenso: explica e não oferece o botão', () => {
    const { el } = render(billing({ firmStatus: 'SUSPENDED', blockedReason: 'MANUAL', readOnly: true, canSubscribe: false }), [card({})]);
    expect(text(el)).toContain('suspenso pela CS Hub');
    expect(buttonByText(el, 'Quero contratar')).toBeUndefined();
  });

  it('escolher o plano mostra o resumo e "Quero contratar" envia plano e ciclo anual', () => {
    const { el, fixture } = render(billing(), [card({})]);
    service.contactRequest.and.returnValue(of({ id: 'r1', createdAt: '2026-11-29T10:00:00-03:00', alreadyOpen: false }));
    buttonByText(el, 'Anual')?.click();
    fixture.detectChanges();
    buttonByText(el, 'Escolher este plano')?.click();
    fixture.detectChanges();
    expect(text(el)).toContain('Essencial (versão 1)');
    expect(text(el)).toContain('Anual');
    buttonByText(el, 'Quero contratar')?.click();
    fixture.detectChanges();
    expect(service.contactRequest).toHaveBeenCalledWith({ planId: 'p1', cycle: 'ANNUAL' });
    expect(text(el)).toContain('Pedido recebido');
    expect(text(el)).toContain('A contratação online chega em breve');
  });

  it('pedido que já estava aberto: avisa que foi atualizado e que não há novo aviso', () => {
    const { el, fixture } = render(billing(), [card({})]);
    service.contactRequest.and.returnValue(of({ id: 'r1', createdAt: '2026-11-29T10:00:00-03:00', alreadyOpen: true }));
    buttonByText(el, 'Escolher este plano')?.click();
    fixture.detectChanges();
    buttonByText(el, 'Quero contratar')?.click();
    fixture.detectChanges();
    expect(text(el)).toContain('Pedido atualizado');
    expect(text(el)).toContain('não recebe um aviso novo');
  });

  it('plano que saiu da vitrine: mostra o erro da API e recarrega os planos', () => {
    const { el, fixture } = render(billing(), [card({})]);
    service.contactRequest.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 404, error: { code: 'error.billing.plan.not.found', message: 'Plano não encontrado.' } })),
    );
    buttonByText(el, 'Escolher este plano')?.click();
    fixture.detectChanges();
    service.plans.calls.reset();
    buttonByText(el, 'Quero contratar')?.click();
    fixture.detectChanges();
    expect(text(el)).toContain('Plano não encontrado.');
    expect(service.plans).toHaveBeenCalled();
  });

  it('falha ao carregar: mensagem e "Tentar de novo"', () => {
    service.status.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500, error: { message: 'Falha interna.' } })));
    const fixture = TestBed.createComponent(SubscriptionComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(text(el)).toContain('Falha interna.');
    expect(buttonByText(el, 'Tentar de novo')).toBeDefined();
  });

  const currentPlan = (over: Partial<CurrentPlanDTO> = {}): CurrentPlanDTO => ({
    planName: 'Fixo Maior', versionNumber: 1, priceStatus: 'PROVISIONAL', cycle: 'ANNUAL', startsOn: '2026-11-01', tier: null,
    limits: { maxCompanies: 30, maxUsers: null }, usage: { companiesInUse: 34, usersInUse: 3 }, overLimit: { companies: true, users: false },
    tierMismatch: null, modules: [{ code: 'SIEG_INTEGRATION', label: 'Integração SIEG' }], cycleAmount: 2533.25, monthlyAmount: 234.56,
    monthlyEquivalent: 211.1, memory: ['234,56 × 12 = 2.814,72; desconto de 10%: 2.533,25.'], limitsEnforced: false, ...over,
  });

  it('"Seu plano" para o ADMIN: valor, equivalente mensal, uso, aviso de acima do limite e memória; botão vira "Solicitar troca de plano"', () => {
    const { el, fixture } = render(billing({ firmStatus: 'ACTIVE', currentPlan: currentPlan() }), [card({ current: true }), card({ id: 'p9', name: 'Outro Plano' })]);
    const out = text(el).replace(/ /g, ' ');
    expect(out).toContain('Seu plano');
    expect(out).toContain('Fixo Maior');
    expect(out).toContain('R$ 2.533,25');
    expect(out).toContain('equivale a R$ 211,10 por mês');
    expect(out).toContain('34 de 30 empresas');
    expect(out).toContain('3 usuários (ilimitado)');
    expect(out).toContain('Seu escritório tem 34 empresas em uso e o plano Fixo Maior permite 30');
    expect(out).toContain('quando a CS Hub ativar os limites');
    expect(out).toContain('2.814,72');
    expect(out).toContain('A cobrança é feita pela CS Hub');
    expect(el.querySelector('.plan-card .state-badge.ok')?.textContent).toContain('Seu plano');
    expect(buttonByText(el, 'Seu plano atual')?.disabled).toBeTrue();
    // O ADMIN escolhe outro plano para pedir a troca.
    service.contactRequest.and.returnValue(of({ id: 'r1', createdAt: '2026-11-29T10:00:00-03:00', alreadyOpen: false }));
    fixture.componentInstance.choose(card({ id: 'p9', name: 'Outro Plano' }));
    fixture.detectChanges();
    expect(buttonByText(el, 'Solicitar troca de plano')).toBeDefined();
    expect(buttonByText(el, 'Quero contratar')).toBeUndefined();
  });

  it('"Seu plano" para o FISCAL: sem valor nem memória (campos nulos), com plano, ciclo, limites e módulos', () => {
    const fiscal = currentPlan({ cycleAmount: null, monthlyAmount: null, monthlyEquivalent: null, memory: null, tierMismatch: { from: 51, to: 100, monthlyAmount: null } });
    const { el } = render(billing({ isAdmin: false, canSubscribe: false, firmStatus: 'ACTIVE', currentPlan: fiscal }), [card({})]);
    const out = text(el);
    expect(out).toContain('Fixo Maior');
    expect(out).toContain('Anual');
    expect(out).toContain('Integração SIEG');
    expect(out).not.toContain('Valor do ciclo');
    expect(el.querySelector('.plan-memory')).toBeNull();
    expect(out).toContain('Seu uso agora está na faixa 51 a 100. A CS Hub vai ajustar o valor.');
    expect(out).not.toContain('(R$');
  });

  it('liberado sem plano: nota neutra de escritório liberado, sem bloco de plano', () => {
    const { el } = render(billing({ firmStatus: 'ACTIVE', currentPlan: null }), [card({})]);
    expect(text(el)).toContain('liberado pela CS Hub, sem limite');
    expect(el.querySelector('.current-plan')).toBeNull();
  });

  it('liberado sem plano: não mostra "passa do limite" nos cards', () => {
    const { el } = render(billing({ firmStatus: 'ACTIVE', currentPlan: null }), [card({ fitsUsage: false })]);
    expect(text(el)).not.toContain('passa do limite');
    expect(text(el)).not.toContain('Cabe no seu uso');
    expect(text(el)).toContain('sem limite');
  });

  it('com plano: mantém "passa do limite" quando o uso não cabe', () => {
    const { el } = render(billing({ firmStatus: 'ACTIVE', currentPlan: currentPlan() }), [card({ fitsUsage: false })]);
    expect(text(el)).toContain('passa do limite');
  });

  it('simulação: pede os planos com o número de empresas digitado', () => {
    const { component } = render(billing(), [card({})]);
    service.plans.calls.reset();
    service.plans.and.returnValue(of(showcase([card({})])));
    (component as unknown as { simulate(v: number): void }).simulate(37);
    expect(service.plans).toHaveBeenCalledWith(37);
    (component as unknown as { simulate(v: number): void }).simulate(0);
    expect(component.simulationError()).toContain('1 a 100.000');
  });
});
