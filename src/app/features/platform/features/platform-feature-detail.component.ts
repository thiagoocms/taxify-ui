import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { ToastrService } from 'ngx-toastr';
import { Observable } from 'rxjs';
import { FEATURE_ERRORS, FEATURE_STAGES, FeatureStage, PlatformFeatureDetailDTO } from '../../../core/models/feature-flag.model';
import { PlatformFeatureService } from '../../../core/services/platform-feature.service';
import { Button } from '../../../shared/components/button/button';
import { InputComponent, SelectOption } from '../../../shared/components/input/input';
import { LoaderComponent } from '../../../shared/components/loader/loader';
import { Page, PageButton } from '../../../shared/components/page/page';
import {
  FEATURE_STAGE_HINTS,
  FEATURE_STAGE_LABELS,
  featureErrorView,
  firmsApply,
  isConcurrentUpdate,
  killSwitchRestriction,
  MODULE_OFF_NOTICE,
  stageChangeRestriction,
  stageLabel,
} from '../../../shared/utils/feature-flag-view';
import { formatLocalDateTime } from '../../../shared/utils/format';
import { FeatureFirmsEditorComponent } from './feature-firms-editor.component';
import { FeatureHistoryComponent } from './feature-history.component';
import { FeatureModuleNoticeComponent } from './feature-module-notice.component';
import { FeatureReasonDialogComponent } from './feature-reason-dialog.component';
import { FeatureStatusComponent } from './feature-status.component';

type PendingChange =
  | { kind: 'stage'; stage: FeatureStage }
  | { kind: 'kill-switch'; active: boolean }
  | { kind: 'firms'; firmIds: string[] };

/**
 * Console: uma funcionalidade (F-ROM-04). Situação real, estágio (6), kill switch, escritórios do piloto e histórico.
 * Toda mudança pede o motivo. As ações só do dono ficam desabilitadas, com a explicação, para quem não é dono; o 409
 * de versão recarrega a funcionalidade com aviso.
 */
@Component({
  selector: 'app-platform-feature-detail',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    FaIconComponent,
    Button,
    InputComponent,
    LoaderComponent,
    Page,
    FeatureStatusComponent,
    FeatureModuleNoticeComponent,
    FeatureFirmsEditorComponent,
    FeatureHistoryComponent,
    FeatureReasonDialogComponent,
  ],
  templateUrl: './platform-feature-detail.component.html',
  styleUrl: './platform-feature-detail.component.scss',
})
export class PlatformFeatureDetailComponent implements OnInit {
  private readonly service = inject(PlatformFeatureService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toastr = inject(ToastrService);
  private readonly destroyRef = inject(DestroyRef);

  readonly feature = signal<PlatformFeatureDetailDTO | null>(null);
  readonly platformOwner = signal(false);
  readonly moduleEnabled = signal(true);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  /** Aviso de versão (409): outra pessoa mexeu; a tela foi recarregada. */
  readonly notice = signal<string | null>(null);

  readonly pending = signal<PendingChange | null>(null);
  readonly saving = signal(false);
  readonly dialogError = signal<string | null>(null);
  readonly invalidFirmIds = signal<string[]>([]);
  readonly historyToken = signal(0);

  readonly stageControl = new FormControl<string>('', { nonNullable: true });
  readonly stageOptions: SelectOption[] = FEATURE_STAGES.map((stage) => ({ value: stage, label: FEATURE_STAGE_LABELS[stage] }));

  readonly errorIcon = faTriangleExclamation;
  readonly stageLabel = stageLabel;
  readonly stageHints = FEATURE_STAGE_HINTS;
  readonly formatDateTime = formatLocalDateTime;
  readonly moduleOffNotice = MODULE_OFF_NOTICE;
  readonly pageButtons: PageButton[] = [
    { label: 'Voltar à lista', icon: 'arrow-left', variant: 'outlined', handler: () => this.router.navigate(['/plataforma/funcionalidades']) },
  ];

  private readonly chosenStage = signal<string>('');

  /** Estágio escolhido no seletor (só vale se for um dos 6). */
  readonly targetStage = computed<FeatureStage | null>(() =>
    FEATURE_STAGES.includes(this.chosenStage() as FeatureStage) ? (this.chosenStage() as FeatureStage) : null,
  );
  readonly stageRestriction = computed(() => {
    const feature = this.feature();
    const target = this.targetStage();
    return feature && target ? stageChangeRestriction(feature, target, this.platformOwner()) : { blocked: false, reason: null };
  });
  readonly killRestriction = computed(() => {
    const feature = this.feature();
    return feature ? killSwitchRestriction(feature, this.platformOwner()) : { blocked: false, reason: null };
  });
  readonly stageUnchanged = computed(() => this.targetStage() === this.feature()?.stage);
  readonly canChangeStage = computed(
    () => !!this.targetStage() && !this.stageUnchanged() && !this.stageRestriction().blocked && this.moduleEnabled(),
  );
  readonly firmsListApplies = computed(() => firmsApply(this.feature()?.stage ?? null));

  readonly dialogTitle = computed(() => {
    const change = this.pending();
    if (!change) return '';
    switch (change.kind) {
      case 'stage':
        return 'Alterar o estágio';
      case 'kill-switch':
        return change.active ? 'Acionar o kill switch' : 'Soltar o kill switch';
      case 'firms':
        return 'Salvar os escritórios';
    }
  });

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
    this.stageControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((value) => this.chosenStage.set(value));
  }

  private get key(): string {
    return this.route.snapshot.paramMap.get('key') ?? '';
  }

  /** Lê a funcionalidade; o detalhe traz também quem está olhando e se o módulo está ligado. */
  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.service.getByKey(this.key).subscribe({
      next: (detail) => {
        this.applyDetail(detail);
        this.loading.set(false);
        this.historyToken.update((n) => n + 1);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.loadError.set(featureErrorView(error, 'Não foi possível abrir a funcionalidade.').message);
      },
    });
  }

  private applyDetail(detail: PlatformFeatureDetailDTO): void {
    this.feature.set(detail);
    this.platformOwner.set(detail.viewer?.platformOwner === true);
    this.moduleEnabled.set(detail.moduleEnabled !== false);
    this.stageControl.setValue(detail.stage ?? '', { emitEvent: false });
    this.chosenStage.set(detail.stage ?? '');
  }

  askStage(): void {
    const stage = this.targetStage();
    if (stage && this.canChangeStage()) this.openDialog({ kind: 'stage', stage });
  }

  askKillSwitch(): void {
    const feature = this.feature();
    if (!feature || this.killRestriction().blocked || !this.moduleEnabled()) return;
    this.openDialog({ kind: 'kill-switch', active: !feature.killSwitch });
  }

  askFirms(firmIds: string[]): void {
    if (this.moduleEnabled()) this.openDialog({ kind: 'firms', firmIds });
  }

  private openDialog(change: PendingChange): void {
    this.dialogError.set(null);
    this.invalidFirmIds.set([]);
    this.pending.set(change);
  }

  closeDialog(): void {
    if (this.saving()) return;
    this.pending.set(null);
    this.dialogError.set(null);
  }

  confirm(reason: string): void {
    const change = this.pending();
    const feature = this.feature();
    if (!change || !feature || this.saving()) return;
    let request: Observable<PlatformFeatureDetailDTO>;
    switch (change.kind) {
      case 'stage':
        request = this.service.changeStage(feature.key, change.stage, reason, feature.version);
        break;
      case 'kill-switch':
        request = this.service.changeKillSwitch(feature.key, change.active, reason, feature.version);
        break;
      case 'firms':
        request = this.service.replaceFirms(feature.key, change.firmIds, reason, feature.version);
        break;
    }
    this.saving.set(true);
    this.dialogError.set(null);
    this.notice.set(null);
    request.subscribe({
      next: (detail) => {
        this.saving.set(false);
        this.pending.set(null);
        this.invalidFirmIds.set([]);
        this.applyDetail(detail);
        this.historyToken.update((n) => n + 1);
        this.toastr.success('Mudança gravada. O efeito chega às instâncias em instantes.', 'Funcionalidades');
      },
      error: (error: unknown) => this.onSaveError(error),
    });
  }

  private onSaveError(error: unknown): void {
    this.saving.set(false);
    const view = featureErrorView(error, 'Não foi possível gravar a mudança.');
    if (isConcurrentUpdate(error)) {
      // Outra pessoa alterou: fecha o diálogo, recarrega e pede para refazer a mudança com os dados novos.
      this.pending.set(null);
      this.notice.set(view.message);
      this.load();
      return;
    }
    if (view.code === FEATURE_ERRORS.moduleDisabled) {
      this.moduleEnabled.set(false);
    }
    if (view.code === FEATURE_ERRORS.firmsInvalid) {
      this.invalidFirmIds.set(view.invalidFirmIds);
      // A lista com escritório inválido volta ao editor para a pessoa tirar o marcado.
      this.pending.set(null);
    }
    this.dialogError.set(this.pending() ? view.message : null);
    if (!this.pending()) {
      this.notice.set(view.message);
    }
  }
}
