import { HelpTipComponent } from '../../shared/help/help-tip.component';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, inject, OnInit, signal, TemplateRef, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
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
import { CapturePanelService } from '../../core/services/capture-panel.service';
import { EMPTY_FILTER } from '../capture-panel/capture-url';
import { AuthService } from '../../core/services/auth.service';
import { CompanyService } from '../../core/services/company.service';
import { WorkContextService } from '../../core/services/work-context.service';
import { WorkPeriod } from '../../core/models/work-context.model';
import { periodFromInterval, periodFromParams } from '../../shared/utils/work-period';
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
import { filenameFromDisposition } from '../../core/models/xml-export.model';
import { asPdf, nfsePdfErrorMessage, reportParams } from '../../shared/utils/nfse-pdf';
import { downloadBlob } from '../../shared/utils/download-blob';
import { exportButton, fallbackZipName } from '../../shared/utils/xml-export';
import { ExportLimitsService } from '../../core/services/export-limits.service';
import { XmlExportRunner } from '../../core/services/xml-export-runner.service';
import { formatCurrency } from '../../shared/utils/format';
import { customRangeError, DateRange, PeriodKey } from '../../shared/utils/period-filter';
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
  nsuReachHint,
  siegFetchLabel,
  siegFetchRange,
} from './service-invoice-filter';
import { DisplayDatePipe } from '../../shared/pipes/display-date.pipe';

/**
 * Notas fiscais de serviço (NFS-e) prestadas e tomadas, com ISS e retenções. Vêm do SIEG
 * (uma vez por dia, os últimos 35 dias) ou de upload; "Buscar no SIEG" traz um período anterior.
 * Mesmo desenho da lista de NF-e: período por data de emissão, campos na mesma linha e filtros na URL.
 */
@Component({
  selector: 'app-service-invoices',
  standalone: true,
  imports: [DisplayDatePipe, LoaderComponent, CommonModule, ReactiveFormsModule, FaIconComponent, Button, InputComponent, Modal, Page, Pagination, PeriodChipsComponent, Table, HelpTipComponent],
  templateUrl: './service-invoices.component.html',
  styleUrl: './service-invoices.component.scss',
})
export class ServiceInvoicesComponent implements OnInit {
  private readonly companyService = inject(CompanyService);
  private readonly workContext = inject(WorkContextService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly service = inject(ServiceInvoiceService);
  private readonly toastr = inject(ToastrService);
  private readonly exportLimits = inject(ExportLimitsService);
  private readonly exportRunner = inject(XmlExportRunner);
  private readonly auth = inject(AuthService);
  private readonly capturePanel = inject(CapturePanelService);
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
  readonly exporting = signal(false);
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
  readonly reporting = signal(false);
  readonly viewingPdf = signal(false);
  readonly pdfView = signal<{ url: string; safeUrl: SafeResourceUrl; filename: string; title: string } | null>(null);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly revokePdfOnDestroy = this.destroyRef.onDestroy(() => this.closePdf());
  readonly reportParams = computed(() => reportParams(this.filter().companyId, this.range()));
  readonly siegRange = computed(() => siegFetchRange(this.filter()));
  /** O escritório captura só por NSU (modo lido do painel; sem a leitura, sem dica). */
  readonly nsuMode = signal(false);
  readonly nsuHint = computed(() => nsuReachHint(this.filter().period, this.nsuMode()));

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
      id: 'service-invoices-report-pdf',
      label: this.reporting() ? 'Gerando relatório...' : 'Relatório PDF',
      icon: 'file-pdf',
      variant: 'outlined',
      isDisabled: this.reporting() || !this.reportParams(),
      tooltip: this.reportParams() ? undefined : 'Escolha um período (e a empresa) para gerar o relatório.',
      handler: () => this.downloadReport(),
    },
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
    this.exportLimits.load();
    this.capturePanel.list('firm', { ...EMPTY_FILTER, incluirInativas: true }, 1).subscribe({
      next: (response) => this.nsuMode.set(response.page.content[0]?.channels.SIEG.mode === 'NSU'),
      error: () => undefined,
    });
    // A URL manda: cada mudança dela (filtro, página, voltar do navegador, link colado) busca de novo.
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => this.onUrlFilter(serviceFilterFromParams(params), params));

    this.companyControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((company) => {
      if (company && typeof company === 'object' && company.id && company.id !== this.filter().companyId) {
        this.workContext.remember(company);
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

  /** Período do link com empresa, gravado só depois que a empresa for aceita. */
  private linkedPeriod: WorkPeriod | null = null;

  private onUrlFilter(filter: ServiceInvoiceListFilter, params: ParamMap): void {
    const first = !this.urlApplied;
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
    if (!first && sameServiceFilter(filter, this.filter())) {
      return;
    }
    this.urlApplied = true;
    this.filter.set(filter);
    this.syncControls(filter);
    if (filter.companyId || !first) {
      this.loadConfirmed();
    }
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
  private applyContextChange(change: Partial<ServiceInvoiceListFilter>, filter: ServiceInvoiceListFilter, params: ParamMap, retry: (f: ServiceInvoiceListFilter, p: ParamMap) => void): void {
    const id = change.companyId;
    if (!id || this.workContext.isConfirmed(id)) {
      this.navigate(change, filter);
      return;
    }
    this.workContext.confirm(id).subscribe((ok) => (ok ? this.navigate(change, filter) : retry(filter, params)));
  }

  /** O que o contexto muda no filtro vazio da URL: a empresa e o período (CTX-RN-16). */
  private contextChange(filter: ServiceInvoiceListFilter, periodUnspecified: boolean): Partial<ServiceInvoiceListFilter> {
    const change: Partial<ServiceInvoiceListFilter> = {};
    const company = this.workContext.company();
    if (!filter.companyId && company?.id) {
      change.companyId = company.id;
    }
    const period = periodUnspecified ? this.workContext.rangeFor({ allowAll: true })?.period : undefined;
    if (period) {
      const custom = period.key === 'custom';
      if (period.key !== filter.period || (custom && (period.from !== filter.from || period.to !== filter.to))) {
        change.period = period.key;
        change.from = custom ? period.from : '';
        change.to = custom ? period.to : '';
      }
    }
    return change;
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
      const remembered = this.workContext.company();
      if (remembered?.id === filter.companyId) {
        this.companyControl.setValue(remembered, options);
        this.workContext.remember(remembered);
        this.workContext.rememberPeriod(this.linkedPeriod);
      } else {
        this.workContext.lookup(filter.companyId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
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
      this.workContext.rememberPeriod(periodFromInterval(key, '', ''));
      this.navigate({ period: key, from: '', to: '' });
    }
  }

  applyCustomPeriod(range: DateRange): void {
    if (!customRangeError(range)) {
      this.workContext.rememberPeriod(periodFromInterval('custom', range.inicio, range.fim));
    }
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

  /** Mostra o PDF da nota num modal do Taxify (blob URL: o token não vai na URL); o URL é revogado ao fechar. */
  viewPdf(detail: ServiceInvoiceDetailDTO): void {
    if (this.viewingPdf()) return;
    this.viewingPdf.set(true);
    this.service.pdf(detail.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(asPdf(blob));
        this.pdfView.set({
          url,
          safeUrl: this.sanitizer.bypassSecurityTrustResourceUrl(url),
          filename: `nfse-${detail.numero || detail.id}.pdf`,
          title: 'NFS-e',
        });
        this.viewingPdf.set(false);
      },
      error: async (error: unknown) => {
        this.toastr.warning(await nfsePdfErrorMessage(error), 'Não foi possível abrir o PDF');
        this.viewingPdf.set(false);
      },
    });
  }

  closePdf(): void {
    const view = this.pdfView();
    if (view) window.URL.revokeObjectURL(view.url);
    this.pdfView.set(null);
  }

  openPdfInTab(): void {
    const view = this.pdfView();
    if (!view) return;
    const tab = window.open(view.url, '_blank');
    if (tab) tab.opener = null;
    else this.downloadPdf();
  }

  downloadPdf(): void {
    const view = this.pdfView();
    if (!view) return;
    const anchor = document.createElement('a');
    anchor.href = view.url;
    anchor.download = view.filename;
    anchor.click();
  }

  /** Relatório PDF com a empresa e o período de emissão do filtro atual. */
  downloadReport(): void {
    const params = this.reportParams();
    if (!params || this.reporting()) return;
    this.reporting.set(true);
    this.service.reportPdf(params.companyId, params.inicio, params.fim).subscribe({
      next: (response) => {
        const name = filenameFromDisposition(response.headers.get('Content-Disposition')) ?? 'relatorio-nfse.pdf';
        downloadBlob(asPdf(response.body as Blob), name);
        this.reporting.set(false);
      },
      error: async (error: unknown) => {
        this.toastr.warning(await nfsePdfErrorMessage(error), 'Não foi possível gerar o relatório');
        this.reporting.set(false);
      },
    });
  }

  /** ZIP das NFS-e com o filtro da URL (o mesmo do `load`); o servidor refaz a consulta no momento do clique. */
  exportXml(): void {
    const filter = this.filter();
    if (!filter.companyId || !this.canQuery() || this.exporting()) {
      return;
    }
    this.exporting.set(true);
    this.exportRunner.run(
      this.service.exportZip(serviceApiFilter(filter)),
      fallbackZipName('nfse', this.companyControl.value?.documentNumber),
      () => this.exporting.set(false),
    );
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
