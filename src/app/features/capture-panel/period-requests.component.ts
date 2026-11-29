import { Component, computed, DestroyRef, inject, OnInit, signal, TemplateRef, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import { FaIconComponent, FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { faArrowLeft, faArrowsRotate, faCircleCheck, faCircleXmark, faHourglassHalf } from '@fortawesome/free-solid-svg-icons';
import { map, Observable, Subscription } from 'rxjs';
import { apiErrorMessage, httpStatusOf } from '../../core/models/api-error.model';
import { PeriodRequestDTO, PeriodRequestFilter, PeriodRequestOrigin, PeriodRequestStatus } from '../../core/models/capture-panel.model';
import { CompanyDTO } from '../../core/models/company.model';
import { CapturePanelService } from '../../core/services/capture-panel.service';
import { CompanyService } from '../../core/services/company.service';
import { Button } from '../../shared/components/button/button';
import { InputComponent, SelectOption } from '../../shared/components/input/input';
import { LoaderComponent } from '../../shared/components/loader/loader';
import { Page } from '../../shared/components/page/page';
import { Pagination } from '../../shared/components/pagination/pagination';
import { Table, TableColumn, TableConfig } from '../../shared/components/table/table';
import { formatLocalDateTime } from '../../shared/utils/format';
import { formatDocument } from '../invoices/invoice-format';
import {
  PERIOD_ORIGIN_LABELS,
  PERIOD_STATUS_ICONS,
  PERIOD_STATUS_LABELS,
  PERIOD_STATUS_TONES,
  periodFailureText,
  periodOriginLabel,
  periodTaskLabel,
} from './capture-nsu';
import { shortMonth } from './capture-format';

const STATUSES = Object.keys(PERIOD_STATUS_LABELS) as PeriodRequestStatus[];
const ORIGINS = Object.keys(PERIOD_ORIGIN_LABELS) as PeriodRequestOrigin[];

/** Filtros da fila de período na URL: `?empresa=…&situacao=PENDING&origem=NSU_GAP&page=1`. Desconhecido = padrão. */
export function periodFilterFromParams(params: { get(name: string): string | null }): PeriodRequestFilter {
  const status = params.get('situacao')?.toUpperCase() ?? '';
  const origin = params.get('origem')?.toUpperCase() ?? '';
  const page = Number(params.get('page'));
  return {
    companyId: params.get('empresa')?.trim() || null,
    status: (STATUSES as string[]).includes(status) ? (status as PeriodRequestStatus) : null,
    origin: (ORIGINS as string[]).includes(origin) ? (origin as PeriodRequestOrigin) : null,
    page: Number.isInteger(page) && page > 0 && page <= 100000 ? page : 0,
  };
}

export function periodParamsFromFilter(filter: PeriodRequestFilter): Params {
  return { empresa: filter.companyId, situacao: filter.status, origem: filter.origin, page: filter.page > 0 ? filter.page : null };
}

/** Mensagem verdadeira para a fila vazia: com filtro, ou sem nenhum pedido. */
export function periodEmptyText(filter: PeriodRequestFilter): string {
  return filter.companyId || filter.status || filter.origin
    ? 'Nenhum pedido com estes filtros. Limpe os filtros para ver todos.'
    : 'Nenhum pedido de período até agora. Eles aparecem quando uma lacuna do NSU, uma empresa nova ou um pedido manual entra na fila.';
}

function loadErrorText(error: unknown): string {
  const message = apiErrorMessage(error);
  if (message) return message;
  return httpStatusOf(error) === 0
    ? 'Não foi possível conectar ao servidor. Verifique sua conexão e tente de novo.'
    : 'Não foi possível carregar os pedidos. Tente de novo.';
}

/**
 * Acompanhamento dos pedidos de período (NSU-RN-28): lacunas do NSU, empresas novas e pedidos manuais na fila, do mais
 * novo para o mais antigo.
 */
@Component({
  selector: 'app-period-requests',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, FaIconComponent, Button, InputComponent, LoaderComponent, Page, Pagination, Table],
  templateUrl: './period-requests.component.html',
  styleUrl: './period-requests.component.scss',
})
export class PeriodRequestsComponent implements OnInit {
  private readonly service = inject(CapturePanelService);
  private readonly companyService = inject(CompanyService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly filter = signal<PeriodRequestFilter>(periodFilterFromParams(this.route.snapshot.queryParamMap));
  readonly rows = signal<PeriodRequestDTO[]>([]);
  readonly totalPages = signal(0);
  readonly totalElements = signal(0);
  readonly loading = signal(false);
  readonly loaded = signal(false);
  readonly loadError = signal<string | null>(null);
  private listSub: Subscription | null = null;

  readonly companyControl = new FormControl<CompanyDTO | null>(null);
  readonly statusControl = new FormControl('', { nonNullable: true });
  readonly originControl = new FormControl('', { nonNullable: true });
  readonly statusOptions: SelectOption[] = [{ value: '', label: 'Toda situação' }, ...STATUSES.filter((s) => s !== 'RUNNING').map((s) => ({ value: s, label: PERIOD_STATUS_LABELS[s] }))];
  readonly originOptions: SelectOption[] = [{ value: '', label: 'Toda origem' }, ...ORIGINS.map((o) => ({ value: o, label: PERIOD_ORIGIN_LABELS[o] }))];

  readonly statusLabels: Record<string, string> = PERIOD_STATUS_LABELS;
  readonly statusTones: Record<string, string> = PERIOD_STATUS_TONES;
  readonly statusIcons: Record<string, string> = PERIOD_STATUS_ICONS;
  readonly originLabel = periodOriginLabel;
  readonly taskLabel = periodTaskLabel;
  readonly failureText = periodFailureText;
  readonly shortMonth = shortMonth;
  readonly formatDateTime = formatLocalDateTime;
  readonly emptyText = computed(() => periodEmptyText(this.filter()));
  readonly hasRefinement = computed(() => !!(this.filter().companyId || this.filter().status || this.filter().origin));

  private readonly companyCell = viewChild.required<TemplateRef<unknown>>('companyCell');
  private readonly taskCell = viewChild.required<TemplateRef<unknown>>('taskCell');
  private readonly statusCell = viewChild.required<TemplateRef<unknown>>('statusCell');
  private readonly whenCell = viewChild.required<TemplateRef<unknown>>('whenCell');

  readonly columns = computed<TableColumn[]>(() => [
    { name: 'Empresa', cellTemplate: this.companyCell() },
    { name: 'Mês e documento', cellTemplate: this.taskCell() },
    { name: 'Origem', cellTemplate: undefined, property: 'origin', format: (value: string) => periodOriginLabel(value) },
    { name: 'Situação', cellTemplate: this.statusCell() },
    { name: 'Pedido', cellTemplate: this.whenCell() },
  ]);
  readonly tableConfig: TableConfig = { headerVisible: true };

  readonly searchCompanies = (term: string): Observable<CompanyDTO[]> =>
    this.companyService.getAll({ page: 0, size: 10 }, { search: term }).pipe(map((page) => page.content));
  readonly companyLabel = (company: CompanyDTO): string =>
    company.documentNumber ? `${company.name} - ${formatDocument(company.documentNumber)}` : company.name;

  constructor() {
    inject(FaIconLibrary).addIcons(faArrowLeft, faArrowsRotate, faCircleCheck, faCircleXmark, faHourglassHalf);
  }

  ngOnInit(): void {
    this.route.queryParamMap.pipe(map(periodFilterFromParams), takeUntilDestroyed(this.destroyRef)).subscribe((filter) => {
      const first = !this.loaded() && !this.loading() && !this.listSub;
      if (!first && JSON.stringify(periodParamsFromFilter(filter)) === JSON.stringify(periodParamsFromFilter(this.filter()))) return;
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
    this.statusControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((v) => this.navigate({ status: (v || null) as PeriodRequestStatus | null }));
    this.originControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((v) => this.navigate({ origin: (v || null) as PeriodRequestOrigin | null }));
  }

  private syncControls(filter: PeriodRequestFilter): void {
    const options = { emitEvent: false };
    this.statusControl.setValue(filter.status ?? '', options);
    this.originControl.setValue(filter.origin ?? '', options);
    if (!filter.companyId) {
      this.companyControl.setValue(null, options);
    } else if (this.companyControl.value?.id !== filter.companyId) {
      this.companyService.getById(filter.companyId).subscribe({
        next: (company) => this.companyControl.setValue(company, options),
        error: () => undefined,
      });
    }
  }

  navigate(change: Partial<PeriodRequestFilter>): void {
    const next: PeriodRequestFilter = { ...this.filter(), page: 0, ...change };
    this.router
      .navigate([], { relativeTo: this.route, queryParams: periodParamsFromFilter(next), queryParamsHandling: 'merge', replaceUrl: true })
      .catch(() => undefined);
  }

  clearFilters(): void {
    this.navigate({ companyId: null, status: null, origin: null });
  }

  onPageIndexChange(index: number): void {
    this.navigate({ page: index });
  }

  load(): void {
    this.listSub?.unsubscribe();
    this.loading.set(true);
    this.loadError.set(null);
    const filter = this.filter();
    this.listSub = this.service.periodRequests(filter).subscribe({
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
        this.loadError.set(loadErrorText(error));
      },
    });
  }

}
