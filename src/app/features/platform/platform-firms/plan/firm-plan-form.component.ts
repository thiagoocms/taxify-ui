import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, DestroyRef, inject, input, OnInit, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormControl, ReactiveFormsModule } from '@angular/forms';
import { catchError, debounceTime, distinctUntilChanged, map, of, switchMap, tap } from 'rxjs';
import { apiErrorBody, apiErrorCode } from '../../../../core/models/api-error.model';
import {
  PLAN_ASSIGNMENT_ERRORS,
  PlanAssignmentRequestDTO,
  PlanChangeDTO,
  PlanOverLimitDTO,
  PlanPrefill,
  PlanQuoteResponseDTO,
} from '../../../../core/models/firm-plan.model';
import { PLAN_CYCLE_LABELS, PlanCardDTO, PlanCycle } from '../../../../core/models/plan-catalog.model';
import { PlatformFirmPlanService } from '../../../../core/services/platform-firm-plan.service';
import { PlatformPlanService } from '../../../../core/services/platform-plan.service';
import { Button } from '../../../../shared/components/button/button';
import { InputComponent, SelectOption } from '../../../../shared/components/input/input';
import { LoaderComponent } from '../../../../shared/components/loader/loader';
import { PlanSummaryComponent } from '../../../../shared/components/plan-summary/plan-summary';
import { Toggle } from '../../../../shared/components/toggle/toggle';
import {
  assignmentErrorText,
  assignmentKindText,
  buildAssignmentRequest,
  overLimitWarningText,
  startsOnRange,
  summaryFromQuote,
} from '../../../../shared/utils/firm-plan-view';
import { formatCurrency } from '../../../../shared/utils/format';
import { tierRangeLabel } from '../../../../shared/utils/plan-view';
import { todayIso } from '../platform-actions';

/** Plano que dá para vincular: o card da vitrine do escritório mais o id da versão publicada vigente. */
interface PlanChoice {
  card: PlanCardDTO;
  versionId: string;
}

/**
 * Formulário do vínculo (VP-RN-16): plano, faixa, ciclo, início, observação e, na troca, o motivo. A cada mudança chama a
 * cotação (debounce de 300 ms) e mostra valor, memória, tipo da troca e o aviso de acima do limite antes de confirmar.
 *
 * `standalone` tem o próprio envio ("Vincular plano" / "Trocar plano" / "Vincular mesmo assim"); `embedded` vai dentro do
 * diálogo de "Liberar": quem o hospeda chama {@link prepare} e leva o corpo no `release`.
 */
@Component({
  selector: 'app-firm-plan-form',
  standalone: true,
  imports: [NgTemplateOutlet, ReactiveFormsModule, Button, InputComponent, LoaderComponent, PlanSummaryComponent, Toggle],
  templateUrl: './firm-plan-form.component.html',
  styleUrl: './firm-plan-form.component.scss',
})
export class FirmPlanFormComponent implements OnInit {
  private readonly firmPlans = inject(PlatformFirmPlanService);
  private readonly catalog = inject(PlatformPlanService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly firmId = input.required<string>();
  readonly mode = input<'standalone' | 'embedded'>('standalone');
  /** Id do vínculo atual que a tela mostrou (`expectedCurrentAssignmentId`); nulo = ainda sem vínculo. */
  readonly currentAssignmentId = input<string | null>(null);
  readonly currentStartsOn = input<string | null>(null);
  readonly prefill = input<PlanPrefill | null>(null);

  readonly saved = output<PlanChangeDTO>();
  readonly cancelled = output<void>();
  /** O vínculo mudou enquanto a tela estava aberta (`stale`): quem hospeda recarrega o plano. */
  readonly stale = output<void>();

  readonly today = todayIso();
  readonly choices = signal<PlanChoice[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly prefillNotice = signal<string | null>(null);

  readonly quote = signal<PlanQuoteResponseDTO | null>(null);
  readonly quoting = signal(false);
  readonly quoteError = signal<string | null>(null);
  /** Acima do limite: vem da cotação ou do 409 `over.limit` do envio. */
  readonly overLimit = signal<PlanOverLimitDTO | null>(null);
  readonly versionNotice = signal<string | null>(null);
  readonly saving = signal(false);
  readonly submitError = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    planId: [''],
    cycle: ['MONTHLY' as PlanCycle],
    tier: [''],
    startsOn: [this.today],
    note: [''],
    reason: [''],
  });
  /** No diálogo de liberar não há botão "Vincular mesmo assim": o interruptor faz o papel. */
  readonly acknowledgeControl = new FormControl(false, { nonNullable: true });

  private readonly formValue = signal(this.form.getRawValue());

  readonly isChange = computed(() => this.currentAssignmentId() !== null);
  readonly selected = computed(() => this.choices().find((choice) => choice.card.id === this.formValue().planId) ?? null);
  readonly planOptions = computed<SelectOption[]>(() => [
    { value: '', label: 'Escolha o plano' },
    ...this.choices().map(({ card }) => ({ value: card.id, label: `${card.name} (versão ${card.versionNumber})` })),
  ]);
  readonly cycleOptions = computed<SelectOption[]>(() => {
    const annual = this.selected()?.card.annualEnabled ?? false;
    return (['MONTHLY', 'ANNUAL'] as PlanCycle[])
      .filter((cycle) => cycle === 'MONTHLY' || annual)
      .map((cycle) => ({ value: cycle, label: PLAN_CYCLE_LABELS[cycle] }));
  });
  /** Só faixas iguais ou acima da calculada pelo uso (VP-RN-04); antes da primeira cotação, todas. */
  readonly tierOptions = computed<SelectOption[]>(() => {
    const card = this.selected()?.card;
    if (!card || card.pricingModel !== 'TIERED_BY_COMPANIES' || !card.tiers?.length) return [];
    const minimum = this.quote()?.quote.calculatedTier?.from ?? 0;
    return [
      { value: '', label: 'Faixa calculada pelo uso' },
      ...card.tiers
        .filter((tier) => tier.fromCompanies >= minimum)
        .map((tier) => ({
          value: String(tier.fromCompanies),
          label: `${tierRangeLabel(tier.fromCompanies, tier.toCompanies)} · ${formatCurrency(tier.monthlyAmount)} por mês`,
        })),
    ];
  });
  readonly range = computed(() => startsOnRange(this.today, this.currentStartsOn()));
  readonly summary = computed(() => {
    const quote = this.quote();
    return quote ? summaryFromQuote(quote) : null;
  });
  readonly kindText = computed(() => {
    const quote = this.quote();
    return quote ? assignmentKindText(quote.quote) : '';
  });
  readonly overLimitText = computed(() => {
    const over = this.overLimit();
    return over ? overLimitWarningText(over) : null;
  });
  readonly submitLabel = computed(() => {
    if (this.saving()) return 'Gravando...';
    if (this.overLimit()) return 'Vincular mesmo assim';
    return this.isChange() ? 'Trocar plano' : 'Vincular plano';
  });

  ngOnInit(): void {
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.formValue.set(this.form.getRawValue()));
    this.form.valueChanges
      .pipe(
        map((value) => [value.planId, value.cycle, value.tier, value.startsOn].join('|')),
        distinctUntilChanged(),
        debounceTime(300),
        switchMap(() => this.requestQuote()),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
    this.loadChoices();
  }

  /** Planos que o escritório poderia ver (preview) com a versão publicada vigente (lista de planos). */
  loadChoices(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.catalog.preview({ firmId: this.firmId() }).subscribe({
      next: (showcase) => {
        this.choices.set(this.toChoices(showcase.plans));
        this.loading.set(false);
        // O pedido pré-escolhe plano e ciclo: a mudança do formulário dispara a cotação (debounce).
        this.applyPrefill();
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.loadError.set(assignmentErrorText(error, 'Não foi possível carregar os planos. Tente de novo.'));
      },
    });
  }

  /** Só planos com preço e com a versão publicada vigente (`card.versionId`). */
  private toChoices(cards: PlanCardDTO[]): PlanChoice[] {
    return cards
      .filter((card) => card.priceStatus !== 'TO_DEFINE' && !!card.versionId)
      .map((card) => ({ card, versionId: card.versionId! }));
  }

  private applyPrefill(): void {
    const prefill = this.prefill();
    if (!prefill || this.form.controls.planId.value) return;
    const choice = this.choices().find((item) => item.card.id === prefill.planId);
    if (!choice) {
      if (prefill.planId) {
        this.prefillNotice.set('O plano do pedido não está mais disponível para vincular: escolha outro.');
      }
      return;
    }
    const cycle: PlanCycle = prefill.cycle === 'ANNUAL' && choice.card.annualEnabled ? 'ANNUAL' : 'MONTHLY';
    this.form.patchValue({ planId: choice.card.id, cycle });
    // O pedido foi feito numa versão e a vigente é outra: mostra as duas e o valor cotado no pedido, para comparar.
    if (prefill.planVersionId && choice.versionId !== prefill.planVersionId) {
      const quoted = prefill.quotedAmount != null ? ` (valor cotado no pedido: ${formatCurrency(prefill.quotedAmount)})` : '';
      this.prefillNotice.set(
        `O pedido foi feito na versão ${prefill.planVersionNumber ?? '?'}; a vigente é a versão ${choice.card.versionNumber}${quoted}. O valor abaixo é o da versão vigente.`,
      );
    }
  }

  private currentValues() {
    return this.form.getRawValue();
  }

  /** Corpo do pedido com o que está no formulário, ou nulo enquanto falta plano ou início. */
  private requestBody(acknowledge: boolean): PlanAssignmentRequestDTO | null {
    const choice = this.selected();
    const value = this.currentValues();
    if (!choice || !/^\d{4}-\d{2}-\d{2}$/.test(value.startsOn)) return null;
    return buildAssignmentRequest(
      { ...value, planVersionId: choice.versionId, tierFromCompanies: value.tier },
      {
        expectedCurrentAssignmentId: this.currentAssignmentId(),
        contactRequestId: this.prefill()?.contactRequestId ?? null,
        acknowledgeOverLimit: acknowledge,
      },
    );
  }

  private requestQuote() {
    const body = this.requestBody(false);
    if (!body) {
      this.quote.set(null);
      this.overLimit.set(null);
      return of(null);
    }
    this.quoting.set(true);
    this.quoteError.set(null);
    return this.firmPlans.quote(this.firmId(), body).pipe(
      tap({
        next: (response) => {
          this.quoting.set(false);
          this.quote.set(response);
          this.overLimit.set(response.warnings.overLimit);
          if (response.warnings.versionChanged) this.refreshVersion();
        },
        error: (error: unknown) => {
          this.quoting.set(false);
          this.quote.set(null);
          this.overLimit.set(null);
          this.quoteError.set(assignmentErrorText(error, 'Não foi possível calcular o valor.'));
          if (apiErrorCode(error) === PLAN_ASSIGNMENT_ERRORS.versionChanged) this.refreshVersion();
          if (apiErrorCode(error) === PLAN_ASSIGNMENT_ERRORS.stale) this.stale.emit();
        },
      }),
      // Erro já tratado acima: o fluxo do debounce continua vivo para a próxima mudança.
      catchError(() => of(null)),
    );
  }

  /** Publicaram outra versão com a tela aberta: recarrega as versões e cota de novo. */
  private refreshVersion(): void {
    this.versionNotice.set('Uma versão nova deste plano foi publicada. O valor foi recalculado: confira antes de confirmar.');
    this.catalog.preview({ firmId: this.firmId() }).subscribe({
      next: (showcase) => {
        this.choices.set(this.toChoices(showcase.plans));
        this.requestQuote().subscribe();
      },
    });
  }

  /**
   * Confere o formulário e devolve o corpo do pedido (ou nulo, com a mensagem em `submitError`). `acknowledge` = o
   * clique é a confirmação de "vincular mesmo assim"; no diálogo de liberar vale o interruptor.
   */
  prepare(acknowledge = this.acknowledgeControl.value): PlanAssignmentRequestDTO | null {
    this.submitError.set(null);
    const value = this.currentValues();
    if (!this.selected()) {
      this.submitError.set('Escolha o plano.');
      return null;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value.startsOn)) {
      this.submitError.set('Informe o início do contrato.');
      return null;
    }
    if (this.isChange() && !value.reason.trim()) {
      this.form.controls.reason.setErrors({ server: 'Informe o motivo da troca.' });
      this.form.controls.reason.markAsTouched();
      this.submitError.set('Informe o motivo da troca: ele fica gravado no histórico do escritório.');
      return null;
    }
    if (this.overLimit() && !acknowledge) {
      this.submitError.set('O escritório passa do limite do plano: confirme "Vincular mesmo assim" para continuar.');
      return null;
    }
    return this.requestBody(acknowledge);
  }

  /** Envio do modo `standalone`. */
  submit(): void {
    if (this.saving()) return;
    const body = this.prepare();
    if (!body) return;
    this.saving.set(true);
    this.firmPlans.assign(this.firmId(), body).subscribe({
      next: (change) => {
        this.saving.set(false);
        this.saved.emit(change);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.showSubmitError(error);
      },
    });
  }

  /** Erros do envio: o texto da API, o campo marcado e a reação certa para cada code. */
  showSubmitError(error: unknown): void {
    const code = apiErrorCode(error);
    const body = apiErrorBody(error);
    this.submitError.set(assignmentErrorText(error, 'Não foi possível gravar o plano. Tente de novo.'));
    switch (code) {
      case PLAN_ASSIGNMENT_ERRORS.overLimit:
        this.overLimit.set({
          companiesInUse: Number(body?.['companiesInUse'] ?? 0),
          maxCompanies: (body?.['maxCompanies'] as number | null | undefined) ?? null,
          usersInUse: Number(body?.['usersInUse'] ?? 0),
          maxUsers: (body?.['maxUsers'] as number | null | undefined) ?? null,
        });
        break;
      case PLAN_ASSIGNMENT_ERRORS.versionChanged:
        this.refreshVersion();
        break;
      case PLAN_ASSIGNMENT_ERRORS.stale:
        this.stale.emit();
        break;
      case PLAN_ASSIGNMENT_ERRORS.tierBelowUsage:
      case PLAN_ASSIGNMENT_ERRORS.tierInvalid:
        this.markServer('tier');
        break;
      case PLAN_ASSIGNMENT_ERRORS.startInvalid:
        this.markServer('startsOn');
        break;
      case PLAN_ASSIGNMENT_ERRORS.reasonRequired:
        this.markServer('reason');
        break;
      case PLAN_ASSIGNMENT_ERRORS.cycleUnavailable:
        this.markServer('cycle');
        break;
    }
  }

  private markServer(field: 'tier' | 'startsOn' | 'reason' | 'cycle'): void {
    const control = this.form.controls[field];
    control.setErrors({ server: this.submitError() });
    control.markAsTouched();
  }
}
