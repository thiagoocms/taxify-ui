import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CertificateImportBatchDTO, CertificateImportResult, CertificateImportBatchStatus } from '../../../core/models/certificate-import.model';
import { CertificateImportService } from '../../../core/services/certificate-import.service';
import { Button } from '../../../shared/components/button/button';
import { LoaderComponent } from '../../../shared/components/loader/loader';
import { Pagination } from '../../../shared/components/pagination/pagination';
import { formatInstant } from '../../../shared/utils/format';
import { importErrorText, resultLabel, resultTone } from './certificate-import-view';
import { CERTIFICATE_IMPORT_RESULTS } from '../../../core/models/certificate-import.model';

const STATUS_LABEL: Record<CertificateImportBatchStatus, string> = {
  OPEN: 'Em andamento',
  FINISHED: 'Concluída',
  INTERRUPTED: 'Interrompida',
};

const STATUS_TONE: Record<CertificateImportBatchStatus, string> = {
  OPEN: 'info',
  FINISHED: 'ok',
  INTERRUPTED: 'warn',
};

export function statusLabel(status: CertificateImportBatchStatus): string {
  return STATUS_LABEL[status] ?? status;
}

export function statusTone(status: CertificateImportBatchStatus): string {
  return STATUS_TONE[status] ?? '';
}

/** Contagens do lote maiores que zero, na ordem da spec. */
export function batchCounts(batch: Pick<CertificateImportBatchDTO, 'summary'>): { result: CertificateImportResult; count: number }[] {
  return CERTIFICATE_IMPORT_RESULTS.map((result) => ({ result, count: batch.summary?.[result] ?? 0 })).filter((c) => c.count > 0);
}

@Component({
  selector: 'app-certificate-import-history',
  standalone: true,
  imports: [Button, LoaderComponent, Pagination],
  templateUrl: './certificate-import-history.component.html',
  styleUrl: './certificate-import-history.component.scss',
})
export class CertificateImportHistoryComponent implements OnInit {
  private readonly service = inject(CertificateImportService);
  private readonly destroyRef = inject(DestroyRef);

  readonly batches = signal<CertificateImportBatchDTO[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly pageIndex = signal(0);
  readonly totalPages = signal(0);

  readonly instant = formatInstant;
  readonly statusLabel = statusLabel;
  readonly statusTone = statusTone;
  readonly counts = batchCounts;
  readonly label = resultLabel;
  readonly tone = resultTone;

  ngOnInit(): void {
    this.load(0);
  }

  load(page: number): void {
    this.loading.set(true);
    this.error.set(null);
    this.service
      .history(page)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.batches.set(result.content);
          this.pageIndex.set(result.page);
          this.totalPages.set(result.totalPages);
          this.loading.set(false);
        },
        error: (error) => {
          this.error.set(importErrorText(error));
          this.loading.set(false);
        },
      });
  }
}
