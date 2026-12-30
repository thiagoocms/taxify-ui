import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import {
  AJUSTE_ERRORS,
  AJUSTE_MOTIVO_MAX,
  AJUSTE_MOTIVO_MIN,
  AJUSTE_MOTIVO_PLACEHOLDER,
  FronteiraAjuste,
  FronteiraAjusteEvento,
  FronteiraAjusteModo,
} from '../../../core/models/fronteira.model';
import { apiErrorCode } from '../../../core/models/api-error.model';
import { FronteiraService } from '../../../core/services/fronteira.service';
import { Button } from '../../../shared/components/button/button';
import { ConfirmDialogService } from '../../../shared/components/confirm-dialog/confirm-dialog.service';
import { Modal } from '../../../shared/components/modal/modal';
import { LoaderComponent } from '../../../shared/components/loader/loader';
import { DisplayDatePipe } from '../../../shared/pipes/display-date.pipe';
import { formatCurrency } from '../../../shared/utils/format';
import {
  acaoLabel,
  ajusteErrorText,
  AjusteFormErrors,
  calculoMudouText,
  eventoAlvo,
  eventoValorText,
  motivoLength,
  parseAjusteValor,
  validateAjuste,
  versaoAtualOf,
} from '../fronteira-ajuste';

/** O alvo do ajuste: a nota (numeroItem null) ou um item dela, com o cálculo do Taxify sem ajuste. */
export interface AjusteTarget {
  companyId: string;
  periodo: string;
  documentId: string;
  numeroItem: number | null;
  title: string;
  calculado: number | null;
  ajuste: FronteiraAjuste | null;
}

/** 409 de concorrência: o que o outro usuário deixou, para o Fiscal decidir. */
interface VersionConflict {
  action: 'save' | 'undo';
  versaoAtual: number | null | undefined;
  atual: FronteiraAjusteEvento | null;
}

/** Modal "Ajustar ICMS": zerar ou informar valor, com motivo; editar, desfazer e histórico. Só a tela decide quando abre. */
@Component({
  selector: 'app-ajuste-modal',
  standalone: true,
  imports: [FormsModule, Modal, Button, LoaderComponent, DisplayDatePipe],
  templateUrl: './ajuste-modal.component.html',
  styleUrl: './ajuste-modal.component.scss',
})
export class AjusteModalComponent {
  private readonly service = inject(FronteiraService);
  private readonly toastr = inject(ToastrService);
  private readonly confirmDialog = inject(ConfirmDialogService);

  readonly target = input<AjusteTarget | null>(null);
  /** Salvou ou desfez: a tela recarrega o relatório. */
  readonly changed = output<void>();
  readonly closed = output<void>();

  readonly modo = signal<FronteiraAjusteModo>('ZERAR');
  readonly valorText = signal('');
  readonly motivo = signal('');
  readonly saving = signal(false);
  readonly submitted = signal(false);
  readonly serverError = signal<string | null>(null);
  readonly serverField = signal<'valor' | 'motivo' | null>(null);
  readonly conflict = signal<VersionConflict | null>(null);
  readonly historyOpen = signal(false);
  readonly history = signal<FronteiraAjusteEvento[]>([]);
  readonly historyLoading = signal(false);
  readonly historyError = signal(false);

  protected readonly placeholder = AJUSTE_MOTIVO_PLACEHOLDER;
  protected readonly motivoMin = AJUSTE_MOTIVO_MIN;
  protected readonly motivoMax = AJUSTE_MOTIVO_MAX;
  protected readonly formatCurrency = formatCurrency;
  protected readonly acaoLabel = acaoLabel;
  protected readonly eventoAlvo = eventoAlvo;
  protected readonly eventoValorText = eventoValorText;
  protected readonly calculoMudouText = calculoMudouText;

  readonly editing = computed(() => !!this.target()?.ajuste);
  readonly heading = computed(() => `${this.editing() ? 'Editar ajuste' : 'Ajustar ICMS'} · ${this.target()?.title ?? ''}`);
  readonly motivoCount = computed(() => motivoLength(this.motivo()));
  readonly errors = computed<AjusteFormErrors>(() => (this.submitted() ? validateAjuste(this.modo(), this.valorText(), this.motivo()) : {}));

  constructor() {
    // Abrir (ou trocar de alvo) reinicia o formulário com o ajuste existente.
    effect(() => {
      const target = this.target();
      untracked(() => this.reset(target));
    });
  }

  private reset(target: AjusteTarget | null): void {
    const ajuste = target?.ajuste ?? null;
    this.modo.set(ajuste?.modo ?? 'ZERAR');
    this.valorText.set(ajuste?.modo === 'VALOR' ? ajuste.valorAjustado.toFixed(2).replace('.', ',') : '');
    this.motivo.set(ajuste?.motivo ?? '');
    this.saving.set(false);
    this.submitted.set(false);
    this.serverError.set(null);
    this.serverField.set(null);
    this.conflict.set(null);
    this.historyOpen.set(false);
    this.history.set([]);
    this.historyError.set(false);
  }

  setModo(modo: FronteiraAjusteModo): void {
    this.modo.set(modo);
    this.serverError.set(null);
  }

  save(versaoOverride?: number | null): void {
    const target = this.target();
    if (!target || this.saving()) {
      return;
    }
    this.submitted.set(true);
    const errors = validateAjuste(this.modo(), this.valorText(), this.motivo());
    if (errors.valor || errors.motivo) {
      return;
    }
    this.saving.set(true);
    this.serverError.set(null);
    this.serverField.set(null);
    const versao = versaoOverride !== undefined ? versaoOverride : (target.ajuste?.versao ?? null);
    this.service
      .salvarAjuste({
        companyId: target.companyId,
        periodo: target.periodo,
        documentId: target.documentId,
        numeroItem: target.numeroItem,
        modo: this.modo(),
        valor: this.modo() === 'ZERAR' ? null : parseAjusteValor(this.valorText()),
        motivo: this.motivo().trim(),
        versao,
      })
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.toastr.success('Ajuste salvo. O relatório foi recalculado com ele.', 'Ajustar ICMS');
          this.changed.emit();
        },
        error: (error) => this.onError(error, 'save'),
      });
  }

  async undo(versaoOverride?: number): Promise<void> {
    const target = this.target();
    const ajuste = target?.ajuste;
    if (!target || !ajuste || this.saving()) {
      return;
    }
    if (versaoOverride === undefined) {
      const ok = await this.confirmDialog.ask(`Voltar ao cálculo do Taxify (${formatCurrency(target.calculado)})?`, {
        title: 'Desfazer ajuste',
        confirmLabel: 'Desfazer ajuste',
        danger: true,
      });
      if (!ok) {
        return;
      }
    }
    this.saving.set(true);
    this.serverError.set(null);
    this.service.desfazerAjuste(target.companyId, ajuste.id, versaoOverride ?? ajuste.versao).subscribe({
      next: () => {
        this.saving.set(false);
        this.toastr.success('Ajuste desfeito. A nota voltou ao cálculo do Taxify.', 'Ajustar ICMS');
        this.changed.emit();
      },
      error: (error) => this.onError(error, 'undo'),
    });
  }

  private onError(error: unknown, action: 'save' | 'undo'): void {
    this.saving.set(false);
    const code = apiErrorCode(error);
    if (code === AJUSTE_ERRORS.versionConflict) {
      this.conflict.set({ action, versaoAtual: versaoAtualOf(error), atual: null });
      this.loadHistory(true);
      return;
    }
    if (code === AJUSTE_ERRORS.notFound && action === 'undo') {
      // Já foi desfeito por outro usuário: só recarrega.
      this.changed.emit();
      return;
    }
    this.serverField.set(code === AJUSTE_ERRORS.valueInvalid || code === AJUSTE_ERRORS.sameValue ? 'valor' : code === AJUSTE_ERRORS.reasonRequired ? 'motivo' : null);
    this.serverError.set(ajusteErrorText(error));
  }

  /** Confirma sobre o que o outro usuário deixou: reenvia com a versão atual (ou cria de novo se ele desfez). */
  confirmConflict(): void {
    const conflict = this.conflict();
    if (!conflict || conflict.versaoAtual === undefined) {
      return;
    }
    this.conflict.set(null);
    if (conflict.action === 'undo') {
      if (conflict.versaoAtual === null) {
        this.changed.emit();
        return;
      }
      void this.undo(conflict.versaoAtual);
    } else {
      this.save(conflict.versaoAtual);
    }
  }

  reloadAfterConflict(): void {
    this.conflict.set(null);
    this.changed.emit();
  }

  toggleHistory(): void {
    const open = !this.historyOpen();
    this.historyOpen.set(open);
    if (open) {
      this.loadHistory(false);
    }
  }

  private loadHistory(forConflict: boolean): void {
    const target = this.target();
    if (!target) {
      return;
    }
    this.historyLoading.set(true);
    this.historyError.set(false);
    this.service.historicoAjustes(target.companyId, target.periodo, target.documentId).subscribe({
      next: (events) => {
        const own = events.filter((e) => (e.nivel === 'ITEM' ? e.numeroItem === target.numeroItem : target.numeroItem == null));
        this.history.set(events);
        this.historyLoading.set(false);
        if (forConflict) {
          this.conflict.update((c) => (c ? { ...c, atual: own[0] ?? null } : c));
        }
      },
      error: () => {
        this.historyLoading.set(false);
        this.historyError.set(true);
      },
    });
  }

  retryHistory(): void {
    this.loadHistory(false);
  }
}
