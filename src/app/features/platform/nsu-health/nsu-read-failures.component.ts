import { Component, computed, DestroyRef, inject, OnInit, signal, TemplateRef, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { FaIconComponent, FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { faArrowsRotate, faBan, faCircleCheck, faCircleQuestion, faCircleXmark, faClock, faHourglassHalf, faMinus, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { ToastrService } from 'ngx-toastr';
import { map, Subscription } from 'rxjs';
import { apiErrorMessage } from '../../../core/models/api-error.model';
import {
  OPEN_READ_FAILURE_STATUSES,
  READ_FAILURE_REASON_HINTS,
  READ_FAILURE_REASON_LABELS,
  READ_FAILURE_STATUS_ICONS,
  READ_FAILURE_STATUS_LABELS,
  READ_FAILURE_STATUS_TONES,
  ReadFailureDTO,
  ReadFailureReason,
  ReadFailureStatus,
  ReadFailureSummaryRowDTO,
  ReadFailuresFilter,
} from '../../../core/models/nsu-health.model';
import { NsuConsoleService } from '../../../core/services/nsu-console.service';
import { PlatformFirmService } from '../../../core/services/platform-firm.service';
import { Button } from '../../../shared/components/button/button';
import { ConfirmDialogService } from '../../../shared/components/confirm-dialog/confirm-dialog.service';
import { InputComponent, SelectOption } from '../../../shared/components/input/input';
import { LoaderComponent } from '../../../shared/components/loader/loader';
import { Pagination } from '../../../shared/components/pagination/pagination';
import { Table, TableColumn, TableConfig } from '../../../shared/components/table/table';
import { formatInstant } from '../../../shared/utils/format';
import {
  consoleLoadErrorText,
  failurePosition,
  failuresEmptyText,
  failuresFilterFromParams,
  failuresParamsFromFilter,
  hasFailuresRefinement,
  reprocessConfirmationText,
  reprocessResultText,
} from './nsu-console';

/**
 * Erros de leitura do NSU (N2-RN-29 a 33): documentos que o leitor não entendeu, por escritório, com o resumo por motivo
 * e o pedido de reprocessamento. Só nome do escritório, lote/NSU, motivo e nome do esquema do XML: nunca conteúdo.
 */
@Component({
  selector: 'app-nsu-read-failures',
  standalone: true,
  imports: [ReactiveFormsModule, FaIconComponent, Button, InputComponent, LoaderComponent, Pagination, Table],
  templateUrl: './nsu-read-failures.component.html',
  styleUrl: './nsu-read-failures.component.scss',
})
export class NsuReadFailuresComponent implements OnInit {
  private readonly service = inject(NsuConsoleService);
  private readonly platformFirms = inject(PlatformFirmService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly toastr = inject(ToastrService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly filter = signal<ReadFailuresFilter>(failuresFilterFromParams(this.route.snapshot.queryParamMap));
  readonly rows = signal<ReadFailureDTO[]>([]);
  readonly totalPages = signal(0);
  readonly totalElements = signal(0);
  readonly loading = signal(false);
  readonly loaded = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly summary = signal<ReadFailureSummaryRowDTO[] | null>(null);
  readonly summaryError = signal<string | null>(null);
  readonly reprocessing = signal(false);
  readonly firmOptions = signal<SelectOption[]>([{ value: '', label: 'Todos os escritórios' }]);
  private listSub: Subscription | null = null;
  private summarySub: Subscription | null = null;

  readonly firmControl = new FormControl('', { nonNullable: true });
  readonly statusControl = new FormControl('', { nonNullable: true });
  readonly reasonControl = new FormControl('', { nonNullable: true });

  readonly statusOptions: SelectOption[] = [
    { value: '', label: 'Toda situação' },
    ...(Object.keys(READ_FAILURE_STATUS_LABELS) as ReadFailureStatus[]).map((status) => ({ value: status, label: READ_FAILURE_STATUS_LABELS[status] })),
  ];
  readonly reasonOptions: SelectOption[] = [
    { value: '', label: 'Todo motivo' },
    ...(Object.keys(READ_FAILURE_REASON_LABELS) as ReadFailureReason[]).map((reason) => ({ value: reason, label: READ_FAILURE_REASON_LABELS[reason] })),
  ];

  readonly reasonLabels: Partial<Record<string, string>> = READ_FAILURE_REASON_LABELS;
  readonly reasonHints: Partial<Record<string, string>> = READ_FAILURE_REASON_HINTS;
  readonly statusLabels: Partial<Record<string, string>> = READ_FAILURE_STATUS_LABELS;
  readonly statusTones: Record<string, string> = READ_FAILURE_STATUS_TONES;
  readonly statusIcons: Record<string, string> = READ_FAILURE_STATUS_ICONS;
  readonly position = failurePosition;
  readonly formatInstant = formatInstant;
  readonly emptyText = computed(() => failuresEmptyText(this.filter()));
  readonly hasRefinement = computed(() => hasFailuresRefinement(this.filter()));
  readonly firmName = computed(() => this.firmOptions().find((option) => option.value === this.filter().firmId)?.label ?? 'este escritório');
  readonly openTotal = computed(() =>
    (this.summary() ?? []).filter((row) => OPEN_READ_FAILURE_STATUSES.includes(row.status)).reduce((sum, row) => sum + row.count, 0),
  );

  private readonly whereCell = viewChild.required<TemplateRef<unknown>>('whereCell');
  private readonly reasonCell = viewChild.required<TemplateRef<unknown>>('reasonCell');
  private readonly statusCell = viewChild.required<TemplateRef<unknown>>('statusCell');
  private readonly timeCell = viewChild.required<TemplateRef<unknown>>('timeCell');
  private readonly actionCell = viewChild.required<TemplateRef<unknown>>('actionCell');

  readonly columns = computed<TableColumn[]>(() => [
    { name: 'Escritório', property: 'firmName' },
    { name: 'Lote e NSU', cellTemplate: this.whereCell() },
    { name: 'Motivo', cellTemplate: this.reasonCell() },
    { name: 'Situação', cellTemplate: this.statusCell() },
    { name: 'Quando', cellTemplate: this.timeCell() },
    { name: 'Ação', cellTemplate: this.actionCell() },
  ]);
  readonly summaryColumns: TableColumn[] = [
    { name: 'Motivo', property: 'reason', cellTextLength: 200, format: (value: ReadFailureReason) => READ_FAILURE_REASON_LABELS[value] ?? value },
    { name: 'Tipo do XML', property: 'rootElement', format: (value: string | null) => value ?? '—' },
    { name: 'Situação', property: 'status', format: (value: ReadFailureStatus) => READ_FAILURE_STATUS_LABELS[value] ?? value },
    { name: 'Quantidade', property: 'count', format: (value: number) => new Intl.NumberFormat('pt-BR').format(value) },
  ];
  readonly tableConfig: TableConfig = { headerVisible: true };

  constructor() {
    inject(FaIconLibrary).addIcons(faArrowsRotate, faBan, faCircleCheck, faCircleQuestion, faCircleXmark, faClock, faHourglassHalf, faMinus, faTriangleExclamation);
  }

  ngOnInit(): void {
    this.loadFirmOptions();
    this.route.queryParamMap.pipe(map(failuresFilterFromParams), takeUntilDestroyed(this.destroyRef)).subscribe((filter) => {
      const first = !this.loaded() && !this.loading() && !this.listSub;
      const previous = this.filter();
      if (!first && JSON.stringify(failuresParamsFromFilter(filter)) === JSON.stringify(failuresParamsFromFilter(previous))) return;
      this.filter.set(filter);
      this.syncControls(filter);
      this.load();
      if (first || filter.firmId !== previous.firmId) this.loadSummary();
    });
    this.firmControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((value) => this.navigate({ firmId: value || null }));
    this.statusControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => this.navigate({ status: (value || null) as ReadFailureStatus | null }));
    this.reasonControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => this.navigate({ reason: (value || null) as ReadFailureReason | null }));
  }

  private loadFirmOptions(): void {
    this.platformFirms.getAll({ page: 0, size: 100 }).subscribe({
      next: (page) =>
        this.firmOptions.set([{ value: '', label: 'Todos os escritórios' }, ...page.content.map((firm) => ({ value: firm.id, label: firm.name }))]),
      error: () => undefined, // sem a lista o filtro fica só com "Todos"; a URL com escritorio continua valendo
    });
  }

  private syncControls(filter: ReadFailuresFilter): void {
    const options = { emitEvent: false };
    this.firmControl.setValue(filter.firmId ?? '', options);
    this.statusControl.setValue(filter.status ?? '', options);
    this.reasonControl.setValue(filter.reason ?? '', options);
  }

  navigate(change: Partial<ReadFailuresFilter>): void {
    const next: ReadFailuresFilter = { ...this.filter(), page: 0, ...change };
    this.router
      .navigate([], { relativeTo: this.route, queryParams: failuresParamsFromFilter(next), queryParamsHandling: 'merge', replaceUrl: true })
      .catch(() => undefined);
  }

  clearFilters(): void {
    this.navigate({ firmId: null, status: null, reason: null });
  }

  onPageIndexChange(index: number): void {
    this.navigate({ page: index });
  }

  reload(): void {
    this.load();
    this.loadSummary();
  }

  load(): void {
    this.listSub?.unsubscribe();
    this.loading.set(true);
    this.loadError.set(null);
    const filter = this.filter();
    this.listSub = this.service.readFailures(filter).subscribe({
      next: (page) => {
        const lastPage = Math.max(page.totalPages - 1, 0);
        if (filter.page > lastPage) {
          this.navigate({ page: lastPage });
          return;
        }
        this.rows.set(page.content);
        this.totalPages.set(page.totalPages);
        this.totalElements.set(page.totalElements);
        this.loading.set(false);
        this.loaded.set(true);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.loaded.set(true);
        this.loadError.set(consoleLoadErrorText(error, 'os erros de leitura'));
      },
    });
  }

  private loadSummary(): void {
    this.summarySub?.unsubscribe();
    this.summaryError.set(null);
    this.summarySub = this.service.readFailuresSummary(this.filter().firmId).subscribe({
      next: (rows) => this.summary.set(rows),
      error: (error: unknown) => {
        this.summary.set(null);
        this.summaryError.set(consoleLoadErrorText(error, 'o resumo por motivo'));
      },
    });
  }

  isOpen(row: ReadFailureDTO): boolean {
    return OPEN_READ_FAILURE_STATUSES.includes(row.status);
  }

  /** "Reprocessar todas": só com um escritório escolhido (o pedido é por escritório). */
  reprocessAll(): Promise<void> {
    const firmId = this.filter().firmId;
    return firmId ? this.reprocess(firmId, this.firmName(), undefined) : Promise.resolve();
  }

  reprocessOne(row: ReadFailureDTO): Promise<void> {
    return this.reprocess(row.firmId, row.firmName, [row.id]);
  }

  private async reprocess(firmId: string, firmName: string, ids: string[] | undefined): Promise<void> {
    if (this.reprocessing()) return;
    const confirmed = await this.confirmDialog.ask(reprocessConfirmationText(firmName, !!ids), {
      title: 'Reprocessar erros de leitura',
      confirmLabel: 'Pedir reprocessamento',
    });
    if (!confirmed) return;
    this.reprocessing.set(true);
    this.service.reprocess(firmId, ids).subscribe({
      next: (result) => {
        this.reprocessing.set(false);
        this.toastr.success(reprocessResultText(result?.queued), firmName);
      },
      error: (error: unknown) => {
        this.reprocessing.set(false);
        this.toastr.error(apiErrorMessage(error) ?? 'Não foi possível pedir o reprocessamento. Tente de novo.', firmName);
      },
    });
  }
}
