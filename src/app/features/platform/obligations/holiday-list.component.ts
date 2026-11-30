import { Component, computed, inject, OnInit, signal, TemplateRef, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faCalendarDays, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { ToastrService } from 'ngx-toastr';
import { apiErrorCode } from '../../../core/models/api-error.model';
import {
  CATALOG_ERRORS,
  CATALOG_ERROR_FALLBACKS,
  HOLIDAY_SCOPE_LABELS,
  HolidayDTO,
  HolidayScope,
} from '../../../core/models/obligation-catalog.model';
import { ObligationCatalogService } from '../../../core/services/obligation-catalog.service';
import { Button } from '../../../shared/components/button/button';
import { ConfirmDialogService } from '../../../shared/components/confirm-dialog/confirm-dialog.service';
import { InputComponent, SelectOption } from '../../../shared/components/input/input';
import { LoaderComponent } from '../../../shared/components/loader/loader';
import { Page, PageButton } from '../../../shared/components/page/page';
import { SidePanel } from '../../../shared/components/side-panel/side-panel';
import { Table, TableColumn, TableConfig } from '../../../shared/components/table/table';
import { formatLocalDate } from '../../../shared/utils/format';
import { errorText } from '../../month-closing/month-closing-view';
import {
  buildHolidayBody,
  EMPTY_HOLIDAY_FORM,
  emptyYearText,
  HolidayFormErrors,
  scopeText,
  sortHolidays,
  validateHolidayForm,
} from './holiday-view';

/**
 * Console da plataforma: feriados por ano (F-FM-03). Sem feriado cadastrado no ano do prazo, o painel avisa que o
 * prazo considera só fim de semana. Dado público (calendário), mantido pela CS Hub uma vez por ano.
 */
@Component({
  selector: 'app-holiday-list',
  standalone: true,
  imports: [ReactiveFormsModule, FaIconComponent, Button, InputComponent, LoaderComponent, Page, SidePanel, Table],
  template: `
    <app-page
      helpId="plataforma"
      pageTitle="Feriados do calendário"
      pageDescription="Nacionais, estaduais e municipais usados no prazo das obrigações. Sem feriado no ano, o prazo considera só fim de semana."
      [pageButtons]="pageButtons()"
    >
      <div class="year-nav" role="group" aria-label="Ano dos feriados">
        <button type="button" class="nav-btn" aria-label="Ano anterior" (click)="shiftYear(-1)">&lsaquo;</button>
        <strong class="year">{{ year() }}</strong>
        <button type="button" class="nav-btn" aria-label="Próximo ano" (click)="shiftYear(1)">&rsaquo;</button>
      </div>

      @if (loadError()) {
        <div class="empty-hero" role="alert">
          <fa-icon [icon]="warnIcon" class="empty-hero-icon" aria-hidden="true"></fa-icon>
          <h6>Não foi possível abrir os feriados</h6>
          <p>{{ loadError() }}</p>
          <app-button class="mt-3" label="Tentar de novo" variant="outlined" (onClick)="load()"></app-button>
        </div>
      } @else if (loading() && !loaded()) {
        <app-loader message="Carregando os feriados..."></app-loader>
      } @else if (loaded() && !rows().length) {
        <div class="empty-hero">
          <fa-icon [icon]="emptyIcon" class="empty-hero-icon" aria-hidden="true"></fa-icon>
          <h6>Nenhum feriado em {{ year() }}</h6>
          <p>{{ emptyText() }}</p>
        </div>
      } @else if (loaded()) {
        <div class="table-wrapper" [class.is-loading]="loading()">
          <app-table [columns]="columns()" [data]="rows()" [config]="tableConfig"></app-table>
          @if (loading()) {
            <app-loader variant="overlay" message="Atualizando..."></app-loader>
          }
        </div>
      }
    </app-page>

    @if (adding()) {
      <app-side-panel eyebrow="Feriados" [title]="'Novo feriado de ' + year()" [busy]="saving()" (closed)="closeForm()">
        <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <app-input label="Data" type="date" inputId="hol-date" formControlName="date" [ariaRequired]="true"></app-input>
          @if (errors().date; as message) { <p class="field-error" role="alert">{{ message }}</p> }
          <app-input label="Nome" inputId="hol-name" formControlName="name" [maxLength]="120" [ariaRequired]="true"></app-input>
          @if (errors().name; as message) { <p class="field-error" role="alert">{{ message }}</p> }
          <app-input label="Escopo" type="select" inputId="hol-scope" formControlName="scope" [options]="scopeOptions"></app-input>
          @if (form.controls.scope.value === 'UF') {
            <app-input label="UF" inputId="hol-uf" formControlName="uf" [maxLength]="2" [ariaRequired]="true"></app-input>
            @if (errors().uf; as message) { <p class="field-error" role="alert">{{ message }}</p> }
          }
          @if (form.controls.scope.value === 'CITY') {
            <app-input label="Município (código IBGE, 7 dígitos)" inputId="hol-city" formControlName="cityCode" [maxLength]="7" [ariaRequired]="true"></app-input>
            @if (errors().cityCode; as message) { <p class="field-error" role="alert">{{ message }}</p> }
          }
          <app-input label="Fonte (ato oficial)" inputId="hol-source" formControlName="sourceReference" [maxLength]="500"></app-input>
          @if (formError(); as message) { <p class="form-error" role="alert">{{ message }}</p> }
          <div class="actions">
            <app-button label="Cancelar" variant="text" severity="secondary" (onClick)="closeForm()"></app-button>
            <app-button type="submit" [write]="true" [label]="saving() ? 'Salvando...' : 'Salvar'" [disabled]="saving()"></app-button>
          </div>
        </form>
      </app-side-panel>
    }

    <ng-template #actionsCell let-row="row">
      <app-button label="Excluir" variant="text" severity="danger" [write]="true" (onClick)="remove(row)"></app-button>
    </ng-template>
  `,
  styles: `
    .year-nav { display: inline-flex; align-items: center; gap: 12px; margin-bottom: 14px; }
    .year { font-size: 18px; font-variant-numeric: tabular-nums; min-width: 56px; text-align: center; }
    .nav-btn { width: 32px; height: 32px; border: 1px solid #dde1ea; border-radius: 50%; background: #fff; font-size: 18px; line-height: 1; }
    .nav-btn:hover { border-color: var(--color-primary); color: var(--color-primary); }
    .empty-hero { display: flex; flex-direction: column; align-items: center; text-align: center; padding: 48px 16px; border: 1px dashed #dde1ea; border-radius: var(--border-radius); }
    .empty-hero h6 { margin: 12px 0 4px; font-weight: 600; }
    .empty-hero p { margin: 0; font-size: 14px; color: #6c757d; max-width: 440px; }
    .empty-hero-icon { font-size: 32px; color: #c3cad8; }
    .table-wrapper { overflow-x: auto; }
    .field-error, .form-error { margin: -6px 0 10px; font-size: 12px; color: #b42318; }
    .form-error { font-size: 13px; font-weight: 600; }
    .actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px; }
  `,
})
export class HolidayListComponent implements OnInit {
  private readonly service = inject(ObligationCatalogService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly toastr = inject(ToastrService);
  private readonly fb = inject(FormBuilder);

  readonly warnIcon = faTriangleExclamation;
  readonly emptyIcon = faCalendarDays;
  readonly scopeOptions: SelectOption[] = (Object.keys(HOLIDAY_SCOPE_LABELS) as HolidayScope[]).map((value) => ({
    value,
    label: HOLIDAY_SCOPE_LABELS[value],
  }));

  readonly year = signal(new Date().getFullYear());
  readonly holidays = signal<HolidayDTO[]>([]);
  readonly loading = signal(false);
  readonly loaded = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly adding = signal(false);
  readonly saving = signal(false);
  readonly errors = signal<HolidayFormErrors>({});
  readonly formError = signal<string | null>(null);

  readonly rows = computed(() => sortHolidays(this.holidays()));
  readonly emptyText = computed(() => emptyYearText(this.year()));
  readonly pageButtons = computed<PageButton[]>(() => [
    { label: 'Novo feriado', icon: 'plus', write: true, handler: () => this.openForm() },
  ]);

  readonly form = this.fb.nonNullable.group({
    date: [''],
    scope: ['NATIONAL' as HolidayScope],
    uf: [''],
    cityCode: [''],
    name: [''],
    sourceReference: [''],
  });

  private readonly actionsCell = viewChild.required<TemplateRef<unknown>>('actionsCell');
  readonly columns = computed<TableColumn[]>(() => [
    { name: 'Data', property: 'date', format: (value: string) => formatLocalDate(value), width: '120px' },
    { name: 'Feriado', property: 'name' },
    { name: 'Escopo', property: 'scope', format: (_value: string, row: HolidayDTO) => scopeText(row), width: '180px' },
    { name: 'Fonte', property: 'sourceReference', format: (value: string | null) => value || '—' },
    { name: 'Ações', cellTemplate: this.actionsCell(), headerClass: 'justify-content-end', width: '110px' },
  ]);
  readonly tableConfig: TableConfig = { headerVisible: true, actions: [] };

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.service.holidays(this.year()).subscribe({
      next: (holidays) => {
        this.holidays.set(holidays);
        this.loading.set(false);
        this.loaded.set(true);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.loadError.set(errorText(error, CATALOG_ERROR_FALLBACKS, 'Não foi possível abrir os feriados.'));
      },
    });
  }

  shiftYear(delta: number): void {
    this.year.update((year) => year + delta);
    this.holidays.set([]);
    this.loaded.set(false);
    this.load();
  }

  openForm(): void {
    this.form.reset({ ...EMPTY_HOLIDAY_FORM, date: `${this.year()}-01-01` });
    this.errors.set({});
    this.formError.set(null);
    this.adding.set(true);
  }

  closeForm(): void {
    this.adding.set(false);
  }

  submit(): void {
    if (this.saving()) return;
    this.formError.set(null);
    const values = this.form.getRawValue();
    const errors = validateHolidayForm(values, this.year());
    this.errors.set(errors);
    if (Object.keys(errors).length) return;
    this.saving.set(true);
    this.service.createHoliday(buildHolidayBody(values)).subscribe({
      next: () => {
        this.saving.set(false);
        this.adding.set(false);
        this.toastr.success('Feriado cadastrado.', 'Feriados');
        this.load();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        const code = apiErrorCode(error);
        const message = errorText(error, CATALOG_ERROR_FALLBACKS, 'Não foi possível cadastrar o feriado.');
        if (code === CATALOG_ERRORS.holidayDuplicate) this.errors.set({ date: message });
        else this.formError.set(message);
      },
    });
  }

  async remove(holiday: HolidayDTO): Promise<void> {
    const ok = await this.confirmDialog.ask(
      `Excluir o feriado "${holiday.name}" de ${formatLocalDate(holiday.date)}? Os prazos que caem perto dele passam a ser calculados sem ele.`,
      { title: 'Excluir feriado', confirmLabel: 'Excluir', danger: true },
    );
    if (!ok) return;
    this.service.deleteHoliday(holiday.id).subscribe({
      next: () => {
        this.toastr.success('Feriado excluído.', 'Feriados');
        this.load();
      },
      error: (error: unknown) => {
        this.toastr.warning(errorText(error, CATALOG_ERROR_FALLBACKS, 'Não foi possível excluir o feriado.'), 'Feriados');
        this.load();
      },
    });
  }
}
