import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faCircleCheck, faCommentDots, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import { FIRM_REASON_LABELS, FIRM_STATUS_LABELS } from '../../core/models/firm-access.model';
import {
  BILLING_DATA_LABELS,
  BILLING_ERRORS,
  ContactRequestResponse,
  PAYMENT_METHOD_LABELS,
  PLAN_CYCLE_LABELS,
  PlanCardDTO,
  PlanCycle,
  PlanShowcaseDTO,
  TaxifyBillingDTO,
} from '../../core/models/plan-catalog.model';
import { TaxifyBillingService } from '../../core/services/taxify-billing.service';
import { Button } from '../../shared/components/button/button';
import { PlanSummaryComponent } from '../../shared/components/plan-summary/plan-summary';
import { summaryFromCurrentPlan } from '../../shared/utils/firm-plan-view';
import { CSHUB_WHATSAPP_URL } from '../../shared/components/auth-side-panel/auth-links';
import { InputComponent } from '../../shared/components/input/input';
import { LoaderComponent } from '../../shared/components/loader/loader';
import { Page } from '../../shared/components/page/page';
import { formatLocalDateTime } from '../../shared/utils/format';
import {
  cardPrice,
  contractView,
  effectiveCycle,
  missingBillingText,
  planErrorView,
} from '../../shared/utils/plan-view';
import { PlanCardComponent } from './plan-card.component';

const MAX_SIMULATION = 100000;

/**
 * Vitrine de planos do escritório (`/assinatura`, CC-RN-03 e CC-RN-04). Cards dos planos que o escritório pode ver, com
 * a cotação para o uso atual ou para outro número de empresas, mensal ou anual, e o botão final. Nesta entrega o
 * checkout está desligado: "Quero contratar" grava um pedido e a CS Hub entra em contato. Nada de cálculo aqui: os
 * valores e a memória vêm cotados do backend.
 */
@Component({
  selector: 'app-subscription',
  standalone: true,
  imports: [ReactiveFormsModule, FaIconComponent, Button, InputComponent, LoaderComponent, Page, PlanCardComponent, PlanSummaryComponent],
  templateUrl: './subscription.component.html',
  styleUrl: './subscription.component.scss',
})
export class SubscriptionComponent implements OnInit {
  private readonly service = inject(TaxifyBillingService);
  private readonly destroyRef = inject(DestroyRef);

  readonly billing = signal<TaxifyBillingDTO | null>(null);
  readonly showcase = signal<PlanShowcaseDTO | null>(null);
  readonly loading = signal(true);
  readonly refreshing = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly simulationError = signal<string | null>(null);

  readonly cycle = signal<PlanCycle>('MONTHLY');
  readonly selectedId = signal<string | null>(null);
  readonly simulatedCompanies = signal<number | null>(null);
  readonly companiesControl = new FormControl<string | number | null>('');

  readonly requesting = signal(false);
  readonly requestError = signal<string | null>(null);
  readonly requestDone = signal<ContactRequestResponse | null>(null);

  readonly whatsappUrl = CSHUB_WHATSAPP_URL;
  readonly okIcon = faCircleCheck;
  readonly warnIcon = faTriangleExclamation;
  readonly chatIcon = faCommentDots;
  readonly cycleLabels = PLAN_CYCLE_LABELS;
  readonly cycles: PlanCycle[] = ['MONTHLY', 'ANNUAL'];
  readonly formatDateTime = formatLocalDateTime;

  readonly view = computed(() => {
    const billing = this.billing();
    return billing ? contractView(billing) : null;
  });

  /** "Seu plano" (VP-RN-15): vem do vínculo; valor e memória chegam nulos para quem não é ADMIN. */
  readonly currentPlanView = computed(() => {
    const current = this.billing()?.currentPlan;
    return current ? summaryFromCurrentPlan(current) : null;
  });
  /** Liberado antes do vínculo: sem plano registrado e sem limite (VP-RN-13). */
  readonly releasedWithoutPlan = computed(() => {
    const billing = this.billing();
    return !!billing && billing.firmStatus === 'ACTIVE' && !billing.currentPlan;
  });
  readonly requestLabel = computed(() => (this.billing()?.currentPlan ? 'Solicitar troca de plano' : 'Quero contratar'));

  /** Liberado sem plano não tem limite: o "uso passa do limite" do backend não se aplica (VP-RN-13). */
  readonly plans = computed(() => {
    const plans = this.showcase()?.plans ?? [];
    return this.releasedWithoutPlan() ? plans.map((plan) => ({ ...plan, fitsUsage: true })) : plans;
  });
  readonly anyAnnual = computed(() => this.plans().some((plan) => plan.annualEnabled));

  readonly statusText = computed(() => {
    const billing = this.billing();
    if (!billing) return '';
    const reason = billing.blockedReason ? ` (${FIRM_REASON_LABELS[billing.blockedReason]})` : '';
    return `${FIRM_STATUS_LABELS[billing.firmStatus]}${billing.readOnly ? reason : ''}`;
  });

  readonly methodsText = computed(() => {
    const methods = this.billing()?.methods ?? [];
    return methods.length
      ? methods.map((method) => PAYMENT_METHOD_LABELS[method] ?? method).join(', ')
      : 'Formas de pagamento a definir';
  });

  readonly missingText = computed(() => {
    const missing = this.billing()?.billingData?.missing ?? [];
    return missing.length ? missingBillingText(missing, BILLING_DATA_LABELS) : '';
  });

  readonly selected = computed<PlanCardDTO | null>(
    () => this.plans().find((plan) => plan.id === this.selectedId()) ?? null,
  );

  readonly summary = computed(() => {
    const plan = this.selected();
    if (!plan) return null;
    const cycle = effectiveCycle(plan, this.cycle());
    const price = cardPrice(plan, cycle);
    return {
      plan,
      cycle,
      priceText: price.kind === 'priced' ? `${price.main} ${price.unit}` : price.main,
      provisional: plan.priceStatus === 'PROVISIONAL',
    };
  });

  /** Pedido aberto: o nome do plano, quando ele ainda está na vitrine. */
  readonly openRequestText = computed(() => {
    const open = this.billing()?.openContactRequest;
    if (!open) return null;
    const plan = this.plans().find((item) => item.id === open.planId);
    const what = plan ? `o plano ${plan.name}` : open.planId ? 'um plano' : 'uma conversa';
    return `Você já pediu ${what} em ${formatLocalDateTime(open.createdAt)}. Pedir de novo troca a sua escolha, sem novo aviso à CS Hub.`;
  });

  constructor() {
    this.companiesControl.valueChanges
      .pipe(debounceTime(500), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((text) => this.simulate(text));
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.service.status().subscribe({
      next: (billing) => {
        this.billing.set(billing);
        this.loadPlans(true);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.loadError.set(planErrorView(error, 'Não foi possível abrir a assinatura.').message);
      },
    });
  }

  private loadPlans(first = false): void {
    this.refreshing.set(!first);
    this.service.plans(this.simulatedCompanies()).subscribe({
      next: (showcase) => {
        this.showcase.set(showcase);
        this.loading.set(false);
        this.refreshing.set(false);
        // O plano escolhido pode ter saído da vitrine ou deixado de caber.
        const kept = showcase.plans.find((plan) => plan.id === this.selectedId());
        if (!kept || !kept.fitsUsage) this.selectedId.set(null);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.refreshing.set(false);
        const view = planErrorView(error, 'Não foi possível abrir os planos.');
        if (first) this.loadError.set(view.message);
        else this.simulationError.set(view.message);
      },
    });
  }

  /** Simulação com outro número de empresas (1 a 100.000); vazio volta ao uso atual. */
  private simulate(text: string | number | null): void {
    const raw = String(text ?? '').trim();
    this.simulationError.set(null);
    if (!raw) {
      this.simulatedCompanies.set(null);
      this.loadPlans();
      return;
    }
    const value = Number(raw);
    if (!Number.isInteger(value) || value < 1 || value > MAX_SIMULATION) {
      this.simulationError.set('Informe de 1 a 100.000 empresas.');
      return;
    }
    this.simulatedCompanies.set(value);
    this.loadPlans();
  }

  resetSimulation(): void {
    this.companiesControl.setValue('');
  }

  setCycle(cycle: PlanCycle): void {
    this.cycle.set(cycle);
  }

  choose(plan: PlanCardDTO): void {
    this.selectedId.set(plan.id);
    this.requestDone.set(null);
    this.requestError.set(null);
  }

  clearChoice(): void {
    this.selectedId.set(null);
  }

  /** Botão final: com plano escolhido envia plano e ciclo; sem plano é "quero conversar". */
  request(withPlan: boolean): void {
    if (this.requesting()) return;
    const plan = withPlan ? this.selected() : null;
    this.requesting.set(true);
    this.requestError.set(null);
    const body = plan ? { planId: plan.id, cycle: effectiveCycle(plan, this.cycle()) } : {};
    this.service.contactRequest(body).subscribe({
      next: (response) => {
        this.requesting.set(false);
        this.requestDone.set(response);
        this.service.status().subscribe({ next: (billing) => this.billing.set(billing) });
      },
      error: (error: unknown) => {
        this.requesting.set(false);
        const view = planErrorView(error, 'Não foi possível enviar o pedido. Tente de novo.');
        this.requestError.set(view.message);
        if (view.code === BILLING_ERRORS.planNotFound || view.code === BILLING_ERRORS.planUnavailable) {
          this.selectedId.set(null);
          this.loadPlans();
        }
        if (view.code === BILLING_ERRORS.firmSuspended || view.code === BILLING_ERRORS.adminOnly || view.code === BILLING_ERRORS.firmExempt) {
          this.service.status().subscribe({ next: (billing) => this.billing.set(billing) });
        }
      },
    });
  }
}
