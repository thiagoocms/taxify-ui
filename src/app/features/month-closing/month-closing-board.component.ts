import { Component, computed, DestroyRef, inject, OnInit, signal, TemplateRef, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faCalendarCheck, faCircleInfo, faLock, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { debounceTime, distinctUntilChanged, Subscription } from 'rxjs';
import {
  BOARD_PAGE_SIZE,
  BoardDTO,
  BoardFilter,
  BoardRowDTO,
  HOLIDAYS_NOT_LOADED_TEXT,
  MONTH_CLOSING_DISCLAIMER,
  MONTH_CLOSING_ERROR_FALLBACKS,
  OBLIGATION_STATUS_ORDER,
  ObligationStatus,
  PREVIEW_DISCLAIMER,
} from '../../core/models/month-closing.model';
import { TAX_REGIME_LABELS, TaxRegime } from '../../core/models/tax-assessment.model';
import { MonthClosingService } from '../../core/services/month-closing.service';
import { ObligationCatalogService } from '../../core/services/obligation-catalog.service';
import { WorkContextService } from '../../core/services/work-context.service';
import { Button } from '../../shared/components/button/button';
import { ContextNoticeComponent } from '../../shared/components/context-notice/context-notice.component';
import { InputComponent, SelectOption } from '../../shared/components/input/input';
import { LoaderComponent } from '../../shared/components/loader/loader';
import { MonthNavComponent } from '../../shared/components/month-nav/month-nav.component';
import { Page } from '../../shared/components/page/page';
import { Pagination } from '../../shared/components/pagination/pagination';
import { Table, TableColumn, TableConfig } from '../../shared/components/table/table';
import { formatDocument } from '../../shared/utils/document-mask';
import { previousMonth } from '../assessment/assessment-format';
import {
  EMPTY_BOARD_FILTER,
  filterFromParams,
  hasActiveFilter,
  lastPageIndex,
  paramsFromFilter,
  REGIME_ORDER,
  sameFilter,
  toggleValue,
} from './month-closing-url';
import {
  dueLabel,
  errorText,
  formatMoney,
  holidaysNotice,
  isFeatureOff,
  obligationsSummaryText,
  statusBadge,
  statusLabel,
  summaryCards,
} from './month-closing-view';

/**
 * Fechamento do mês: uma linha por empresa da carteira, com as obrigações do mês, o prazo e a situação de cada uma
 * (F-FM-01). Filtros, mês e página na URL; lista e resumo paginados no servidor (a página começa em 0). Os valores
 * são prévia e os prazos são apoio: os avisos ficam fixos no topo.
 */
@Component({
  selector: 'app-month-closing-board',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, FaIconComponent, Button, ContextNoticeComponent, InputComponent, LoaderComponent, MonthNavComponent, Page, Pagination, Table],
  templateUrl: './month-closing-board.component.html',
  styleUrl: './month-closing-board.component.scss',
})
export class MonthClosingBoardComponent implements OnInit {
  private readonly service = inject(MonthClosingService);
  private readonly catalog = inject(ObligationCatalogService);
  private readonly workContext = inject(WorkContextService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly infoIcon = faCircleInfo;
  readonly warnIcon = faTriangleExclamation;
  readonly lockIcon = faLock;
  readonly emptyIcon = faCalendarCheck;

  readonly disclaimer = MONTH_CLOSING_DISCLAIMER;
  readonly previewDisclaimer = PREVIEW_DISCLAIMER;
  readonly formatDocument = formatDocument;
  readonly formatMoney = formatMoney;
  readonly dueLabel = dueLabel;
  readonly statusLabel = statusLabel;
  readonly statusBadge = statusBadge;
  readonly obligationsSummaryText = obligationsSummaryText;
  readonly regimeLabel = (regime: TaxRegime | null): string => (regime ? TAX_REGIME_LABELS[regime] : 'Regime não informado');

  readonly month = signal(previousMonth());
  readonly monthNotice = signal<string | null>(null);
  readonly filter = signal<BoardFilter>(EMPTY_BOARD_FILTER);
  readonly board = signal<BoardDTO | null>(null);
  readonly loading = signal(false);
  readonly loaded = signal(false);
  readonly loadError = signal<string | null>(null);
  /** Funcionalidade desligada para o escritório (404 `error.feature.not.available`). */
  readonly featureOff = signal(false);
  readonly obligationOptions = signal<SelectOption[]>([{ value: '', label: 'Todas as obrigações' }]);
  private listSub: Subscription | null = null;
  private lastKey = '';

  readonly searchControl = new FormControl('', { nonNullable: true });
  readonly obligationControl = new FormControl('', { nonNullable: true });
  readonly regimeControl = new FormControl('', { nonNullable: true });
  readonly regimeOptions: SelectOption[] = [
    { value: '', label: 'Todos os regimes' },
    ...REGIME_ORDER.map((regime) => ({ value: regime, label: TAX_REGIME_LABELS[regime] })),
  ];

  readonly rows = computed(() => this.board()?.content ?? []);
  readonly totalElements = computed(() => this.board()?.totalElements ?? 0);
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.totalElements() / (this.board()?.size ?? BOARD_PAGE_SIZE))));
  readonly cards = computed(() => {
    const board = this.board();
    const active = new Set(this.filter().status);
    return board ? summaryCards(board.summary).map((card) => ({ ...card, active: active.has(card.status) })) : [];
  });
  readonly hasFilter = computed(() => hasActiveFilter(this.filter()));
  readonly holidays = computed(() => {
    const board = this.board();
    return board ? holidaysNotice(board.holidaysLoaded, null, HOLIDAYS_NOT_LOADED_TEXT) : null;
  });
  readonly cardTones: Record<ObligationStatus, string> = {
    OVERDUE: 'danger',
    DUE_SOON: 'warn',
    PENDING: '',
    NO_DEADLINE: '',
    PAID_AT_SOURCE: 'info',
    DONE: 'ok',
    NOT_APPLICABLE: '',
  };

  private readonly companyCell = viewChild.required<TemplateRef<unknown>>('companyCell');
  private readonly obligationsCell = viewChild.required<TemplateRef<unknown>>('obligationsCell');
  private readonly taxesCell = viewChild.required<TemplateRef<unknown>>('taxesCell');
  private readonly alertsCell = viewChild.required<TemplateRef<unknown>>('alertsCell');

  readonly columns = computed<TableColumn[]>(() => [
    { name: 'Empresa', cellTemplate: this.companyCell(), width: '260px' },
    { name: 'Obrigações do mês', cellTemplate: this.obligationsCell() },
    { name: 'Impostos est. (prévia)', cellTemplate: this.taxesCell(), headerClass: 'justify-content-end', width: '160px' },
    { name: 'Alertas', cellTemplate: this.alertsCell(), width: '120px' },
  ]);
  readonly tableConfig: TableConfig = { headerVisible: true, actions: [] };

  ngOnInit(): void {
    this.catalog.confirmed().subscribe({
      next: (types) =>
        this.obligationOptions.set([
          { value: '', label: 'Todas as obrigações' },
          ...types.map((type) => ({ value: type.code, label: type.name })),
        ]),
      // Sem o catálogo só some a lista do filtro; o painel continua.
      error: () => undefined,
    });

    // A URL manda: mês, filtros e página; cada mudança (inclusive voltar do navegador e link colado) busca de novo.
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const resolved = this.workContext.initMonth(params.get('mes'), previousMonth());
      const filter = filterFromParams(params);
      const key = `${resolved.month}|${JSON.stringify(paramsFromFilter(filter))}`;
      if (this.loaded() || this.loading() || this.listSub) {
        if (key === this.lastKey && sameFilter(filter, this.filter())) return;
      }
      this.lastKey = key;
      this.month.set(resolved.month);
      this.monthNotice.set(resolved.notice);
      this.filter.set(filter);
      this.syncControls(filter);
      this.load();
    });

    this.searchControl.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((search) => this.navigate({ search }));
    this.obligationControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((code) => this.navigate({ obligationCode: code ? [code] : [] }));
    this.regimeControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((regime) => this.navigate({ regime: regime ? [regime as TaxRegime] : [] }));
  }

  private syncControls(filter: BoardFilter): void {
    const options = { emitEvent: false };
    if (this.searchControl.value !== filter.search) this.searchControl.setValue(filter.search, options);
    // Os seletores são de um valor; a URL pode trazer mais (link): mostram o primeiro.
    this.obligationControl.setValue(filter.obligationCode[0] ?? '', options);
    this.regimeControl.setValue(filter.regime[0] ?? '', options);
  }

  /** Muda o filtro pela URL (sem histórico novo). Mudar filtro volta para a primeira página. */
  navigate(change: Partial<BoardFilter>): void {
    const next: BoardFilter = { ...this.filter(), page: 0, ...change };
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { mes: this.month(), ...paramsFromFilter(next) },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  onMonthChange(month: string): void {
    this.workContext.rememberPeriod({ kind: 'month', month });
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { mes: month, page: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  load(): void {
    this.listSub?.unsubscribe();
    this.loading.set(true);
    this.loadError.set(null);
    this.listSub = this.service.board(this.month(), this.filter()).subscribe({
      next: (board) => {
        // Página além do total (link velho, filtro que encolheu a lista): volta para a última válida.
        const last = lastPageIndex(board.totalElements, board.size || BOARD_PAGE_SIZE);
        if (this.filter().page > last) {
          this.navigate({ page: last });
          return;
        }
        this.board.set(board);
        this.featureOff.set(false);
        this.loading.set(false);
        this.loaded.set(true);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        if (isFeatureOff(error)) {
          this.featureOff.set(true);
          return;
        }
        this.loadError.set(errorText(error, MONTH_CLOSING_ERROR_FALLBACKS, 'Não foi possível abrir o painel do fechamento.'));
      },
    });
  }

  toggleStatus(status: ObligationStatus): void {
    this.navigate({ status: toggleValue(this.filter().status, status, OBLIGATION_STATUS_ORDER) });
  }

  clearFilters(): void {
    this.navigate({ ...EMPTY_BOARD_FILTER });
  }

  onPageIndexChange(index: number): void {
    this.navigate({ page: index });
  }

  open(row: BoardRowDTO): void {
    this.router.navigate(['/fechamento', row.companyId], { queryParams: { mes: this.month() } });
  }

  sheetParams(): { mes: string } {
    return { mes: this.month() };
  }
}
