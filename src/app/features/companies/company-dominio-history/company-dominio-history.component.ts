import { Component, inject, Input, OnChanges, signal, SimpleChanges } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faChevronDown } from '@fortawesome/free-solid-svg-icons';
import { Button } from '../../../shared/components/button/button';
import { LoaderComponent } from '../../../shared/components/loader/loader';
import { Table, TableColumn, TableConfig } from '../../../shared/components/table/table';
import { Pagination } from '../../../shared/components/pagination/pagination';
import { DominioExportHistory } from '../../../core/models/dominio-export.model';
import { DominioExportService } from '../../../core/services/dominio-export.service';
import { formatLabel } from '../../../shared/utils/dominio-export';
import { formatInstant, formatLocalDate } from '../../../shared/utils/format';

/** Histórico das exportações para o Domínio da empresa (mais recentes primeiro, como o servidor devolve). */
@Component({
  selector: 'app-company-dominio-history',
  standalone: true,
  imports: [FaIconComponent, Button, LoaderComponent, Pagination, Table],
  templateUrl: './company-dominio-history.component.html',
  styleUrl: './company-dominio-history.component.scss',
})
export class CompanyDominioHistoryComponent implements OnChanges {
  private readonly service = inject(DominioExportService);

  @Input() companyId = '';

  readonly chevronIcon = faChevronDown;
  readonly pageSize = 10;
  readonly open = signal(false);
  readonly loading = signal(false);
  readonly loadError = signal(false);
  readonly rows = signal<DominioExportHistory[]>([]);
  readonly pageIndex = signal(0);
  readonly totalPages = signal(0);
  readonly totalElements = signal(0);
  readonly columns: TableColumn[] = [
    { name: 'Data', property: 'createdDate', format: (v) => formatInstant(v) },
    { name: 'Usuário', property: 'userName' },
    { name: 'Período', format: (_v, row: DominioExportHistory) => `${formatLocalDate(row.periodStart)} a ${formatLocalDate(row.periodEnd)}` },
    { name: 'Formato', property: 'format', format: (v) => formatLabel(v) },
    { name: 'Notas', property: 'exportedNotes', headerClass: 'justify-content-end', cellClass: 'text-end' },
    { name: 'Itens', property: 'exportedItems', headerClass: 'justify-content-end', cellClass: 'text-end' },
    { name: 'Itens espelhados', property: 'mirroredItems', headerClass: 'justify-content-end', cellClass: 'text-end', format: (v) => (v === null || v === undefined ? '—' : String(v)) },
    { name: 'Fora', property: 'excludedNotes', headerClass: 'justify-content-end', cellClass: 'text-end' },
  ];
  readonly tableConfig: TableConfig = { headerVisible: true };

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['companyId']) {
      this.rows.set([]);
      this.pageIndex.set(0);
      if (this.open() && this.companyId) this.load();
    }
  }

  toggle(): void {
    this.open.update((v) => !v);
    if (this.open() && !this.rows().length) this.load();
  }

  load(): void {
    if (!this.companyId) return;
    this.loading.set(true);
    this.loadError.set(false);
    this.service.history(this.companyId, this.pageIndex(), this.pageSize).subscribe({
      next: (page) => {
        this.rows.set(page.content);
        this.totalPages.set(page.totalPages);
        this.totalElements.set(page.totalElements);
        this.loading.set(false);
      },
      error: () => {
        this.loadError.set(true);
        this.loading.set(false);
      },
    });
  }

  onPageIndexChange(index: number): void {
    this.pageIndex.set(index);
    this.load();
  }
}
