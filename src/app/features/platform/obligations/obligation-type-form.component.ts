import { Component, EventEmitter, inject, Input, OnInit, Output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { apiErrorCode } from '../../../core/models/api-error.model';
import {
  CATALOG_ERROR_FALLBACKS,
  CATALOG_ERRORS,
  DEFAULT_MODE_LABELS,
  DUE_RULE_LABELS,
  KIND_LABELS,
  NON_BUSINESS_LABELS,
  ObligationTypeDTO,
  PERIODICITY_LABELS,
} from '../../../core/models/obligation-catalog.model';
import { TAX_REGIME_LABELS, TaxRegime } from '../../../core/models/tax-assessment.model';
import { ObligationCatalogService } from '../../../core/services/obligation-catalog.service';
import { Button } from '../../../shared/components/button/button';
import { InputComponent, SelectOption } from '../../../shared/components/input/input';
import { SidePanel } from '../../../shared/components/side-panel/side-panel';
import { errorText } from '../../month-closing/month-closing-view';
import {
  buildTypeBody,
  EMPTY_TYPE_FORM,
  FormErrors,
  formFromType,
  ObligationTypeForm,
  validateTypeForm,
} from './obligation-type-view';

const toOptions = (labels: Record<string, string>): SelectOption[] =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

const MONTH_OPTIONS: SelectOption[] = ['', ...Array.from({ length: 12 }, (_, i) => String(i + 1))].map((value) => ({
  value,
  label: value || 'Escolha o mês',
}));

/**
 * Cadastro e edição de uma obrigação do catálogo (F-FM-03), em painel lateral. Rascunho altera no lugar; editar uma
 * confirmada cria a próxima versão em rascunho (a vigência tem de ser posterior). O servidor valida tudo; aqui só o
 * que dá para acusar antes. Nenhum prazo, fonte ou código de receita vem do código: tudo é digitado pelo Fiscal.
 */
@Component({
  selector: 'app-obligation-type-form',
  standalone: true,
  imports: [ReactiveFormsModule, Button, InputComponent, SidePanel],
  template: `
    <app-side-panel eyebrow="Catálogo de obrigações" [title]="title()" [busy]="saving()" (closed)="closed.emit()">
      @if (type?.status === 'CONFIRMED') {
        <p class="hint" role="note">
          Esta versão está confirmada e já vale para os escritórios. Salvar cria a próxima versão em rascunho; a vigência
          precisa começar depois da atual e a nova só vale depois de confirmada.
        </p>
      }
      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <div class="row">
          <div class="col-sm-5">
            <app-input label="Código" inputId="ot-code" formControlName="code" [maxLength]="40" [ariaRequired]="true"></app-input>
            @if (errors().code; as message) { <p class="field-error" role="alert">{{ message }}</p> }
          </div>
          <div class="col-sm-7">
            <app-input label="Nome" inputId="ot-name" formControlName="name" [maxLength]="120" [ariaRequired]="true"></app-input>
            @if (errors().name; as message) { <p class="field-error" role="alert">{{ message }}</p> }
          </div>
          <div class="col-sm-6">
            <app-input label="Tipo" type="select" inputId="ot-kind" formControlName="kind" [options]="kindOptions"></app-input>
          </div>
          <div class="col-sm-6">
            <app-input label="Periodicidade" type="select" inputId="ot-periodicity" formControlName="periodicity" [options]="periodicityOptions"></app-input>
          </div>
          @if (form.controls.periodicity.value === 'ANNUAL') {
            <div class="col-sm-6">
              <app-input label="Mês do ano" type="select" inputId="ot-annual" formControlName="annualMonth" [options]="monthOptions" [ariaRequired]="true"></app-input>
              @if (errors().annualMonth; as message) { <p class="field-error" role="alert">{{ message }}</p> }
            </div>
          }
        </div>

        <fieldset>
          <legend>Prazo</legend>
          <div class="row">
            <div class="col-sm-6">
              <app-input label="Regra" type="select" inputId="ot-rule" formControlName="dueRule" [options]="dueRuleOptions"></app-input>
            </div>
            @if (form.controls.dueRule.value === 'FIXED_DAY') {
              <div class="col-sm-6">
                <app-input label="Dia do mês (1 a 31)" inputId="ot-day" formControlName="dueDay" [maxLength]="2" [ariaRequired]="true"></app-input>
                @if (errors().dueDay; as message) { <p class="field-error" role="alert">{{ message }}</p> }
              </div>
            }
            @if (form.controls.dueRule.value !== 'FROM_SOURCE') {
              <div class="col-sm-6">
                <app-input label="Meses depois da competência" inputId="ot-offset" formControlName="dueMonthOffset" [maxLength]="2" [ariaRequired]="true"></app-input>
                @if (errors().dueMonthOffset; as message) { <p class="field-error" role="alert">{{ message }}</p> }
              </div>
            }
            @if (form.controls.dueRule.value === 'FIXED_DAY') {
              <div class="col-sm-6">
                <app-input label="Se o dia não for útil" type="select" inputId="ot-nonbusiness" formControlName="nonBusinessDayRule" [options]="nonBusinessOptions"></app-input>
              </div>
            }
          </div>
        </fieldset>

        <fieldset>
          <legend>A quem se aplica</legend>
          <div class="regimes" role="group" aria-label="Regimes">
            @for (regime of regimeOptions; track regime.value) {
              <label class="check">
                <input type="checkbox" [checked]="regimes().includes(regime.value)" (change)="toggleRegime(regime.value)" />
                {{ regime.label }}
              </label>
            }
          </div>
          <p class="field-help">Sem regime marcado, vale para todos.</p>
          <div class="row">
            <div class="col-sm-4"><app-input label="UF da empresa" inputId="ot-uf" formControlName="uf" [maxLength]="2"></app-input>
              @if (errors().uf; as message) { <p class="field-error" role="alert">{{ message }}</p> }</div>
            <div class="col-sm-4"><app-input label="Município (IBGE)" inputId="ot-city" formControlName="cityCode" [maxLength]="7"></app-input>
              @if (errors().cityCode; as message) { <p class="field-error" role="alert">{{ message }}</p> }</div>
            <div class="col-sm-4"><app-input label="Exige IE ativa na UF" inputId="ot-ie" formControlName="requiresStateRegistrationUf" [maxLength]="2"></app-input>
              @if (errors().requiresStateRegistrationUf; as message) { <p class="field-error" role="alert">{{ message }}</p> }</div>
            <div class="col-sm-8">
              <app-input label="Modo padrão" type="select" inputId="ot-mode" formControlName="defaultMode" [options]="modeOptions"></app-input>
            </div>
            <div class="col-sm-4"><app-input label="Código de receita" inputId="ot-revenue" formControlName="revenueCode" [maxLength]="20"></app-input></div>
          </div>
        </fieldset>

        <fieldset>
          <legend>Fonte e vigência</legend>
          <app-input label="Fonte (norma e artigo)" type="textarea" inputId="ot-source" formControlName="sourceReference" [maxLength]="500" [ariaRequired]="true"></app-input>
          @if (errors().sourceReference; as message) { <p class="field-error" role="alert">{{ message }}</p> }
          <app-input label="Link da norma (https://)" inputId="ot-url" formControlName="sourceUrl" [maxLength]="500" autocomplete="url"></app-input>
          @if (errors().sourceUrl; as message) { <p class="field-error" role="alert">{{ message }}</p> }
          <div class="row">
            <div class="col-sm-6">
              <app-input label="Vale a partir de" type="month" inputId="ot-from" formControlName="validFrom" [ariaRequired]="true"></app-input>
              @if (errors().validFrom; as message) { <p class="field-error" role="alert">{{ message }}</p> }
            </div>
            <div class="col-sm-6">
              <app-input label="Vale até (opcional)" type="month" inputId="ot-to" formControlName="validTo"></app-input>
              @if (errors().validTo; as message) { <p class="field-error" role="alert">{{ message }}</p> }
            </div>
          </div>
        </fieldset>

        @if (formError(); as message) {
          <p class="form-error" role="alert">{{ message }}</p>
        }
        <div class="actions">
          <app-button label="Cancelar" variant="text" severity="secondary" (onClick)="closed.emit()"></app-button>
          <app-button type="submit" [write]="true" [label]="saving() ? 'Salvando...' : saveLabel()" [disabled]="saving()"></app-button>
        </div>
      </form>
    </app-side-panel>
  `,
  styles: `
    .hint { font-size: 13px; padding: 8px 12px; border-left: 4px solid #b58105; background: #fffaf0; border-radius: 4px; }
    fieldset { border: 1px solid #eef1f6; border-radius: 8px; padding: 8px 12px 0; margin-bottom: 12px; }
    legend { float: none; width: auto; padding: 0 6px; margin: 0; font-size: 13px; font-weight: 600; }
    .regimes { display: flex; flex-wrap: wrap; gap: 6px 16px; margin-bottom: 4px; }
    .check { display: inline-flex; align-items: center; gap: 6px; font-size: 14px; }
    .field-help { font-size: 12px; color: #6c757d; margin: 0 0 8px; }
    .field-error, .form-error { margin: -6px 0 10px; font-size: 12px; color: #b42318; }
    .form-error { font-size: 13px; font-weight: 600; }
    .actions { display: flex; justify-content: flex-end; gap: 8px; margin: 12px 0 8px; }
  `,
})
export class ObligationTypeFormComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly service = inject(ObligationCatalogService);

  /** Sem tipo: cadastro novo. */
  @Input() type: ObligationTypeDTO | null = null;
  @Output() closed = new EventEmitter<void>();
  /** Gravou (ou o servidor recusou por estado velho): a lista relê. */
  @Output() saved = new EventEmitter<ObligationTypeDTO>();
  @Output() stale = new EventEmitter<void>();

  readonly kindOptions = toOptions(KIND_LABELS);
  readonly periodicityOptions = toOptions(PERIODICITY_LABELS);
  readonly dueRuleOptions = toOptions(DUE_RULE_LABELS);
  readonly nonBusinessOptions = toOptions(NON_BUSINESS_LABELS);
  readonly modeOptions = toOptions(DEFAULT_MODE_LABELS);
  readonly monthOptions = MONTH_OPTIONS;
  readonly regimeOptions = (Object.entries(TAX_REGIME_LABELS) as [TaxRegime, string][])
    .filter(([value]) => value !== 'OTHER')
    .map(([value, label]) => ({ value, label }));

  readonly saving = signal(false);
  readonly errors = signal<FormErrors>({});
  readonly formError = signal<string | null>(null);
  readonly regimes = signal<TaxRegime[]>([]);

  readonly form = this.fb.nonNullable.group({
    code: [''],
    name: [''],
    kind: ['DECLARATION' as ObligationTypeForm['kind']],
    periodicity: ['MONTHLY' as ObligationTypeForm['periodicity']],
    annualMonth: [''],
    dueRule: ['FIXED_DAY' as ObligationTypeForm['dueRule']],
    dueDay: [''],
    dueMonthOffset: ['1'],
    nonBusinessDayRule: ['NEXT'],
    uf: [''],
    cityCode: [''],
    requiresStateRegistrationUf: [''],
    defaultMode: ['AUTO' as ObligationTypeForm['defaultMode']],
    revenueCode: [''],
    sourceReference: [''],
    sourceUrl: [''],
    validFrom: [''],
    validTo: [''],
  });

  title(): string {
    return this.type ? `${this.type.name} (versão ${this.type.version ?? 1})` : 'Nova obrigação';
  }

  saveLabel(): string {
    return this.type?.status === 'CONFIRMED' ? 'Criar nova versão' : 'Salvar';
  }

  ngOnInit(): void {
    const initial = this.type ? formFromType(this.type) : EMPTY_TYPE_FORM;
    const { regimes, ...fields } = initial;
    this.form.setValue(fields);
    this.regimes.set(regimes);
    if (this.type) {
      this.form.controls.code.disable();
    }
  }

  toggleRegime(regime: TaxRegime): void {
    this.regimes.update((current) => (current.includes(regime) ? current.filter((r) => r !== regime) : [...current, regime]));
  }

  private current(): ObligationTypeForm {
    return { ...this.form.getRawValue(), regimes: this.regimes() };
  }

  submit(): void {
    if (this.saving()) return;
    this.formError.set(null);
    const values = this.current();
    const errors = validateTypeForm(values);
    this.errors.set(errors);
    if (Object.keys(errors).length) return;
    const body = buildTypeBody(values);
    this.saving.set(true);
    const request = this.type?.id ? this.service.platformUpdate(this.type.id, body) : this.service.platformCreate(body);
    request.subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.saved.emit(saved);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.onError(error);
      },
    });
  }

  private onError(error: unknown): void {
    const code = apiErrorCode(error);
    const message = errorText(error, CATALOG_ERROR_FALLBACKS, 'Não foi possível salvar a obrigação. Tente de novo.');
    if (code === CATALOG_ERRORS.sourceRequired) {
      this.errors.set({ sourceReference: message });
      return;
    }
    if (code === CATALOG_ERRORS.codeExists) {
      this.errors.set({ code: message });
      return;
    }
    if (code === CATALOG_ERRORS.newerExists || code === CATALOG_ERRORS.notDraft) {
      // Outra pessoa mudou o catálogo: a lista relê para mostrar o estado de agora.
      this.stale.emit();
    }
    this.formError.set(message);
  }
}
