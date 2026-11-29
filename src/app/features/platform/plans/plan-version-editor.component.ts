import { Component, computed, DestroyRef, inject, input, OnInit, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormBuilder, FormControl, FormGroup, ReactiveFormsModule, AbstractControl } from '@angular/forms';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faCircleInfo, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import {
  PLAN_PRICE_STATUS_LABELS,
  PLAN_PRICING_MODEL_LABELS,
  PlanFeatureDTO,
  PlanPriceStatus,
  PlanPricingModel,
  PlanVersionDTO,
} from '../../../core/models/plan-catalog.model';
import { PlatformPlanService } from '../../../core/services/platform-plan.service';
import { Button } from '../../../shared/components/button/button';
import { InputComponent, SelectOption } from '../../../shared/components/input/input';
import { Toggle } from '../../../shared/components/toggle/toggle';
import { deriveTierFrom, planErrorView, tierRangeLabel } from '../../../shared/utils/plan-view';
import { buildVersionBody, VersionFormValue, versionToFormValue } from './plan-version-form';

type TierGroup = FormGroup<{ to: FormControl<number | string | null>; amount: FormControl<string> }>;

/**
 * Editor da versão em rascunho (CC-RN-01a a 01c): status e modelo de preço, valor fixo ou faixas, anual e desconto,
 * limites e módulos da lista fechada do backend. O "de" de cada faixa é sempre o "até" da anterior mais 1 e a última
 * faixa termina no limite de empresas (sem limite, fica sem teto). Erro de campo da API marca o campo.
 */
@Component({
  selector: 'app-plan-version-editor',
  standalone: true,
  imports: [ReactiveFormsModule, FaIconComponent, Button, InputComponent, Toggle],
  templateUrl: './plan-version-editor.component.html',
  styleUrl: './plan-version-editor.component.scss',
})
export class PlanVersionEditorComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly service = inject(PlatformPlanService);
  private readonly destroyRef = inject(DestroyRef);

  readonly planId = input.required<string>();
  readonly version = input.required<PlanVersionDTO>();
  /** Limites e módulos conhecidos do backend (rótulos em pt). */
  readonly features = input.required<PlanFeatureDTO[]>();

  readonly saved = output<PlanVersionDTO>();
  readonly publishRequested = output<PlanVersionDTO>();

  readonly saving = signal(false);
  readonly formError = signal<string | null>(null);
  readonly dirty = signal(false);
  readonly modules = signal<Set<string>>(new Set());
  readonly priceStatus = signal<PlanPriceStatus>('TO_DEFINE');
  readonly pricingModel = signal<PlanPricingModel>('FIXED');
  readonly annualEnabled = signal(false);
  readonly maxCompanies = signal<number | null>(null);

  readonly moduleOptions = computed(() => this.features().filter((feature) => feature.kind === 'MODULE'));
  readonly showValues = computed(() => this.priceStatus() !== 'TO_DEFINE');
  readonly isTiered = computed(() => this.pricingModel() === 'TIERED_BY_COMPANIES');

  readonly infoIcon = faCircleInfo;
  readonly warnIcon = faTriangleExclamation;
  readonly statusOptions: SelectOption[] = (Object.keys(PLAN_PRICE_STATUS_LABELS) as PlanPriceStatus[]).map((value) => ({
    value,
    label: PLAN_PRICE_STATUS_LABELS[value],
  }));
  readonly modelOptions: SelectOption[] = (Object.keys(PLAN_PRICING_MODEL_LABELS) as PlanPricingModel[]).map((value) => ({
    value,
    label: PLAN_PRICING_MODEL_LABELS[value],
  }));

  readonly tiers = new FormArray<TierGroup>([]);

  readonly form = this.fb.group({
    priceStatus: ['TO_DEFINE' as PlanPriceStatus],
    pricingModel: ['FIXED' as PlanPricingModel],
    monthlyAmount: [''],
    tiers: this.tiers,
    annualEnabled: [false],
    annualDiscount: [''],
    maxCompanies: [null as number | string | null],
    maxUsers: [null as number | string | null],
  });

  private tierGroup(to: number | string | null = null, amount = ''): TierGroup {
    return new FormGroup({
      to: new FormControl<number | string | null>(to),
      amount: new FormControl(amount, { nonNullable: true }),
    });
  }

  ngOnInit(): void {
    this.reset(this.version());
    this.form.controls.priceStatus.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((v) => this.priceStatus.set(v ?? 'TO_DEFINE'));
    this.form.controls.pricingModel.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((v) => {
      this.pricingModel.set(v ?? 'FIXED');
      if (v === 'TIERED_BY_COMPANIES' && !this.tiers.length) this.addTier();
    });
    this.form.controls.annualEnabled.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((v) => this.annualEnabled.set(!!v));
    this.form.controls.maxCompanies.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((v) => this.maxCompanies.set(v === '' || v == null ? null : Number(v)));
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.dirty.set(true));
  }

  private reset(version: PlanVersionDTO): void {
    const value = versionToFormValue(version);
    this.tiers.clear();
    value.tiers.forEach((tier) => this.tiers.push(this.tierGroup(tier.to, tier.amount)));
    this.form.patchValue(
      {
        priceStatus: value.priceStatus,
        pricingModel: value.pricingModel,
        monthlyAmount: value.monthlyAmount,
        annualEnabled: value.annualEnabled,
        annualDiscount: value.annualDiscount,
        maxCompanies: value.maxCompanies,
        maxUsers: value.maxUsers,
      },
      { emitEvent: false },
    );
    this.priceStatus.set(value.priceStatus);
    this.pricingModel.set(value.pricingModel);
    this.annualEnabled.set(value.annualEnabled);
    this.maxCompanies.set(value.maxCompanies == null || value.maxCompanies === '' ? null : Number(value.maxCompanies));
    this.modules.set(new Set(version.modules ?? []));
    this.dirty.set(false);
    this.formError.set(null);
  }

  addTier(): void {
    this.tiers.push(this.tierGroup());
    this.dirty.set(true);
  }

  removeTier(index: number): void {
    this.tiers.removeAt(index);
    this.dirty.set(true);
  }

  isLastTier(index: number): boolean {
    return index === this.tiers.length - 1;
  }

  /** "de" da faixa: o "até" da anterior mais 1 (a primeira em 1). */
  fromOf(index: number): number {
    const previous = index > 0 ? Number(this.tiers.at(index - 1).value.to) || null : null;
    return deriveTierFrom(previous, index);
  }

  /** Rótulo da faixa, ex.: "1 a 10 empresas". */
  rangeText(index: number): string {
    const last = this.isLastTier(index);
    const raw = last ? this.maxCompanies() : this.tiers.at(index).value.to;
    const to = raw === '' || raw == null ? null : Number(raw);
    return tierRangeLabel(this.fromOf(index), to);
  }

  toggleModule(code: string, checked: boolean): void {
    const next = new Set(this.modules());
    if (checked) next.add(code);
    else next.delete(code);
    this.modules.set(next);
    this.dirty.set(true);
  }

  private clearServerErrors(): void {
    const clear = (control: AbstractControl | null) => {
      if (control?.errors?.['server']) control.setErrors(null);
    };
    Object.values(this.form.controls).forEach((control) => clear(control));
    this.tiers.controls.forEach((group) => Object.values(group.controls).forEach((control) => clear(control)));
  }

  private mark(control: AbstractControl | null | undefined, message: string | undefined): void {
    if (!control || !message) return;
    control.setErrors({ server: message });
    control.markAsTouched();
  }

  private markFields(errors: Record<string, string>): void {
    const c = this.form.controls;
    this.mark(c.monthlyAmount, errors['monthlyAmount']);
    this.mark(c.annualDiscount, errors['annualDiscount']);
    this.mark(c.maxCompanies, errors['maxCompanies']);
    this.mark(c.maxUsers, errors['maxUsers']);
    this.tiers.controls.forEach((group, index) => {
      this.mark(group.controls.amount, errors[`tier.${index + 1}.amount`]);
    });
  }

  save(): void {
    this.clearServerErrors();
    const value = this.form.getRawValue() as unknown as VersionFormValue;
    const { body, errors } = buildVersionBody(value, [...this.modules()]);
    if (!body) {
      this.markFields(errors);
      this.formError.set(errors['tiers'] ?? 'Confira os campos marcados.');
      return;
    }
    this.saving.set(true);
    this.formError.set(null);
    this.service.updateVersion(this.planId(), this.version().id, body).subscribe({
      next: (version) => {
        this.saving.set(false);
        this.reset(version);
        this.saved.emit(version);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        const view = planErrorView(error, 'Não foi possível gravar a versão.');
        this.formError.set(view.message);
        this.markServerField(view.field, view.tier, view.message);
      },
    });
  }

  /** `invalidField` do backend marca o campo (e a faixa, quando vier a posição). */
  private markServerField(field: string | null, tier: number | null, message: string): void {
    const c = this.form.controls;
    switch (field) {
      case 'monthlyAmount':
        this.mark(c.monthlyAmount, message);
        break;
      case 'annualDiscountPercent':
        this.mark(c.annualDiscount, message);
        break;
      case 'maxCompanies':
        this.mark(c.maxCompanies, message);
        break;
      case 'maxUsers':
        this.mark(c.maxUsers, message);
        break;
      case 'priceStatus':
        this.mark(c.priceStatus, message);
        break;
      case 'pricingModel':
        this.mark(c.pricingModel, message);
        break;
      case 'tiers':
        if (tier) this.mark(this.tiers.at(tier - 1)?.controls.amount, message);
        break;
    }
  }

  requestPublish(): void {
    this.publishRequested.emit(this.version());
  }

  cancelEdit(): void {
    this.reset(this.version());
  }
}
