import { Component, computed, inject, Input, OnChanges, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CATALOG_ERROR_FALLBACKS, ObligationSettingDTO, ObligationTypeDTO, SETTING_MODE_LABELS } from '../../../core/models/obligation-catalog.model';
import { MONTH_CLOSING_ERROR_FALLBACKS } from '../../../core/models/month-closing.model';
import { ObligationCatalogService } from '../../../core/services/obligation-catalog.service';
import { Button } from '../../../shared/components/button/button';
import { ConfirmDialogService } from '../../../shared/components/confirm-dialog/confirm-dialog.service';
import { InputComponent, SelectOption } from '../../../shared/components/input/input';
import { LoaderComponent } from '../../../shared/components/loader/loader';
import { toMonth } from '../../assessment/assessment-format';
import { errorText, isFeatureOff } from '../../month-closing/month-closing-view';
import { buildRemoveBody, buildSettingBody, settingRows } from './obligation-setting-view';

/**
 * Ajuste das obrigações da empresa (F-FM-04, só ADMIN): "sempre se aplica" ou "nunca se aplica" a partir de uma
 * competência, por cima do que o cadastro da empresa decide. Vale daquela competência em diante, sem mudar o que já foi
 * marcado. Com o fechamento do mês desligado para o escritório a seção não aparece.
 */
@Component({
  selector: 'app-company-obligations',
  standalone: true,
  imports: [FormsModule, Button, InputComponent, LoaderComponent],
  template: `
    @if (!featureOff()) {
      <section class="mt-4" aria-labelledby="obligations-title">
        <h6 id="obligations-title" class="section-title">Obrigações do fechamento do mês</h6>
        <p class="section-hint">
          O cadastro da empresa (regime, UF, inscrição estadual) define quais obrigações aparecem. Aqui o administrador
          força uma obrigação (sempre) ou a tira (nunca) a partir de uma competência.
        </p>
        @if (loading()) {
          <app-loader variant="inline"></app-loader>
        } @else if (loadError()) {
          <p class="error" role="alert">{{ loadError() }}
            <app-button label="Tentar de novo" variant="text" (onClick)="load()"></app-button></p>
        } @else {
          @if (!rows().length) {
            <p class="muted">Nenhum ajuste: valem as regras do cadastro.</p>
          } @else {
            <ul class="settings">
              @for (row of rows(); track row.obligationCode + row.setting.fromCompetence) {
                <li>
                  <span><strong>{{ row.name }}</strong>: {{ row.modeText.toLowerCase() }}, {{ row.fromText }}</span>
                  @if (!readonly) {
                    <app-button label="Remover" variant="text" severity="danger" [write]="true" [disabled]="saving()" (onClick)="remove(row.setting)"></app-button>
                  }
                </li>
              }
            </ul>
          }
          @if (!readonly) {
            <div class="add-row">
              <app-input size="sm" type="select" label="Obrigação" inputId="obl-code" [options]="codeOptions()" [(ngModel)]="code"></app-input>
              <app-input size="sm" type="select" label="Regra" inputId="obl-mode" [options]="modeOptions" [(ngModel)]="mode"></app-input>
              <app-input size="sm" type="month" label="A partir de" inputId="obl-from" [(ngModel)]="from"></app-input>
              <app-button label="Aplicar ajuste" variant="outlined" [write]="true" [disabled]="saving()" (onClick)="apply()"></app-button>
            </div>
            @if (formError(); as message) {
              <p class="error" role="alert">{{ message }}</p>
            }
          }
        }
      </section>
    }
  `,
  styles: `
    .section-title { font-weight: 600; margin-bottom: 0.25rem; }
    .section-hint { font-size: 0.85rem; opacity: 0.75; margin-bottom: 0.5rem; max-width: 900px; }
    .muted { opacity: 0.7; font-size: 0.9rem; }
    .error { color: #b42318; font-size: 0.85rem; }
    .settings { list-style: none; padding: 0; margin: 0 0 8px; max-width: 900px; font-size: 0.9rem; }
    .settings li { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 4px 0; border-bottom: 1px solid #eef1f6; }
    .add-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; max-width: 900px; }
    .add-row app-input { flex: 1 1 170px; }
  `,
})
export class CompanyObligationsComponent implements OnChanges {
  private readonly service = inject(ObligationCatalogService);
  private readonly confirmDialog = inject(ConfirmDialogService);

  @Input({ required: true }) companyId!: string;
  @Input() readonly = false;

  readonly modeOptions: SelectOption[] = [
    { value: '', label: 'Escolha' },
    ...(Object.keys(SETTING_MODE_LABELS) as (keyof typeof SETTING_MODE_LABELS)[]).map((value) => ({ value, label: SETTING_MODE_LABELS[value] })),
  ];

  readonly settings = signal<ObligationSettingDTO[]>([]);
  readonly catalog = signal<ObligationTypeDTO[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly formError = signal<string | null>(null);
  /** Funcionalidade desligada para o escritório: a seção some. */
  readonly featureOff = signal(false);

  readonly rows = computed(() => settingRows(this.settings(), this.catalog()));
  readonly codeOptions = computed<SelectOption[]>(() => [
    { value: '', label: 'Escolha' },
    ...this.catalog().map((type) => ({ value: type.code, label: type.name })),
  ]);

  code = '';
  mode = '';
  from = toMonth(new Date());

  ngOnChanges(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.service.confirmed().subscribe({
      next: (catalog) => {
        this.catalog.set(catalog);
        this.service.settings(this.companyId).subscribe({
          next: (settings) => {
            this.settings.set(settings);
            this.loading.set(false);
          },
          error: (error: unknown) => this.onLoadError(error),
        });
      },
      error: (error: unknown) => this.onLoadError(error),
    });
  }

  private onLoadError(error: unknown): void {
    this.loading.set(false);
    if (isFeatureOff(error)) {
      this.featureOff.set(true);
      return;
    }
    this.loadError.set(errorText(error, { ...MONTH_CLOSING_ERROR_FALLBACKS, ...CATALOG_ERROR_FALLBACKS }, 'Não foi possível abrir os ajustes de obrigações.'));
  }

  apply(): void {
    this.formError.set(null);
    const built = buildSettingBody(this.code, this.mode, this.from);
    if (!built.ok) {
      this.formError.set(built.message);
      return;
    }
    this.save(built.body, () => {
      this.code = '';
      this.mode = '';
    });
  }

  async remove(setting: ObligationSettingDTO): Promise<void> {
    const ok = await this.confirmDialog.ask(
      'Remover este ajuste? A obrigação volta a seguir as regras do cadastro a partir dessa competência.',
      { title: 'Remover ajuste', confirmLabel: 'Remover', danger: true },
    );
    if (!ok) return;
    this.save(buildRemoveBody(setting));
  }

  private save(body: Parameters<ObligationCatalogService['saveSetting']>[1], done?: () => void): void {
    this.saving.set(true);
    this.service.saveSetting(this.companyId, body).subscribe({
      next: (settings) => {
        this.settings.set(settings);
        this.saving.set(false);
        done?.();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.formError.set(errorText(error, { ...MONTH_CLOSING_ERROR_FALLBACKS, ...CATALOG_ERROR_FALLBACKS }, 'Não foi possível salvar o ajuste.'));
      },
    });
  }
}
