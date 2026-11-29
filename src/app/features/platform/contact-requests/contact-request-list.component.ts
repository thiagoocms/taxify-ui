import { Component, computed, DestroyRef, inject, OnInit, signal, TemplateRef, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faInbox, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { ToastrService } from 'ngx-toastr';
import { FIRM_STATUS_LABELS } from '../../../core/models/firm-access.model';
import {
  CONTACT_REQUEST_ERRORS,
  CONTACT_REQUEST_STATUS_LABELS,
  PLAN_CYCLE_LABELS,
  PlatformContactRequestDTO,
} from '../../../core/models/plan-catalog.model';
import { PlatformContactRequestService } from '../../../core/services/platform-plan.service';
import { Button } from '../../../shared/components/button/button';
import { InputComponent, SelectOption } from '../../../shared/components/input/input';
import { LoaderComponent } from '../../../shared/components/loader/loader';
import { Modal } from '../../../shared/components/modal/modal';
import { Page } from '../../../shared/components/page/page';
import { Pagination } from '../../../shared/components/pagination/pagination';
import { Table, TableColumn, TableConfig } from '../../../shared/components/table/table';
import { formatLocalDateTime } from '../../../shared/utils/format';
import { planErrorView } from '../../../shared/utils/plan-view';
import { releaseWithPlanQuery } from '../../../shared/utils/firm-plan-view';
import {
  ContactRequestFilter,
  contactRequestEmptyText,
  contactRequestFilterFromParams,
  contactRequestParamsFromFilter,
} from './contact-request-filter';

const NOTE_MAX = 300;

/**
 * Console: pedidos de contratação dos escritórios (CC-RN-04, CC-RN-22). Mais novos primeiro, paginados no servidor.
 * "Marcar como tratado" guarda quem tratou e uma nota curta; liberar o escritório continua nas ações da tela de
 * Escritórios. O filtro e a página ficam na URL.
 */
@Component({
  selector: 'app-contact-request-list',
  standalone: true,
  imports: [ReactiveFormsModule, FaIconComponent, Button, InputComponent, LoaderComponent, Modal, Page, Pagination, Table],
  templateUrl: './contact-request-list.component.html',
  styleUrl: './contact-request-list.component.scss',
})
export class ContactRequestListComponent implements OnInit {
  private readonly service = inject(PlatformContactRequestService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toastr = inject(ToastrService);
  private readonly destroyRef = inject(DestroyRef);

  readonly statusControl = new FormControl<string>('OPEN', { nonNullable: true });
  readonly statusOptions: SelectOption[] = [
    { value: 'OPEN', label: 'Abertos' },
    { value: 'HANDLED', label: 'Tratados' },
    { value: 'ALL', label: 'Todos' },
  ];

  readonly rows = signal<PlatformContactRequestDTO[]>([]);
  readonly loading = signal(false);
  readonly loaded = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly filter = signal<ContactRequestFilter>({ status: 'OPEN', page: 0 });
  readonly totalPages = signal(0);
  readonly totalElements = signal(0);

  readonly handling = signal<PlatformContactRequestDTO | null>(null);
  readonly noteControl = new FormControl('', { nonNullable: true });
  readonly saving = signal(false);
  readonly handleError = signal<string | null>(null);
  readonly noteMax = NOTE_MAX;

  readonly emptyIcon = faInbox;
  readonly errorIcon = faTriangleExclamation;
  readonly statusLabels: Record<string, string> = CONTACT_REQUEST_STATUS_LABELS;
  readonly cycleLabels: Record<string, string> = PLAN_CYCLE_LABELS;
  readonly firmStatusLabels: Record<string, string> = FIRM_STATUS_LABELS;
  readonly formatDateTime = formatLocalDateTime;
  readonly emptyText = computed(() => contactRequestEmptyText(this.filter(), this.totalElements()));

  private readonly firmCell = viewChild.required<TemplateRef<unknown>>('firmCell');
  private readonly planCell = viewChild.required<TemplateRef<unknown>>('planCell');
  private readonly statusCell = viewChild.required<TemplateRef<unknown>>('statusCell');
  private readonly actionsCell = viewChild.required<TemplateRef<unknown>>('actionsCell');

  readonly columns = computed<TableColumn[]>(() => [
    { name: 'Escritório', cellTemplate: this.firmCell() },
    { name: 'Plano e ciclo', cellTemplate: this.planCell() },
    { name: 'Pedido', cellTemplate: this.statusCell() },
    { name: 'Ações', cellTemplate: this.actionsCell(), headerClass: 'justify-content-end' },
  ]);
  readonly tableConfig: TableConfig = { headerVisible: true };

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const filter = contactRequestFilterFromParams(params);
      this.filter.set(filter);
      this.statusControl.setValue(filter.status === '' ? 'ALL' : filter.status, { emitEvent: false });
      this.load();
    });
    this.statusControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((value) => {
      this.navigate({ status: value === 'ALL' ? '' : (value as 'OPEN' | 'HANDLED'), page: 0 });
    });
  }

  private navigate(filter: ContactRequestFilter): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: contactRequestParamsFromFilter(filter), replaceUrl: true });
  }

  goToPage(page: number): void {
    this.navigate({ ...this.filter(), page });
  }

  load(): void {
    const filter = this.filter();
    this.loading.set(true);
    this.loadError.set(null);
    this.service.list(filter.status, filter.page).subscribe({
      next: (page) => {
        this.rows.set(page.content);
        this.totalPages.set(page.totalPages);
        this.totalElements.set(page.totalElements);
        this.loading.set(false);
        this.loaded.set(true);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.loadError.set(planErrorView(error, 'Não foi possível abrir os pedidos.').message);
      },
    });
  }

  /** Abre o Gerenciar do escritório com o plano e o ciclo do pedido já preenchidos (VP-RN-17). */
  releaseWithPlan(row: PlatformContactRequestDTO): void {
    this.router.navigate(['/plataforma/escritorios'], { queryParams: releaseWithPlanQuery(row) });
  }

  openHandle(row: PlatformContactRequestDTO): void {
    this.handling.set(row);
    this.noteControl.reset('');
    this.handleError.set(null);
  }

  closeHandle(): void {
    this.handling.set(null);
  }

  confirmHandle(): void {
    const row = this.handling();
    if (!row) return;
    const note = this.noteControl.value.trim();
    if (note.length > NOTE_MAX) {
      this.noteControl.setErrors({ server: `A nota pode ter até ${NOTE_MAX} caracteres.` });
      this.noteControl.markAsTouched();
      return;
    }
    this.saving.set(true);
    this.handleError.set(null);
    this.service.handle(row.id, note).subscribe({
      next: () => {
        this.saving.set(false);
        this.handling.set(null);
        this.toastr.success(`Pedido de ${row.firmName} marcado como tratado.`, 'Pedidos de contratação');
        this.load();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        const view = planErrorView(error, 'Não foi possível marcar o pedido.');
        this.handleError.set(view.message);
        if (view.code === CONTACT_REQUEST_ERRORS.noteInvalid) {
          this.noteControl.setErrors({ server: view.message });
          this.noteControl.markAsTouched();
        }
        if (view.code === CONTACT_REQUEST_ERRORS.notFound) this.load();
      },
    });
  }
}
