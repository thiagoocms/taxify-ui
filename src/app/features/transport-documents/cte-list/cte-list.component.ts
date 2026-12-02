import { Component, computed, DestroyRef, inject, OnInit, signal, TemplateRef, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { debounceTime, distinctUntilChanged, map, Observable, Subscription } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { CompanyDTO } from '../../../core/models/company.model';
import { FiscalDocumentStatus, FiscalXmlDownloadResultDTO } from '../../../core/models/fiscal-xml.model';
import {
  CTE_ROLE_LABELS,
  CTE_ROLES,
  CTE_SOURCE_LABELS,
  CTE_SOURCES,
  CteSource,
  CTE_STATUS_LABELS,
  CteRole,
  TransportDocumentSummaryDTO,
} from '../../../core/models/transport-document.model';
import { AuthService } from '../../../core/services/auth.service';
import { CompanyService } from '../../../core/services/company.service';
import { WorkContextService } from '../../../core/services/work-context.service';
import { ContextNoticeComponent } from '../../../shared/components/context-notice/context-notice.component';
import { WorkPeriod } from '../../../core/models/work-context.model';
import { periodFromInterval, periodFromParams } from '../../../shared/utils/work-period';
import { FiscalXmlService } from '../../../core/services/fiscal-xml.service';
import { TransportDocumentService } from '../../../core/services/transport-document.service';
import { Button } from '../../../shared/components/button/button';
import { InputComponent, SelectOption } from '../../../shared/components/input/input';
import { LoaderComponent } from '../../../shared/components/loader/loader';
import { Page, PageButton } from '../../../shared/components/page/page';
import { Pagination } from '../../../shared/components/pagination/pagination';
import { Table, TableColumn, TableConfig } from '../../../shared/components/table/table';
import { downloadBlob } from '../../../shared/utils/download-blob';
import { exportButton, fallbackZipName } from '../../../shared/utils/xml-export';
import { ExportLimitsService } from '../../../core/services/export-limits.service';
import { XmlExportRunner } from '../../../core/services/xml-export-runner.service';
import { formatCurrency, formatLocalDate, formatLocalDateTime } from '../../../shared/utils/format';
import { formatAccessKey, formatDocument } from '../../invoices/invoice-format';
import { CteSourceBadgesComponent } from '../cte-source-badges/cte-source-badges.component';
import { XmlImportModalComponent } from '../../invoices/xml-import-modal/xml-import-modal.component';
import {
  CTE_PAGE_SIZE,
  CTE_PERIOD_OPTIONS,
  CTE_SORT_OPTIONS,
  CtePeriodKey,
  cteFilterFromParams,
  CteListFilter,
  cteParamsFromFilter,
  EMPTY_CTE_FILTER,
  hasCteRefinement,
  nfeKeyError,
  CTE_MAX_DAYS,
  periodError,
  periodRange,
  sameCteFilter,
  toggleRole,
} from '../cte-filter';
import {
  describedCode,
  nfeRefsText,
  orderedRoles,
  roleLabel,
  routeText,
  statusLabel,
  transportErrorText,
} from '../transport-view';

/**
 * Lista de CT-e de uma empresa (NSU-RN-32, F-NSU-05): período obrigatório (até 366 dias), papéis, situação, chave de
 * NF-e transportada e busca. Filtros, ordem e página ficam na URL; a lista é paginada no servidor. Nenhum total de
 * CT-e entra em total de nota, apuração ou relatório (CX-RN-40): por isso a tela não soma nada.
 */
@Component({
  selector: 'app-cte-list',
  standalone: true,
  imports: [ReactiveFormsModule, Button, InputComponent, LoaderComponent, Page, Pagination, Table, XmlImportModalComponent, ContextNoticeComponent, CteSourceBadgesComponent],
  templateUrl: './cte-list.component.html',
  styleUrl: './cte-list.component.scss',
})
export class CteListComponent implements OnInit {
  private readonly service = inject(TransportDocumentService);
  private readonly fiscalXml = inject(FiscalXmlService);
  private readonly companyService = inject(CompanyService);
  private readonly workContext = inject(WorkContextService);
  private readonly auth = inject(AuthService);
  private readonly toastr = inject(ToastrService);
  private readonly exportLimits = inject(ExportLimitsService);
  private readonly exportRunner = inject(XmlExportRunner);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly periodOptions = CTE_PERIOD_OPTIONS;
  readonly roles = CTE_ROLES;
  readonly roleLabels = CTE_ROLE_LABELS;
  readonly sourceOptions: SelectOption[] = [
    { value: '', label: 'Toda origem' },
    ...CTE_SOURCES.map((key) => ({ value: key, label: CTE_SOURCE_LABELS[key] })),
  ];
  readonly sortOptions: SelectOption[] = CTE_SORT_OPTIONS.map((option) => ({ value: option.value, label: option.label }));
  readonly statusOptions: SelectOption[] = [
    { value: '', label: 'Toda situação' },
    ...(Object.keys(CTE_STATUS_LABELS) as FiscalDocumentStatus[]).map((key) => ({ value: key, label: CTE_STATUS_LABELS[key] })),
  ];

  readonly companyControl = new FormControl<CompanyDTO | null>(null);
  readonly searchControl = new FormControl('', { nonNullable: true });
  readonly keyControl = new FormControl('', { nonNullable: true });
  readonly fromControl = new FormControl('', { nonNullable: true });
  readonly toControl = new FormControl('', { nonNullable: true });
  readonly statusControl = new FormControl('', { nonNullable: true });
  readonly sourceControl = new FormControl('', { nonNullable: true });
  readonly sortControl = new FormControl('issueDate,desc', { nonNullable: true });

  readonly filter = signal<CteListFilter>(EMPTY_CTE_FILTER);
  readonly rows = signal<TransportDocumentSummaryDTO[]>([]);
  readonly totalPages = signal(0);
  readonly totalElements = signal(0);
  readonly loading = signal(false);
  readonly loaded = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly importOpen = signal(false);
  readonly exporting = signal(false);
  /** Aviso de que o período do contexto não vale no CT-e (CTX-RN-16). */
  readonly periodNotice = signal<string | null>(null);
  private listSub: Subscription | null = null;

  readonly range = computed(() => periodRange(this.filter()));
  readonly rangeError = computed(() => periodError(this.range()));
  readonly keyError = computed(() => nfeKeyError(this.filter().nfeAccessKey));
  readonly hasRefinement = computed(() => hasCteRefinement(this.filter()));
  readonly canQuery = computed(() => !!this.filter().companyId && !this.rangeError() && !this.keyError());
  readonly rangeText = computed(() => `${formatLocalDate(this.range().from)} a ${formatLocalDate(this.range().to)}`);

  /** Mensagem do estado vazio: verdadeira para a causa (filtro, período), nunca "nenhuma empresa". */
  readonly emptyText = computed(() =>
    this.hasRefinement()
      ? 'Nenhum CT-e com estes filtros no período. Limpe os filtros ou ajuste o período.'
      : `Nenhum CT-e desta empresa com emissão de ${this.rangeText()}.`,
  );

  private readonly cteCell = viewChild.required<TemplateRef<unknown>>('cteCell');
  private readonly dateCell = viewChild.required<TemplateRef<unknown>>('dateCell');
  private readonly partiesCell = viewChild.required<TemplateRef<unknown>>('partiesCell');
  private readonly routeCell = viewChild.required<TemplateRef<unknown>>('routeCell');
  private readonly valueCell = viewChild.required<TemplateRef<unknown>>('valueCell');

  readonly columns = computed<TableColumn[]>(() => [
    { name: 'CT-e', cellTemplate: this.cteCell() },
    { name: 'Emissão', cellTemplate: this.dateCell(), width: '120px' },
    { name: 'Transportadora / tomador', cellTemplate: this.partiesCell() },
    { name: 'Rota', cellTemplate: this.routeCell(), width: '110px' },
    { name: 'Valor do frete', cellTemplate: this.valueCell(), headerClass: 'justify-content-end', width: '160px' },
  ]);

  readonly tableConfig: TableConfig = {
    headerVisible: true,
    actions: [
      { name: 'copy', icon: 'copy', tooltip: 'Copiar chave de acesso', variant: 'text', severity: 'secondary', handler: (row) => this.copyKey(row) },
      { name: 'download', icon: 'download', tooltip: 'Baixar XML', variant: 'text', severity: 'secondary', handler: (row) => this.downloadXml(row) },
    ],
  };

  readonly pageButtons = computed<PageButton[]>(() => [
    exportButton(
      {
        companyId: this.filter().companyId,
        searched: this.loaded() && this.canQuery(),
        loading: this.loading(),
        total: this.totalElements(),
        limit: this.exportLimits.maxDocuments(),
        exporting: this.exporting(),
      },
      () => this.exportXml(),
    ),
    {
      label: 'Importar XML',
      icon: 'upload',
      isShow: this.auth.can('INVOICES_SYNC'),
      write: true,
      handler: () => this.importOpen.set(true),
    },
  ]);

  readonly formatCurrency = formatCurrency;
  readonly formatDate = formatLocalDate;
  readonly formatDateTime = formatLocalDateTime;
  readonly formatDocument = formatDocument;
  readonly orderedRoles = orderedRoles;
  readonly roleLabel = roleLabel;
  readonly statusLabel = statusLabel;
  readonly routeText = routeText;
  readonly nfeRefsText = nfeRefsText;
  readonly describedCode = describedCode;

  readonly searchCompanies = (term: string): Observable<CompanyDTO[]> =>
    this.companyService.getAll({ page: 0, size: 10 }, { search: term }).pipe(map((page) => page.content));
  readonly companyLabel = (company: CompanyDTO): string =>
    company.documentNumber ? `${company.name} - ${formatDocument(company.documentNumber)}` : company.name;

  ngOnInit(): void {
    this.exportLimits.load();
    // A URL manda: cada mudança dela (filtro, página, voltar do navegador, link colado) busca de novo.
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => this.onUrlFilter(cteFilterFromParams(params), params));

    this.companyControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((company) => {
      if (company && typeof company === 'object' && company.id && company.id !== this.filter().companyId) {
        this.workContext.remember(company);
        this.navigate({ companyId: company.id });
      }
    });
    for (const [control, key] of [
      [this.searchControl, 'search'],
      [this.keyControl, 'nfeAccessKey'],
    ] as const) {
      control.valueChanges
        .pipe(debounceTime(350), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
        .subscribe((value) => this.navigate({ [key]: key === 'nfeAccessKey' ? value.replace(/\D/g, '') : value }));
    }
    this.statusControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((status) => this.navigate({ status: (status || null) as FiscalDocumentStatus | null }));
    this.sourceControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((source) => this.navigate({ source: (source || null) as CteSource | null }));
    this.sortControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((sort) => this.navigate({ sort }));
  }

  /** Período do link com empresa, gravado só depois que a empresa for aceita. */
  private linkedPeriod: WorkPeriod | null = null;

  private onUrlFilter(filter: CteListFilter, params: ParamMap): void {
    const first = !this.loaded() && !this.loading() && !this.listSub;
    if (first) {
      // A URL vence (CTX-RN-10): o período do link passa a ser o contexto; sem ele, vale o do contexto.
      const urlPeriod = periodFromParams((name) => params.get(name));
      if (params.has('empresa')) {
        // Link com empresa: período e empresa só viram contexto se o servidor aceitar a empresa (CTX-RN-11).
        this.linkedPeriod = urlPeriod;
      } else {
        this.workContext.rememberPeriod(urlPeriod);
      }
      const change = this.contextChange(filter, !params.has('periodo'));
      if (Object.keys(change).length) {
        // Sem empresa/período na URL: usa os do contexto (a URL passa a mandar).
        this.applyContextChange(change, filter, params, (f, p) => this.onUrlFilter(f, p));
        return;
      }
    }
    if (!first && sameCteFilter(filter, this.filter())) {
      return;
    }
    this.filter.set(filter);
    this.syncControls(filter);
    this.loadConfirmed();
  }


  /** Só consulta depois que o servidor aceitar a empresa (link ou contexto): sem toast, estado vazio (CTX-RN-11 e 19). */
  private loadConfirmed(): void {
    const id = this.filter().companyId;
    if (!id || this.workContext.isConfirmed(id)) {
      this.load();
      return;
    }
    this.loading.set(true); // sem piscar o estado vazio enquanto o servidor confirma a empresa
    this.workContext.confirm(id).subscribe((ok) => {
      if (this.filter().companyId !== id) {
        return;
      }
      if (ok) {
        this.load();
      } else {
        this.loading.set(false);
        this.filter.set({ ...this.filter(), companyId: null });
      }
    });
  }

  /** A empresa do contexto ainda não confirmada vai para a URL só depois do servidor aceitar. */
  private applyContextChange(change: Partial<CteListFilter>, filter: CteListFilter, params: ParamMap, retry: (f: CteListFilter, p: ParamMap) => void): void {
    const id = change.companyId;
    if (!id || this.workContext.isConfirmed(id)) {
      this.navigate(change, filter);
      return;
    }
    this.workContext.confirm(id).subscribe((ok) => (ok ? this.navigate(change, filter) : retry(filter, params)));
  }

  /** O que o contexto muda no filtro vazio da URL: a empresa e o período (com as exceções do CT-e, CTX-RN-16). */
  private contextChange(filter: CteListFilter, periodUnspecified: boolean): Partial<CteListFilter> {
    const change: Partial<CteListFilter> = {};
    const company = this.workContext.company();
    if (!filter.companyId && company?.id) {
      change.companyId = company.id;
    }
    if (periodUnspecified) {
      const resolved = this.workContext.rangeFor({ allowAll: false, maxDays: CTE_MAX_DAYS });
      this.periodNotice.set(resolved?.notice ?? null);
      const period = resolved?.period;
      if (period && period.key !== 'all') {
        const custom = period.key === 'custom';
        if (period.key !== filter.period || (custom && (period.from !== filter.from || period.to !== filter.to))) {
          change.period = period.key as CtePeriodKey;
          change.from = custom ? period.from : '';
          change.to = custom ? period.to : '';
        }
      }
    }
    return change;
  }

  private syncControls(filter: CteListFilter): void {
    const options = { emitEvent: false };
    if (this.searchControl.value !== filter.search) this.searchControl.setValue(filter.search, options);
    if (this.keyControl.value !== filter.nfeAccessKey) this.keyControl.setValue(filter.nfeAccessKey, options);
    this.statusControl.setValue(filter.status ?? '', options);
    this.sourceControl.setValue(filter.source ?? '', options);
    this.sortControl.setValue(filter.sort, options);
    const range = periodRange(filter);
    this.fromControl.setValue(range.from, options);
    this.toControl.setValue(range.to, options);
    const current = this.companyControl.value;
    if (!filter.companyId) {
      this.companyControl.setValue(null, options);
    } else if (current?.id !== filter.companyId) {
      const remembered = this.workContext.company();
      if (remembered?.id === filter.companyId) {
        this.companyControl.setValue(remembered, options);
        this.workContext.remember(remembered);
        this.workContext.rememberPeriod(this.linkedPeriod);
      } else {
        this.workContext.lookup(filter.companyId).subscribe({
          next: (company) => {
            this.companyControl.setValue(company, options);
            this.workContext.remember(company);
            this.workContext.rememberPeriod(this.linkedPeriod);
          },
          error: () => undefined,
        });
      }
    }
  }

  /** Muda o filtro pela URL (sem histórico novo). Mudar filtro volta para a página 1. */
  navigate(change: Partial<CteListFilter>, base: CteListFilter = this.filter()): void {
    const next: CteListFilter = { ...base, page: 0, ...change };
    this.router
      .navigate([], { relativeTo: this.route, queryParams: cteParamsFromFilter(next), queryParamsHandling: 'merge', replaceUrl: true })
      .catch(() => undefined);
  }

  selectPeriod(key: CtePeriodKey): void {
    this.periodNotice.set(null);
    if (key === 'custom') {
      const range = this.range();
      this.navigate({ period: 'custom', from: range.from, to: range.to });
    } else {
      this.workContext.rememberPeriod({ kind: 'preset', preset: key });
      this.navigate({ period: key, from: '', to: '' });
    }
  }

  applyCustomPeriod(): void {
    this.periodNotice.set(null);
    const range = { from: this.fromControl.value, to: this.toControl.value };
    if (!periodError(range)) {
      this.workContext.rememberPeriod(periodFromInterval('custom', range.from, range.to));
    }
    this.navigate({ period: 'custom', from: this.fromControl.value, to: this.toControl.value });
  }

  toggleRole(role: CteRole): void {
    this.navigate({ roles: toggleRole(this.filter().roles, role) });
  }

  clearRefinement(): void {
    this.navigate({ roles: [], status: null, source: null, nfeAccessKey: '', search: '' });
  }

  onPageIndexChange(index: number): void {
    this.navigate({ page: index });
  }

  load(): void {
    this.listSub?.unsubscribe();
    this.loadError.set(null);
    const filter = this.filter();
    if (!this.canQuery()) {
      this.rows.set([]);
      this.totalPages.set(0);
      this.totalElements.set(0);
      this.loading.set(false);
      return;
    }
    const range = this.range();
    this.loading.set(true);
    this.listSub = this.service
      .list({
        companyId: filter.companyId!,
        issuedFrom: range.from,
        issuedTo: range.to,
        roles: filter.roles,
        status: filter.status ?? undefined,
        source: filter.source ?? undefined,
        nfeAccessKey: filter.nfeAccessKey,
        search: filter.search,
        page: filter.page,
        size: CTE_PAGE_SIZE,
        sort: filter.sort,
      })
      .subscribe({
        next: (page) => {
          // Página da URL além do total (link velho, filtro que encolheu a lista): volta para a última válida.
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
          this.loadError.set(transportErrorText(error));
        },
      });
  }

  /** ZIP dos CT-e com o filtro da URL (o mesmo do `load`); o servidor refaz a consulta no momento do clique. */
  exportXml(): void {
    const filter = this.filter();
    if (!filter.companyId || !this.canQuery() || this.exporting()) {
      return;
    }
    const range = this.range();
    this.exporting.set(true);
    this.exportRunner.run(
      this.service.exportZip({
        companyId: filter.companyId,
        issuedFrom: range.from,
        issuedTo: range.to,
        roles: filter.roles,
        status: filter.status ?? undefined,
        source: filter.source ?? undefined,
        nfeAccessKey: filter.nfeAccessKey,
        search: filter.search,
      }),
      fallbackZipName('cte', this.companyControl.value?.documentNumber),
      () => this.exporting.set(false),
    );
  }

  openDetail(row: TransportDocumentSummaryDTO): void {
    this.router.navigate(['/ct-e', row.id]);
  }

  copyKey(row: TransportDocumentSummaryDTO): void {
    if (!row.accessKey) {
      this.toastr.warning('Este CT-e não possui chave de acesso.');
      return;
    }
    navigator.clipboard.writeText(row.accessKey).then(() => this.toastr.success('Chave de acesso copiada.'));
  }

  downloadXml(row: TransportDocumentSummaryDTO): void {
    this.fiscalXml.downloadXml(row.id).subscribe((blob) => downloadBlob(blob, `${row.accessKey || 'cte'}.xml`));
  }

  formatKey(key: string | null): string {
    return key ? formatAccessKey(key) : '';
  }

  /** Importou: só recarrega se foi para a empresa que a lista mostra e algo novo entrou. */
  onImported(event: { company: CompanyDTO; result: FiscalXmlDownloadResultDTO }): void {
    if (event.company.id === this.filter().companyId && event.result.totalPersistedNew) {
      this.load();
    }
  }
}
