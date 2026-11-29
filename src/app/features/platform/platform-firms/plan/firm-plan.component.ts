import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { PLAN_ASSIGNMENT_ERRORS, PlanAssignmentDTO, FirmPlanDTO, PlanChangeDTO, PlanPrefill } from '../../../../core/models/firm-plan.model';
import { apiErrorCode } from '../../../../core/models/api-error.model';
import { PlatformFirmRowDTO } from '../../../../core/models/platform-firm.model';
import { PlatformFirmPlanService } from '../../../../core/services/platform-firm-plan.service';
import { Button } from '../../../../shared/components/button/button';
import { ConfirmDialogService } from '../../../../shared/components/confirm-dialog/confirm-dialog.service';
import { InputComponent } from '../../../../shared/components/input/input';
import { LoaderComponent } from '../../../../shared/components/loader/loader';
import { Pagination } from '../../../../shared/components/pagination/pagination';
import { PlanSummaryComponent } from '../../../../shared/components/plan-summary/plan-summary';
import {
  assignmentErrorText,
  assignmentKindText,
  assignmentPeriodText,
  notAssignableText,
  summaryFromFirmPlan,
} from '../../../../shared/utils/firm-plan-view';
import { formatCurrency, formatLocalDate, formatLocalDateTime } from '../../../../shared/utils/format';
import { PLAN_CYCLE_LABELS } from '../../../../core/models/plan-catalog.model';
import { PLAN_END_REASON_LABELS } from '../../../../core/models/firm-plan.model';
import { tierRangeLabel } from '../../../../shared/utils/plan-view';
import { FirmPlanFormComponent } from './firm-plan-form.component';

const HISTORY_PAGE_SIZE = 10;

/**
 * Gerenciar escritório, seção "Plano" (VP-RN-16): o vínculo atual (resumo com valor, memória e observação), "Vincular
 * plano" / "Trocar plano" / "Encerrar vínculo" e o histórico paginado de todos os vínculos.
 */
@Component({
  selector: 'app-firm-plan',
  standalone: true,
  imports: [ReactiveFormsModule, Button, FirmPlanFormComponent, InputComponent, LoaderComponent, Pagination, PlanSummaryComponent],
  templateUrl: './firm-plan.component.html',
  styleUrl: './firm-plan.component.scss',
})
export class FirmPlanComponent {
  private readonly service = inject(PlatformFirmPlanService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly toastr = inject(ToastrService);

  readonly firm = input.required<PlatformFirmRowDTO>();
  /** Sobe quando algo fora desta seção mudou o vínculo (ex.: "Liberar" com plano): recarrega. */
  readonly reload = input(0);
  /** Pedido de contratação a tratar: abre o formulário já preenchido. */
  readonly prefill = input<PlanPrefill | null>(null);
  readonly changed = output<void>();
  /** Cada leitura do plano: quem hospeda usa o id do vínculo atual no "Liberar" com plano. */
  readonly loaded = output<FirmPlanDTO>();
  private prefillOpenedFor: string | null = null;

  readonly plan = signal<FirmPlanDTO | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly mode = signal<'view' | 'form' | 'end'>('view');

  readonly history = signal<PlanAssignmentDTO[]>([]);
  readonly historyPage = signal(0);
  readonly historyPages = signal(0);
  readonly historyError = signal<string | null>(null);

  readonly endForm = new FormGroup({ reason: new FormControl('', { nonNullable: true }) });
  readonly endReason = this.endForm.controls.reason;
  readonly ending = signal(false);
  readonly endError = signal<string | null>(null);

  private readonly firmId = computed(() => this.firm().id);

  readonly summary = computed(() => {
    const plan = this.plan();
    return plan ? summaryFromFirmPlan(plan) : null;
  });
  readonly currentId = computed(() => this.plan()?.current?.id ?? null);
  readonly notAssignable = computed(() => {
    const plan = this.plan();
    return plan && !plan.assignable ? notAssignableText(plan.notAssignableReason) : null;
  });
  /** Isento e situação que só vincula junto com "Liberar" aparecem como motivo no botão desabilitado. */
  readonly assignLabel = computed(() => (this.plan()?.current ? 'Trocar plano' : 'Vincular plano'));

  readonly assignmentKindText = assignmentKindText;
  readonly assignmentPeriodText = assignmentPeriodText;
  readonly formatCurrency = formatCurrency;
  readonly formatDate = formatLocalDate;
  readonly formatDateTime = formatLocalDateTime;
  readonly cycleLabels = PLAN_CYCLE_LABELS;
  readonly endReasonLabels = PLAN_END_REASON_LABELS;
  readonly tierRangeLabel = tierRangeLabel;

  constructor() {
    effect(() => {
      this.firmId();
      this.reload();
      untracked(() => {
        this.mode.set('view');
        this.load();
      });
    });
  }

  /** Na primeira carga com pedido de contratação, abre o formulário (uma vez por escritório) se ele aceita vínculo. */
  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.service.get(this.firm().id).subscribe({
      next: (plan) => {
        this.plan.set(plan);
        this.loading.set(false);
        this.loaded.emit(plan);
        if (this.prefill() && plan.assignable && this.prefillOpenedFor !== this.firm().id) {
          this.prefillOpenedFor = this.firm().id;
          this.mode.set('form');
        }
        this.loadHistory(0);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.loadError.set(assignmentErrorText(error, 'Não foi possível carregar o plano do escritório.'));
      },
    });
  }

  loadHistory(page: number): void {
    this.historyPage.set(page);
    this.historyError.set(null);
    this.service.history(this.firm().id, page, HISTORY_PAGE_SIZE).subscribe({
      next: (result) => {
        this.history.set(result.content);
        this.historyPages.set(result.totalPages);
      },
      error: () => this.historyError.set('Não foi possível carregar o histórico de planos.'),
    });
  }

  startAssign(): void {
    this.endError.set(null);
    this.mode.set('form');
  }

  startEnd(): void {
    this.endReason.setValue('');
    this.endError.set(null);
    this.mode.set('end');
  }

  back(): void {
    this.mode.set('view');
  }

  onSaved(change: PlanChangeDTO): void {
    this.mode.set('view');
    this.toastr.success(`${change.current.planName}: ${assignmentKindText(change.current)}.`, this.firm().name);
    this.load();
    this.changed.emit();
  }

  /** O vínculo mudou enquanto o formulário estava aberto: o plano é relido e o formulário usa o id novo. */
  onStale(): void {
    this.service.get(this.firm().id).subscribe({
      next: (plan) => {
        this.plan.set(plan);
        this.loaded.emit(plan);
      },
    });
  }

  async confirmEnd(): Promise<void> {
    const plan = this.plan();
    if (!plan?.current || this.ending()) return;
    const reason = this.endReason.value.trim();
    if (!reason) {
      this.endError.set('Informe o motivo: ele fica gravado no histórico do escritório.');
      return;
    }
    const confirmed = await this.confirmDialog.ask(
      `Encerrar o vínculo de ${this.firm().name} com o plano ${plan.current.planName}?\n\n` +
        'O escritório continua liberado, mas sem plano e sem limite (como antes do vínculo). Nada é apagado e o histórico guarda o vínculo encerrado.\n\n' +
        `Motivo: ${reason}`,
      { title: 'Encerrar vínculo', confirmLabel: 'Encerrar vínculo', danger: true },
    );
    if (!confirmed) return;
    this.ending.set(true);
    this.endError.set(null);
    this.service.end(this.firm().id, { reason, expectedCurrentAssignmentId: plan.current.id }).subscribe({
      next: () => {
        this.ending.set(false);
        this.mode.set('view');
        this.toastr.success('Vínculo encerrado.', this.firm().name);
        this.load();
        this.changed.emit();
      },
      error: (error: unknown) => {
        this.ending.set(false);
        this.endError.set(assignmentErrorText(error, 'Não foi possível encerrar o vínculo. Tente de novo.'));
        const code = apiErrorCode(error);
        if (code === PLAN_ASSIGNMENT_ERRORS.stale || code === PLAN_ASSIGNMENT_ERRORS.none) this.load();
      },
    });
  }
}
