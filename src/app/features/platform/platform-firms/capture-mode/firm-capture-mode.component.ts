import { Component, computed, effect, ElementRef, inject, input, signal, untracked } from '@angular/core';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import {
  CAPTURE_ERRORS,
  CAPTURE_FIELD_LABELS,
  CaptureChoice,
  CaptureProviderDTO,
  NSU_ERROR_FALLBACKS,
} from '../../../../core/models/capture-provider.model';
import { apiErrorBody, apiErrorCode, apiErrorMessage, httpStatusOf } from '../../../../core/models/api-error.model';
import { CaptureProviderService } from '../../../../core/services/capture-provider.service';
import { Button } from '../../../../shared/components/button/button';
import { ConfirmDialogService } from '../../../../shared/components/confirm-dialog/confirm-dialog.service';
import { InputComponent } from '../../../../shared/components/input/input';
import { LoaderComponent } from '../../../../shared/components/loader/loader';
import { FirmParallelExitComponent } from './firm-parallel-exit.component';
import { todayIso } from '../platform-actions';
import {
  addDaysIso,
  availableChoices,
  buildRequest,
  CHOICE_LABELS,
  confirmationText,
  CREDENTIAL_UNVERIFIED_WARNING,
  credentialText,
  pendingPreconditionsText,
  preconditionRows,
  showPreconditions,
  effectiveModeText,
  ENVIRONMENT_OFF_NOTICE,
  nsuOffInEnvironment,
  parallelDateError,
  storedModeText,
} from './capture-mode';

/**
 * Seção "Modo de captura do SIEG" da ficha do escritório (console da plataforma, só admin da plataforma): mostra o
 * modo em vigor e troca entre por período, NSU em paralelo (com data final) e NSU direto, com confirmação.
 */
@Component({
  selector: 'app-firm-capture-mode',
  standalone: true,
  imports: [FormsModule, ReactiveFormsModule, Button, InputComponent, LoaderComponent, FirmParallelExitComponent],
  templateUrl: './firm-capture-mode.component.html',
  styleUrl: './firm-capture-mode.component.scss',
})
export class FirmCaptureModeComponent {
  private readonly service = inject(CaptureProviderService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly toastr = inject(ToastrService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly firmId = input.required<string>();
  readonly firmName = input.required<string>();

  readonly provider = signal<CaptureProviderDTO | null>(null);
  readonly loadError = signal<string | null>(null);
  readonly choice = signal<CaptureChoice | null>(null);
  readonly saving = signal(false);
  readonly formError = signal<string | null>(null);

  readonly dateControl = new FormControl('', { nonNullable: true });

  readonly modeText = computed(() => (this.provider() ? effectiveModeText(this.provider()!) : ''));
  readonly environmentOff = computed(() => !!this.provider() && nsuOffInEnvironment(this.provider()!));
  readonly choices = computed(() => (this.provider() ? availableChoices(this.provider()!) : []));
  readonly labels = CHOICE_LABELS;
  readonly minDate = signal(todayIso());
  readonly environmentNotice = ENVIRONMENT_OFF_NOTICE;
  readonly storedText = computed(() => (this.provider() ? storedModeText(this.provider()!, todayIso()) : null));
  readonly preconditions = computed(() => (this.provider() ? preconditionRows(this.provider()!) : []));
  readonly preconditionsVisible = computed(() => !!this.provider() && showPreconditions(this.provider()!));
  readonly pendingText = computed(() => (this.provider() ? pendingPreconditionsText(this.provider()!) : null));
  readonly credentialLine = computed(() => (this.provider() ? credentialText(this.provider()!.credential) : ''));

  constructor() {
    effect(() => {
      this.firmId();
      untracked(() => this.load());
    });
  }

  load(): void {
    this.provider.set(null);
    this.loadError.set(null);
    this.cancel();
    this.service.get(this.firmId()).subscribe({
      next: (provider) => {
        this.provider.set(provider);
      },
      error: (error: unknown) => {
        this.loadError.set(
          httpStatusOf(error) === 404
            ? 'Escritório não encontrado. Atualize a lista.'
            : (apiErrorMessage(error) ?? 'Não foi possível carregar o modo de captura. Tente de novo.'),
        );
      },
    });
  }

  /** A saída do paralelo devolve o escritório já em NSU: a ficha passa a mostrar o novo estado. */
  onExit(provider: CaptureProviderDTO): void {
    this.provider.set(provider);
  }

  pick(choice: CaptureChoice): void {
    this.choice.set(choice);
    this.formError.set(null);
    const today = todayIso();
    this.minDate.set(today);
    this.dateControl.setValue(addDaysIso(today, this.provider()?.parallelDays ?? 30));
    this.focusLater('form');
  }

  cancel(): void {
    const wasOpen = this.choice() !== null;
    this.choice.set(null);
    this.formError.set(null);
    if (wasOpen) this.focusLater('.action-list app-button button');
  }

  /** Foco depois do próximo ciclo de renderização (o elemento ainda não existe ao trocar o estado). */
  private focusLater(selector: string): void {
    setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus());
  }

  async save(): Promise<void> {
    const choice = this.choice();
    if (!choice || this.saving()) {
      return;
    }
    const date = this.dateControl.value;
    if (choice === 'PARALLEL') {
      const invalid = parallelDateError(date, todayIso());
      if (invalid) {
        this.formError.set(invalid);
        return;
      }
    }
    const confirmed = await this.confirmDialog.ask(confirmationText(choice, this.firmName(), date, this.environmentOff()), {
      title: 'Modo de captura do SIEG',
      confirmLabel: CHOICE_LABELS[choice],
    });
    if (!confirmed) {
      return;
    }

    this.saving.set(true);
    this.formError.set(null);
    this.service.update(this.firmId(), buildRequest(choice, date)).subscribe({
      next: (provider) => {
        this.saving.set(false);
        this.provider.set(provider);
        this.choice.set(null);
        this.focusLater('.action-list app-button button');
        this.toastr.success(`Modo de captura: ${effectiveModeText(provider)}.`, this.firmName());
        if (provider.credentialWarning === 'UNVERIFIED') this.toastr.warning(CREDENTIAL_UNVERIFIED_WARNING, this.firmName());
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.formError.set(this.errorText(error));
      },
    });
  }

  private errorText(error: unknown): string {
    const status = httpStatusOf(error);
    if (apiErrorCode(error) === CAPTURE_ERRORS.filterInvalid) {
      const field = apiErrorBody(error)?.['invalidField'];
      const label = typeof field === 'string' ? CAPTURE_FIELD_LABELS[field] : undefined;
      return `${apiErrorMessage(error) ?? 'Dado inválido.'}${label ? ` Confira ${label}.` : ''}`;
    }
    if (status === 404) return 'Escritório não encontrado. Atualize a lista.';
    if (status === 0) return 'Não foi possível falar com o Taxify. Verifique sua internet.';
    const code = apiErrorCode(error);
    return apiErrorMessage(error) ?? (code && NSU_ERROR_FALLBACKS[code]) ?? 'Não foi possível salvar o modo de captura. Tente de novo.';
  }
}
