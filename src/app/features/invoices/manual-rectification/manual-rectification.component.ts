import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { ToastrService } from 'ngx-toastr';
import { apiErrorBody, FIRM_ACCESS_BLOCKED } from '../../../core/models/api-error.model';
import {
  blockedNotice,
  buildChanges,
  canShowEdit,
  ConflictDecision,
  conflictNotice,
  Drafts,
  fieldErrorOf,
  fieldKey,
  hasManualContent,
  itemsWithValueChange,
  MANUAL_RECTIFICATION_ERRORS,
  manualErrorMessage,
  normalizeFieldValue,
  openConflicts,
  originLabel,
  reasonValid,
  REASON_MAX,
  REASON_MIN,
  RectificationField,
  RectificationFieldState,
  RectificationItemState,
  RectificationState,
  versionConflictOf,
} from '../../../core/models/manual-rectification.model';
import { FEATURE_KEYS } from '../../../core/models/feature-flag.model';
import { FeatureFlagsService } from '../../../core/services/feature-flags.service';
import { FirmAccessService } from '../../../core/services/firm-access.service';
import { FiscalXmlService } from '../../../core/services/fiscal-xml.service';
import { Button } from '../../../shared/components/button/button';
import { ConfirmDialogService } from '../../../shared/components/confirm-dialog/confirm-dialog.service';
import { Modal } from '../../../shared/components/modal/modal';
import { formatDate } from '../invoice-format';

type Mode = 'edit' | 'undo' | 'conflicts';

/**
 * Retificação unitária da nota: faixa de aviso (conflitos, correção manual, motivo de bloqueio) e os diálogos de
 * correção dos itens, desfazer tudo e decisão de conflitos. O estado e a editabilidade vêm do backend; aqui só se exibe.
 */
@Component({
  selector: 'app-manual-rectification',
  standalone: true,
  imports: [FormsModule, FaIconComponent, Button, Modal],
  templateUrl: './manual-rectification.component.html',
  styleUrl: './manual-rectification.component.scss',
})
export class ManualRectificationComponent {
  private readonly service = inject(FiscalXmlService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly toastr = inject(ToastrService);
  private readonly firmAccess = inject(FirmAccessService);
  private readonly features = inject(FeatureFlagsService);

  readonly documentId = input.required<string>();
  /** Algo mudou na nota (XML novo, CFOP efetivo, trilha): quem hospeda recarrega o que depende disso. */
  readonly changed = output<RectificationState>();

  readonly state = signal<RectificationState | null>(null);
  readonly loading = signal(false);
  readonly loadFailed = signal(false);
  readonly mode = signal<Mode | null>(null);
  readonly saving = signal(false);
  readonly reason = signal('');
  readonly drafts = signal<Drafts>({});
  readonly applyToRule = signal<Set<number>>(new Set());
  readonly fieldErrors = signal<Record<string, string>>({});
  readonly formError = signal<string | null>(null);
  /** `versaoAtual` do 409: a tela pede para recarregar antes de qualquer nova tentativa. */
  readonly staleVersion = signal<number | null>(null);
  readonly decisions = signal<Record<string, ConflictDecision>>({});

  readonly reasonMin = REASON_MIN;
  readonly reasonMax = REASON_MAX;
  readonly originLabel = originLabel;
  readonly formatDate = formatDate;

  readonly canEdit = computed(() => canShowEdit(this.state()));
  readonly visible = computed(() => hasManualContent(this.state()) || !!blockedNotice(this.state()) || this.loadFailed());
  readonly notice = computed(() => blockedNotice(this.state()));
  readonly conflicts = computed(() => openConflicts(this.state()));
  readonly conflictText = computed(() => conflictNotice(this.state()?.conflitos ?? 0));
  readonly changes = computed(() => {
    const state = this.state();
    return state ? buildChanges(state, this.drafts()) : [];
  });
  readonly reasonOk = computed(() => reasonValid(this.reason()));
  readonly reasonLength = computed(() => this.reason().trim().length);
  readonly ruleItems = computed(() => itemsWithValueChange(this.changes()));
  readonly canSave = computed(
    () => this.changes().length > 0 && this.reasonOk() && !this.saving() && this.staleVersion() === null,
  );
  readonly allDecided = computed(() => this.conflicts().every(({ item, field }) => !!this.decisions()[fieldKey(item.numeroItem, field.campo)]));

  constructor() {
    effect(() => {
      const id = this.documentId();
      // Funcionalidade desligada para o usuário: nenhuma chamada e nada na tela.
      if (!this.features.isEnabled(FEATURE_KEYS.manualRectification)) {
        untracked(() => this.state.set(null));
        return;
      }
      untracked(() => this.load(id));
    });
  }

  load(id = this.documentId()): void {
    this.loading.set(true);
    this.loadFailed.set(false);
    this.service.estadoRetificacaoManual(id).subscribe({
      next: (state) => {
        this.state.set(state);
        this.staleVersion.set(null);
        this.loading.set(false);
      },
      // Consulta de apoio: sem o estado a nota segue legível, só sem a correção manual.
      error: () => {
        this.loading.set(false);
        this.loadFailed.set(true);
      },
    });
  }

  reload(): void {
    this.load();
    this.resetForm();
  }

  // --- abertura e fechamento ---

  openEdit(): void {
    this.resetForm();
    this.mode.set('edit');
  }

  openUndo(): void {
    this.resetForm();
    this.mode.set('undo');
  }

  openConflicts(): void {
    this.resetForm();
    this.mode.set('conflicts');
  }

  close(): void {
    this.mode.set(null);
    this.resetForm();
  }

  private resetForm(): void {
    this.reason.set('');
    this.drafts.set({});
    this.applyToRule.set(new Set());
    this.fieldErrors.set({});
    this.formError.set(null);
    this.staleVersion.set(null);
    this.decisions.set({});
  }

  // --- rascunho do editor ---

  key(item: RectificationItemState, field: RectificationFieldState): string {
    return fieldKey(item.numeroItem, field.campo);
  }

  draftOf(item: RectificationItemState, field: RectificationFieldState): string {
    const draft = this.drafts()[this.key(item, field)];
    return draft === undefined ? (field.efetivo ?? '') : (draft ?? '');
  }

  isUndoMarked(item: RectificationItemState, field: RectificationFieldState): boolean {
    return this.drafts()[this.key(item, field)] === null;
  }

  setDraft(item: RectificationItemState, field: RectificationFieldState, value: string): void {
    const key = this.key(item, field);
    const next = { ...this.drafts() };
    if (normalizeFieldValue(field.campo as RectificationField, value) === (field.efetivo ?? '')) {
      delete next[key];
    } else {
      next[key] = value;
    }
    this.drafts.set(next);
    this.clearFieldError(key);
  }

  toggleUndo(item: RectificationItemState, field: RectificationFieldState): void {
    const key = this.key(item, field);
    const next = { ...this.drafts() };
    if (next[key] === null) {
      delete next[key];
    } else {
      next[key] = null;
    }
    this.drafts.set(next);
    this.clearFieldError(key);
  }

  private clearFieldError(key: string): void {
    if (this.fieldErrors()[key]) {
      const { [key]: _removed, ...rest } = this.fieldErrors();
      this.fieldErrors.set(rest);
    }
  }

  itemHasChange(item: RectificationItemState): boolean {
    return this.ruleItems().includes(item.numeroItem);
  }

  toggleRule(numeroItem: number): void {
    const next = new Set(this.applyToRule());
    if (!next.delete(numeroItem)) {
      next.add(numeroItem);
    }
    this.applyToRule.set(next);
  }

  /** Itens marcados que ainda têm mudança de valor (desmarcar o campo tira o item do pedido). */
  private ruleSelection(): number[] {
    const withChange = new Set(this.ruleItems());
    return [...this.applyToRule()].filter((n) => withChange.has(n)).sort((a, b) => a - b);
  }

  // --- salvar ---

  async save(): Promise<void> {
    const state = this.state();
    if (!state || !this.canSave()) {
      return;
    }
    const aplicarNaRegra = this.ruleSelection();
    if (aplicarNaRegra.length) {
      const confirmed = await this.confirmDialog.ask(
        `A regra do produto será criada ou atualizada para o fornecedor desta nota e também corrige as notas deste produto e fornecedor já recebidas nos últimos ${state.lookbackDays} dias. Continuar?`,
        { title: 'Aplicar às próximas notas', confirmLabel: 'Salvar e aplicar na regra' },
      );
      if (!confirmed) {
        return;
      }
    }
    this.run(
      this.service.salvarRetificacaoManual(this.documentId(), {
        versao: state.versao,
        motivo: this.reason().trim(),
        alteracoes: this.changes(),
        ...(aplicarNaRegra.length ? { aplicarNaRegra } : {}),
      }),
      'Correções salvas. A versão retificada foi atualizada.',
    );
  }

  async undoAll(): Promise<void> {
    const state = this.state();
    if (!state || !this.reasonOk() || this.saving()) {
      return;
    }
    const confirmed = await this.confirmDialog.ask(
      'Desfazer todas as correções manuais desta nota? Os campos voltam ao que as regras fiscais definirem (ou ao XML emitido). O histórico é mantido.',
      { title: 'Desfazer correções', confirmLabel: 'Desfazer todas', danger: true },
    );
    if (!confirmed) {
      return;
    }
    this.run(
      this.service.desfazerRetificacaoManual(this.documentId(), { versao: state.versao, motivo: this.reason().trim() }),
      'Correções manuais desfeitas.',
    );
  }

  decide(item: RectificationItemState, field: RectificationFieldState, decision: ConflictDecision): void {
    this.decisions.set({ ...this.decisions(), [this.key(item, field)]: decision });
  }

  decisionOf(item: RectificationItemState, field: RectificationFieldState): ConflictDecision | undefined {
    return this.decisions()[this.key(item, field)];
  }

  resolveConflicts(): void {
    const state = this.state();
    if (!state || !this.reasonOk() || !this.allDecided() || this.saving()) {
      return;
    }
    this.run(
      this.service.resolverConflitos(this.documentId(), {
        versao: state.versao,
        motivo: this.reason().trim(),
        decisoes: this.conflicts().map(({ item, field }) => ({
          numeroItem: item.numeroItem,
          campo: field.campo,
          decisao: this.decisions()[this.key(item, field)],
        })),
      }),
      'Decisão registrada.',
    );
  }

  private run(call: ReturnType<FiscalXmlService['salvarRetificacaoManual']>, success: string): void {
    this.saving.set(true);
    this.formError.set(null);
    call.subscribe({
      next: (state) => {
        this.state.set(state);
        this.saving.set(false);
        this.close();
        this.toastr.success(success);
        this.changed.emit(state);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.handleError(error);
      },
    });
  }

  private handleError(error: unknown): void {
    const body = apiErrorBody(error);
    const stale = versionConflictOf(body);
    if (stale !== null) {
      this.staleVersion.set(stale);
      this.formError.set(manualErrorMessage(body));
      return;
    }
    const fieldError = fieldErrorOf(body);
    if (fieldError) {
      this.fieldErrors.set({ ...this.fieldErrors(), [fieldError.key]: fieldError.message });
      this.formError.set(manualErrorMessage(body));
      return;
    }
    if (body?.code === FIRM_ACCESS_BLOCKED) {
      this.firmAccess.reload();
    }
    if (body?.code === MANUAL_RECTIFICATION_ERRORS.disabled || body?.code === MANUAL_RECTIFICATION_ERRORS.notAllowed) {
      this.load();
    }
    const status = error instanceof HttpErrorResponse ? error.status : -1;
    this.formError.set(manualErrorMessage(body) ?? (status >= 500 ? 'Não foi possível salvar agora. Tente de novo.' : 'Não foi possível concluir.'));
  }
}
