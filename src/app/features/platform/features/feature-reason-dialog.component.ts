import { Component, computed, input, output, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Button } from '../../../shared/components/button/button';
import { InputComponent } from '../../../shared/components/input/input';
import { SidePanel } from '../../../shared/components/side-panel/side-panel';
import { FEATURE_REASON_MAX, FEATURE_REASON_MIN } from '../../../core/models/feature-flag.model';
import { reasonProblem } from '../../../shared/utils/feature-flag-view';

/**
 * Diálogo de toda mudança do console (ROM-RN-11): o motivo é obrigatório (10 a 500 caracteres). O que for específico da
 * ação (o estágio escolhido, o resumo da lista) entra como conteúdo. Foco no painel, Esc fecha.
 */
@Component({
  selector: 'app-feature-reason-dialog',
  standalone: true,
  imports: [ReactiveFormsModule, SidePanel, Button, InputComponent],
  template: `
    <app-side-panel eyebrow="Funcionalidades" [title]="title()" [subtitle]="subtitle()" [busy]="busy()" (closed)="cancel()">
      <ng-content></ng-content>
      <div class="reason-form">
        <app-input
          [formControl]="reason"
          type="textarea"
          label="Motivo da mudança"
          inputId="feature-reason"
          [ariaRequired]="true"
          [maxLength]="max"
        ></app-input>
        <div class="reason-meta">
          <span>De {{ min }} a {{ max }} caracteres. Sem dado de empresa cliente.</span>
          <span aria-live="polite">{{ length() }}/{{ max }}</span>
        </div>
        @if (problem()) {
          <p class="form-error" role="alert" id="feature-reason-error">{{ problem() }}</p>
        }
        @if (error()) {
          <p class="form-error" role="alert">{{ error() }}</p>
        }
        <div class="actions">
          <app-button label="Cancelar" variant="outlined" [disabled]="busy()" (onClick)="cancel()"></app-button>
          <app-button
            [label]="busy() ? 'Gravando...' : confirmLabel()"
            [severity]="danger() ? 'danger' : 'primary'"
            [disabled]="busy()"
            [write]="true"
            (onClick)="submit()"
          ></app-button>
        </div>
      </div>
    </app-side-panel>
  `,
  styles: `
    .reason-form { margin-top: 16px; }
    .reason-meta { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; color: #6c757d; margin-top: 4px; }
    .form-error { color: #b42318; font-size: 13px; margin: 8px 0 0; }
    .actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; flex-wrap: wrap; }
  `,
})
export class FeatureReasonDialogComponent {
  readonly title = input.required<string>();
  readonly subtitle = input('');
  readonly confirmLabel = input('Confirmar');
  readonly danger = input(false);
  readonly busy = input(false);
  /** Erro da gravação (a mensagem da API), mostrado no próprio painel. */
  readonly error = input<string | null>(null);

  readonly confirmed = output<string>();
  readonly closed = output<void>();

  readonly min = FEATURE_REASON_MIN;
  readonly max = FEATURE_REASON_MAX;
  readonly reason = new FormControl('', { nonNullable: true });
  /** O aviso de motivo curto só aparece depois da primeira tentativa de gravar. */
  private readonly attempted = signal(false);
  private readonly typed = signal('');
  readonly length = computed(() => this.typed().trim().length);
  readonly problem = computed(() => (this.attempted() ? reasonProblem(this.typed(), this.min, this.max) : null));

  constructor() {
    this.reason.valueChanges.subscribe((value) => this.typed.set(value));
  }

  submit(): void {
    if (this.busy()) return;
    this.attempted.set(true);
    if (reasonProblem(this.reason.value, this.min, this.max)) return;
    this.confirmed.emit(this.reason.value.trim());
  }

  cancel(): void {
    if (!this.busy()) this.closed.emit();
  }
}
