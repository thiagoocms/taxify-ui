import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { FaIconComponent, FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { faClockRotateLeft, faTriangleExclamation, faXmark } from '@fortawesome/free-solid-svg-icons';
import { ToastrService } from 'ngx-toastr';
import { map, Observable } from 'rxjs';
import {
  PLAN_PRICE_STATUS_LABELS,
  PLAN_VERSION_STATUS_LABELS,
  PLAN_VISIBILITY_LABELS,
  PlanFeatureDTO,
  PlanVersionDTO,
  PlanVisibility,
  PlatformPlanDetailDTO,
  PlatformPlanSaveDTO,
} from '../../../core/models/plan-catalog.model';
import { PlatformFirmService } from '../../../core/services/platform-firm.service';
import { PlatformPlanService } from '../../../core/services/platform-plan.service';
import { Button } from '../../../shared/components/button/button';
import { InputComponent, SelectOption } from '../../../shared/components/input/input';
import { LoaderComponent } from '../../../shared/components/loader/loader';
import { Modal } from '../../../shared/components/modal/modal';
import { Page, PageButton } from '../../../shared/components/page/page';
import { formatCurrency, formatLocalDateTime } from '../../../shared/utils/format';
import { limitLabel, planErrorView, priceStatusBadge, tierRangeLabel } from '../../../shared/utils/plan-view';
import { PlanHistoryComponent } from './plan-history.component';
import { PlanVersionEditorComponent } from './plan-version-editor.component';

/**
 * Console: um plano (F-CC-03a e 03b). Dados do plano (código só na criação), visibilidade e escritórios privados, as
 * versões (a publicada, o rascunho e as substituídas), o editor do rascunho, a publicação com motivo e o histórico.
 * Rota `/plataforma/planos/novo` cria; `/plataforma/planos/:id` edita.
 */
@Component({
  selector: 'app-platform-plan-detail',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    FaIconComponent,
    Button,
    InputComponent,
    LoaderComponent,
    Modal,
    Page,
    PlanHistoryComponent,
    PlanVersionEditorComponent,
  ],
  templateUrl: './platform-plan-detail.component.html',
  styleUrl: './platform-plan-detail.component.scss',
})
export class PlatformPlanDetailComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(PlatformPlanService);
  private readonly firmService = inject(PlatformFirmService);
  private readonly toastr = inject(ToastrService);

  readonly planId = signal<string | null>(null);
  readonly plan = signal<PlatformPlanDetailDTO | null>(null);
  readonly features = signal<PlanFeatureDTO[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);

  readonly saving = signal(false);
  readonly formError = signal<string | null>(null);
  readonly visibility = signal<PlanVisibility>('PUBLIC');

  readonly firmIds = signal<string[]>([]);
  readonly firmNames = signal<Record<string, string>>({});
  readonly firmsDirty = signal(false);
  readonly firmsSaving = signal(false);
  readonly firmsError = signal<string | null>(null);
  readonly firmSearch = this.fb.group({ search: [''] });
  readonly searchFirms = (term: string): Observable<{ id: string; name: string }[]> =>
    this.firmService.getAll({ page: 0, size: 8 }, { q: term }).pipe(map((page) => page.content));

  readonly editingVersionId = signal<string | null>(null);
  readonly versionError = signal<string | null>(null);
  readonly creatingVersion = signal(false);

  readonly publishTarget = signal<PlanVersionDTO | null>(null);
  readonly publishing = signal(false);
  readonly publishError = signal<string | null>(null);
  readonly reasonControl = new FormControl('', { nonNullable: true, validators: [Validators.required] });

  readonly historyOpen = signal(false);

  readonly warnIcon = faTriangleExclamation;
  readonly removeIcon = faXmark;
  readonly visibilityLabels = PLAN_VISIBILITY_LABELS;
  readonly versionLabels = PLAN_VERSION_STATUS_LABELS;
  readonly priceLabels = PLAN_PRICE_STATUS_LABELS;
  readonly priceBadge = priceStatusBadge;
  readonly formatCurrency = formatCurrency;
  readonly formatDateTime = formatLocalDateTime;
  readonly tierRangeLabel = tierRangeLabel;
  readonly limitLabel = limitLabel;

  readonly visibilityOptions: SelectOption[] = [
    { value: 'PUBLIC', label: 'Pública: aparece para todos os escritórios' },
    { value: 'PRIVATE', label: 'Privada: só para os escritórios escolhidos' },
  ];
  readonly activeOptions: SelectOption[] = [
    { value: 'true', label: 'Ativo: à venda' },
    { value: 'false', label: 'Inativo: fora da venda (assinaturas em curso continuam)' },
  ];

  readonly form = this.fb.nonNullable.group({
    code: ['', [Validators.required, Validators.pattern(/^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/)]],
    name: ['', [Validators.required, Validators.maxLength(150)]],
    description: ['', Validators.maxLength(1000)],
    displayOrder: [null as number | null],
    visibility: ['PUBLIC' as PlanVisibility],
    active: ['true'],
  });

  readonly moduleLabels = computed(() => Object.fromEntries(this.features().map((f) => [f.code, f.label])));
  readonly isNew = computed(() => this.planId() === null);
  readonly versions = computed(() => this.plan()?.versions ?? []);
  readonly draft = computed(() => this.versions().find((version) => version.status === 'DRAFT') ?? null);
  readonly published = computed(() => this.versions().find((version) => version.status === 'PUBLISHED') ?? null);
  readonly editingVersion = computed(() => this.versions().find((version) => version.id === this.editingVersionId()) ?? null);

  readonly pageTitle = computed(() => (this.isNew() ? 'Novo plano do Taxify' : `Plano: ${this.plan()?.name ?? ''}`));
  readonly pageButtons = computed<PageButton[]>(() => {
    const buttons: PageButton[] = [
      { label: 'Voltar', icon: 'arrow-left', variant: 'outlined', severity: 'secondary', handler: () => this.router.navigate(['/plataforma/planos']) },
    ];
    if (!this.isNew()) {
      buttons.push({ label: 'Histórico', icon: 'clock-rotate-left', variant: 'outlined', handler: () => this.historyOpen.set(true) });
    }
    return buttons;
  });

  constructor() {
    inject(FaIconLibrary).addIcons(faClockRotateLeft);
  }

  ngOnInit(): void {
    this.form.controls.visibility.valueChanges.subscribe((value) => this.visibility.set(value));
    this.service.features().subscribe({ next: (features) => this.features.set(features), error: () => undefined });
    const id = this.route.snapshot.paramMap.get('id');
    if (!id || id === 'novo') {
      this.planId.set(null);
      this.loading.set(false);
      return;
    }
    this.planId.set(id);
    this.load();
  }

  load(): void {
    const id = this.planId();
    if (!id) return;
    this.loading.set(true);
    this.loadError.set(null);
    this.service.getById(id).subscribe({
      next: (plan) => {
        this.applyPlan(plan);
        this.loading.set(false);
        this.resolveFirmNames(plan.firmIds);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.loadError.set(planErrorView(error, 'Não foi possível abrir o plano.').message);
      },
    });
  }

  private applyPlan(plan: PlatformPlanDetailDTO): void {
    this.plan.set(plan);
    this.visibility.set(plan.visibility);
    this.form.reset({
      code: plan.code,
      name: plan.name,
      description: plan.description ?? '',
      displayOrder: plan.displayOrder,
      visibility: plan.visibility,
      active: String(plan.active),
    });
    this.form.controls.code.disable({ emitEvent: false });
    this.firmIds.set(plan.firmIds ?? []);
    this.firmsDirty.set(false);
    // O rascunho abre no editor; sem rascunho, nada aberto.
    const draft = plan.versions.find((version) => version.status === 'DRAFT');
    this.editingVersionId.set(draft?.id ?? null);
  }

  private resolveFirmNames(ids: string[]): void {
    if (!ids.length) return;
    this.firmService.getAll({ page: 0, size: 200 }).subscribe({
      next: (page) => {
        const names = { ...this.firmNames() };
        for (const firm of page.content) names[firm.id] = firm.name;
        this.firmNames.set(names);
      },
      error: () => undefined,
    });
  }

  firmLabel(id: string): string {
    return this.firmNames()[id] ?? `Escritório ${id.slice(0, 8)}`;
  }

  // -------------------------------------------------------------- Plano --
  savePlan(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.formError.set('Confira os campos marcados.');
      return;
    }
    const value = this.form.getRawValue();
    const body: PlatformPlanSaveDTO = {
      name: value.name.trim(),
      description: value.description.trim() || null,
      displayOrder: value.displayOrder,
      visibility: value.visibility,
    };
    this.saving.set(true);
    this.formError.set(null);
    const id = this.planId();
    const request = id
      ? this.service.update(id, { ...body, active: value.active === 'true' })
      : this.service.create({ ...body, code: value.code.trim().toUpperCase() });
    request.subscribe({
      next: (plan) => {
        this.saving.set(false);
        this.toastr.success(id ? 'Plano gravado.' : 'Plano criado com a versão 1 em rascunho.', 'Planos do Taxify');
        if (!id) {
          this.router.navigate(['/plataforma/planos', plan.id]);
          return;
        }
        this.applyPlan(plan);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        const view = planErrorView(error, 'Não foi possível gravar o plano.');
        this.formError.set(view.message);
        const field = view.code === 'error.platform.plan.code.exists' ? 'code' : view.field;
        const control = field && field in this.form.controls ? this.form.get(field) : null;
        if (control) {
          control.setErrors({ server: view.message });
          control.markAsTouched();
        }
      },
    });
  }

  // ------------------------------------------------ Escritórios privados --
  addFirm(firm: { id: string; name: string }): void {
    if (!firm?.id) return;
    this.firmNames.update((names) => ({ ...names, [firm.id]: firm.name }));
    if (!this.firmIds().includes(firm.id)) {
      this.firmIds.update((ids) => [...ids, firm.id]);
      this.firmsDirty.set(true);
    }
    this.firmSearch.reset({ search: '' });
  }

  removeFirm(id: string): void {
    this.firmIds.update((ids) => ids.filter((item) => item !== id));
    this.firmsDirty.set(true);
  }

  saveFirms(): void {
    const id = this.planId();
    if (!id) return;
    this.firmsSaving.set(true);
    this.firmsError.set(null);
    this.service.replaceFirms(id, this.firmIds()).subscribe({
      next: (result) => {
        this.firmsSaving.set(false);
        this.firmIds.set(result.firmIds ?? this.firmIds());
        this.firmsDirty.set(false);
        this.toastr.success('Escritórios do plano gravados.', 'Planos do Taxify');
      },
      error: (error: unknown) => {
        this.firmsSaving.set(false);
        this.firmsError.set(planErrorView(error, 'Não foi possível gravar os escritórios.').message);
      },
    });
  }

  // ----------------------------------------------------------- Versões --
  newVersion(): void {
    const id = this.planId();
    if (!id) return;
    this.creatingVersion.set(true);
    this.versionError.set(null);
    this.service.createVersion(id).subscribe({
      next: () => {
        this.creatingVersion.set(false);
        this.load();
      },
      error: (error: unknown) => {
        this.creatingVersion.set(false);
        this.versionError.set(planErrorView(error, 'Não foi possível criar a versão.').message);
        this.load();
      },
    });
  }

  editVersion(version: PlanVersionDTO): void {
    this.editingVersionId.set(version.id);
  }

  onVersionSaved(version: PlanVersionDTO): void {
    this.toastr.success(`Rascunho v${version.number} gravado.`, 'Planos do Taxify');
    this.plan.update((plan) =>
      plan ? { ...plan, versions: plan.versions.map((item) => (item.id === version.id ? version : item)) } : plan,
    );
  }

  askPublish(version: PlanVersionDTO): void {
    this.reasonControl.reset('');
    this.publishError.set(null);
    this.publishTarget.set(version);
  }

  closePublish(): void {
    this.publishTarget.set(null);
  }

  confirmPublish(): void {
    const version = this.publishTarget();
    const id = this.planId();
    if (!version || !id) return;
    const reason = this.reasonControl.value.trim();
    if (!reason) {
      this.reasonControl.markAsTouched();
      this.reasonControl.setErrors({ server: 'Informe o motivo da publicação.' });
      return;
    }
    this.publishing.set(true);
    this.publishError.set(null);
    this.service.publish(id, version.id, reason).subscribe({
      next: (published) => {
        this.publishing.set(false);
        this.publishTarget.set(null);
        this.toastr.success(`Versão ${published.number} publicada.`, 'Planos do Taxify');
        this.load();
      },
      error: (error: unknown) => {
        this.publishing.set(false);
        const view = planErrorView(error, 'Não foi possível publicar a versão.');
        this.publishError.set(view.message);
        if (view.code === 'error.platform.reason.required') {
          this.reasonControl.setErrors({ server: view.message });
          this.reasonControl.markAsTouched();
        }
        // Qualquer regra de preço recusada na publicação (rascunho antigo) pede para voltar ao editor.
      },
    });
  }

  tiersText(version: PlanVersionDTO): string {
    return [...version.tiers]
      .sort((a, b) => a.fromCompanies - b.fromCompanies)
      .map((tier) => `${tierRangeLabel(tier.fromCompanies, tier.toCompanies)}: ${formatCurrency(tier.monthlyAmount)}`)
      .join(' · ');
  }

  moduleLabel(code: string): string {
    return this.features().find((feature) => feature.code === code)?.label ?? code;
  }
}
