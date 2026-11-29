import { Component, computed, DestroyRef, inject, OnInit, signal, TemplateRef, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faToggleOn, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import { FEATURE_STAGES, PlatformFeatureDTO } from '../../../core/models/feature-flag.model';
import { PlatformFeatureService } from '../../../core/services/platform-feature.service';
import { Button } from '../../../shared/components/button/button';
import { InputComponent, SelectOption } from '../../../shared/components/input/input';
import { LoaderComponent } from '../../../shared/components/loader/loader';
import { Page } from '../../../shared/components/page/page';
import { Pagination } from '../../../shared/components/pagination/pagination';
import { Table, TableColumn, TableConfig } from '../../../shared/components/table/table';
import {
  FEATURE_LIST_DEFAULT,
  FEATURE_STAGE_LABELS,
  featureErrorView,
  featureListQueryParams,
  FeatureListUrlState,
  parseFeatureListState,
  stageLabel,
} from '../../../shared/utils/feature-flag-view';
import { formatLocalDateTime } from '../../../shared/utils/format';
import { FeatureModuleNoticeComponent } from './feature-module-notice.component';
import { FeatureStatusComponent } from './feature-status.component';

const PAGE_SIZE = 50;

/**
 * Console da plataforma: "Funcionalidades" (F-ROM-03). Lista o catálogo com o estágio, a situação real (ícone + texto),
 * o kill switch e a quantidade de escritórios. Filtros (aplicação, estágio, busca) e a página ficam na URL.
 */
@Component({
  selector: 'app-platform-feature-list',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    FaIconComponent,
    Button,
    InputComponent,
    LoaderComponent,
    Page,
    Pagination,
    Table,
    FeatureStatusComponent,
    FeatureModuleNoticeComponent,
  ],
  templateUrl: './platform-feature-list.component.html',
  styleUrl: './platform-feature-list.component.scss',
})
export class PlatformFeatureListComponent implements OnInit {
  private readonly service = inject(PlatformFeatureService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly searchControl = new FormControl('', { nonNullable: true });
  readonly applicationControl = new FormControl('', { nonNullable: true });
  readonly stageControl = new FormControl('', { nonNullable: true });
  readonly applicationOptions: SelectOption[] = [
    { value: '', label: 'Todas as aplicações' },
    { value: 'taxify', label: 'Taxify' },
  ];
  readonly stageOptions: SelectOption[] = [
    { value: '', label: 'Todos os estágios' },
    ...FEATURE_STAGES.map((stage) => ({ value: stage, label: FEATURE_STAGE_LABELS[stage] })),
  ];

  readonly rows = signal<PlatformFeatureDTO[]>([]);
  readonly loading = signal(false);
  readonly loaded = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly moduleEnabled = signal(true);
  readonly totalElements = signal(0);
  readonly totalPages = signal(0);
  readonly state = signal<FeatureListUrlState>(FEATURE_LIST_DEFAULT);
  /** Havia filtro: o vazio diz o que é verdade (não "nenhuma funcionalidade" para uma página fora do intervalo). */
  readonly hasFilter = computed(() => !!(this.state().application || this.state().stage || this.state().q));

  readonly emptyIcon = faToggleOn;
  readonly errorIcon = faTriangleExclamation;
  readonly stageLabel = stageLabel;
  readonly formatDateTime = formatLocalDateTime;

  private readonly featureCell = viewChild.required<TemplateRef<unknown>>('featureCell');
  private readonly stageCell = viewChild.required<TemplateRef<unknown>>('stageCell');
  private readonly statusCell = viewChild.required<TemplateRef<unknown>>('statusCell');
  private readonly updatedCell = viewChild.required<TemplateRef<unknown>>('updatedCell');
  private readonly actionsCell = viewChild.required<TemplateRef<unknown>>('actionsCell');

  readonly columns = computed<TableColumn[]>(() => [
    { name: 'Funcionalidade', cellTemplate: this.featureCell() },
    { name: 'Estágio', cellTemplate: this.stageCell() },
    { name: 'Situação real', cellTemplate: this.statusCell() },
    { name: 'Escritórios', property: 'firmCount', cellClass: 'value-cell' },
    { name: 'Última mudança', cellTemplate: this.updatedCell() },
    { name: 'Ações', cellTemplate: this.actionsCell(), headerClass: 'justify-content-end' },
  ]);
  readonly tableConfig: TableConfig = { headerVisible: true };

  ngOnInit(): void {
    // Filtros e página moram na URL: a tela restaura o estado por ela (valor desconhecido usa o padrão).
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const state = parseFeatureListState(params);
      this.state.set(state);
      this.applicationControl.setValue(state.application, { emitEvent: false });
      this.stageControl.setValue(state.stage, { emitEvent: false });
      this.searchControl.setValue(state.q, { emitEvent: false });
      this.load();
    });
    this.searchControl.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((q) => this.navigate({ ...this.state(), q: q.trim(), page: 0 }));
    this.applicationControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((application) => this.navigate({ ...this.state(), application, page: 0 }));
    this.stageControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((stage) => this.navigate({ ...this.state(), stage: stage as FeatureListUrlState['stage'], page: 0 }));
  }

  private navigate(state: FeatureListUrlState): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: featureListQueryParams(state), replaceUrl: true });
  }

  load(): void {
    const state = this.state();
    this.loading.set(true);
    this.loadError.set(null);
    this.service.list({ application: state.application, stage: state.stage, q: state.q }, state.page, PAGE_SIZE).subscribe({
      next: (page) => {
        this.rows.set(page.content);
        this.totalElements.set(page.totalElements);
        this.totalPages.set(page.totalPages);
        this.moduleEnabled.set(page.moduleEnabled !== false);
        this.loading.set(false);
        this.loaded.set(true);
        // Página fora do intervalo (URL antiga): volta para a primeira.
        if (!page.content.length && state.page > 0 && page.totalPages > 0) {
          this.navigate({ ...state, page: 0 });
        }
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.loadError.set(featureErrorView(error, 'Não foi possível abrir as funcionalidades.').message);
      },
    });
  }

  onPageIndexChange(page: number): void {
    this.navigate({ ...this.state(), page });
  }

  clearFilters(): void {
    this.navigate(FEATURE_LIST_DEFAULT);
  }

  open(row: PlatformFeatureDTO): void {
    this.router.navigate(['/plataforma/funcionalidades', row.key]);
  }
}
