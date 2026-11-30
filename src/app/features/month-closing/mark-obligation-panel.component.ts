import { Component, computed, EventEmitter, inject, Input, OnInit, Output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { apiErrorCode } from '../../core/models/api-error.model';
import {
  MarkStatus,
  MONTH_CLOSING_ERRORS,
  MONTH_CLOSING_ERROR_FALLBACKS,
  NOTES_MAX,
  SheetObligationDTO,
} from '../../core/models/month-closing.model';
import { FirmAccessService } from '../../core/services/firm-access.service';
import { MonthClosingService } from '../../core/services/month-closing.service';
import { Button } from '../../shared/components/button/button';
import { ConfirmDialogService } from '../../shared/components/confirm-dialog/confirm-dialog.service';
import { InputComponent, SelectOption } from '../../shared/components/input/input';
import { SidePanel } from '../../shared/components/side-panel/side-panel';
import { dueLabel, MarkField, buildMarkRequest, conflictVersion, draftFor, errorText, hasMark, todayRecife } from './month-closing-view';

/** Resultado do "marcar": a obrigação nova, ou a notícia de que a versão mudou e a ficha precisa reler. */
export type MarkOutcome = { kind: 'saved'; obligation: SheetObligationDTO } | { kind: 'conflict'; message: string };

/**
 * Marcar a obrigação (F-FM-02): feita (valor, data, observação), não se aplica ou desfazer a marcação. Painel lateral
 * (foco no painel, Esc fecha). Erro de campo marca o campo; o 409 avisa e manda a ficha reler (a marcação em
 * `version` é otimista); no somente leitura o botão fica desabilitado com o motivo.
 */
@Component({
  selector: 'app-mark-obligation-panel',
  standalone: true,
  imports: [ReactiveFormsModule, Button, InputComponent, SidePanel],
  template: `
    <app-side-panel eyebrow="Marcar obrigação" [title]="obligation.name" [subtitle]="subtitle()" [busy]="saving()" (closed)="closed.emit()">
      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <app-input label="Situação" type="select" inputId="mark-status" formControlName="status" [options]="statusOptions()" [ariaRequired]="true"></app-input>

        @if (form.controls.status.value === 'DONE') {
          <app-input label="Valor da guia (R$), se houver" inputId="mark-amount" formControlName="amount" [maxLength]="14" autocomplete="off"></app-input>
          @if (errors().amount; as message) {
            <p class="field-error" role="alert">{{ message }}</p>
          }
          <app-input label="Feita em" type="date" inputId="mark-done-at" formControlName="doneAt"></app-input>
          @if (errors().doneAt; as message) {
            <p class="field-error" role="alert">{{ message }}</p>
          }
        }
        @if (form.controls.status.value !== 'PENDING') {
          <app-input label="Observação" type="textarea" inputId="mark-notes" formControlName="notes" [maxLength]="notesMax"></app-input>
          @if (errors().notes; as message) {
            <p class="field-error" role="alert">{{ message }}</p>
          }
        } @else {
          <p class="hint">
            Desfazer apaga a marcação: a obrigação volta a ser calculada pelo prazo (vencida, vence em breve ou pendente).
          </p>
        }

        @if (formError(); as message) {
          <p class="form-error" role="alert">{{ message }}</p>
        }

        <div class="actions">
          <app-button label="Cancelar" variant="text" severity="secondary" (onClick)="closed.emit()"></app-button>
          <app-button type="submit" [write]="true" [label]="saving() ? 'Salvando...' : 'Salvar'" [disabled]="saving()"></app-button>
        </div>
      </form>
    </app-side-panel>
  `,
  styles: `
    form { display: block; }
    .hint { font-size: 13px; color: #4b5563; margin: 4px 0 12px; }
    .field-error, .form-error { margin: -6px 0 10px; font-size: 12px; color: #b42318; }
    .form-error { font-size: 13px; font-weight: 600; margin-top: 8px; }
    .actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }
  `,
})
export class MarkObligationPanelComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly service = inject(MonthClosingService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly firmAccess = inject(FirmAccessService);

  @Input({ required: true }) obligation!: SheetObligationDTO;
  @Input({ required: true }) companyId!: string;
  @Input({ required: true }) competence!: string;

  @Output() closed = new EventEmitter<void>();
  @Output() outcome = new EventEmitter<MarkOutcome>();

  readonly notesMax = NOTES_MAX;
  readonly saving = signal(false);
  readonly formError = signal<string | null>(null);
  readonly errors = signal<Partial<Record<MarkField, string>>>({});

  readonly form = this.fb.nonNullable.group({
    status: ['DONE' as MarkStatus],
    amount: [''],
    doneAt: [''],
    notes: [''],
  });

  readonly subtitle = computed(() => `Prazo: ${dueLabel(this.obligation?.dueDate)}`);
  readonly statusOptions = computed<SelectOption[]>(() => [
    { value: 'DONE', label: 'Feita' },
    { value: 'NOT_APPLICABLE', label: 'Não se aplica neste mês' },
    ...(hasMark(this.obligation) ? [{ value: 'PENDING', label: 'Desfazer a marcação' }] : []),
  ]);

  ngOnInit(): void {
    this.form.setValue(draftFor(this.obligation, todayRecife()));
  }

  async submit(): Promise<void> {
    if (this.saving()) return;
    this.errors.set({});
    this.formError.set(null);
    const draft = this.form.getRawValue();
    const built = buildMarkRequest(draft, this.obligation.version, todayRecife());
    if (!built.ok) {
      this.errors.set({ [built.field]: built.message });
      return;
    }
    if (draft.status === 'PENDING') {
      const confirmed = await this.confirmDialog.ask(
        `Desfazer a marcação de ${this.obligation.name}? A situação volta a ser calculada pelo prazo.`,
        { title: 'Desfazer marcação', confirmLabel: 'Desfazer', danger: true },
      );
      if (!confirmed) return;
    }
    this.saving.set(true);
    this.service.mark(this.companyId, this.obligation.code, this.competence, built.body).subscribe({
      next: (obligation) => {
        this.saving.set(false);
        this.outcome.emit({ kind: 'saved', obligation });
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.onError(error);
      },
    });
  }

  private onError(error: unknown): void {
    if (conflictVersion(error) !== undefined) {
      // Outra pessoa marcou antes: a ficha relê e o aviso diz o que aconteceu (nada foi gravado).
      this.outcome.emit({ kind: 'conflict', message: errorText(error, MONTH_CLOSING_ERROR_FALLBACKS, MONTH_CLOSING_ERROR_FALLBACKS[MONTH_CLOSING_ERRORS.conflict]) });
      return;
    }
    const code = apiErrorCode(error);
    const message = errorText(error, MONTH_CLOSING_ERROR_FALLBACKS, 'Não foi possível salvar a marcação. Tente de novo.');
    switch (code) {
      case MONTH_CLOSING_ERRORS.amountInvalid:
        this.errors.set({ amount: message });
        return;
      case MONTH_CLOSING_ERRORS.doneDateInvalid:
        this.errors.set({ doneAt: message });
        return;
      case MONTH_CLOSING_ERRORS.notesInvalid:
        this.errors.set({ notes: message });
        return;
      case 'error.firm.access.blocked':
        this.firmAccess.reload();
        break;
    }
    this.formError.set(message);
  }
}
