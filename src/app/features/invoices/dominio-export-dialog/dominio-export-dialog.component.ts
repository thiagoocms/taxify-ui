import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { Button } from '../../../shared/components/button/button';
import { LoaderComponent } from '../../../shared/components/loader/loader';
import { Modal } from '../../../shared/components/modal/modal';
import { DominioPreview } from '../../../core/models/dominio-export.model';
import { FiscalXmlSearchFilterDTO } from '../../../core/models/fiscal-xml.model';
import { DominioExportService, toDominioFilter } from '../../../core/services/dominio-export.service';
import { downloadBlob } from '../../../shared/utils/download-blob';
import { formatDocument } from '../../../shared/utils/document-mask';
import { formatLocalDate } from '../../../shared/utils/format';
import {
  cfopsWithoutAccumulator,
  dominioErrorMessage,
  dominioExportToast,
  formatAmountText,
  reasonLabel,
  scopeLabel,
  toDominioZipResult,
  warningText,
} from '../../../shared/utils/dominio-export';

/** Prévia obrigatória antes de exportar as entradas para o Domínio (seção 11 da spec). */
@Component({
  selector: 'app-dominio-export-dialog',
  standalone: true,
  imports: [Button, LoaderComponent, Modal, RouterLink],
  templateUrl: './dominio-export-dialog.component.html',
  styleUrl: './dominio-export-dialog.component.scss',
})
export class DominioExportDialogComponent {
  private readonly service = inject(DominioExportService);
  private readonly toastr = inject(ToastrService);

  readonly open = input(false);
  /** Corpo da última busca aplicada na lista. */
  readonly filter = input<FiscalXmlSearchFilterDTO | null>(null);
  readonly companyName = input('');
  readonly closed = output<void>();

  readonly loading = signal(false);
  readonly exporting = signal(false);
  readonly preview = signal<DominioPreview | null>(null);
  readonly error = signal<string | null>(null);
  readonly includeDivergent = signal(false);

  readonly canExport = computed(() => (this.preview()?.exportableNotes ?? 0) > 0 && !this.loading() && !this.exporting());
  readonly missingAccumulator = computed(() => cfopsWithoutAccumulator(this.preview()?.cfops ?? []));
  readonly excludedTotal = computed(() => (this.preview()?.excludedByReason ?? []).reduce((sum, r) => sum + r.notes, 0));
  readonly hiddenProducts = computed(() => {
    const p = this.preview();
    return p ? Math.max(p.productsWithoutRuleTotal - p.productsWithoutRule.length, 0) : 0;
  });

  protected readonly reasonLabel = reasonLabel;
  protected readonly warningText = warningText;
  protected readonly scopeLabel = scopeLabel;
  protected readonly formatAmount = formatAmountText;
  protected readonly formatDate = formatLocalDate;
  protected readonly formatDocument = formatDocument;

  constructor() {
    effect(() => {
      if (this.open() && this.filter()) {
        this.includeDivergent.set(false);
        this.loadPreview();
      }
    });
  }

  toggleDivergent(checked: boolean): void {
    this.includeDivergent.set(checked);
    this.loadPreview();
  }

  loadPreview(): void {
    const filter = this.filter();
    if (!filter) return;
    this.loading.set(true);
    this.error.set(null);
    this.service.preview(toDominioFilter(filter, this.includeDivergent())).subscribe({
      next: (preview) => {
        this.preview.set(preview);
        this.loading.set(false);
      },
      error: async (err: unknown) => {
        this.preview.set(null);
        this.error.set(await dominioErrorMessage(err));
        this.loading.set(false);
      },
    });
  }

  exportFile(): void {
    const filter = this.filter();
    if (!filter || !this.canExport()) return;
    this.exporting.set(true);
    this.service.export(toDominioFilter(filter, this.includeDivergent())).subscribe({
      next: (response) => {
        const result = toDominioZipResult(response);
        downloadBlob(result.blob, result.filename ?? 'dominio-entradas.zip');
        const toast = dominioExportToast(result);
        if (toast.type === 'warning') this.toastr.warning(toast.text, 'Exportação concluída');
        else this.toastr.success(toast.text);
        this.exporting.set(false);
        this.closed.emit();
      },
      error: async (err: unknown) => {
        this.toastr.warning(await dominioErrorMessage(err), 'Não foi possível exportar');
        this.exporting.set(false);
      },
    });
  }

  close(): void {
    if (!this.exporting()) this.closed.emit();
  }
}
