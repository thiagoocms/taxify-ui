import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { faCircleQuestion } from '@fortawesome/free-solid-svg-icons';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { PlanCardDTO, PlanShowcaseDTO, TaxifyBillingDTO } from '../../core/models/plan-catalog.model';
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
