import { Component, computed, DestroyRef, inject, OnInit, signal, TemplateRef, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FaIconComponent, FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { faArrowsRotate, faBan, faCircleCheck, faCircleQuestion, faCircleXmark, faClock, faHourglassHalf, faMinus, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { map, Subscription } from 'rxjs';
import { CaptureEffectiveMode } from '../../../core/models/capture-provider.model';
import {
  NSU_HEALTH_HINTS,
  NSU_HEALTH_ICONS,
  NSU_HEALTH_LABELS,
  NSU_HEALTH_ORDER,
  NSU_HEALTH_TONES,
  NSU_REASON_LABELS,
  NsuFirmHealthDTO,
  NsuFirmsFilter,
  NsuFirmsSort,
  NsuHealth,
} from '../../../core/models/nsu-health.model';
import { NsuConsoleService } from '../../../core/services/nsu-console.service';
import { Button } from '../../../shared/components/button/button';
import { InputComponent, SelectOption } from '../../../shared/components/input/input';
import { LoaderComponent } from '../../../shared/components/loader/loader';
import { Pagination } from '../../../shared/components/pagination/pagination';
import { Table, TableColumn, TableConfig } from '../../../shared/components/table/table';
import { formatInstant } from '../../../shared/utils/format';
import { CAPTURE_MODE_LABELS } from '../../capture-panel/capture-nsu';
import {
  consoleLoadErrorText,
  firmsEmptyText,
  firmsFilterFromParams,
  firmsParamsFromFilter,
  firstLoadText,
  hasFirmsRefinement,
  lagLabel,
  parallelLabel,
  SORT_LABELS,
  todayView,
} from './nsu-console';

/**
 * Saúde do NSU por escritório (N2-RN-39): quem está com problema, o atraso, a primeira carga, o que o fluxo fez hoje, os
 * erros de leitura e o critério do paralelo. Só nome de escritório e contagens. Filtros e ordem na URL.
 */
@Component({
  selector: 'app-nsu-firms-health',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, FaIconComponent, Button, InputComponent, LoaderComponent, Pagination, Table],
  templateUrl: './nsu-firms-health.component.html',
  styleUrl: './nsu-firms-health.component.scss',
})
export class NsuFirmsHealthComponent implements OnInit {
  private readonly service = inject(NsuConsoleService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly filter = signal<NsuFirmsFilter>(firmsFilterFromParams(this.route.snapshot.queryParamMap));
  readonly rows = signal<NsuFirmHealthDTO[]>([]);
  readonly totalPages = signal(0);
  readonly totalElements = signal(0);
  readonly loading = signal(false);
  readonly loaded = signal(false);
  readonly loadError = signal<string | null>(null);
  private listSub: Subscription | null = null;

  readonly healthControl = new FormControl('', { nonNullable: true });
  readonly modeControl = new FormControl('', { nonNullable: true });
  readonly sortControl = new FormControl<NsuFirmsSort>('health,desc', { nonNullable: true });

  readonly healthOptions: SelectOption[] = [
    { value: '', label: 'Toda saúde' },
    ...NSU_HEALTH_ORDER.map((health) => ({ value: health, label: NSU_HEALTH_LABELS[health] })),
  ];
  readonly modeOptions: SelectOption[] = [
    { value: '', label: 'Todo modo' },
    { value: 'PARALLEL', label: CAPTURE_MODE_LABELS.PARALLEL },
    { value: 'NSU', label: CAPTURE_MODE_LABELS.NSU },
    { value: 'PERIOD', label: CAPTURE_MODE_LABELS.PERIOD },
  ];
  readonly sortOptions: SelectOption[] = (Object.keys(SORT_LABELS) as NsuFirmsSort[]).map((sort) => ({ value: sort, label: SORT_LABELS[sort] }));

  readonly healthLabels: Record<string, string> = NSU_HEALTH_LABELS;
  readonly healthHints: Record<string, string> = NSU_HEALTH_HINTS;
  readonly healthTones: Record<string, string> = NSU_HEALTH_TONES;
  readonly healthIcons: Record<string, string> = NSU_HEALTH_ICONS;
  readonly reasonLabels: Partial<Record<string, string>> = NSU_REASON_LABELS;
  readonly modeLabels: Record<string, string> = CAPTURE_MODE_LABELS;
  readonly lagLabel = lagLabel;
  readonly firstLoadText = firstLoadText;
  readonly todayView = todayView;
  readonly parallelLabel = parallelLabel;
  readonly formatInstant = formatInstant;
  readonly emptyText = computed(() => firmsEmptyText(this.filter()));
  readonly hasRefinement = computed(() => hasFirmsRefinement(this.filter()));

  private readonly firmCell = viewChild.required<TemplateRef<unknown>>('firmCell');
  private readonly healthCell = viewChild.required<TemplateRef<unknown>>('healthCell');
  private readonly lagCell = viewChild.required<TemplateRef<unknown>>('lagCell');
  private readonly todayCell = viewChild.required<TemplateRef<unknown>>('todayCell');
  private readonly readCell = viewChild.required<TemplateRef<unknown>>('readCell');
  private readonly parallelCell = viewChild.required<TemplateRef<unknown>>('parallelCell');

  readonly columns = computed<TableColumn[]>(() => [
    { name: 'Escritório', cellTemplate: this.firmCell() },
    { name: 'Saúde e motivos', cellTemplate: this.healthCell() },
    { name: 'Atraso', cellTemplate: this.lagCell() },
    { name: 'Hoje', cellTemplate: this.todayCell() },
    { name: 'Erros de leitura', cellTemplate: this.readCell() },
    { name: 'Paralelo', cellTemplate: this.parallelCell() },
  ]);
  readonly tableConfig: TableConfig = { headerVisible: true };

  constructor() {
    inject(FaIconLibrary).addIcons(faArrowsRotate, faBan, faCircleCheck, faCircleQuestion, faCircleXmark, faClock, faHourglassHalf, faMinus, faTriangleExclamation);
  }

  ngOnInit(): void {
    this.route.queryParamMap.pipe(map(firmsFilterFromParams), takeUntilDestroyed(this.destroyRef)).subscribe((filter) => {
      const first = !this.loaded() && !this.loading() && !this.listSub;
      if (!first && JSON.stringify(firmsParamsFromFilter(filter)) === JSON.stringify(firmsParamsFromFilter(this.filter()))) return;
      this.filter.set(filter);
      this.syncControls(filter);
      this.load();
    });
    this.healthControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => this.navigate({ health: (value || null) as NsuHealth | null }));
    this.modeControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => this.navigate({ mode: (value || null) as CaptureEffectiveMode | null }));
    this.sortControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((sort) => this.navigate({ sort }));
  }

  private syncControls(filter: NsuFirmsFilter): void {
    const options = { emitEvent: false };
    this.healthControl.setValue(filter.health ?? '', options);
    this.modeControl.setValue(filter.mode ?? '', options);
    this.sortControl.setValue(filter.sort, options);
  }

  navigate(change: Partial<NsuFirmsFilter>): void {
    const next: NsuFirmsFilter = { ...this.filter(), page: 0, ...change };
    this.router
      .navigate([], { relativeTo: this.route, queryParams: firmsParamsFromFilter(next), queryParamsHandling: 'merge', replaceUrl: true })
      .catch(() => undefined);
  }

  clearFilters(): void {
    this.navigate({ health: null, mode: null, sort: 'health,desc' });
  }

  onPageIndexChange(index: number): void {
    this.navigate({ page: index });
  }

  load(): void {
    this.listSub?.unsubscribe();
    this.loading.set(true);
    this.loadError.set(null);
    const filter = this.filter();
    this.listSub = this.service.firms(filter).subscribe({
      next: (page) => {
        const lastPage = Math.max(page.totalPages - 1, 0);
        if (filter.page > lastPage) {
          // Página fora do intervalo (link velho): volta para a última, sem dizer que não há escritório.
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
        this.loadError.set(consoleLoadErrorText(error, 'a saúde do NSU'));
      },
    });
  }
}
