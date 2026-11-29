import { Component, computed, DestroyRef, inject, OnInit, signal, TemplateRef, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { debounceTime, distinctUntilChanged, map, Observable, Subscription } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { CompanyDTO } from '../../../core/models/company.model';
import { FiscalDocumentStatus, FiscalXmlDownloadResultDTO } from '../../../core/models/fiscal-xml.model';
import {
  CTE_ROLE_LABELS,
  CTE_ROLES,
  CTE_STATUS_LABELS,
  CteRole,
  TransportDocumentSummaryDTO,
} from '../../../core/models/transport-document.model';
import { AuthService } from '../../../core/services/auth.service';
import { CompanyService } from '../../../core/services/company.service';
import { CurrentCompanyService } from '../../../core/services/current-company.service';
import { FiscalXmlService } from '../../../core/services/fiscal-xml.service';
import { TransportDocumentService } from '../../../core/services/transport-document.service';
import { Button } from '../../../shared/components/button/button';
import { InputComponent, SelectOption } from '../../../shared/components/input/input';
import { LoaderComponent } from '../../../shared/components/loader/loader';
import { Page, PageButton } from '../../../shared/components/page/page';
import { Pagination } from '../../../shared/components/pagination/pagination';
import { Table, TableColumn, TableConfig } from '../../../shared/components/table/table';
import { downloadBlob } from '../../../shared/utils/download-blob';
import { formatCurrency, formatLocalDate, formatLocalDateTime } from '../../../shared/utils/format';
import { formatAccessKey, formatDocument } from '../../invoices/invoice-format';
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
  imports: [ReactiveFormsModule, Button, InputComponent, LoaderComponent, Page, Pagination, Table, XmlImportModalComponent],
  templateUrl: './cte-list.component.html',
  styleUrl: './cte-list.component.scss',
})
export class CteListComponent implements OnInit {
  private readonly service = inject(TransportDocumentService);
  private readonly fiscalXml = inject(FiscalXmlService);
  private readonly companyService = inject(CompanyService);
  private readonly currentCompany = inject(CurrentCompanyService);
  private readonly auth = inject(AuthService);
  private readonly toastr = inject(ToastrService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly periodOptions = CTE_PERIOD_OPTIONS;
  readonly roles = CTE_ROLES;
  readonly roleLabels = CTE_ROLE_LABELS;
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
  readonly sortControl = new FormControl('issueDate,desc', { nonNullable: true });

  readonly filter = signal<CteListFilter>(EMPTY_CTE_FILTER);
  readonly rows = signal<TransportDocumentSummaryDTO[]>([]);
  readonly totalPages = signal(0);
  readonly totalElements = signal(0);
  readonly loading = signal(false);
  readonly loaded = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly importOpen = signal(false);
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
    // A URL manda: cada mudança dela (filtro, página, voltar do navegador, link colado) busca de novo.
    this.route.queryParamMap
      .pipe(map(cteFilterFromParams), takeUntilDestroyed(this.destroyRef))
      .subscribe((filter) => this.onUrlFilter(filter));

    this.companyControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((company) => {
      if (company && typeof company === 'object' && company.id && company.id !== this.filter().companyId) {
        this.currentCompany.remember(company);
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
    this.sortControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((sort) => this.navigate({ sort }));
  }

  private onUrlFilter(filter: CteListFilter): void {
    const first = !this.loaded() && !this.loading() && !this.listSub;
    if (!filter.companyId && this.currentCompany.company()) {
      // Sem empresa na URL: usa a última escolhida (a URL passa a mandar).
      this.navigate({ companyId: this.currentCompany.company()!.id ?? null }, filter);
      return;
    }
    if (!first && sameCteFilter(filter, this.filter())) {
      return;
    }
    this.filter.set(filter);
    this.syncControls(filter);
    this.load();
  }

  private syncControls(filter: CteListFilter): void {
    const options = { emitEvent: false };
    if (this.searchControl.value !== filter.search) this.searchControl.setValue(filter.search, options);
    if (this.keyControl.value !== filter.nfeAccessKey) this.keyControl.setValue(filter.nfeAccessKey, options);
    this.statusControl.setValue(filter.status ?? '', options);
    this.sortControl.setValue(filter.sort, options);
    const range = periodRange(filter);
    this.fromControl.setValue(range.from, options);
    this.toControl.setValue(range.to, options);
    const current = this.companyControl.value;
    if (!filter.companyId) {
      this.companyControl.setValue(null, options);
    } else if (current?.id !== filter.companyId) {
      const remembered = this.currentCompany.company();
      if (remembered?.id === filter.companyId) {
        this.companyControl.setValue(remembered, options);
      } else {
        this.companyService.getById(filter.companyId).subscribe({
          next: (company) => this.companyControl.setValue(company, options),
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
    if (key === 'custom') {
      const range = this.range();
      this.navigate({ period: 'custom', from: range.from, to: range.to });
    } else {
      this.navigate({ period: key, from: '', to: '' });
    }
  }

  applyCustomPeriod(): void {
    this.navigate({ period: 'custom', from: this.fromControl.value, to: this.toControl.value });
  }

  toggleRole(role: CteRole): void {
    this.navigate({ roles: toggleRole(this.filter().roles, role) });
  }

  clearRefinement(): void {
    this.navigate({ roles: [], status: null, nfeAccessKey: '', search: '' });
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
