import { Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DominioXmlPreview } from '../../../core/models/dominio-export.model';
import { Pagination } from '../../../shared/components/pagination/pagination';
import { formatDocument } from '../../../shared/utils/document-mask';
import { reasonLabel, versionSummary, xmlWarningLine } from '../../../shared/utils/dominio-export';
import { formatLocalDate } from '../../../shared/utils/format';

/** Prévia do formato XML: cartões, avisos, CFOPs trocados e itens retificados (seção 10 da spec). */
@Component({
  selector: 'app-dominio-xml-preview',
  standalone: true,
  imports: [Pagination, RouterLink],
  templateUrl: './dominio-xml-preview.component.html',
  styleUrl: '../dominio-export-dialog/dominio-export-dialog.component.scss',
})
export class DominioXmlPreviewComponent {
  readonly preview = input.required<DominioXmlPreview>();
  readonly loading = input(false);
  /** Página dos itens, a partir de 0. */
  readonly pageIndex = input(0);
  readonly pageChange = output<number>();
  readonly navigated = output<void>();

  readonly excludedTotal = computed(() => this.preview().excludedByReason.reduce((sum, r) => sum + r.notes, 0));
  readonly totalPages = computed(() => {
    const { size, totalElements } = this.preview().items;
    return size > 0 ? Math.ceil(totalElements / size) : 0;
  });

  protected readonly versionSummary = versionSummary;
  protected readonly warningLine = xmlWarningLine;
  protected readonly reasonLabel = reasonLabel;
  protected readonly formatDate = formatLocalDate;
  protected readonly formatDocument = formatDocument;
}
