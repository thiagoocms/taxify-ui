import { Component, computed, inject, OnInit, signal, TemplateRef, viewChild } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faListCheck, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { ToastrService } from 'ngx-toastr';
import {
  CATALOG_ERROR_FALLBACKS,
  KIND_LABELS,
  ObligationTypeDTO,
  ObligationTypeStatus,
  TYPE_STATUS_LABELS,
} from '../../../core/models/obligation-catalog.model';
import { ObligationCatalogService } from '../../../core/services/obligation-catalog.service';
import { Button } from '../../../shared/components/button/button';
import { ConfirmDialogService } from '../../../shared/components/confirm-dialog/confirm-dialog.service';
import { LoaderComponent } from '../../../shared/components/loader/loader';
import { Page, PageButton } from '../../../shared/components/page/page';
import { Table, TableColumn, TableConfig } from '../../../shared/components/table/table';
import { formatInstant } from '../../../shared/utils/format';
import { errorText } from '../../month-closing/month-closing-view';
import { ObligationTypeFormComponent } from './obligation-type-form.component';
import {
  canConfirm,
  canEdit,
  dueRuleSummary,
  filterByStatus,
  latestVersions,
  sortTypes,
  StatusFilter,
  typeStatusBadge,
  validityText,
} from './obligation-type-view';

/**
 * Console da plataforma: catálogo de obrigações do fechamento do mês (F-FM-03). Lista todas as versões e status;
 * "Confirmar" libera o rascunho para os escritórios (grava quem e quando) e encerra a versão anterior. Só a CS Hub
 * edita; o dado é público (norma e prazo), não é dado de cliente.
 */
@Component({
  selector: 'app-obligation-type-list',
  standalone: true,
  imports: [FaIconComponent, Button, LoaderComponent, Page, Table, ObligationTypeFormComponent],
  templateUrl: './obligation-type-list.component.html',
  styleUrl: './obligation-type-list.component.scss',
})
export class ObligationTypeListComponent implements OnInit {
  private readonly service = inject(ObligationCatalogService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly toastr = inject(ToastrService);

  readonly warnIcon = faTriangleExclamation;
  readonly emptyIcon = faListCheck;
  readonly statusLabels: Record<string, string> = TYPE_STATUS_LABELS;
  readonly kindLabels: Record<string, string> = KIND_LABELS;
  readonly statusBadge = typeStatusBadge;
  readonly dueRuleSummary = dueRuleSummary;
  readonly validityText = validityText;
  readonly formatInstant = formatInstant;
  readonly canEdit = canEdit;
  readonly canConfirm = canConfirm;
  readonly chips: { key: StatusFilter; label: string }[] = [
    { key: 'ALL', label: 'Todas' },
    ...(['DRAFT', 'CONFIRMED', 'RETIRED'] as ObligationTypeStatus[]).map((key) => ({ key, label: TYPE_STATUS_LABELS[key] })),
  ];

  readonly types = signal<ObligationTypeDTO[]>([]);
  readonly filter = signal<StatusFilter>('ALL');
  readonly loading = signal(false);
  readonly loaded = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly editing = signal<ObligationTypeDTO | 'new' | null>(null);
  readonly confirming = signal<string | null>(null);

  readonly latest = computed(() => latestVersions(this.types()));
  readonly rows = computed(() => sortTypes(filterByStatus(this.types(), this.filter())));
  readonly formType = computed(() => {
    const current = this.editing();
    return current && current !== 'new' ? current : null;
  });

  readonly pageButtons = computed<PageButton[]>(() => [
    { label: 'Nova obrigação', icon: 'plus', write: true, handler: () => this.editing.set('new') },
  ]);

  private readonly nameCell = viewChild.required<TemplateRef<unknown>>('nameCell');
  private readonly ruleCell = viewChild.required<TemplateRef<unknown>>('ruleCell');
  private readonly validityCell = viewChild.required<TemplateRef<unknown>>('validityCell');
  private readonly statusCell = viewChild.required<TemplateRef<unknown>>('statusCell');
  private readonly actionsCell = viewChild.required<TemplateRef<unknown>>('actionsCell');

  readonly columns = computed<TableColumn[]>(() => [
    { name: 'Obrigação', cellTemplate: this.nameCell(), width: '220px' },
    { name: 'Prazo', cellTemplate: this.ruleCell() },
    { name: 'Vigência', cellTemplate: this.validityCell(), width: '150px' },
    { name: 'Situação', cellTemplate: this.statusCell(), width: '170px' },
    { name: 'Ações', cellTemplate: this.actionsCell(), headerClass: 'justify-content-end', width: '210px' },
  ]);
  readonly tableConfig: TableConfig = { headerVisible: true, actions: [] };

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.service.platformList().subscribe({
      next: (types) => {
        this.types.set(types);
        this.loading.set(false);
        this.loaded.set(true);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.loadError.set(errorText(error, CATALOG_ERROR_FALLBACKS, 'Não foi possível abrir o catálogo de obrigações.'));
      },
    });
  }

  countOf(key: StatusFilter): number {
    return filterByStatus(this.types(), key).length;
  }

  edit(type: ObligationTypeDTO): void {
    this.editing.set(type);
  }

  closeForm(): void {
    this.editing.set(null);
  }

  onSaved(saved: ObligationTypeDTO): void {
    this.editing.set(null);
    this.toastr.success(
      saved.status === 'DRAFT' ? 'Salvo como rascunho. Confirme para liberar aos escritórios.' : 'Obrigação salva.',
      'Catálogo de obrigações',
    );
    this.load();
  }

  async confirm(type: ObligationTypeDTO): Promise<void> {
    if (!type.id || this.confirming()) return;
    const ok = await this.confirmDialog.ask(
      `Confirmar ${type.name} (versão ${type.version ?? 1})? Ela passa a valer para todos os escritórios com o fechamento do mês ligado, ` +
        'e a versão anterior é encerrada. Confira a fonte e o prazo antes.',
      { title: 'Confirmar obrigação', confirmLabel: 'Confirmar' },
    );
    if (!ok) return;
    this.confirming.set(type.id);
    this.service.platformConfirm(type.id).subscribe({
      next: () => {
        this.confirming.set(null);
        this.toastr.success('Obrigação confirmada.', 'Catálogo de obrigações');
        this.load();
      },
      error: (error: unknown) => {
        this.confirming.set(null);
        this.toastr.warning(errorText(error, CATALOG_ERROR_FALLBACKS, 'Não foi possível confirmar a obrigação.'), 'Catálogo de obrigações');
        this.load();
      },
    });
  }
}
