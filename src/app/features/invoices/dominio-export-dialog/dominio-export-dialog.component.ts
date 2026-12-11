import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { Button } from '../../../shared/components/button/button';
import { LoaderComponent } from '../../../shared/components/loader/loader';
import { DominioXmlPreviewComponent } from '../dominio-xml-preview/dominio-xml-preview.component';
import { Modal } from '../../../shared/components/modal/modal';
import { DominioFormat, DominioPreview, DominioXmlPreview } from '../../../core/models/dominio-export.model';
import { FiscalXmlSearchFilterDTO } from '../../../core/models/fiscal-xml.model';
import { DominioExportService, toDominioFilter } from '../../../core/services/dominio-export.service';
import { downloadBlob } from '../../../shared/utils/download-blob';
import { formatDocument } from '../../../shared/utils/document-mask';
import { formatLocalDate } from '../../../shared/utils/format';
import {
  cfopsWithoutAccumulator,
  DOMINIO_FORMAT_LABELS,
  DOMINIO_XML_ALTERED_NOTICE,
  dominioDefaultFormat,
  dominioFormats,
  dominioXmlToast,
  dominioErrorMessage,
  dominioExportToast,
  formatAmountText,
  reasonLabel,
  scopeLabel,
  toDominioZipResult,
  warningLine,
} from '../../../shared/utils/dominio-export';

/** Prévia obrigatória antes de exportar as entradas para o Domínio (seção 11 da spec). */
@Component({
  selector: 'app-dominio-export-dialog',
  standalone: true,
  imports: [Button, DominioXmlPreviewComponent, LoaderComponent, Modal, RouterLink],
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
  readonly xmlPreview = signal<DominioXmlPreview | null>(null);
  readonly format = signal<DominioFormat>('XML_ESPELHO');
  readonly xmlPage = signal(0);
  readonly xmlPageSize = 50;
  readonly formats = computed(() => dominioFormats(this.service.settings()));
  readonly hasFormatChoice = computed(() => this.formats().length > 1);
  readonly isXml = computed(() => this.format() === 'XML_ESPELHO');
  readonly error = signal<string | null>(null);
  readonly includeDivergent = signal(false);

  readonly exportableNotes = computed(() => (this.isXml() ? this.xmlPreview() : this.preview())?.exportableNotes ?? 0);
  readonly canExport = computed(() => this.exportableNotes() > 0 && !this.loading() && !this.exporting());
  readonly missingAccumulator = computed(() => cfopsWithoutAccumulator(this.preview()?.cfops ?? []));
  readonly excludedTotal = computed(() => (this.preview()?.excludedByReason ?? []).reduce((sum, r) => sum + r.notes, 0));
  readonly hiddenProducts = computed(() => {
    const p = this.preview();
    return p ? Math.max(p.productsWithoutRuleTotal - p.productsWithoutRule.length, 0) : 0;
  });

  protected readonly formatLabels = DOMINIO_FORMAT_LABELS;
  protected readonly xmlNotice = DOMINIO_XML_ALTERED_NOTICE;
  protected readonly reasonLabel = reasonLabel;
  protected readonly warningLine = warningLine;
  protected readonly scopeLabel = scopeLabel;
  protected readonly formatAmount = formatAmountText;
  protected readonly formatDate = formatLocalDate;
  protected readonly formatDocument = formatDocument;

  constructor() {
    effect(() => {
      if (this.open() && this.filter()) {
        untracked(() => {
          this.includeDivergent.set(false);
          this.format.set(dominioDefaultFormat(this.service.settings()) ?? 'TXT');
          this.xmlPage.set(0);
          this.loadPreview();
        });
      }
    });
  }

  toggleDivergent(checked: boolean): void {
    this.includeDivergent.set(checked);
    this.loadPreview();
  }

  selectFormat(format: DominioFormat): void {
    if (format === this.format() || this.exporting()) return;
    this.format.set(format);
    this.xmlPage.set(0);
    this.loadPreview();
  }

  changeXmlPage(page: number): void {
    this.xmlPage.set(page);
    this.loadPreview();
  }

  toggleDivergentXml(checked: boolean): void {
    this.xmlPage.set(0);
    this.toggleDivergent(checked);
  }

  loadPreview(): void {
    const filter = this.filter();
    if (!filter) return;
    this.loading.set(true);
    this.error.set(null);
    if (this.isXml()) {
      this.loadXmlPreview(toDominioFilter(filter, this.includeDivergent()));
      return;
    }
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

  private loadXmlPreview(body: ReturnType<typeof toDominioFilter>): void {
    this.service.xmlPreview(body, this.xmlPage(), this.xmlPageSize).subscribe({
      next: (preview) => {
        this.xmlPreview.set(preview);
        this.loading.set(false);
      },
      error: async (err: unknown) => {
        this.xmlPreview.set(null);
        this.error.set(await dominioErrorMessage(err));
        this.loading.set(false);
      },
    });
  }

  exportFile(): void {
    const filter = this.filter();
    if (!filter || !this.canExport()) return;
    this.exporting.set(true);
    const xml = this.isXml();
    const body = toDominioFilter(filter, this.includeDivergent());
    (xml ? this.service.exportXml(body) : this.service.export(body)).subscribe({
      next: (response) => {
        const result = toDominioZipResult(response);
        downloadBlob(result.blob, result.filename ?? (xml ? 'dominio-entradas-xml.zip' : 'dominio-entradas.zip'));
        const toast = xml ? dominioXmlToast(result) : dominioExportToast(result);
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
