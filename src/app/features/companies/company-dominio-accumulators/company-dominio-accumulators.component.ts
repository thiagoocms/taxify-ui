import { Component, computed, inject, Input, OnChanges, signal, SimpleChanges, TemplateRef, viewChild } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faChevronDown } from '@fortawesome/free-solid-svg-icons';
import { Button } from '../../../shared/components/button/button';
import { ConfirmDialogService } from '../../../shared/components/confirm-dialog/confirm-dialog.service';
import { InputComponent, SelectOption } from '../../../shared/components/input/input';
import { Table, TableColumn, TableConfig } from '../../../shared/components/table/table';
import { LoaderComponent } from '../../../shared/components/loader/loader';
import { DominioAccumulator } from '../../../core/models/dominio-export.model';
import { AuthService } from '../../../core/services/auth.service';
import { DominioExportService } from '../../../core/services/dominio-export.service';
import {
  dominioErrorText,
  scopeLabel,
  validateAccumulatorCode,
  validateEntryCfop,
} from '../../../shared/utils/dominio-export';

const toServerError = (message: string | null): ValidationErrors | null => (message ? { server: message } : null);

const cfopValidator = (c: AbstractControl): ValidationErrors | null =>
  c.value ? toServerError(validateEntryCfop(String(c.value))) : { required: true };
const codeValidator = (c: AbstractControl): ValidationErrors | null =>
  c.value ? toServerError(validateAccumulatorCode(String(c.value))) : { required: true };

/** Acumuladores do Domínio (CFOP de entrada -> código): do escritório, com exceção por empresa (DOM-RN-28/30). */
@Component({
  selector: 'app-company-dominio-accumulators',
  standalone: true,
  imports: [ReactiveFormsModule, FaIconComponent, Button, InputComponent, LoaderComponent, Table],
  templateUrl: './company-dominio-accumulators.component.html',
  styleUrl: './company-dominio-accumulators.component.scss',
})
export class CompanyDominioAccumulatorsComponent implements OnChanges {
  private readonly service = inject(DominioExportService);
  private readonly toastr = inject(ToastrService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly fb = inject(FormBuilder);
  protected readonly auth = inject(AuthService);

  @Input() companyId = '';

  readonly chevronIcon = faChevronDown;
  readonly open = signal(false);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly loadError = signal(false);
  readonly items = signal<DominioAccumulator[]>([]);
  readonly editingId = signal<string | null>(null);
  readonly editCode = this.fb.nonNullable.control('', [codeValidator]);

  readonly canManage = computed(() => this.auth.can('FISCAL_RULES_MANAGE'));
  protected readonly scopeLabel = scopeLabel;
  /** "Todo o escritório" e as linhas do escritório são só do ADMIN (o backend também recusa com 403). */
  readonly scopeOptions = computed<SelectOption[]>(() => [
    { value: 'COMPANY', label: 'Só esta empresa' },
    ...(this.auth.isAdmin ? [{ value: 'FIRM', label: 'Todo o escritório' }] : []),
  ]);

  private readonly cfopCell = viewChild.required<TemplateRef<unknown>>('cfopCell');
  private readonly codeCell = viewChild.required<TemplateRef<unknown>>('codeCell');
  private readonly useCell = viewChild.required<TemplateRef<unknown>>('useCell');
  private readonly actionsCell = viewChild.required<TemplateRef<unknown>>('actionsCell');

  readonly columns = computed<TableColumn[]>(() => [
    { name: 'CFOP de entrada', cellTemplate: this.cfopCell(), width: '140px' },
    { name: 'Acumulador', cellTemplate: this.codeCell() },
    { name: 'Vale para', property: 'scope', format: (v) => scopeLabel(v) },
    { name: 'Em uso', cellTemplate: this.useCell() },
    { name: '', cellTemplate: this.actionsCell(), width: '110px' },
  ]);

  readonly tableConfig: TableConfig = { headerVisible: true };

  canEditRow(item: DominioAccumulator): boolean {
    return this.canManage() && (item.scope === 'COMPANY' || this.auth.isAdmin);
  }

  readonly form = this.fb.nonNullable.group({
    entryCfop: ['', [cfopValidator]],
    accumulatorCode: ['', [codeValidator]],
    scope: ['COMPANY'],
  });

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['companyId'] && this.companyId && this.open()) this.load();
  }

  toggle(): void {
    this.open.update((v) => !v);
    if (this.open() && !this.items().length) this.load();
  }

  load(): void {
    if (!this.companyId) return;
    this.loading.set(true);
    this.loadError.set(false);
    this.service.accumulators(this.companyId).subscribe({
      next: (items) => {
        this.items.set(items);
        this.loading.set(false);
      },
      error: () => {
        this.loadError.set(true);
        this.loading.set(false);
      },
    });
  }

  add(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) return;
    const { entryCfop, accumulatorCode, scope } = this.form.getRawValue();
    this.saving.set(true);
    this.service
      .createAccumulator({
        companyId: scope === 'FIRM' ? null : this.companyId,
        entryCfop: entryCfop.trim(),
        accumulatorCode: accumulatorCode.trim(),
      })
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.form.patchValue({ entryCfop: '', accumulatorCode: '' });
          this.form.markAsUntouched();
          this.toastr.success('Acumulador cadastrado.');
          this.load();
        },
        error: (err: unknown) => this.onError(err),
      });
  }

  startEdit(item: DominioAccumulator): void {
    this.editingId.set(item.id);
    this.editCode.setValue(item.accumulatorCode);
  }

  cancelEdit(): void {
    this.editingId.set(null);
  }

  saveEdit(item: DominioAccumulator): void {
    this.editCode.markAsTouched();
    if (this.editCode.invalid || this.saving()) return;
    this.saving.set(true);
    this.service.updateAccumulator(item.id, this.editCode.value.trim()).subscribe({
      next: () => {
        this.saving.set(false);
        this.editingId.set(null);
        this.toastr.success('Acumulador atualizado.');
        this.load();
      },
      error: (err: unknown) => this.onError(err),
    });
  }

  async remove(item: DominioAccumulator): Promise<void> {
    const where = item.scope === 'FIRM' ? 'de todo o escritório' : 'desta empresa';
    const ok = await this.confirmDialog.ask(
      `Excluir o acumulador ${item.accumulatorCode} do CFOP ${item.entryCfop} (${where})? As próximas exportações usarão o acumulador que sobrar para este CFOP, se houver.`,
      { title: 'Excluir acumulador', confirmLabel: 'Excluir', danger: true },
    );
    if (!ok) return;
    this.service.deleteAccumulator(item.id).subscribe({
      next: () => {
        this.toastr.success('Acumulador excluído.');
        this.load();
      },
      error: (err: unknown) => this.onError(err),
    });
  }

  private onError(err: unknown): void {
    this.saving.set(false);
    this.toastr.warning(dominioErrorText(err), 'Não foi possível salvar');
    // Conflito ou item sumido: a lista pode estar velha.
    this.load();
  }
}
