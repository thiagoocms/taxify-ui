import { HelpTipComponent } from '../../shared/help/help-tip.component';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, inject, OnInit, signal, TemplateRef, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { ToastrService } from 'ngx-toastr';
import { debounceTime, distinctUntilChanged, map, Observable, Subscription } from 'rxjs';
import { CompanyDTO } from '../../core/models/company.model';
import {
  ServiceInvoiceDetailDTO,
  ServiceInvoiceSummaryDTO,
  ServiceInvoiceTotalsDTO,
  SERVICE_INVOICE_ORIGINS,
} from '../../core/models/service-invoice.model';
import { AuthService } from '../../core/services/auth.service';
import { CompanyService } from '../../core/services/company.service';
import { CurrentCompanyService } from '../../core/services/current-company.service';
import { ServiceInvoiceService } from '../../core/services/service-invoice.service';
import { Button } from '../../shared/components/button/button';
import { InputComponent } from '../../shared/components/input/input';
import { LoaderComponent } from '../../shared/components/loader/loader';
import { Modal } from '../../shared/components/modal/modal';
import { Page, PageButton } from '../../shared/components/page/page';
import { Pagination } from '../../shared/components/pagination/pagination';
import { PeriodChipsComponent } from '../../shared/components/period-chips/period-chips.component';
import { Table, TableColumn, TableConfig } from '../../shared/components/table/table';
import { formatDocument } from '../../shared/utils/document-mask';
import { downloadBlob } from '../../shared/utils/download-blob';
import { formatCurrency } from '../../shared/utils/format';
import { DateRange, PeriodKey } from '../../shared/utils/period-filter';
import {
  EMPTY_SERVICE_INVOICE_FILTER,
  hasServiceRefinement,
  SERVICE_INVOICE_PAGE_SIZE,
  sameServiceFilter,
  serviceApiFilter,
  serviceDateRange,
  serviceEmptyText,
  serviceFilterFromParams,
  serviceParamsFromFilter,
  serviceRangeError,
  serviceScopeText,
  ServiceDirection,
  ServiceInvoiceListFilter,
  ServiceSource,
  siegFetchLabel,
  siegFetchRange,
} from './service-invoice-filter';

/**
 * Notas fiscais de serviço (NFS-e) prestadas e tomadas, com ISS e retenções. Vêm do SIEG
 * (uma vez por dia, os últimos 35 dias) ou de upload; "Buscar no SIEG" traz um período anterior.
 * Mesmo desenho da lista de NF-e: período por data de emissão, campos na mesma linha e filtros na URL.
 */
@Component({
  selector: 'app-service-invoices',
  standalone: true,
  imports: [LoaderComponent, CommonModule, ReactiveFormsModule, FaIconComponent, Button, InputComponent, Modal, Page, Pagination, PeriodChipsComponent, Table, HelpTipComponent],
  templateUrl: './service-invoices.component.html',
  styleUrl: './service-invoices.component.scss',
})
export class ServiceInvoicesComponent implements OnInit {
  private readonly companyService = inject(CompanyService);
  private readonly currentCompany = inject(CurrentCompanyService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly service = inject(ServiceInvoiceService);
  private readonly toastr = inject(ToastrService);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  private readonly noteCell = viewChild.required<TemplateRef<unknown>>('noteCell');
  private readonly dateCell = viewChild.required<TemplateRef<unknown>>('dateCell');
  private readonly partyCell = viewChild.required<TemplateRef<unknown>>('partyCell');
  private readonly serviceCell = viewChild.required<TemplateRef<unknown>>('serviceCell');
  private readonly valueCell = viewChild.required<TemplateRef<unknown>>('valueCell');
  private readonly issCell = viewChild.required<TemplateRef<unknown>>('issCell');
  private readonly retainedCell = viewChild.required<TemplateRef<unknown>>('retainedCell');

  readonly canSync = this.auth.can('INVOICES_SYNC');

  readonly companyControl = new FormControl<CompanyDTO | null>(null);
  readonly numeroControl = new FormControl('', { nonNullable: true });
  readonly participantControl = new FormControl('', { nonNullable: true });

  /** O filtro em vigor: a URL manda, a tela só reflete. */
  readonly filter = signal<ServiceInvoiceListFilter>(EMPTY_SERVICE_INVOICE_FILTER);
  readonly rows = signal<ServiceInvoiceSummaryDTO[]>([]);
  readonly totals = signal<ServiceInvoiceTotalsDTO | null>(null);
  readonly totalPages = signal(0);
  readonly totalElements = signal(0);
  readonly loading = signal(false);
  readonly loaded = signal(false);
  readonly loadError = signal(false);
  readonly fetching = signal(false);
  readonly detail = signal<ServiceInvoiceDetailDTO | null>(null);
  private listSub: Subscription | null = null;
  private urlApplied = false;
  private totalsSub: Subscription | null = null;
  private totalsKey = '';

  readonly range = computed<DateRange>(() => serviceDateRange(this.filter()));
  readonly rangeError = computed(() => serviceRangeError(this.filter()));
  readonly hasRefinement = computed(() => hasServiceRefinement(this.filter()));
  readonly canQuery = computed(() => !!this.filter().companyId && !this.rangeError());
  readonly emptyText = computed(() => serviceEmptyText(this.hasRefinement(), this.range()));
  readonly scopeText = computed(() => serviceScopeText(this.range()));
  readonly siegRange = computed(() => siegFetchRange(this.filter()));

  protected readonly formatCurrency = formatCurrency;
  protected readonly formatDocument = formatDocument;
  readonly tableConfig: TableConfig = { headerVisible: true, actions: [] };

  readonly columns = computed<TableColumn[]>(() => [
    { name: 'Nota', cellTemplate: this.noteCell(), width: '150px' },
    { name: 'Emissão', cellTemplate: this.dateCell(), width: '110px' },
    { name: 'Prestador / tomador', cellTemplate: this.partyCell() },
    { name: 'Serviço', cellTemplate: this.serviceCell() },
    { name: 'Valor', cellTemplate: this.valueCell(), headerClass: 'justify-content-end', width: '130px' },
    { name: 'ISS', cellTemplate: this.issCell(), headerClass: 'justify-content-end', width: '110px' },
    { name: 'Retido', cellTemplate: this.retainedCell(), headerClass: 'justify-content-end', width: '120px' },
  ]);

  readonly pageButtons = computed<PageButton[]>(() => [
    {
      id: 'service-invoices-fetch',
      label: this.fetching() ? 'Pedindo ao SIEG...' : siegFetchLabel(this.filter().period),
      icon: 'cloud-arrow-down',
      variant: 'outlined',
      isShow: this.canSync && !!this.filter().companyId,
      isDisabled: this.fetching() || !this.siegRange(),
      tooltip: this.siegRange() ? undefined : 'Escolha um período com data inicial e final (ou um atalho) para buscar no SIEG.',
      write: true, handler: () => this.fetchFromSieg(),
    },
  ]);

  readonly searchCompanies = (term: string): Observable<CompanyDTO[]> =>
    this.companyService.getAll({ page: 0, size: 10 }, { search: term }).pipe(map((page) => page.content));

  readonly companyLabel = (company: CompanyDTO): string =>
    company.documentNumber ? `${company.name} - ${formatDocument(company.documentNumber)}` : company.name;

  ngOnInit(): void {
    // A URL manda: cada mudança dela (filtro, página, voltar do navegador, link colado) busca de novo.
    this.route.queryParamMap
      .pipe(map(serviceFilterFromParams), takeUntilDestroyed(this.destroyRef))
      .subscribe((filter) => this.onUrlFilter(filter));

    this.companyControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((company) => {
      if (company && typeof company === 'object' && company.id && company.id !== this.filter().companyId) {
        this.currentCompany.remember(company);
        this.navigate({ companyId: company.id });
      }
    });
    this.numeroControl.valueChanges
      .pipe(debounceTime(350), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((numero) => this.navigate({ numero }));
    this.participantControl.valueChanges
      .pipe(debounceTime(350), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((participant) => this.navigate({ participant }));
  }

  private onUrlFilter(filter: ServiceInvoiceListFilter): void {
    const first = !this.urlApplied;
    if (!filter.companyId && this.currentCompany.company()) {
      // Sem empresa na URL: usa a última escolhida (a URL passa a mandar).
      this.navigate({ companyId: this.currentCompany.company()!.id ?? null }, filter);
      return;
    }
    if (!first && sameServiceFilter(filter, this.filter())) {
      return;
    }
    this.urlApplied = true;
    this.filter.set(filter);
    this.syncControls(filter);
    if (filter.companyId || !first) {
      this.load();
    }
  }

  private syncControls(filter: ServiceInvoiceListFilter): void {
    const options = { emitEvent: false };
    // Não regrava o texto que o usuário está digitando ("Acme " vira "Acme" no filtro, mas o campo fica como está).
    if (this.numeroControl.value.trim() !== filter.numero.trim()) this.numeroControl.setValue(filter.numero, options);
    if (this.participantControl.value.trim() !== filter.participant.trim()) this.participantControl.setValue(filter.participant, options);
    const current = this.companyControl.value;
    if (!filter.companyId) {
      this.companyControl.setValue(null, options);
    } else if (current?.id !== filter.companyId) {
      const remembered = this.currentCompany.company();
      if (remembered?.id === filter.companyId) {
        this.companyControl.setValue(remembered, options);
      } else {
        this.companyService.getById(filter.companyId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (company) => this.companyControl.setValue(company, options),
          error: () => undefined,
        });
      }
    }
  }

  /** Muda o filtro pela URL (sem histórico novo). Mudar filtro volta para a página 1. */
  navigate(change: Partial<ServiceInvoiceListFilter>, base: ServiceInvoiceListFilter = this.filter()): void {
    const next: ServiceInvoiceListFilter = { ...base, page: 0, ...change };
    this.router
      .navigate([], { relativeTo: this.route, queryParams: serviceParamsFromFilter(next), queryParamsHandling: 'merge', replaceUrl: true })
      .catch(() => undefined);
  }

  selectPeriod(key: PeriodKey): void {
    if (key === 'custom') {
      const range = this.range();
      this.navigate({ period: 'custom', from: range.inicio, to: range.fim });
    } else {
      this.navigate({ period: key, from: '', to: '' });
    }
  }

  applyCustomPeriod(range: DateRange): void {
    this.navigate({ period: 'custom', from: range.inicio, to: range.fim });
  }

  setDirection(direction: ServiceDirection): void {
    this.navigate({ direction });
  }

  toggleRetained(): void {
    this.navigate({ onlyRetained: !this.filter().onlyRetained });
  }

  toggleSource(source: Exclude<ServiceSource, ''>): void {
    this.navigate({ source: this.filter().source === source ? '' : source });
  }

  clearRefinement(): void {
    this.navigate({ numero: '', participant: '', direction: '', onlyRetained: false, source: '' });
  }

  goTo(page: number): void {
    this.navigate({ page });
  }

  /** Lista e totais; uma resposta atrasada de uma busca anterior é descartada. Os totais seguem só empresa e período. */
  load(): void {
    this.listSub?.unsubscribe();
    this.loadError.set(false);
    const filter = this.filter();
    if (!this.canQuery()) {
      this.rows.set([]);
      this.totals.set(null);
      this.totalPages.set(0);
      this.totalElements.set(0);
      this.loading.set(false);
      return;
    }
    const base = serviceApiFilter(filter);
    this.loadTotals(base.companyId, base.dataEmissaoInicio, base.dataEmissaoFim);
    this.loading.set(true);
    this.listSub = this.service.search({ ...base, page: filter.page, size: SERVICE_INVOICE_PAGE_SIZE }).subscribe({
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
      error: () => {
        this.loading.set(false);
        this.loaded.set(true);
        this.loadError.set(true);
      },
    });
  }

  private loadTotals(companyId: string, inicio?: string, fim?: string): void {
    const key = `${companyId}|${inicio ?? ''}|${fim ?? ''}`;
    if (key === this.totalsKey && this.totals()) {
      return;
    }
    this.totalsKey = key;
    this.totalsSub?.unsubscribe();
    this.totalsSub = this.service.totals({ companyId, dataEmissaoInicio: inicio, dataEmissaoFim: fim }).subscribe({
      next: (totals) => this.totals.set(totals),
      error: () => {
        this.totalsKey = '';
        this.totals.set(null);
      },
    });
  }

  originLabel(origin: string): string {
    return SERVICE_INVOICE_ORIGINS[origin] ?? origin;
  }

  openDetail(row: ServiceInvoiceSummaryDTO): void {
    this.service.detail(row.id).subscribe((detail) => this.detail.set(detail));
  }

  downloadXml(detail: ServiceInvoiceDetailDTO): void {
    this.service.xml(detail.id).subscribe((blob) => downloadBlob(blob, `nfse-${detail.numero || detail.id}.xml`));
  }

  fetchFromSieg(): void {
    const companyId = this.filter().companyId;
    const range = this.siegRange();
    if (!companyId || !range) {
      return;
    }
    this.fetching.set(true);
    this.service.fetchFromSieg(companyId, range.inicio, range.fim).subscribe({
      next: (result) => {
        this.fetching.set(false);
        this.toastr.info(
          result.iniciado
            ? 'Buscando as NFS-e do período no SIEG em segundo plano (o SIEG libera 2 consultas por minuto) — atualize em alguns minutos.'
            : 'Já existe uma busca no SIEG rodando para esta empresa.',
        );
      },
      error: () => this.fetching.set(false),
    });
  }
}
