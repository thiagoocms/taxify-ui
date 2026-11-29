import { Component, computed, DestroyRef, inject, OnInit, signal, TemplateRef, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FaIconComponent, FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { faArrowLeft, faBan, faCircleCheck, faCircleXmark, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { map, Observable, Subscription } from 'rxjs';
import { apiErrorMessage, httpStatusOf } from '../../core/models/api-error.model';
import {
  NsuComparisonFilter,
  NsuComparisonKeyDTO,
  NsuComparisonRowDTO,
  NsuDocType,
  NsuKeyKind,
  NsuSide,
} from '../../core/models/capture-panel.model';
import { CompanyDTO } from '../../core/models/company.model';
import { CapturePanelService } from '../../core/services/capture-panel.service';
import { CompanyService } from '../../core/services/company.service';
import { Button } from '../../shared/components/button/button';
import { InputComponent, SelectOption } from '../../shared/components/input/input';
import { LoaderComponent } from '../../shared/components/loader/loader';
import { Modal } from '../../shared/components/modal/modal';
import { MonthNavComponent } from '../../shared/components/month-nav/month-nav.component';
import { Page } from '../../shared/components/page/page';
import { Pagination } from '../../shared/components/pagination/pagination';
import { Table, TableColumn, TableConfig } from '../../shared/components/table/table';
import { formatLocalDateTime } from '../../shared/utils/format';
import { formatAccessKey, formatDocument } from '../invoices/invoice-format';
import {
  NSU_SIDE_LABELS,
  NSU_STATUS_HINTS,
  NSU_STATUS_ICONS,
  NSU_STATUS_LABELS,
  NSU_STATUS_TONES,
  nsuDocTypeLabel,
} from './capture-nsu';
import {
  comparisonEmptyText,
  comparisonFilterFromParams,
  comparisonParamsFromFilter,
  sameComparisonFilter,
} from './nsu-comparison-url';

const KEY_LABELS: Record<NsuKeyKind, string> = { ONLY_PERIOD: 'Só pelo período', ONLY_NSU: 'Só pelo NSU' };

/** Mensagem do erro de filtro (400) ou de carga: a da API quando vier, com texto de reserva. */
function loadErrorText(error: unknown, what: string): string {
  const message = apiErrorMessage(error);
  if (message) return message;
  const status = httpStatusOf(error);
  if (status === 404) return 'Empresa não encontrada na sua carteira.';
  if (status === 0) return 'Não foi possível conectar ao servidor. Verifique sua conexão e tente de novo.';
  return `Não foi possível carregar ${what}. Tente de novo.`;
}

/**
 * Comparação do paralelo NSU × período (NSU-RN-14): por empresa, tipo e lado de um mês, o que só um dos modos
 * entregou. A lista de chaves de cada linha abre num painel. Os números e a situação vêm prontos da API.
 */
@Component({
  selector: 'app-nsu-comparison',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, FaIconComponent, Button, InputComponent, LoaderComponent, Modal, MonthNavComponent, Page, Pagination, Table],
  templateUrl: './nsu-comparison.component.html',
  styleUrl: './nsu-comparison.component.scss',
})
export class NsuComparisonComponent implements OnInit {
  private readonly service = inject(CapturePanelService);
  private readonly companyService = inject(CompanyService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly filter = signal<NsuComparisonFilter>(comparisonFilterFromParams(this.route.snapshot.queryParamMap));
  readonly rows = signal<NsuComparisonRowDTO[]>([]);
  readonly totalPages = signal(0);
  readonly totalElements = signal(0);
  readonly loading = signal(false);
  readonly loaded = signal(false);
  readonly loadError = signal<string | null>(null);
  private listSub: Subscription | null = null;

  readonly companyControl = new FormControl<CompanyDTO | null>(null);
  readonly typeControl = new FormControl('', { nonNullable: true });
  readonly sideControl = new FormControl('', { nonNullable: true });

  readonly typeOptions: SelectOption[] = [
    { value: '', label: 'Todos os tipos' },
    { value: 'NFE', label: 'NF-e' },
    { value: 'NFCE', label: 'NFC-e' },
    { value: 'NFSE', label: 'NFS-e' },
  ];
  readonly sideOptions: SelectOption[] = [
    { value: '', label: 'Recebidas e emitidas' },
    { value: 'RECEIVED', label: NSU_SIDE_LABELS.RECEIVED },
    { value: 'ISSUED', label: NSU_SIDE_LABELS.ISSUED },
  ];

  readonly statusLabels: Record<string, string> = NSU_STATUS_LABELS;
  readonly statusHints: Record<string, string> = NSU_STATUS_HINTS;
  readonly statusTones: Record<string, string> = NSU_STATUS_TONES;
  readonly statusIcons: Record<string, string> = NSU_STATUS_ICONS;
  readonly sideLabels: Record<string, string> = NSU_SIDE_LABELS;
  readonly docTypeLabel = nsuDocTypeLabel;
  readonly emptyText = computed(() => comparisonEmptyText(this.filter()));
  readonly hasRefinement = computed(() => !!(this.filter().companyId || this.filter().documentType || this.filter().side));

  private readonly companyCell = viewChild.required<TemplateRef<unknown>>('companyCell');
  private readonly numberCell = viewChild.required<TemplateRef<unknown>>('numberCell');
  private readonly statusCell = viewChild.required<TemplateRef<unknown>>('statusCell');
  private readonly actionsCell = viewChild.required<TemplateRef<unknown>>('actionsCell');

  readonly columns = computed<TableColumn[]>(() => [
    { name: 'Empresa', cellTemplate: this.companyCell() },
    { name: 'Pelo NSU', property: 'nsuDelivered', headerClass: 'justify-content-end', cellClass: 'text-end' },
    { name: 'Pelo SIEG', cellTemplate: this.numberCell(), headerClass: 'justify-content-end' },
    { name: 'Só período', property: 'onlyPeriod', headerClass: 'justify-content-end', cellClass: 'text-end' },
    { name: 'Só NSU', property: 'onlyNsu', headerClass: 'justify-content-end', cellClass: 'text-end' },
    { name: 'Situação', cellTemplate: this.statusCell() },
    { name: 'Chaves', cellTemplate: this.actionsCell(), headerClass: 'justify-content-end' },
  ]);
  readonly tableConfig: TableConfig = { headerVisible: true };

  // ------------------------------------------------------------- Chaves --
  readonly keysRow = signal<NsuComparisonRowDTO | null>(null);
  readonly keysKind = signal<NsuKeyKind>('ONLY_PERIOD');
  readonly keys = signal<NsuComparisonKeyDTO[]>([]);
  readonly keysPage = signal(0);
  readonly keysTotalPages = signal(0);
  readonly keysTotal = signal(0);
  readonly keysLoading = signal(false);
  readonly keysError = signal<string | null>(null);
  readonly keyLabels = KEY_LABELS;
  private keysSub: Subscription | null = null;

  readonly formatKey = formatAccessKey;
  readonly formatDateTime = formatLocalDateTime;

  readonly searchCompanies = (term: string): Observable<CompanyDTO[]> =>
    this.companyService.getAll({ page: 0, size: 10 }, { search: term }).pipe(map((page) => page.content));
  readonly companyLabel = (company: CompanyDTO): string =>
    company.documentNumber ? `${company.name} - ${formatDocument(company.documentNumber)}` : company.name;

  constructor() {
    inject(FaIconLibrary).addIcons(faArrowLeft, faBan, faCircleCheck, faCircleXmark, faTriangleExclamation);
  }

  ngOnInit(): void {
    this.route.queryParamMap.pipe(map((params) => comparisonFilterFromParams(params)), takeUntilDestroyed(this.destroyRef)).subscribe((filter) => {
      const first = !this.loaded() && !this.loading() && !this.listSub;
      if (!first && sameComparisonFilter(filter, this.filter())) return;
      this.filter.set(filter);
      this.syncControls(filter);
      this.load();
    });
    this.companyControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((company) => {
      if (company && typeof company === 'object' && company.id && company.id !== this.filter().companyId) {
        this.navigate({ companyId: company.id });
      } else if (company === null && this.filter().companyId) {
        this.navigate({ companyId: null });
      }
    });
    this.typeControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((type) => this.navigate({ documentType: (type || null) as NsuDocType | null }));
    this.sideControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((side) => this.navigate({ side: (side || null) as NsuSide | null }));
  }

  private syncControls(filter: NsuComparisonFilter): void {
    const options = { emitEvent: false };
    this.typeControl.setValue(filter.documentType ?? '', options);
    this.sideControl.setValue(filter.side ?? '', options);
    if (!filter.companyId) {
      this.companyControl.setValue(null, options);
    } else if (this.companyControl.value?.id !== filter.companyId) {
      this.companyService.getById(filter.companyId).subscribe({
        next: (company) => this.companyControl.setValue(company, options),
        error: () => undefined,
      });
    }
  }

  navigate(change: Partial<NsuComparisonFilter>): void {
    const next: NsuComparisonFilter = { ...this.filter(), page: 0, ...change };
    this.router
      .navigate([], { relativeTo: this.route, queryParams: comparisonParamsFromFilter(next), queryParamsHandling: 'merge', replaceUrl: true })
      .catch(() => undefined);
  }

  setMonth(month: string): void {
    this.navigate({ period: month });
  }

  clearFilters(): void {
    this.navigate({ companyId: null, documentType: null, side: null });
  }

  onPageIndexChange(index: number): void {
    this.navigate({ page: index });
  }

  load(): void {
    this.listSub?.unsubscribe();
    this.loading.set(true);
    this.loadError.set(null);
    const filter = this.filter();
    this.listSub = this.service.nsuComparison(filter).subscribe({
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
        this.loadError.set(loadErrorText(error, 'a comparação'));
      },
    });
  }

  // ------------------------------------------------------------- Chaves --
  canSeeKeys(row: NsuComparisonRowDTO): boolean {
    return row.status !== 'NOT_IN_PARALLEL' && (row.onlyPeriod > 0 || row.onlyNsu > 0);
  }

  openKeys(row: NsuComparisonRowDTO): void {
    this.keysRow.set(row);
    this.keysPage.set(0);
    this.keysKind.set(row.onlyPeriod > 0 ? 'ONLY_PERIOD' : 'ONLY_NSU');
    this.loadKeys();
  }

  closeKeys(): void {
    this.keysSub?.unsubscribe();
    this.keysRow.set(null);
    this.keys.set([]);
  }

  selectKind(kind: NsuKeyKind): void {
    this.keysKind.set(kind);
    this.keysPage.set(0);
    this.loadKeys();
  }

  onKeysPage(index: number): void {
    this.keysPage.set(index);
    this.loadKeys();
  }

  loadKeys(): void {
    const row = this.keysRow();
    if (!row) return;
    this.keysSub?.unsubscribe();
    this.keysLoading.set(true);
    this.keysError.set(null);
    this.keysSub = this.service
      .nsuComparisonKeys({
        companyId: row.companyId,
        period: row.period,
        documentType: row.documentType,
        side: row.side,
        kind: this.keysKind(),
        page: this.keysPage(),
      })
      .subscribe({
        next: (page) => {
          this.keys.set(page.content);
          this.keysTotalPages.set(page.totalPages);
          this.keysTotal.set(page.totalElements);
          this.keysLoading.set(false);
        },
        error: (error: unknown) => {
          this.keysLoading.set(false);
          this.keysError.set(loadErrorText(error, 'as chaves'));
        },
      });
  }

  keysTitle(): string {
    const row = this.keysRow();
    return row ? `${row.companyName} · ${nsuDocTypeLabel(row.documentType)} ${NSU_SIDE_LABELS[row.side].toLowerCase()}` : 'Chaves';
  }
}
