import { HelpTipComponent } from '../../../shared/help/help-tip.component';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../../core/services/auth.service';
import { Component, DestroyRef, computed, inject, OnDestroy, OnInit, signal, TemplateRef, viewChild } from '@angular/core';
import { AbstractControl, FormBuilder, FormsModule, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { ToastrService } from 'ngx-toastr';
import { map, Observable, Subject, Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged, takeUntil } from 'rxjs/operators';
import { Button } from '../../../shared/components/button/button';
import { ChipsInput } from '../../../shared/components/chips-input/chips-input';
import { InputComponent, SelectOption } from '../../../shared/components/input/input';
import { XmlImportModalComponent } from '../xml-import-modal/xml-import-modal.component';
import { Page, PageButton } from '../../../shared/components/page/page';
import { Pagination } from '../../../shared/components/pagination/pagination';
import { Table, TableColumn, TableConfig } from '../../../shared/components/table/table';
import { CompanyDTO } from '../../../core/models/company.model';
import {
  DIRECTION_LABELS,
  FiscalDirection,
  FiscalXmlDownloadResultDTO,
  FiscalXmlSearchFilterDTO,
  FiscalXmlSummaryDTO,
  FiscalXmlTotalsDTO,
  ReviewStatus,
  FiscalXmlOrigin,
  ORIGIN_LABELS,
} from '../../../core/models/fiscal-xml.model';

import { downloadBlob } from '../../../shared/utils/download-blob';
import { exportButton, fallbackZipName } from '../../../shared/utils/xml-export';
import { ExportLimitsService } from '../../../core/services/export-limits.service';
import { XmlExportRunner } from '../../../core/services/xml-export-runner.service';
import { DominioExportService } from '../../../core/services/dominio-export.service';
import { dominioAvailable, dominioButton } from '../../../shared/utils/dominio-export';
import { DominioExportDialogComponent } from '../dominio-export-dialog/dominio-export-dialog.component';
import { CompanyService } from '../../../core/services/company.service';
import { WorkContextService } from '../../../core/services/work-context.service';
import { FiscalXmlService } from '../../../core/services/fiscal-xml.service';
import { InvoiceSearchState, InvoiceStateService } from '../invoice-state.service';
import {
  copyToClipboard,
  documentTypeLabel,
  formatCurrency,
  formatDate,
  formatDocument,
  formatTime,
  counterpartDocument,
  counterpartName,
  counterpartRole,
} from '../invoice-format';
import { LoaderComponent } from '../../../shared/components/loader/loader';
import { PERIOD_OPTIONS, PeriodKey, periodRange } from '../../../shared/utils/period-filter';
import { WorkPeriod } from '../../../core/models/work-context.model';
import { IntervalPeriod, periodFromInterval, periodFromParams, resolveInterval, samePeriod } from '../../../shared/utils/work-period';
import { replaceCfopsInUrl } from '../../../shared/utils/cfop-url';
import {
  CFOP_MAX_ITEMS,
  cfopDuplicateMessage,
  cfopLimitMessage,
  normalizeCfop,
  parseCfopsParam,
  validateCfop,
} from '../../../shared/utils/cfop';
import { cfopItemsLine, describeActiveFilters, showTotalsFilterBadge } from '../invoice-filter-summary';
import {
  documentTypesFor,
  helpIdForInvoiceType,
  INVOICE_TYPE_LABELS,
  InvoiceTypeParam,
  invoiceTypeToParam,
  parseInvoiceType,
} from '../invoice-type-filter';

function companySelected(control: AbstractControl): ValidationErrors | null {
  const value = control.value as CompanyDTO | string | null;
  return value && typeof value === 'object' && value.id ? null : { required: true };
}

@Component({
  selector: 'app-invoice-xml-list',
  standalone: true,
  imports: [LoaderComponent, CommonModule, FormsModule, ReactiveFormsModule, FaIconComponent, Button, InputComponent, XmlImportModalComponent, DominioExportDialogComponent, Page, Pagination, Table, HelpTipComponent, ChipsInput],
  templateUrl: './invoice-xml-list.component.html',
  styleUrl: './invoice-xml-list.component.scss',
})
export class InvoiceXmlListComponent implements OnInit, OnDestroy {
  protected readonly auth = inject(AuthService);

  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toastr = inject(ToastrService);
  private readonly companyService = inject(CompanyService);
  private readonly workContext = inject(WorkContextService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fiscalXmlService = inject(FiscalXmlService);
  private readonly state = inject(InvoiceStateService);
  private readonly exportLimits = inject(ExportLimitsService);
  private readonly exportRunner = inject(XmlExportRunner);
  private readonly dominioExport = inject(DominioExportService);

  private readonly destroyed$ = new Subject<void>();

  /** Tipo da lista (NF-e, NFC-e ou os dois): vem da URL (`?tipo=`), que o menu usa (MENU-RN-08). */
  readonly invoiceType = signal<InvoiceTypeParam>(parseInvoiceType(this.route.snapshot.queryParamMap.get('tipo')));
  readonly invoiceTypeOptions: SelectOption[] = (Object.keys(INVOICE_TYPE_LABELS) as InvoiceTypeParam[]).map((value) => ({
    value,
    label: INVOICE_TYPE_LABELS[value],
  }));
  /** Título da tela: "NF-e" (padrão), "NFC-e" ou "NF-e e NFC-e". */
  readonly pageTitle = computed(() => INVOICE_TYPE_LABELS[this.invoiceType()]);
  readonly helpId = computed(() => helpIdForInvoiceType(this.invoiceType()));

  readonly periodOptions = PERIOD_OPTIONS;
  readonly period = signal<PeriodKey>('current-month');

  readonly form = this.fb.group({
    company: this.fb.control<CompanyDTO | null>(null, companySelected),
    dataEmissaoInicio: this.fb.nonNullable.control(''),
    dataEmissaoFim: this.fb.nonNullable.control(''),
    numero: this.fb.nonNullable.control(''),
    participant: this.fb.nonNullable.control(''),
    cfops: this.fb.nonNullable.control<string[]>([]),
  });

  // Regras do campo de CFOP (chips): 4 dígitos, sem repetir, até 20.
  protected readonly cfopMax = CFOP_MAX_ITEMS;
  protected readonly normalizeCfop = normalizeCfop;
  protected readonly validateCfop = validateCfop;
  protected readonly cfopDuplicateMessage = cfopDuplicateMessage;
  protected readonly cfopLimitMessage = cfopLimitMessage;
  protected readonly cfopItemsLine = cfopItemsLine;

  /** Filtros que valiam quando os cards foram carregados (tooltip do selo "Totais do filtro"). */
  readonly totalsFilterLabel = signal('');
  readonly showTotalsBadge = (filtered: boolean | undefined): boolean => showTotalsFilterBadge(filtered, this.totalsFilterLabel());
  private totalsSub?: Subscription;
  private listSub?: Subscription;

  /** Só as notas com divergência (checagens fiscais ou marcadas na conferência). */
  readonly onlyDivergent = signal(false);

  /** Origem da nota ou confronto SIEG × SEFAZ ('' = tudo). */
  readonly sourceFilter = signal<string>('');
  readonly reviewFilterOptions: SelectOption[] = [
    { value: '', label: 'Toda conferência' },
    { value: 'PENDING', label: 'A conferir' },
    { value: 'REVIEWED', label: 'Conferidas' },
    { value: 'DIVERGENT', label: 'Com divergência' },
  ];
  readonly sourceFilterOptions: SelectOption[] = [
    { value: '', label: 'Toda origem' },
    { value: 'SIEG', label: 'Veio do SIEG' },
    { value: 'SEFAZ_DIST', label: 'Veio da SEFAZ' },
    { value: 'UPLOAD', label: 'Upload manual' },
    { value: 'SO_SIEG', label: 'Só no SIEG (48h+)' },
    { value: 'SO_SEFAZ', label: 'Só na SEFAZ (48h+)' },
  ];
  /** Filtro de conferência (null = todas). */
  readonly reviewFilter = signal<ReviewStatus | null>(null);
  readonly reviewing = signal(false);
  readonly canReview = this.auth.can('INVOICES_AUDIT');
  /** Notas da página ainda a conferir (canceladas não precisam). */
  readonly pendingOnPage = computed(() =>
    this.xmls().filter((xml) => (xml.reviewStatus ?? 'PENDING') === 'PENDING' && xml.status !== 'CANCELED'),
  );

  /** Aba ativa: todas, só entradas ou só saídas. */
  readonly direction = signal<FiscalDirection | null>(null);
  readonly totals = signal<FiscalXmlTotalsDTO | null>(null);
  readonly directionLabel = (direction: FiscalDirection): string => DIRECTION_LABELS[direction];

  readonly loading = signal(false);
  readonly exportingZip = signal(false);
  /** Corpo da última busca aplicada (sem a página): o "Exportar XML" manda este, não o que está digitado (EXZ-RN-03). */
  private readonly appliedFilter = signal<FiscalXmlSearchFilterDTO | null>(null);
  readonly hasSearched = signal(false);
  readonly xmls = signal<FiscalXmlSummaryDTO[]>([]);
  readonly totalPages = signal(0);
  readonly totalElements = signal(0);
  readonly pageIndex = signal(0);
  readonly pageSize = 10;
  readonly queriedCompany = signal<CompanyDTO | null>(null);


  readonly importModalOpen = signal(false);
  readonly dominioDialogOpen = signal(false);
  /** Corpo da última busca aplicada, para o diálogo do Domínio. */
  readonly dominioFilter = computed(() => this.appliedFilter());

  private readonly noteCell = viewChild.required<TemplateRef<unknown>>('noteCell');
  private readonly partyCell = viewChild.required<TemplateRef<unknown>>('partyCell');
  private readonly dateCell = viewChild.required<TemplateRef<unknown>>('dateCell');
  private readonly valueCell = viewChild.required<TemplateRef<unknown>>('valueCell');
  private readonly cfopCell = viewChild.required<TemplateRef<unknown>>('cfopCell');

  readonly xmlColumns = computed<TableColumn[]>(() => [
    { name: 'Nota', cellTemplate: this.noteCell() },
    { name: 'Emissão', cellTemplate: this.dateCell(), width: '120px' },
    { name: 'Participante', cellTemplate: this.partyCell() },
    { name: 'CFOP', cellTemplate: this.cfopCell(), width: '110px' },
    { name: 'Valor total', cellTemplate: this.valueCell(), headerClass: 'justify-content-end', width: '150px' },
  ]);

  readonly xmlTableConfig: TableConfig = {
    headerVisible: true,
    actions: [
      { name: 'copy', icon: 'copy', tooltip: 'Copiar chave de acesso', variant: 'text', severity: 'secondary', handler: (row) => this.copyKey(row) },
      { name: 'download', icon: 'download', tooltip: 'Baixar XML', variant: 'text', severity: 'secondary', handler: (row) => this.downloadXml(row) },
    ],
  };

  readonly pageButtons = computed<PageButton[]>(() => [
    exportButton(
      {
        companyId: this.queriedCompany()?.id,
        searched: this.hasSearched() && !!this.appliedFilter(),
        loading: this.loading(),
        total: this.totalElements(),
        limit: this.exportLimits.maxDocuments(),
        exporting: this.exportingZip(),
      },
      () => this.exportXml(),
    ),
    dominioButton(
      {
        enabled: dominioAvailable(this.dominioExport.settings()),
        invoiceType: this.invoiceType(),
        companyId: this.queriedCompany()?.id,
        searched: this.hasSearched() && !!this.appliedFilter(),
        loading: this.loading(),
        periodStart: this.appliedFilter()?.dataEmissaoInicio,
        periodEnd: this.appliedFilter()?.dataEmissaoFim,
        exporting: false,
      },
      () => this.dominioDialogOpen.set(true),
    ),
    {
      label: 'Importar XML',
      icon: 'upload',
      isShow: this.auth.can('INVOICES_SYNC'),
      write: true, handler: () => this.openImportModal(),
    },
  ]);

  // Formatting helpers exposed to the template.
  readonly documentTypeLabel = documentTypeLabel;
  readonly formatCurrency = formatCurrency;
  readonly formatDate = formatDate;
  readonly formatDocument = formatDocument;
  readonly formatTime = formatTime;
  readonly counterpartName = counterpartName;
  readonly counterpartDocument = counterpartDocument;
  readonly counterpartRole = counterpartRole;

  /** Busca a empresa pelo nome ou pelo CNPJ (com ou sem pontuação) no mesmo campo. */
  readonly searchCompanies = (term: string): Observable<CompanyDTO[]> =>
    this.companyService.getAll({ page: 0, size: 10 }, { search: term }).pipe(map((page) => page.content));

  /** "NOME - 11.473.118/0001-53" na lista do autocomplete e no campo depois de escolher. */
  readonly companyLabel = (company: CompanyDTO): string =>
    company.documentNumber ? `${company.name} - ${formatDocument(company.documentNumber)}` : company.name;

  ngOnInit(): void {
    this.exportLimits.load();
    this.dominioExport.loadSettings();
    const saved = this.state.search();
    const params = this.route.snapshot.queryParamMap;
    const linkedCompanyId = params.get('empresa');
    // A URL vence (CTX-RN-10): o período do link passa a ser o contexto.
    // Link com empresa: o período só vira contexto se o servidor aceitar a empresa (CTX-RN-11).
    const urlPeriod = periodFromParams((name) => params.get(name));
    if (!linkedCompanyId) {
      this.workContext.rememberPeriod(urlPeriod);
    }
    // CF-RN-32: o ?cfops= da URL vale mais que o estado salvo.
    const urlCfopsParam = this.route.snapshot.queryParamMap.get('cfops');
    const inUse = this.workContext.company();
    let restoredFilter: FiscalXmlSearchFilterDTO | null = null;
    if (linkedCompanyId) {
      this.applyContextPeriod(urlPeriod);
      this.openLinkedCompany(linkedCompanyId, urlPeriod);
    } else if (saved && (!inUse || saved.company?.id === inUse.id) && this.savedMatchesContext(saved)) {
      // A última busca, se for da última empresa escolhida (ou não houver uma).
      this.form.setValue({
        company: saved.company,
        dataEmissaoInicio: saved.dataEmissaoInicio,
        dataEmissaoFim: saved.dataEmissaoFim,
        numero: saved.numero,
        participant: saved.participant ?? '',
        cfops: saved.cfops ?? [],
      });
      this.savedType = saved.invoiceType ?? 'NFE';
      this.onlyDivergent.set(saved.onlyDivergent ?? false);
      this.direction.set(saved.direction ?? null);
      this.totals.set(saved.totals ?? null);
      this.period.set(saved.period as PeriodKey);
      this.pageIndex.set(saved.pageIndex);
      this.totalPages.set(saved.totalPages);
      this.totalElements.set(saved.totalElements);
      this.xmls.set(saved.xmls);
      this.queriedCompany.set(saved.company);
      this.appliedFilter.set(saved.appliedFilter ?? null);
      this.hasSearched.set(true);
      restoredFilter = saved.appliedFilter ?? null;
      // Conferência e origem não ficam no formulário: voltam do filtro aplicado, para select, recarga e página baterem.
      this.reviewFilter.set(restoredFilter?.reviewStatus ?? null);
      this.sourceFilter.set(restoredFilter?.origem ?? restoredFilter?.fonte ?? '');
    } else {
      this.applyContextPeriod();
    }

    if (urlCfopsParam !== null) {
      const fromUrl = parseCfopsParam(urlCfopsParam);
      const restored = this.form.controls.cfops.value;
      this.form.controls.cfops.setValue(fromUrl, { emitEvent: false });
      // Estado salvo com outros CFOPs: os chips mudaram, então lista e totais precisam ser buscados de novo.
      if (!linkedCompanyId && this.hasSearched() && fromUrl.join(',') !== restored.join(',')) {
        this.buscarXmls();
      }
    }
    this.syncCfopsToUrl(true);

    // O tipo da URL manda (MENU-RN-08): a busca restaurada de outro tipo não vale, busca de novo.
    if (!linkedCompanyId && this.hasSearched() && this.savedType !== this.invoiceType()) {
      this.buscarXmls();
    }
    // Voltando do detalhe: a cópia guardada pode estar velha (outras pessoas, rotinas); atualiza sem piscar.
    if (restoredFilter && !this.loading()) {
      this.refreshInBackground(restoredFilter);
    }
    // Clicar em NFC-e (menu) estando em NF-e reaproveita o componente: só o `queryParamMap` avisa.
    this.route.queryParamMap
      .pipe(
        map((params) => parseInvoiceType(params.get('tipo'))),
        distinctUntilChanged(),
        takeUntil(this.destroyed$),
      )
      .subscribe((type) => this.applyInvoiceType(type));

    // Picking a company from the autocomplete searches right away — no extra click.
    // The group's status isn't recalculated yet when a child's valueChanges fires,
    // so this checks the company itself instead of going through buscarXmls().
    this.form.controls.company.valueChanges.pipe(takeUntil(this.destroyed$)).subscribe((company) => {
      if (company && typeof company === 'object' && company.id && company.id !== this.queriedCompany()?.id) {
        this.dropStaleCompanyParam(company.id);
        this.pageIndex.set(0);
        this.loadXmls();
      }
    });

    // Typing a note number or a supplier/customer filters as you go, once a company is picked.
    for (const control of [this.form.controls.numero, this.form.controls.participant]) {
      control.valueChanges
        .pipe(debounceTime(300), distinctUntilChanged(), takeUntil(this.destroyed$))
        .subscribe(() => {
          if (this.queriedCompany()) {
            this.buscarXmls();
          }
        });
    }

    // CFOP é uma ação discreta (adicionar/remover chip): busca na hora, sem debounce, e vai para a URL (CF-RN-31).
    this.form.controls.cfops.valueChanges.pipe(takeUntil(this.destroyed$)).subscribe(() => {
      this.syncCfopsToUrl();
      if (this.queriedCompany()) {
        this.buscarXmls();
      }
    });

    // Vindo de outra tela com outra empresa escolhida: abre nela, no mês atual.
    if (!linkedCompanyId) {
      this.workContext.bind(this.form.controls.company, this.destroyRef);
    }
  }

  /**
   * Aberta por link (Apuração -> "Ver notas", ?empresa=): essa empresa, buscada na hora, em vez da última busca.
   * Empresa de outro escritório ou fora da carteira (404): estado vazio da tela, sem toast e sem mexer no contexto
   * (CTX-RN-11).
   */
  private openLinkedCompany(companyId: string, urlPeriod: WorkPeriod | null): void {
    this.workContext.lookup(companyId).subscribe({
      next: (company) => {
        this.form.controls.company.setValue(company, { emitEvent: false });
        this.workContext.remember(company);
        this.workContext.rememberPeriod(urlPeriod);
        this.workContext.bind(this.form.controls.company, this.destroyRef);
        this.pageIndex.set(0);
        this.loadXmls();
      },
      error: () => undefined,
    });
  }

  /** O período do contexto (ou o padrão, "Este mês") no filtro, sem buscar e sem escrever (CTX-RN-07). */
  private applyContextPeriod(linkedPeriod: WorkPeriod | null = null): void {
    const resolved = linkedPeriod ? resolveInterval(linkedPeriod, { allowAll: true }) : this.workContext.rangeFor({ allowAll: true });
    if (resolved) {
      this.applyInterval(resolved.period);
    } else {
      this.applyPeriod('current-month', false);
    }
  }

  private applyInterval(interval: IntervalPeriod): void {
    this.period.set(interval.key);
    this.form.patchValue({ dataEmissaoInicio: interval.from, dataEmissaoFim: interval.to }, { emitEvent: false });
  }

  /** A busca guardada só vale se for do mesmo período do contexto; sem período no contexto, vale (CTX-RN-12). */
  private savedMatchesContext(saved: InvoiceSearchState): boolean {
    const contextPeriod = this.workContext.period();
    return (
      !contextPeriod ||
      samePeriod(periodFromInterval(saved.period as PeriodKey, saved.dataEmissaoInicio, saved.dataEmissaoFim), contextPeriod)
    );
  }

  /** A escolha do período vira o contexto e tira da URL o filtro do link que deixou de valer (CTX-RN-07 e 13). */
  private commitPeriodChoice(): void {
    const { dataEmissaoInicio, dataEmissaoFim } = this.form.getRawValue();
    this.workContext.rememberPeriod(periodFromInterval(this.period(), dataEmissaoInicio, dataEmissaoFim));
    this.dropStaleParams(['mes', 'periodo', 'de', 'ate']);
  }

  private dropStaleCompanyParam(selectedId: string): void {
    if (this.route.snapshot.queryParamMap.get('empresa') !== selectedId) {
      this.dropStaleParams(['empresa']);
    }
  }

  private dropStaleParams(names: string[]): void {
    const params = this.route.snapshot.queryParamMap;
    if (!names.some((name) => params.has(name))) {
      return;
    }
    this.router
      .navigate([], {
        relativeTo: this.route,
        queryParams: Object.fromEntries(names.map((name) => [name, null])),
        queryParamsHandling: 'merge',
        replaceUrl: true,
      })
      .catch(() => undefined);
  }

  private savedType: InvoiceTypeParam = 'NFE';

  /** Tipo escolhido no filtro: vai para a URL (sem histórico, preservando os outros parâmetros); a URL dispara a busca. */
  selectInvoiceType(value: string): void {
    this.router
      .navigate([], {
        relativeTo: this.route,
        queryParams: { tipo: invoiceTypeToParam(parseInvoiceType(value)) },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      })
      .catch(() => undefined);
  }

  private applyInvoiceType(type: InvoiceTypeParam): void {
    if (type === this.invoiceType()) {
      return;
    }
    this.invoiceType.set(type);
    if (this.queriedCompany()) {
      this.pageIndex.set(0);
      this.loadXmls();
    }
  }

  /** Escreve `cfops` na URL sem criar entrada no histórico, preservando `empresa`, `mes` etc. (CF-RN-30/31/33). */
  private syncCfopsToUrl(onOpen = false): void {
    replaceCfopsInUrl(this.router, this.route, () => this.form.controls.cfops.value, this.destroyRef, onOpen);
  }

  ngOnDestroy(): void {
    this.destroyed$.next();
    this.destroyed$.complete();
  }

  selectPeriod(key: PeriodKey): void {
    this.applyPeriod(key, key !== 'custom');
    if (key !== 'custom') {
      this.commitPeriodChoice();
    }
  }

  /** "Aplicar" / Enter nos filtros: no personalizado, as datas aplicadas viram o contexto. */
  applyFilters(): void {
    if (this.period() === 'custom' && this.form.valid) {
      this.commitPeriodChoice();
    }
    this.buscarXmls();
  }

  private applyPeriod(key: PeriodKey, search: boolean): void {
    this.period.set(key);
    const range = periodRange(key);
    if (range) {
      this.form.patchValue({ dataEmissaoInicio: range.inicio, dataEmissaoFim: range.fim }, { emitEvent: false });
    }
    if (search && this.form.valid) {
      this.buscarXmls();
    }
  }

  buscarXmls(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.pageIndex.set(0);
    this.loadXmls();
  }

  /** Origem (SIEG / SEFAZ / upload) ou confronto entre as fontes (SO_SIEG / SO_SEFAZ); vazio = tudo. */
  selectSourceFilter(value: string): void {
    this.sourceFilter.set(value ?? '');
    if (this.queriedCompany()) {
      this.pageIndex.set(0);
      this.loadXmls();
    }
  }

  originLabel(origin: FiscalXmlOrigin): string {
    return ORIGIN_LABELS[origin] ?? origin;
  }

  selectReviewFilter(value: string): void {
    this.reviewFilter.set((value || null) as ReviewStatus | null);
    if (this.queriedCompany()) {
      this.pageIndex.set(0);
      this.loadXmls();
    }
  }

  toggleOnlyDivergent(): void {
    this.onlyDivergent.update((value) => !value);
    if (this.queriedCompany()) {
      this.pageIndex.set(0);
      this.loadXmls();
    }
  }

  divergenceCount(row: FiscalXmlSummaryDTO): number {
    return (row.divergencias?.errors ?? 0) + (row.divergencias?.warnings ?? 0);
  }

  /** Tooltip do selo: quantos erros/alertas e as primeiras mensagens. */
  divergenceTitle(row: FiscalXmlSummaryDTO): string {
    const d = row.divergencias;
    if (!d) {
      return '';
    }
    const parts: string[] = [];
    if (d.errors) {
      parts.push(`${d.errors} ${d.errors === 1 ? 'erro' : 'erros'}`);
    }
    if (d.warnings) {
      parts.push(`${d.warnings} ${d.warnings === 1 ? 'alerta' : 'alertas'}`);
    }
    return [`Checagens fiscais: ${parts.join(' e ')}`, ...d.messages.map((m) => `• ${m}`)].join('\n');
  }

  /** Marca como conferidas as notas a conferir desta página. */
  reviewPage(): void {
    const ids = this.pendingOnPage().map((xml) => xml.id);
    if (!ids.length) {
      return;
    }
    this.reviewing.set(true);
    this.fiscalXmlService.reviewMany(ids, 'REVIEWED').subscribe({
      next: (count) => {
        this.reviewing.set(false);
        this.toastr.success(`${count} ${count === 1 ? 'nota conferida' : 'notas conferidas'}.`);
        this.loadXmls();
      },
      error: () => this.reviewing.set(false),
    });
  }

  /** Troca a aba (todas / entradas / saídas) e volta para a primeira página. */
  selectDirection(direction: FiscalDirection | null): void {
    if (direction === this.direction()) {
      return;
    }
    this.direction.set(direction);
    if (this.queriedCompany()) {
      this.pageIndex.set(0);
      this.loadXmls(false);
    }
  }

  onPageIndexChange(pageIndex: number): void {
    this.pageIndex.set(pageIndex);
    this.loadXmls(false);
  }

  /** Corpo da busca: o mesmo para a lista e para os totais (que ignoram só a aba e a página). */
  private buildFilter(): FiscalXmlSearchFilterDTO {
    const { company, dataEmissaoInicio, dataEmissaoFim, numero, participant, cfops } = this.form.getRawValue();
    const source = this.sourceFilter();
    return {
      companyId: company!.id!,
      dataEmissaoInicio: dataEmissaoInicio || undefined,
      dataEmissaoFim: dataEmissaoFim || undefined,
      numero: numero.trim() || undefined,
      participant: participant.trim() || undefined,
      cfops: cfops.length ? cfops : undefined,
      documentTypes: documentTypesFor(this.invoiceType()),
      divergencia: this.onlyDivergent() || undefined,
      reviewStatus: this.reviewFilter() ?? undefined,
      origem: ['SIEG', 'SEFAZ_DIST', 'UPLOAD'].includes(source) ? (source as FiscalXmlOrigin) : undefined,
      fonte: ['SO_SIEG', 'SO_SEFAZ'].includes(source) ? (source as 'SO_SIEG' | 'SO_SEFAZ') : undefined,
    };
  }

  /** Texto dos filtros ativos, para o tooltip do selo dos cards. */
  private activeFiltersLabel(): string {
    const { numero, participant, cfops } = this.form.getRawValue();
    const labelOf = (options: SelectOption[], value: string | null): string =>
      value ? (options.find((o) => o.value === value)?.label ?? '') : '';
    return describeActiveFilters({
      cfops,
      numero,
      participant,
      reviewLabel: labelOf(this.reviewFilterOptions, this.reviewFilter()),
      sourceLabel: labelOf(this.sourceFilterOptions, this.sourceFilter()),
      onlyDivergent: this.onlyDivergent(),
    });
  }

  /**
   * {@code withTotals}: os cards seguem todos os filtros; só a aba e a página não os recarregam (a aba é o próprio
   * seletor dos cards). Uma resposta atrasada de uma busca anterior é descartada.
   */
  private loadXmls(withTotals = true): void {
    const filter = this.buildFilter();
    const company = this.form.getRawValue().company;

    this.loading.set(true);

    if (withTotals || company?.id !== this.queriedCompany()?.id) {
      const label = this.activeFiltersLabel();
      this.totalsSub?.unsubscribe();
      this.totalsSub = this.fiscalXmlService
        .totals(filter)
        .pipe(takeUntil(this.destroyed$))
        .subscribe({
          next: (totals) => {
            this.totals.set(totals);
            this.totalsFilterLabel.set(label);
          },
          error: () => this.totals.set(null),
        });
    }

    this.listSub?.unsubscribe();
    this.listSub = this.fiscalXmlService
      .search({ ...filter, direction: this.direction() ?? undefined, pagination: { page: this.pageIndex(), size: this.pageSize } })
      .pipe(takeUntil(this.destroyed$))
      .subscribe({
        next: (page) => {
          this.loading.set(false);
          this.hasSearched.set(true);
          this.xmls.set(page.content);
          this.totalPages.set(page.totalPages);
          this.totalElements.set(page.totalElements);
          this.queriedCompany.set(company);
          this.appliedFilter.set({ ...filter, direction: this.direction() ?? undefined });
          this.saveState();
        },
        error: () => this.loading.set(false),
      });
  }

  /**
   * Refaz em segundo plano a página restaurada, com o filtro exato que a gerou: sem loading e sem mexer na página.
   * Qualquer busca iniciada pelo usuário cancela esta (mesmo listSub).
   */
  private refreshInBackground(filter: FiscalXmlSearchFilterDTO): void {
    const pageIndex = this.pageIndex();
    const { direction, ...totalsFilter } = filter;
    this.totalsSub?.unsubscribe();
    this.totalsSub = this.fiscalXmlService
      .totals(totalsFilter)
      .pipe(takeUntil(this.destroyed$))
      .subscribe({
        next: (totals) => {
          this.totals.set(totals);
          this.saveState();
        },
      });
    this.listSub?.unsubscribe();
    this.listSub = this.fiscalXmlService
      .search({ ...filter, pagination: { page: pageIndex, size: this.pageSize } })
      .pipe(takeUntil(this.destroyed$))
      .subscribe({
        next: (page) => {
          if (page.content.length === 0 && pageIndex > 0) {
            // A página some quando o que havia nela deixa de casar com o filtro: vai para a última válida.
            this.pageIndex.set(Math.max(0, Math.min(pageIndex - 1, page.totalPages - 1)));
            this.refreshInBackground(filter);
            return;
          }
          this.xmls.set(page.content);
          this.totalPages.set(page.totalPages);
          this.totalElements.set(page.totalElements);
          this.saveState();
        },
      });
  }

  private saveState(): void {
    const { company, dataEmissaoInicio, dataEmissaoFim, numero, participant, cfops } = this.form.getRawValue();
    this.state.search.set({
      company,
      dataEmissaoInicio,
      dataEmissaoFim,
      numero,
      participant,
      cfops,
      invoiceType: this.invoiceType(),
      onlyDivergent: this.onlyDivergent(),
      direction: this.direction(),
      totals: this.totals(),
      period: this.period(),
      pageIndex: this.pageIndex(),
      totalPages: this.totalPages(),
      totalElements: this.totalElements(),
      xmls: this.xmls(),
      appliedFilter: this.appliedFilter(),
    });
  }

  openDetail(xml: FiscalXmlSummaryDTO): void {
    this.router.navigate(['/notas-fiscais', xml.id]);
  }

  copyKey(xml: FiscalXmlSummaryDTO): void {
    if (!xml.accessKey) {
      this.toastr.warning('Esta nota não possui chave de acesso.');
      return;
    }
    copyToClipboard(xml.accessKey).then(() => this.toastr.success('Chave de acesso copiada.'));
  }

  downloadXml(xml: FiscalXmlSummaryDTO): void {
    this.fiscalXmlService
      .downloadXml(xml.id)
      .pipe(takeUntil(this.destroyed$))
      .subscribe((blob) => downloadBlob(blob, `${xml.accessKey || 'nota-fiscal'}.xml`));
  }

  /** ZIP dos XMLs com o filtro da última busca aplicada, aba incluída (o servidor refaz a consulta no momento do clique). */
  exportXml(): void {
    const filter = this.appliedFilter();
    const company = this.queriedCompany();
    if (!filter || !company?.id || this.exportingZip()) {
      return;
    }
    this.exportingZip.set(true);
    this.exportRunner.run(
      this.fiscalXmlService.exportZip(filter),
      fallbackZipName(documentTypesFor(this.invoiceType()).join('-').toLowerCase(), company.documentNumber),
      () => this.exportingZip.set(false),
    );
  }

  openImportModal(): void {
    this.importModalOpen.set(true);
  }

  closeImportModal(): void {
    this.importModalOpen.set(false);
  }

  /** Importou na empresa que a tela mostra: busca de novo. */
  onImported(event: { company: CompanyDTO; result: FiscalXmlDownloadResultDTO }): void {
    if (event.company.id === this.queriedCompany()?.id && event.result.totalPersistedNew) {
      this.loadXmls();
    }
  }
}
