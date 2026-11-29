import { Component, computed, effect, ElementRef, inject, input, output, signal, untracked } from '@angular/core';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { apiErrorMessage, httpStatusOf } from '../../../../core/models/api-error.model';
import {
  CaptureProviderDTO,
  OVERRIDE_REASON_LABELS,
  OVERRIDE_REASONS,
  ParallelOverrideReason,
  ParallelReportDTO,
} from '../../../../core/models/capture-provider.model';
import { CaptureProviderService } from '../../../../core/services/capture-provider.service';
import { Button } from '../../../../shared/components/button/button';
import { ConfirmDialogService } from '../../../../shared/components/confirm-dialog/confirm-dialog.service';
import { InputComponent, SelectOption } from '../../../../shared/components/input/input';
import { LoaderComponent } from '../../../../shared/components/loader/loader';
import { ParallelReportComponent } from '../../../capture-panel/parallel-report/parallel-report.component';
import { notReadyReason, parallelExitErrorText } from '../../../capture-panel/parallel-report/parallel-report';
import { approvalText, exitConfirmationText } from './capture-mode';

/**
 * Saída do paralelo de um escritório (console da plataforma): data-alvo e atraso, sequência de dias aprovados,
 * verificações do dia, tabela do relatório e a aprovação. "Encerrar paralelo" só habilita com `ready`; "Encerrar mesmo
 * assim" pede um motivo da lista fechada (OVERRIDE). Toda a conta do critério é do backend.
 */
@Component({
  selector: 'app-firm-parallel-exit',
  standalone: true,
  imports: [FormsModule, ReactiveFormsModule, Button, InputComponent, LoaderComponent, ParallelReportComponent],
  templateUrl: './firm-parallel-exit.component.html',
  styleUrl: './firm-parallel-exit.component.scss',
})
export class FirmParallelExitComponent {
  private readonly service = inject(CaptureProviderService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly toastr = inject(ToastrService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly firmId = input.required<string>();
  readonly firmName = input.required<string>();
  readonly provider = input.required<CaptureProviderDTO>();
  /** O estado novo do escritório depois de aprovar a saída. */
  readonly providerChange = output<CaptureProviderDTO>();

  readonly report = signal<ParallelReportDTO | null>(null);
  readonly loadError = signal<string | null>(null);
  readonly loading = signal(false);
  readonly overrideOpen = signal(false);
  readonly saving = signal(false);
  readonly running = signal(false);
  readonly actionError = signal<string | null>(null);

  readonly reasonControl = new FormControl<ParallelOverrideReason | ''>('', { nonNullable: true });
  readonly reasonOptions: SelectOption[] = [
    { value: '', label: 'Escolha o motivo' },
    ...OVERRIDE_REASONS.map((reason) => ({ value: reason, label: OVERRIDE_REASON_LABELS[reason] })),
  ];

  readonly inParallel = computed(() => this.provider().effectiveMode === 'PARALLEL');
  readonly approval = computed(() => approvalText(this.provider().parallelExit));
  /** `ready` do próprio provider (a mesma conta do relatório); o relatório só detalha. */
  readonly ready = computed(() => this.provider().ready);
  readonly blocker = computed(() =>
    notReadyReason({
      ready: this.provider().ready,
      streakDays: this.provider().streakDays,
      requiredDays: this.provider().requiredDays,
      crossesMonthTurn: this.report()?.crossesMonthTurn ?? false,
    }),
  );

  constructor() {
    effect(() => {
      this.firmId();
      if (this.inParallel()) untracked(() => this.loadReport());
    });
  }

  loadReport(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.service.parallelReport(this.firmId()).subscribe({
      next: (report) => {
        this.report.set(report);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.loadError.set(
          httpStatusOf(error) === 404
            ? 'Escritório não encontrado. Atualize a lista.'
            : (apiErrorMessage(error) ?? 'Não foi possível carregar o relatório do paralelo. Tente de novo.'),
        );
      },
    });
  }

  runCheck(): void {
    if (this.running()) return;
    this.running.set(true);
    this.actionError.set(null);
    this.service.runParallelCheck(this.firmId()).subscribe({
      next: () => {
        this.running.set(false);
        this.toastr.info('A verificação sai no próximo minuto. Atualize o relatório depois.', this.firmName());
      },
      error: (error: unknown) => {
        this.running.set(false);
        this.actionError.set(apiErrorMessage(error) ?? 'Não foi possível pedir a verificação. Tente de novo.');
      },
    });
  }

  openOverride(): void {
    this.overrideOpen.set(true);
    this.actionError.set(null);
    setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>('.override-form select')?.focus());
  }

  cancelOverride(): void {
    this.overrideOpen.set(false);
    this.actionError.set(null);
    this.reasonControl.setValue('');
  }

  /** "Encerrar paralelo": só com o critério cumprido. */
  exit(): Promise<void> {
    return this.approve('CRITERIA_MET', null);
  }

  /** "Encerrar mesmo assim": o motivo da lista é obrigatório. */
  exitAnyway(): Promise<void> {
    const reason = this.reasonControl.value;
    if (!reason) {
      this.actionError.set('Escolha o motivo da exceção.');
      return Promise.resolve();
    }
    return this.approve('OVERRIDE', reason);
  }

  private async approve(kind: 'CRITERIA_MET' | 'OVERRIDE', reason: ParallelOverrideReason | null): Promise<void> {
    if (this.saving()) return;
    const confirmed = await this.confirmDialog.ask(exitConfirmationText(kind, this.firmName(), reason), {
      title: 'Encerrar o paralelo',
      confirmLabel: kind === 'CRITERIA_MET' ? 'Encerrar paralelo' : 'Encerrar mesmo assim',
      danger: kind === 'OVERRIDE',
    });
    if (!confirmed) return;
    this.saving.set(true);
    this.actionError.set(null);
    this.service.parallelExit(this.firmId(), kind === 'OVERRIDE' ? { kind, reason: reason! } : { kind }).subscribe({
      next: (provider) => {
        this.saving.set(false);
        this.overrideOpen.set(false);
        this.reasonControl.setValue('');
        this.providerChange.emit(provider);
        this.toastr.success('Paralelo encerrado: o escritório passa a só NSU.', this.firmName());
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.actionError.set(parallelExitErrorText(error));
        // O estado mudou por baixo (já encerrado, ou o critério não vale mais): recarrega o relatório.
        if (httpStatusOf(error) === 409) this.loadReport();
      },
    });
  }
}
