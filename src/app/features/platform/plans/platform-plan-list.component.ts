import { Component, computed, DestroyRef, inject, OnInit, signal, TemplateRef, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faTags, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { ToastrService } from 'ngx-toastr';
import {
  PLAN_ERRORS,
  PLAN_PRICE_STATUS_LABELS,
  PLAN_VISIBILITY_LABELS,
  PlatformPlanSummaryDTO,
} from '../../../core/models/plan-catalog.model';
import { PlatformPlanService } from '../../../core/services/platform-plan.service';
import { Button } from '../../../shared/components/button/button';
import { ConfirmDialogService } from '../../../shared/components/confirm-dialog/confirm-dialog.service';
import { InputComponent, SelectOption } from '../../../shared/components/input/input';
import { LoaderComponent } from '../../../shared/components/loader/loader';
import { Page, PageButton } from '../../../shared/components/page/page';
import { Table, TableColumn, TableConfig } from '../../../shared/components/table/table';
import { formatLocalDateTime } from '../../../shared/utils/format';
import {
  ActiveFilterValue,
  parsePlanListState,
  planErrorView,
  planListApiFilter,
  planListQueryParams,
  PlanListUrlState,
  priceStatusBadge,
} from '../../../shared/utils/plan-view';
import { FormControl, ReactiveFormsModule } from '@angular/forms';

/**
 * Console da plataforma: "Planos do Taxify" (F-CC-03a). Lista com o plano, a visibilidade, a versão publicada com o
 * status do preço, o rascunho e quantos assinantes usam. O filtro fica na URL (situacao, visibilidade). Sem paginação:
 * o catálogo é pequeno e a API devolve a lista inteira.
 */
@Component({
  selector: 'app-platform-plan-list',
  standalone: true,
  imports: [ReactiveFormsModule, FaIconComponent, Button, InputComponent, LoaderComponent, Page, Table],
  templateUrl: './platform-plan-list.component.html',
  styleUrl: './platform-plan-list.component.scss',
})
export class PlatformPlanListComponent implements OnInit {
  private readonly service = inject(PlatformPlanService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly toastr = inject(ToastrService);
  private readonly destroyRef = inject(DestroyRef);

  readonly activeControl = new FormControl<ActiveFilterValue>('all', { nonNullable: true });
  readonly visibilityControl = new FormControl<string>('', { nonNullable: true });
  readonly activeOptions: SelectOption[] = [
    { value: 'all', label: 'Ativos e inativos' },
    { value: 'active', label: 'Só ativos' },
    { value: 'inactive', label: 'Só inativos' },
  ];
  readonly visibilityOptions: SelectOption[] = [
    { value: '', label: 'Todas as visibilidades' },
    { value: 'PUBLIC', label: PLAN_VISIBILITY_LABELS.PUBLIC },
    { value: 'PRIVATE', label: PLAN_VISIBILITY_LABELS.PRIVATE },
  ];

  readonly rows = signal<PlatformPlanSummaryDTO[]>([]);
  readonly loading = signal(false);
  readonly loaded = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly deleteError = signal<string | null>(null);
  private state: PlanListUrlState = { active: 'all', visibility: '' };

  readonly emptyIcon = faTags;
  readonly errorIcon = faTriangleExclamation;
  readonly visibilityLabels: Record<string, string> = PLAN_VISIBILITY_LABELS;
  readonly priceLabels: Record<string, string> = PLAN_PRICE_STATUS_LABELS;
  readonly priceBadge = priceStatusBadge;
  readonly formatDateTime = formatLocalDateTime;

  readonly pageButtons: PageButton[] = [
    { label: 'Pré-visualizar vitrine', icon: 'eye', variant: 'outlined', handler: () => this.router.navigate(['/plataforma/planos/pre-visualizacao']) },
    { label: 'Novo plano', icon: 'plus', handler: () => this.router.navigate(['/plataforma/planos/novo']) },
  ];

  private readonly planCell = viewChild.required<TemplateRef<unknown>>('planCell');
  private readonly visibilityCell = viewChild.required<TemplateRef<unknown>>('visibilityCell');
  private readonly publishedCell = viewChild.required<TemplateRef<unknown>>('publishedCell');
  private readonly draftCell = viewChild.required<TemplateRef<unknown>>('draftCell');
  private readonly actionsCell = viewChild.required<TemplateRef<unknown>>('actionsCell');

  readonly columns = computed<TableColumn[]>(() => [
    { name: 'Plano', cellTemplate: this.planCell() },
    { name: 'Visibilidade', cellTemplate: this.visibilityCell() },
    { name: 'Versão publicada', cellTemplate: this.publishedCell() },
    { name: 'Rascunho', cellTemplate: this.draftCell() },
    { name: 'Assinantes', property: 'subscriptionsCount', cellClass: 'value-cell' },
    { name: 'Ações', cellTemplate: this.actionsCell(), headerClass: 'justify-content-end' },
  ]);

  readonly tableConfig: TableConfig = { headerVisible: true };

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.state = parsePlanListState(params);
      this.activeControl.setValue(this.state.active, { emitEvent: false });
      this.visibilityControl.setValue(this.state.visibility, { emitEvent: false });
      this.load();
    });
    this.activeControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.syncUrl());
    this.visibilityControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.syncUrl());
  }

  private syncUrl(): void {
    const state: PlanListUrlState = {
      active: this.activeControl.value,
      visibility: this.visibilityControl.value === 'PUBLIC' || this.visibilityControl.value === 'PRIVATE' ? this.visibilityControl.value : '',
    };
    this.router.navigate([], { relativeTo: this.route, queryParams: planListQueryParams(state), replaceUrl: true });
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.service.list(planListApiFilter(this.state)).subscribe({
      next: (rows) => {
        this.rows.set(rows);
        this.loading.set(false);
        this.loaded.set(true);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.loadError.set(planErrorView(error, 'Não foi possível abrir os planos.').message);
      },
    });
  }

  hasFilter(): boolean {
    return this.state.active !== 'all' || !!this.state.visibility;
  }

  open(row: PlatformPlanSummaryDTO): void {
    this.router.navigate(['/plataforma/planos', row.id]);
  }

  async remove(row: PlatformPlanSummaryDTO): Promise<void> {
    this.deleteError.set(null);
    const confirmed = await this.confirmDialog.ask(
      `Excluir o plano "${row.name}"? Plano com assinaturas não pode ser excluído: nesse caso, desative-o.`,
      { title: 'Excluir plano', confirmLabel: 'Excluir', danger: true },
    );
    if (!confirmed) return;
    this.service.delete(row.id).subscribe({
      next: () => {
        this.toastr.success(`Plano "${row.name}" excluído.`, 'Planos do Taxify');
        this.load();
      },
      error: (error: unknown) => {
        const view = planErrorView(error, 'Não foi possível excluir o plano.');
        this.deleteError.set(view.code === PLAN_ERRORS.inUse ? `${row.name}: ${view.message}` : view.message);
      },
    });
  }
}
