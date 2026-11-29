import { Component, computed, DestroyRef, inject, OnInit, signal, TemplateRef, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormControl, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faBuilding, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { ToastrService } from 'ngx-toastr';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import { Button } from '../../../shared/components/button/button';
import { InputComponent, SelectOption } from '../../../shared/components/input/input';
import { LoaderComponent } from '../../../shared/components/loader/loader';
import { Modal } from '../../../shared/components/modal/modal';
import { Page } from '../../../shared/components/page/page';
import { Pagination } from '../../../shared/components/pagination/pagination';
import { Table, TableColumn, TableConfig } from '../../../shared/components/table/table';
import { Toggle } from '../../../shared/components/toggle/toggle';
import { ConfirmDialogService } from '../../../shared/components/confirm-dialog/confirm-dialog.service';
import { FIRM_STATUS_LABELS, FirmAccessStatus } from '../../../core/models/firm-access.model';
import {
  PLATFORM_EVENT_LABELS,
  PlatformFirmContactRequestDTO,
  PlatformFirmEventDTO,
  PlatformFirmRowDTO,
} from '../../../core/models/platform-firm.model';
import { apiErrorCode, apiErrorMessage, httpStatusOf } from '../../../core/models/api-error.model';
import { SIGNUP_ERRORS } from '../../../core/models/signup.model';
import { PlatformFirmService } from '../../../core/services/platform-firm.service';
import { PlatformPlanService } from '../../../core/services/platform-plan.service';
import { FirmPlanDTO, PlanAssignmentRequestDTO, PlanPrefill } from '../../../core/models/firm-plan.model';
import { PlanCycle } from '../../../core/models/plan-catalog.model';
import { assignsOnRelease, DEFAULT_FIRM_FILTER, FirmListFilter, firmFilterFromParams, firmFilterToParams, firmPlanCell } from '../../../shared/utils/firm-plan-view';
import { FirmAccessService } from '../../../core/services/firm-access.service';
import { formatDocument, onlyDigits } from '../../../shared/utils/document-mask';
import { formatLocalDate, formatLocalDateTime, formatPhone } from '../../../shared/utils/format';
import { cnpjValidator, phoneValidator } from '../../../shared/utils/validators';
import { FirmCaptureModeComponent } from './capture-mode/firm-capture-mode.component';
import { FirmPlanFormComponent } from './plan/firm-plan-form.component';
import { FirmPlanComponent } from './plan/firm-plan.component';
import {
  availableActions,
  eventChanges,
  PLATFORM_ACTIONS,
  PlatformActionSpec,
  situationText,
  situationTone,
  todayIso,
} from './platform-actions';

const PAGE_SIZE = 50;

type ContactField = 'documentNumber' | 'billingEmail' | 'contactPhone';

/** Erros do PUT /contact: o campo marcado e o texto padrão (se a API não mandar mensagem). */
const CONTACT_FIELD_ERRORS: Record<string, { field: ContactField; message: string }> = {
  [SIGNUP_ERRORS.firmDocumentInvalid]: { field: 'documentNumber', message: 'CNPJ inválido: confira os dígitos.' },
  [SIGNUP_ERRORS.firmDocumentExists]: { field: 'documentNumber', message: 'Este CNPJ já é de outro escritório.' },
  [SIGNUP_ERRORS.billingEmailInvalid]: { field: 'billingEmail', message: 'E-mail financeiro inválido.' },
  [SIGNUP_ERRORS.phoneInvalid]: { field: 'contactPhone', message: 'Informe DDD + número (10 ou 11 dígitos).' },
};

const CONTACT_LABELS: Record<ContactField, string> = {
  documentNumber: 'CNPJ',
  billingEmail: 'E-mail financeiro',
  contactPhone: 'Telefone',
};

const PLAN_FILTER_BASE: SelectOption[] = [
  { value: '', label: 'Todos os planos' },
  { value: 'NONE', label: 'Sem plano' },
  { value: 'ANY', label: 'Com plano (qualquer)' },
];

/** Parâmetros da URL que trazem o pedido de contratação a tratar (saem da URL depois de lidos). */
const OPEN_PARAMS_CLEARED: Record<string, string | null> = {
  abrir: null,
  planoPedido: null,
  versaoPedidoId: null,
  versaoPedido: null,
  valorPedido: null,
  cicloPedido: null,
  pedido: null,
};

interface OpenRequest {
  firmId: string;
  prefill: PlanPrefill;
}

function openRequestFromParams(params: ParamMap): OpenRequest | null {
  const firmId = params.get('abrir');
  if (!firmId) return null;
  const cycle = params.get('cicloPedido');
  const asCycle: PlanCycle | null = cycle === 'ANNUAL' || cycle === 'MONTHLY' ? cycle : null;
  return {
    firmId,
    prefill: {
      planId: params.get('planoPedido'),
      planVersionId: params.get('versaoPedidoId'),
      planVersionNumber: params.get('versaoPedido') ? Number(params.get('versaoPedido')) : null,
      quotedAmount: params.get('valorPedido') ? Number(params.get('valorPedido')) : null,
      cycle: asCycle,
      contactRequestId: params.get('pedido'),
    },
  };
}

const STATUS_FILTERS: FirmAccessStatus[] = ['TRIAL', 'ACTIVE', 'BLOCKED', 'SUSPENDED', 'CANCELED', 'PENDING_VERIFICATION'];

/**
 * Console da plataforma (F1-RN-14 e F1-RN-15): os escritórios com a situação de acesso, os contatos dos ADMIN e as
 * contagens; as ações (estender o teste, converter, liberar, suspender, reativar, cancelar, revisar) com confirmação,
 * data e motivo; e a trilha de cada escritório.
 */
@Component({
  selector: 'app-platform-firms',
  standalone: true,
  imports: [FormsModule, ReactiveFormsModule, FaIconComponent, FirmCaptureModeComponent, FirmPlanComponent, FirmPlanFormComponent, Button, InputComponent, LoaderComponent, Modal, Page, Pagination, Table, Toggle],
  templateUrl: './platform-firms.component.html',
  styleUrl: './platform-firms.component.scss',
})
export class PlatformFirmsComponent implements OnInit {
  private readonly service = inject(PlatformFirmService);
  private readonly firmAccess = inject(FirmAccessService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly toastr = inject(ToastrService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly planCatalog = inject(PlatformPlanService);

  readonly statusOptions: SelectOption[] = [
    { value: '', label: 'Todas as situações' },
    ...STATUS_FILTERS.map((status) => ({ value: status, label: FIRM_STATUS_LABELS[status] })),
  ];

  readonly searchControl = new FormControl('', { nonNullable: true });
  readonly statusControl = new FormControl<FirmAccessStatus | ''>('', { nonNullable: true });
  readonly unreviewedControl = new FormControl(false, { nonNullable: true });
  readonly planControl = new FormControl('', { nonNullable: true });
  /** Filtro "Plano" (VP-RN-16): todos, sem plano, com plano ou um plano do catálogo. */
  readonly planFilterOptions = signal<SelectOption[]>(PLAN_FILTER_BASE);
  private readonly filter = signal<FirmListFilter>(DEFAULT_FIRM_FILTER);
  private lastFilterKey = '';

  private readonly firmCell = viewChild.required<TemplateRef<unknown>>('firmCell');
  private readonly situationCell = viewChild.required<TemplateRef<unknown>>('situationCell');
  private readonly contactCell = viewChild.required<TemplateRef<unknown>>('contactCell');
  private readonly planCell = viewChild.required<TemplateRef<unknown>>('planCell');
  private readonly usageCell = viewChild.required<TemplateRef<unknown>>('usageCell');

  readonly columns = computed<TableColumn[]>(() => [
    { name: 'Escritório', cellTemplate: this.firmCell() },
    { name: 'Situação e revisão', cellTemplate: this.situationCell() },
    { name: 'Plano', cellTemplate: this.planCell() },
    { name: 'Uso', cellTemplate: this.usageCell() },
    { name: 'Contato (ADMIN)', cellTemplate: this.contactCell() },
  ]);

  readonly tableConfig: TableConfig = {
    headerVisible: true,
    actions: [{ name: 'manage', label: 'Gerenciar', variant: 'outlined', handler: (row: PlatformFirmRowDTO) => this.open(row) }],
  };

  readonly emptyIcon = faBuilding;
  readonly errorIcon = faTriangleExclamation;

  readonly rows = signal<PlatformFirmRowDTO[]>([]);
  readonly loading = signal(false);
  /** Primeira página já chegou: daí em diante, recarregar mostra o véu por cima da tabela. */
  readonly loaded = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly pageIndex = signal(0);
  readonly totalPages = signal(0);
  readonly totalElements = signal(0);

  // ------------------------------------------------------------ Gerenciar --
  readonly selected = signal<PlatformFirmRowDTO | null>(null);
  readonly events = signal<PlatformFirmEventDTO[] | null>(null);
  readonly eventsError = signal<string | null>(null);
  readonly pendingAction = signal<PlatformActionSpec | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly applying = signal(false);
  readonly dateControl = new FormControl('', { nonNullable: true });
  readonly reasonControl = new FormControl('', { nonNullable: true });
  readonly today = todayIso();
  // ------------------------------------------------------------------ Plano --
  /** Pedido de contratação a tratar (plano, ciclo e id do pedido): preenche o formulário do vínculo. */
  readonly prefill = signal<PlanPrefill | null>(null);
  /** O `GET …/plan` do escritório aberto (a seção "Plano" informa), para o bloco do "Liberar". */
  readonly firmPlan = signal<FirmPlanDTO | null>(null);
  /** Sobe quando outra ação muda o vínculo (liberar com plano): a seção "Plano" recarrega. */
  readonly planReload = signal(0);
  readonly withPlanControl = new FormControl(false, { nonNullable: true });
  private readonly releasePlanForm = viewChild(FirmPlanFormComponent);
  readonly firmPlanCell = firmPlanCell;

  // ------------------------------------------------- Dados do escritório --
  readonly contactOpen = signal(false);
  readonly savingContact = signal(false);
  readonly contactError = signal<string | null>(null);
  readonly contactForm = this.fb.nonNullable.group({
    documentNumber: ['', [cnpjValidator]],
    billingEmail: ['', [Validators.email, Validators.maxLength(300)]],
    contactPhone: ['', [phoneValidator]],
  });

  readonly formatDocument = formatDocument;
  readonly formatDate = formatLocalDate;
  readonly formatDateTime = formatLocalDateTime;
  readonly formatPhone = formatPhone;
  readonly situationText = situationText;
  readonly situationTone = situationTone;
  readonly availableActions = availableActions;
  readonly eventChanges = eventChanges;

  ngOnInit(): void {
    this.loadPlanFilterOptions();
    // Filtros e página moram na URL: a tela restaura o estado por ela (valor desconhecido usa o padrão).
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const filter = firmFilterFromParams(params);
      const open = openRequestFromParams(params);
      const key = JSON.stringify(filter);
      if (key === this.lastFilterKey && !open) {
        return;
      }
      this.lastFilterKey = key;
      this.filter.set(filter);
      this.searchControl.setValue(filter.q, { emitEvent: false });
      this.statusControl.setValue(filter.status as FirmAccessStatus | '', { emitEvent: false });
      this.unreviewedControl.setValue(filter.unreviewed, { emitEvent: false });
      this.planControl.setValue(filter.plan, { emitEvent: false });
      this.pageIndex.set(filter.page);
      this.pendingOpen = open;
      this.load();
    });
    this.searchControl.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((q) => this.navigate({ ...this.filter(), q: q.trim(), page: 0 }));
    this.statusControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((status) => this.navigate({ ...this.filter(), status, page: 0 }));
    this.unreviewedControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((unreviewed) => this.navigate({ ...this.filter(), unreviewed, page: 0 }));
    this.planControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((plan) => this.navigate({ ...this.filter(), plan, page: 0 }));
  }

  private navigate(filter: FirmListFilter, extra: Record<string, string | null> = {}): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: { ...firmFilterToParams(filter), ...extra }, replaceUrl: true });
  }

  /** Planos do catálogo no filtro; sem eles o filtro fica só com os três primeiros itens. */
  private loadPlanFilterOptions(): void {
    this.planCatalog.list({}).subscribe({
      next: (plans) => this.planFilterOptions.set([...PLAN_FILTER_BASE, ...plans.map((plan) => ({ value: plan.id, label: plan.name }))]),
      error: () => undefined,
    });
  }

  load(): void {
    const filter = this.filter();
    this.loading.set(true);
    this.loadError.set(null);
    this.service
      .getAll(
        { page: filter.page, size: PAGE_SIZE },
        { q: filter.q, status: filter.status as FirmAccessStatus | '', unreviewed: filter.unreviewed, plan: filter.plan },
      )
      .subscribe({
        next: (page) => {
          this.rows.set(page.content);
          this.totalPages.set(page.totalPages);
          this.totalElements.set(page.totalElements);
          this.loading.set(false);
          this.loaded.set(true);
          this.openPending();
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.loadError.set(
            httpStatusOf(error) === 403
              ? 'Só o administrador da plataforma (CS Hub) abre este console.'
              : 'Não foi possível carregar os escritórios. Tente de novo em instantes.',
          );
        },
      });
  }

  onPageIndexChange(index: number): void {
    this.navigate({ ...this.filter(), page: index });
  }

  clearFilters(): void {
    this.navigate(DEFAULT_FIRM_FILTER);
  }

  // ------------------------------------- "Liberar com este plano" (VP-RN-17) --
  private pendingOpen: OpenRequest | null = null;

  private openPending(): void {
    const request = this.pendingOpen;
    if (!request) return;
    this.pendingOpen = null;
    const row = this.rows().find((item) => item.id === request.firmId);
    this.navigate(this.filter(), OPEN_PARAMS_CLEARED);
    if (!row) {
      this.toastr.warning('O escritório do pedido não está nesta lista: busque pelo nome.', 'Liberar com este plano');
      return;
    }
    this.open(row, request.prefill);
    if (assignsOnRelease(row)) {
      this.startAction(PLATFORM_ACTIONS.find((spec) => spec.action === 'release')!);
    }
  }

  /** Todos os ADMIN, para o title da linha de contato (a célula mostra só o primeiro). */
  adminsText(row: PlatformFirmRowDTO): string {
    return row.admins.map((admin) => `${admin.name} <${admin.email}>`).join('\n');
  }

  /** Segunda linha do contato: telefone e e-mail financeiro. */
  contactText(row: PlatformFirmRowDTO): string {
    return `Tel.: ${formatPhone(row.contactPhone)} · Financeiro: ${row.billingEmail || '—'}`;
  }

  reviewText(row: PlatformFirmRowDTO): string {
    if (row.reviewed) {
      const when = row.reviewedAt ? ` em ${formatLocalDateTime(row.reviewedAt)}` : '';
      const who = row.reviewedBy ? ` por ${row.reviewedBy}` : '';
      return `Revisado${when}${who}`;
    }
    return row.migrated ? 'Não revisado (migração)' : 'Não revisado';
  }

  // ------------------------------------------------------------ Gerenciar --
  open(row: PlatformFirmRowDTO, prefill: PlanPrefill | null = null): void {
    this.selected.set(row);
    this.prefill.set(prefill);
    this.firmPlan.set(null);
    this.planReload.set(0);
    this.cancelAction();
    this.closeContact();
    this.loadEvents(row.id);
  }

  close(): void {
    this.selected.set(null);
    this.prefill.set(null);
    this.events.set(null);
    this.cancelAction();
    this.closeContact();
  }

  // ------------------------------------------------- Dados do escritório --
  /** Cadastro ainda não confirmado: o backend recusa (é apagado em 7 dias se não confirmar). */
  canEditContact(row: PlatformFirmRowDTO): boolean {
    return row.status !== 'PENDING_VERIFICATION';
  }

  openContact(): void {
    const row = this.selected();
    if (!row || !this.canEditContact(row)) {
      return;
    }
    this.cancelAction();
    this.contactError.set(null);
    this.contactForm.reset({
      documentNumber: row.documentNumber ?? '',
      billingEmail: row.billingEmail ?? '',
      contactPhone: row.contactPhone ?? '',
    });
    this.contactOpen.set(true);
  }

  closeContact(): void {
    this.contactOpen.set(false);
    this.contactError.set(null);
  }

  /** Só os campos alterados vão no corpo (nulo/ausente mantém o valor no backend). */
  private contactChanges(row: PlatformFirmRowDTO): PlatformFirmContactRequestDTO {
    const value = this.contactForm.getRawValue();
    const body: PlatformFirmContactRequestDTO = {};
    const cnpj = onlyDigits(value.documentNumber);
    if (cnpj !== onlyDigits(row.documentNumber)) body.documentNumber = cnpj;
    const email = value.billingEmail.trim();
    if (email.toLowerCase() !== (row.billingEmail ?? '').toLowerCase()) body.billingEmail = email;
    const phone = onlyDigits(value.contactPhone);
    if (phone !== onlyDigits(row.contactPhone)) body.contactPhone = phone;
    return body;
  }

  private contactValueText(field: ContactField, value: string | null | undefined): string {
    if (!value) return '—';
    if (field === 'documentNumber') return formatDocument(value);
    if (field === 'contactPhone') return formatPhone(value);
    return value;
  }

  async saveContact(): Promise<void> {
    const row = this.selected();
    if (!row || this.savingContact()) {
      return;
    }
    this.contactError.set(null);
    if (this.contactForm.invalid) {
      this.contactForm.markAllAsTouched();
      return;
    }
    const body = this.contactChanges(row);
    const fields = Object.keys(body) as ContactField[];
    if (!fields.length) {
      this.contactError.set('Nada foi alterado.');
      return;
    }
    // O backend não apaga valor (campo vazio = manter): avisa em vez de mandar vazio.
    const cleared = fields.filter((field) => !body[field]);
    if (cleared.length) {
      this.contactError.set(
        `Não dá para apagar ${cleared.map((field) => CONTACT_LABELS[field]).join(', ')}: informe um valor novo ou mantenha o atual.`,
      );
      return;
    }

    const changes = fields
      .map((field) => `${CONTACT_LABELS[field]}: ${this.contactValueText(field, row[field])} → ${this.contactValueText(field, body[field])}`)
      .join('\n');
    const confirmed = await this.confirmDialog.ask(
      `Alterar os dados de ${row.name}?\n\n${changes}\n\nA alteração fica no histórico. Ela não marca o escritório como revisado.`,
      { title: 'Dados do escritório', confirmLabel: 'Salvar dados' },
    );
    if (!confirmed) {
      return;
    }

    this.savingContact.set(true);
    this.service.updateContact(row.id, body).subscribe({
      next: (updated) => {
        this.savingContact.set(false);
        this.rows.update((rows) => rows.map((item) => (item.id === updated.id ? updated : item)));
        this.selected.set(updated);
        this.closeContact();
        this.loadEvents(updated.id);
        this.toastr.success('Dados do escritório salvos.', updated.name);
      },
      error: (error: unknown) => {
        this.savingContact.set(false);
        this.showContactError(error);
      },
    });
  }

  private showContactError(error: unknown): void {
    const code = apiErrorCode(error);
    const message = apiErrorMessage(error);
    const mapped = code ? CONTACT_FIELD_ERRORS[code] : undefined;
    if (mapped) {
      const control = this.contactForm.controls[mapped.field];
      const text = message ?? mapped.message;
      control.setErrors({ ...(control.errors ?? {}), server: text });
      control.markAsTouched();
      this.contactError.set(text);
      return;
    }
    if (code === 'error.platform.action.invalid') {
      this.contactError.set(message ?? 'O cadastro ainda não confirmou o e-mail: os dados não podem ser alterados agora.');
      return;
    }
    const status = httpStatusOf(error);
    this.contactError.set(
      message ??
        (status === 404
          ? 'Escritório não encontrado. Atualize a lista.'
          : status === 0
            ? 'Não foi possível falar com o Taxify. Verifique sua internet.'
            : 'Não foi possível salvar os dados. Tente de novo.'),
    );
  }

  private loadEvents(id: string): void {
    this.events.set(null);
    this.eventsError.set(null);
    this.service.getEvents(id).subscribe({
      next: (events) => this.events.set(events),
      error: () => {
        this.events.set([]);
        this.eventsError.set('Não foi possível carregar o histórico.');
      },
    });
  }

  eventLabel(type: string): string {
    return PLATFORM_EVENT_LABELS[type] ?? type;
  }

  startAction(spec: PlatformActionSpec): void {
    this.closeContact();
    this.pendingAction.set(spec);
    this.actionError.set(null);
    this.withPlanControl.setValue(spec.action === 'release' && !!this.prefill());
    this.dateControl.setValue('');
    this.reasonControl.setValue('');
  }

  cancelAction(): void {
    this.pendingAction.set(null);
    this.actionError.set(null);
  }

  async confirmAction(): Promise<void> {
    const row = this.selected();
    const spec = this.pendingAction();
    if (!row || !spec || this.applying()) {
      return;
    }
    const date = this.dateControl.value.trim();
    const reason = this.reasonControl.value.trim();
    if (spec.dateRequired && !date) {
      this.actionError.set('Informe a data.');
      return;
    }
    if (date && date < this.today) {
      this.actionError.set('A data não pode ser anterior a hoje.');
      return;
    }
    if (spec.reasonRequired && !reason) {
      this.actionError.set('Informe o motivo: ele fica gravado no histórico do escritório.');
      return;
    }

    // "Vincular plano agora" (só no Liberar): confere o formulário do plano antes de qualquer confirmação.
    let plan: PlanAssignmentRequestDTO | null = null;
    const planForm = this.releasePlanForm();
    if (spec.action === 'release' && this.withPlanControl.value) {
      plan = planForm?.prepare() ?? null;
      if (!plan) {
        this.actionError.set('Complete o plano abaixo ou desligue "Vincular plano agora".');
        return;
      }
    }
    const planSummary = plan ? planForm?.summary() : null;

    const details = [
      date ? `${spec.dateLabel?.replace(/ \(.*\)$/, '')}: ${formatLocalDate(date)}` : spec.dateHint ?? '',
      planSummary
        ? `Plano: ${planSummary.planName} (versão ${planSummary.versionNumber}), ${planSummary.cycleLabel}${planSummary.cycleAmountText ? `, ${planSummary.cycleAmountText} ${planSummary.cycleAmountUnit}` : ''}`
        : '',
      reason ? `Motivo: ${reason}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    const message = `${spec.label} - ${row.name}?\n\n${spec.description}${details ? `\n\n${details}` : ''}`;
    const confirmed = await this.confirmDialog.ask(message, {
      title: spec.label,
      confirmLabel: spec.label,
      danger: spec.danger ?? false,
    });
    if (!confirmed) {
      return;
    }

    this.applying.set(true);
    this.actionError.set(null);
    this.service
      .applyAction(row.id, spec.action, {
        trialEndsOn: spec.dateField === 'trialEndsOn' && date ? date : null,
        accessUntil: spec.dateField === 'accessUntil' && date ? date : null,
        reason: reason || null,
        ...(plan ? { plan } : {}),
      })
      .subscribe({
        next: (updated) => {
          this.applying.set(false);
          this.rows.update((rows) => rows.map((item) => (item.id === updated.id ? updated : item)));
          this.selected.set(updated);
          this.pendingAction.set(null);
          if (plan) {
            this.planReload.update((value) => value + 1);
            this.prefill.set(null);
          }
          this.loadEvents(updated.id);
          this.toastr.success(`${spec.label}: ${situationText(updated)}.`, updated.name);
          // A ação pode ter sido no próprio escritório do admin: atualiza a faixa.
          this.firmAccess.reload();
        },
        error: (error: unknown) => {
          this.applying.set(false);
          const status = httpStatusOf(error);
          if (plan && planForm && apiErrorCode(error)?.startsWith('error.platform.plan.assignment.')) {
            // Erro do plano (acima do limite, versão nova, faixa...): o formulário marca o campo e mostra o texto.
            planForm.showSubmitError(error);
            return;
          }
          this.actionError.set(
            apiErrorMessage(error) ??
              (status === 404
                ? 'Escritório não encontrado. Atualize a lista.'
                : status === 0
                  ? 'Não foi possível falar com o Taxify. Verifique sua internet.'
                  : 'Não foi possível aplicar a ação. Tente de novo.'),
          );
        },
      });
  }
}
