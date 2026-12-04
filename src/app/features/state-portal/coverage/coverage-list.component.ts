import { Component, computed, DestroyRef, inject, OnInit, signal, TemplateRef, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { FaIconComponent, FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { faCircleCheck, faCircleMinus, faCircleXmark, faClock, faCopy, faLinkSlash } from '@fortawesome/free-solid-svg-icons';
import { ToastrService } from 'ngx-toastr';
import { map, Observable, Subscription } from 'rxjs';
import { apiErrorCode } from '../../../core/models/api-error.model';
import { CompanyDTO } from '../../../core/models/company.model';
import { StatePortalCollectorStatusDTO } from '../../../core/models/state-portal-contract';
import {
  STATE_PORTAL_ERRORS,
  StatePortalCoverageFilter,
  StatePortalCoverageRowDTO,
  StatePortalModel,
  StatePortalStatus,
} from '../../../core/models/state-portal.model';
import { CompanyService } from '../../../core/services/company.service';
import { StatePortalService } from '../../../core/services/state-portal.service';
import { Button } from '../../../shared/components/button/button';
import { InputComponent, SelectOption } from '../../../shared/components/input/input';
import { LoaderComponent } from '../../../shared/components/loader/loader';
import { Pagination } from '../../../shared/components/pagination/pagination';
import { Table, TableColumn, TableConfig } from '../../../shared/components/table/table';
import { formatDocument } from '../../../shared/utils/document-mask';
import { CollectorStripComponent } from '../strip/collector-strip.component';
import { coverageEmptyText, coverageFilterFromParams, coverageParamsFromFilter } from '../state-portal-url';
import {
  coverageModelText,
  errorText,
  formatDateTimeIso,
  modelLabel,
  notApplicableText,
  STATUS_HINTS,
  STATUS_ICONS,
  STATUS_LABELS,
  STATUS_ORDER,
  STATUS_TONES,
  totalPagesOf,
} from '../state-portal-view';

/**
 * Cobertura por empresa de PE (F-PES-02, 6.2): "importado até", dias sem importar, dias pendentes, IE para copiar e a
 * situação do lembrete. Filtros e página na URL. "Importado até" não é "completo até" (PES-RN-13).
 */
@Component({
  selector: 'app-coverage-list',
  standalone: true,
  imports: [ReactiveFormsModule, FaIconComponent, Button, InputComponent, LoaderComponent, Pagination, Table, CollectorStripComponent],
  templateUrl: './coverage-list.component.html',
  styleUrl: './coverage-list.component.scss',
})
export class CoverageListComponent implements OnInit {
  private readonly service = inject(StatePortalService);
  private readonly companyService = inject(CompanyService);
  private readonly toastr = inject(ToastrService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly filter = signal<StatePortalCoverageFilter>(coverageFilterFromParams(this.route.snapshot.queryParamMap));
  readonly rows = signal<StatePortalCoverageRowDTO[]>([]);
  readonly summary = signal<Partial<Record<StatePortalStatus, number>>>({});
  readonly collector = signal<StatePortalCollectorStatusDTO | null>(null);
  readonly totalElements = signal(0);
  readonly totalPages = signal(0);
  readonly loading = signal(false);
  readonly loaded = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly disabled = signal(false);
  private listSub: Subscription | null = null;

  readonly statusLabels: Record<string, string> = STATUS_LABELS;
  readonly statusTones: Record<string, string> = STATUS_TONES;
  readonly statusIcons: Record<string, string> = STATUS_ICONS;
  readonly statusHints: Record<string, string> = STATUS_HINTS;
  readonly modelLabel = modelLabel;
  readonly modelText = coverageModelText;
  readonly notApplicableText = notApplicableText;
  readonly formatDocument = formatDocument;
  readonly formatDateTime = formatDateTimeIso;

  readonly modelControl = new FormControl('', { nonNullable: true });
  readonly companyControl = new FormControl<CompanyDTO | null>(null);
  readonly modelOptions: SelectOption[] = [
    { value: '', label: 'NF-e e NFC-e' },
    { value: '55', label: 'Só NF-e (55)' },
    { value: '65', label: 'Só NFC-e (65)' },
  ];

  /** Chips do resumo: as situações que interessam ao Fiscal; "Não se aplica" só com o filtro (6.2). */
  readonly chips = computed(() => {
    const summary = this.summary();
    const active = this.filter().status;
    return STATUS_ORDER.filter((status) => status !== 'NOT_APPLICABLE' || active === 'NOT_APPLICABLE').map((status) => ({
      status,
      count: summary[status] ?? 0,
      active: active === status,
    }));
  });
  readonly hasRefinement = computed(() => !!(this.filter().status || this.filter().model || this.filter().companyId));
  readonly emptyText = computed(() => coverageEmptyText(this.filter(), this.totalElements()));

  private readonly companyCell = viewChild.required<TemplateRef<unknown>>('companyCell');
  private readonly ieCell = viewChild.required<TemplateRef<unknown>>('ieCell');
  private readonly statusCell = viewChild.required<TemplateRef<unknown>>('statusCell');
  private readonly modelsCell = viewChild.required<TemplateRef<unknown>>('modelsCell');
  readonly columns = computed<TableColumn[]>(() => [
    { name: 'Empresa', cellTemplate: this.companyCell() },
    { name: 'IE de PE', cellTemplate: this.ieCell() },
    { name: 'Situação', cellTemplate: this.statusCell() },
    { name: 'Saídas importadas do e-Fisco', cellTemplate: this.modelsCell() },
  ]);
  readonly tableConfig: TableConfig = { headerVisible: true };

  readonly searchCompanies = (term: string): Observable<CompanyDTO[]> =>
    this.companyService.getAll({ page: 0, size: 10 }, { search: term }).pipe(map((page) => page.content));
  readonly companyLabel = (company: CompanyDTO): string =>
    company.documentNumber ? `${company.name} - ${formatDocument(company.documentNumber)}` : company.name;

  constructor() {
    inject(FaIconLibrary).addIcons(faCircleCheck, faCircleMinus, faCircleXmark, faClock, faCopy, faLinkSlash);
  }

  ngOnInit(): void {
    this.route.queryParamMap.pipe(map(coverageFilterFromParams), takeUntilDestroyed(this.destroyRef)).subscribe((filter) => {
      const first = !this.loaded() && !this.loading() && !this.listSub;
      if (!first && JSON.stringify(coverageParamsFromFilter(filter)) === JSON.stringify(coverageParamsFromFilter(this.filter()))) return;
      this.filter.set(filter);
      this.syncControls(filter);
      this.load();
    });
    this.modelControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => this.navigate({ model: (value || null) as StatePortalModel | null }));
    this.companyControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((company) => {
      if (company && typeof company === 'object' && company.id && company.id !== this.filter().companyId) {
        this.navigate({ companyId: company.id });
      } else if (company === null && this.filter().companyId) {
        this.navigate({ companyId: null });
      }
    });
  }

  private syncControls(filter: StatePortalCoverageFilter): void {
    const options = { emitEvent: false };
    this.modelControl.setValue(filter.model ?? '', options);
    if (!filter.companyId) {
      this.companyControl.setValue(null, options);
    } else if (this.companyControl.value?.id !== filter.companyId) {
      this.companyService.getById(filter.companyId).subscribe({
        next: (company) => this.companyControl.setValue(company, options),
        error: () => undefined,
      });
    }
  }

  navigate(change: Partial<StatePortalCoverageFilter>): void {
    const next: StatePortalCoverageFilter = { ...this.filter(), page: 0, ...change };
    this.router
      .navigate([], { relativeTo: this.route, queryParams: coverageParamsFromFilter(next), queryParamsHandling: 'merge', replaceUrl: true })
      .catch(() => undefined);
  }

  toggleStatus(status: StatePortalStatus): void {
    this.navigate({ status: this.filter().status === status ? null : status });
  }

  clearFilters(): void {
    this.navigate({ status: null, model: null, companyId: null });
  }

  onPageIndexChange(index: number): void {
    this.navigate({ page: index });
  }

  load(): void {
    this.listSub?.unsubscribe();
    this.loading.set(true);
    this.loadError.set(null);
    const filter = this.filter();
    this.listSub = this.service.coverage(filter).subscribe({
      next: (response) => {
        const pages = totalPagesOf(response);
        this.rows.set(response.content);
        this.summary.set(response.summary ?? {});
        this.collector.set(response.collector ?? null);
        this.totalElements.set(response.totalElements);
        this.totalPages.set(pages);
        this.disabled.set(false);
        this.loading.set(false);
        this.loaded.set(true);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.loaded.set(true);
        if (apiErrorCode(error) === STATE_PORTAL_ERRORS.disabled) {
          this.disabled.set(true);
          return;
        }
        this.loadError.set(errorText(error, 'Não foi possível carregar a cobertura. Tente de novo.'));
      },
    });
  }

  /** Copia a IE (só dígitos e pontuação como veio) para colar no filtro do e-Fisco. */
  copyIe(row: StatePortalCoverageRowDTO): void {
    const ie = row.stateRegistration?.trim();
    if (!ie) return;
    const done = () => this.toastr.success(`IE de ${row.companyName} copiada.`, 'Copiado');
    const fail = () => this.toastr.warning('Não foi possível copiar. Selecione a IE e copie manualmente.', 'Copiar IE');
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(ie).then(done, fail);
    } else {
      fail();
    }
  }
}
