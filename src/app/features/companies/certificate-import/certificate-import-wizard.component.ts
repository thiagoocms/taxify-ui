import { Component, computed, DestroyRef, inject, Input, OnDestroy, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { catchError, EMPTY, finalize, Observable, switchMap } from 'rxjs';
import { tap } from 'rxjs/operators';
import {
  CERTIFICATE_IMPORT_ERROR_FALLBACK,
  CERTIFICATE_IMPORT_RESULTS,
  CertificateImportItemResult,
  CertificateImportRequestItem,
  CertificateImportResponse,
  CertificateImportSettings,
} from '../../../core/models/certificate-import.model';
import { apiErrorCode, FIRM_ACCESS_BLOCKED } from '../../../core/models/api-error.model';
import { CertificateImportEntry, CertificateImportService } from '../../../core/services/certificate-import.service';
import { FirmAccessService } from '../../../core/services/firm-access.service';
import { Button } from '../../../shared/components/button/button';
import { ConfirmDialogService } from '../../../shared/components/confirm-dialog/confirm-dialog.service';
import { InputComponent } from '../../../shared/components/input/input';
import { Pagination } from '../../../shared/components/pagination/pagination';
import { downloadBlob } from '../../../shared/utils/download-blob';
import { formatDocument } from '../../../shared/utils/document-mask';
import { formatLocalDate } from '../../../shared/utils/format';
import {
  applyPassword,
  applyPasswordFromNames,
  buildResultCsv,
  companyLabel,
  filterRows,
  importErrorText,
  ImportRow,
  markDuplicates,
  notFoundRows,
  PasswordPosition,
  resultLabel,
  resultMessage,
  ResultFilter,
  resultTone,
  showExpiringSoon,
  rowsToCheck,
  rowsToImport,
  summarize,
  targetOptions,
} from './certificate-import-view';

type Phase = 'select' | 'checking' | 'importing';

const PAGE_SIZE = 50;

@Component({
  selector: 'app-certificate-import-wizard',
  standalone: true,
  imports: [ReactiveFormsModule, FaIconComponent, Button, InputComponent, Pagination],
  templateUrl: './certificate-import-wizard.component.html',
  styleUrl: './certificate-import-wizard.component.scss',
})
export class CertificateImportWizardComponent implements OnDestroy {
  @Input({ required: true }) settings!: CertificateImportSettings;

  private readonly service = inject(CertificateImportService);
  private readonly firmAccess = inject(FirmAccessService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly destroyRef = inject(DestroyRef);

  readonly rows = signal<ImportRow[]>([]);
  readonly phase = signal<Phase>('select');
  readonly progress = signal<{ done: number; total: number } | null>(null);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly filter = signal<ResultFilter>('ALL');
  readonly pageIndex = signal(0);
  readonly shown = signal<ReadonlySet<number>>(new Set());
  /** Concluída a importação: as senhas já foram descartadas. */
  readonly finished = signal(false);

  readonly bulkPassword = new FormControl('', { nonNullable: true });
  readonly fromName = signal(false);
  readonly separator = new FormControl('-', { nonNullable: true });
  readonly position = signal<PasswordPosition>('AFTER_LAST');

  readonly busy = computed(() => this.phase() !== 'select');
  readonly filtered = computed(() => filterRows(this.rows(), this.filter()));
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.filtered().length / PAGE_SIZE)));
  readonly pageRows = computed(() => this.filtered().slice(this.pageIndex() * PAGE_SIZE, (this.pageIndex() + 1) * PAGE_SIZE));
  readonly summary = computed(() => summarize(this.rows()));
  readonly checkedCount = computed(() => this.rows().filter((r) => r.result).length);
  readonly toImport = computed(() => rowsToImport(this.rows()));
  readonly toCheckFailed = computed(() => rowsToCheck(this.rows(), true));
  readonly toCheckAll = computed(() => rowsToCheck(this.rows(), false));
  readonly hasNotFound = computed(() => notFoundRows(this.rows()).length > 0);
  readonly selectedCount = computed(() => this.rows().filter((r) => r.selected).length);
  readonly allShownSelected = computed(() => this.pageRows().length > 0 && this.pageRows().every((r) => r.selected));
  readonly blocked = computed(() => !this.settings.encryptionConfigured && !this.settings.allowWithoutEncryptionKey);
  readonly unencryptedWarning = computed(() => !this.settings.encryptionConfigured && this.settings.allowWithoutEncryptionKey);
  readonly summaryEntries = computed(() => {
    const summary = this.summary();
    return CERTIFICATE_IMPORT_RESULTS.filter((r) => summary[r] > 0).map((r) => ({
      result: r,
      count: summary[r],
      label: resultLabel(r),
      tone: resultTone(r),
    }));
  });
  readonly progressPercent = computed(() => {
    const p = this.progress();
    return p && p.total > 0 ? Math.round((p.done / p.total) * 100) : 0;
  });
  readonly passwordInNameWarning =
    'Guardar a senha no nome do arquivo expõe o certificado a quem tem acesso à pasta. Recomendamos renomear os arquivos depois.';
  readonly unencryptedText =
    'Atenção: o servidor está sem a chave de criptografia. Os certificados e as senhas serão gravados sem criptografia até a chave ser configurada.';
  readonly keyMissingText = CERTIFICATE_IMPORT_ERROR_FALLBACK['error.certificate.import.encryption.key.missing'];
  readonly resultOptions = CERTIFICATE_IMPORT_RESULTS.map((r) => ({ value: r, label: resultLabel(r) }));

  readonly label = resultLabel;
  readonly message = resultMessage;
  readonly tone = resultTone;
  readonly showExpiringSoon = showExpiringSoon;
  readonly companyLabel = companyLabel;
  readonly targets = targetOptions;
  readonly cnpj = formatDocument;
  readonly date = formatLocalDate;

  ngOnDestroy(): void {
    // Arquivos e senhas só existem neste estado: sair da tela descarta tudo.
    this.rows.set([]);
    this.bulkPassword.setValue('');
  }

  // --- passo 1: escolher os arquivos ---------------------------------------------------------------------------

  onFilesChosen(event: Event): void {
    const input = event.target as HTMLInputElement;
    const all = Array.from(input.files ?? []);
    const chosen = all.filter((f) => /\.(pfx|p12)$/i.test(f.name));
    const ignored = all.length - chosen.length;
    input.value = '';
    const room = this.settings.maxFilesPerBatch - this.rows().length;
    const accepted = chosen.slice(0, Math.max(0, room));
    const overflow = chosen.length - accepted.length;
    const notes: string[] = [];
    if (ignored > 0) notes.push(`${ignored} arquivo(s) que não são .pfx/.p12 foram ignorados.`);
    if (overflow > 0) notes.push(`O limite é de ${this.settings.maxFilesPerBatch} arquivos por importação: ${overflow} ficaram de fora.`);
    this.notice.set(notes.join(' ') || null);
    if (accepted.length === 0) return;
    let ref = this.rows().reduce((max, r) => Math.max(max, r.ref), 0);
    const added: ImportRow[] = accepted.map((file) => ({
      ref: ++ref,
      file,
      password: '',
      selected: true,
      result: null,
      targetCompanyId: null,
      imported: false,
    }));
    this.rows.update((rows) => [...rows, ...added]);
  }

  removeRow(ref: number): void {
    this.rows.update((rows) => rows.filter((r) => r.ref !== ref));
    this.pageIndex.update((p) => Math.min(p, this.totalPages() - 1));
  }

  clearAll(): void {
    this.rows.set([]);
    this.finished.set(false);
    this.error.set(null);
    this.notice.set(null);
    this.filter.set('ALL');
    this.pageIndex.set(0);
  }

  // --- passo 2: senhas ------------------------------------------------------------------------------------------

  setPassword(ref: number, password: string): void {
    this.patch(ref, (row) => ({ ...row, password, result: row.result && !row.imported ? null : row.result }));
  }

  toggleSelected(ref: number): void {
    this.patch(ref, (row) => ({ ...row, selected: !row.selected }));
  }

  toggleAllShown(): void {
    const select = !this.allShownSelected();
    const refs = new Set(this.pageRows().map((r) => r.ref));
    this.rows.update((rows) => rows.map((r) => (refs.has(r.ref) ? { ...r, selected: select } : r)));
  }

  toggleShown(ref: number): void {
    this.shown.update((set) => {
      const next = new Set(set);
      if (!next.delete(ref)) next.add(ref);
      return next;
    });
  }

  applyToSelected(): void {
    this.rows.update((rows) => applyPassword(rows, this.bulkPassword.value, false));
  }

  applyToEmpty(): void {
    this.rows.update((rows) => applyPassword(rows, this.bulkPassword.value, true));
  }

  extractFromNames(onlyEmpty: boolean): void {
    this.rows.update((rows) =>
      applyPasswordFromNames(rows, { separator: this.separator.value, position: this.position() }, onlyEmpty),
    );
  }

  setFromName(on: boolean): void {
    this.fromName.set(on);
  }

  setPosition(value: string): void {
    this.position.set(value === 'BEFORE_FIRST' ? 'BEFORE_FIRST' : 'AFTER_LAST');
  }

  setTarget(ref: number, companyId: string): void {
    this.patch(ref, (row) => ({ ...row, targetCompanyId: companyId || null }));
  }

  setFilter(value: string): void {
    this.filter.set(value as ResultFilter);
    this.pageIndex.set(0);
  }

  // --- passo 3: conferir ----------------------------------------------------------------------------------------

  check(onlyFailed: boolean): void {
    const rows = rowsToCheck(this.rows(), onlyFailed);
    if (rows.length === 0 || this.busy()) return;
    this.begin('checking');
    const oversize = rows.filter((r) => r.file.size > this.settings.maxFileSizeBytes);
    this.applyResults(oversize.map((r) => localInvalid(r.ref)));
    const entries = this.entriesOf(rows.filter((r) => !oversize.includes(r)));
    this.run(entries, (items) => this.service.preview(items), false).subscribe();
  }

  // --- passo 4: importar ----------------------------------------------------------------------------------------

  async importAll(): Promise<void> {
    const rows = this.toImport();
    if (rows.length === 0 || this.busy()) return;
    const ok = await this.confirmDialog.ask(
      `Importar ${rows.length} certificado(s)? Cada certificado gravado fica vinculado à empresa e passa a ser usado nas capturas dela. O resultado final pode diferir da conferência se outra pessoa mexer nos certificados enquanto isso.`,
      { title: 'Importar certificados', confirmLabel: 'Importar' },
    );
    if (!ok) return;
    this.begin('importing');
    const entries = this.entriesOf(rows);
    let opened = false;
    this.service
      .createBatch(rows.length)
      .pipe(
        switchMap((batch) => {
          opened = true;
          return this.run(entries, (items) => this.service.sendItems(batch.batchId, items), true).pipe(
            finalize(() => this.closeBatch(batch.batchId)),
          );
        }),
        catchError((error) => {
          this.fail(error);
          this.phase.set('select');
          return EMPTY;
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({ complete: () => opened && !this.error() && this.discardSecrets() });
  }

  downloadCsv(): void {
    this.saveCsv(this.rows(), 'importacao-certificados.csv');
  }

  downloadNotFoundCsv(): void {
    this.saveCsv(notFoundRows(this.rows()), 'certificados-sem-empresa.csv');
  }

  // --- internos -------------------------------------------------------------------------------------------------

  /** Gerado aqui, nada vai ao servidor; o BOM faz o Excel abrir os acentos. */
  private saveCsv(rows: readonly ImportRow[], fileName: string): void {
    downloadBlob(new Blob(['﻿', buildResultCsv(rows)], { type: 'text/csv;charset=utf-8' }), fileName);
  }

  private begin(phase: Phase): void {
    this.phase.set(phase);
    this.error.set(null);
    this.progress.set({ done: 0, total: 0 });
  }

  private run(
    entries: CertificateImportEntry[],
    send: (items: CertificateImportRequestItem[]) => Observable<CertificateImportResponse>,
    imported: boolean,
  ): Observable<unknown> {
    if (entries.length === 0) {
      this.phase.set('select');
      return EMPTY;
    }
    return this.service.sendInChunks(entries, send).pipe(
      tap((p) => {
        this.progress.set({ done: p.done, total: p.total });
        this.applyResults(p.items, imported);
      }),
      catchError((error) => {
        this.fail(error);
        return EMPTY;
      }),
      finalize(() => this.phase.set('select')),
      takeUntilDestroyed(this.destroyRef),
    );
  }

  private entriesOf(rows: ImportRow[]): CertificateImportEntry[] {
    return rows.map((r) => ({ ref: r.ref, file: r.file, password: r.password, targetCompanyId: r.targetCompanyId }));
  }

  private applyResults(items: CertificateImportItemResult[], imported = false): void {
    const byRef = new Map(items.map((i) => [i.ref, i]));
    this.rows.update((rows) =>
      markDuplicates(
        rows.map((row) => {
          const result = byRef.get(row.ref);
          const wrote = result?.result === 'LINKED' || result?.result === 'REPLACED';
          return result ? { ...row, result, imported: imported && wrote } : row;
        }),
      ),
    );
  }

  private closeBatch(batchId: string): void {
    this.service.finish(batchId).pipe(catchError(() => EMPTY)).subscribe();
  }

  /** Concluída a importação: as senhas saem da memória da tela (o resultado e o CSV continuam). */
  private discardSecrets(): void {
    this.rows.update((rows) => rows.map((r) => ({ ...r, password: '' })));
    this.bulkPassword.setValue('');
    this.finished.set(true);
  }

  private fail(error: unknown): void {
    if (apiErrorCode(error) === FIRM_ACCESS_BLOCKED) {
      this.firmAccess.reload();
    }
    this.error.set(importErrorText(error));
  }

  private patch(ref: number, change: (row: ImportRow) => ImportRow): void {
    this.rows.update((rows) => rows.map((r) => (r.ref === ref ? change(r) : r)));
  }
}

function localInvalid(ref: number): CertificateImportItemResult {
  return { ref, result: 'INVALID_FILE', certificate: null, company: null, current: null, sameRootCompanies: [], message: null };
}
