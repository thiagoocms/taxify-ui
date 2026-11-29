import { Component, computed, DestroyRef, inject, OnInit, PipeTransform, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors } from '@angular/forms';
import { Router } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faCircleInfo, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import {
  IBS_CBS_SIMULATION_ERROR_MESSAGES,
  IBS_CBS_SIMULATION_ERRORS,
  IBS_CBS_SIMULATION_LIMITS,
  IbsCbsSimulationDTO,
  IbsCbsSimulationField,
  IbsCbsSimulationPeriodDTO,
} from '../../../core/models/ibs-cbs-simulation.model';
import { IbsCbsRateService } from '../../../core/services/ibs-cbs-rate.service';
import { IbsCbsSimulationService } from '../../../core/services/ibs-cbs-simulation.service';
import { ReformFeaturesService } from '../../../core/services/reform-features.service';
import { Button } from '../../../shared/components/button/button';
import { InputComponent, SelectOption } from '../../../shared/components/input/input';
import { LoaderComponent } from '../../../shared/components/loader/loader';
import { Page } from '../../../shared/components/page/page';
import {
  amountError,
  buildRequest,
  classCodeError,
  dateWithinYear,
  defaultYear,
  digitsOnly,
  maskAmountInput,
  ncmError,
  periodLabel,
  pasteAmountText,
  periodStartInYear,
  simulationErrorView,
  yearBounds,
  yearOptions,
} from './ibs-cbs-calculator-view';
import { IbsCbsSimulationResultComponent } from './ibs-cbs-simulation-result.component';

/** Erro do campo no formato que o `app-input` mostra (`server`). */
function fieldError(check: (text: string) => string | null) {
  return (control: AbstractControl): ValidationErrors | null => {
    const message = check(String(control.value ?? ''));
    return message ? { server: message } : null;
  };
}

/**
 * Calculadora de IBS/CBS (F-CA-01): simula uma operação (`POST /reform/ibs-cbs-simulations`). O usuário informa a base
 * pronta (sem IBS e CBS), o ano e o cClassTrib e/ou NCM; o backend calcula e devolve a memória. Nada é calculado
 * aqui e nada é gravado.
 */
@Component({
  selector: 'app-ibs-cbs-calculator',
  standalone: true,
  imports: [ReactiveFormsModule, FaIconComponent, Button, InputComponent, LoaderComponent, Page, IbsCbsSimulationResultComponent],
  templateUrl: './ibs-cbs-calculator.component.html',
  styleUrl: './ibs-cbs-calculator.component.scss',
})
export class IbsCbsCalculatorComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly service = inject(IbsCbsSimulationService);
  private readonly rates = inject(IbsCbsRateService);
  private readonly features = inject(ReformFeaturesService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly limits = IBS_CBS_SIMULATION_LIMITS;
  readonly infoIcon = faCircleInfo;
  readonly warnIcon = faTriangleExclamation;

  readonly amountMask: PipeTransform = { transform: (value: string) => maskAmountInput(value) };
  readonly classCodePipe: PipeTransform = { transform: (value: string) => digitsOnly(value, IBS_CBS_SIMULATION_LIMITS.classCodeLength) };
  readonly ncmPipe: PipeTransform = { transform: (value: string) => digitsOnly(value, IBS_CBS_SIMULATION_LIMITS.ncmLength) };

  readonly years = signal<SelectOption[]>(yearOptions(null));
  readonly loading = signal(false);
  readonly result = signal<IbsCbsSimulationDTO | null>(null);
  /** Falha que não é de campo (rede, 403, 5xx): a tela explica e oferece tentar de novo. */
  readonly failure = signal<string | null>(null);
  /** 400 `date.required`: as linhas do ano para o usuário escolher a data. */
  readonly periods = signal<IbsCbsSimulationPeriodDTO[]>([]);
  readonly dateRequired = computed(() => this.periods().length > 0);

  readonly form = this.fb.nonNullable.group({
    year: [''],
    amount: ['', fieldError(amountError)],
    classCode: ['', fieldError(classCodeError)],
    ncm: ['', fieldError(ncmError)],
    operationDate: [''],
  });

  readonly year = signal<string>('');
  readonly dateMin = computed(() => yearBounds(this.year()).min);
  readonly periodLabel = periodLabel;

  ngOnInit(): void {
    this.rates
      .reference()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((response) => {
        const options = yearOptions(response?.years);
        this.years.set(options);
        // O ano atual precisa existir na lista real; senão volta para o ano padrão.
        if (!options.some((option) => option.value === this.form.controls.year.value)) {
          this.form.controls.year.setValue(defaultYear(options, new Date().getFullYear()));
        }
      });
    this.form.controls.year.setValue(defaultYear(this.years(), new Date().getFullYear()));
    this.year.set(this.form.controls.year.value);

    this.form.controls.year.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((year) => {
      this.year.set(year);
      // A data e as linhas do ano pertencem ao ano anterior.
      this.form.controls.operationDate.setValue(dateWithinYear(this.form.controls.operationDate.value, year));
      this.resetPeriods();
    });
    // Os dois códigos formam uma regra só ("um dos dois"): mudar um limpa o erro do outro.
    this.form.controls.classCode.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.revalidate(this.form.controls.ncm);
      this.resetPeriods();
    });
    this.form.controls.ncm.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.revalidate(this.form.controls.classCode);
    });
  }

  /** As linhas do ano valem para o cClassTrib e o ano que as geraram: ao trocar, saem junto com o erro da data. */
  private resetPeriods(): void {
    this.periods.set([]);
    this.revalidate(this.form.controls.operationDate);
  }

  /** Refaz as regras do campo (some o erro do servidor) e avisa o app-input, que só repinta com evento de status. */
  private revalidate(control: AbstractControl): void {
    control.updateValueAndValidity({ emitEvent: false });
    control.setErrors(control.errors);
  }

  /**
   * Colagem no valor: passa pela leitura estrita ("1.000,5" = 1.000,50; "1000" = 1.000,00); mais de 2 casas ou texto
   * que não é valor fica no campo com a mensagem de valor inválido. Nunca é reinterpretado como centavos.
   */
  onAmountPaste(event: ClipboardEvent): void {
    const text = event.clipboardData?.getData('text');
    if (text == null) return;
    event.preventDefault();
    const control = this.form.controls.amount;
    control.setValue(pasteAmountText(text));
    control.markAsTouched();
  }

  submit(): void {
    if (this.loading()) return;
    this.failure.set(null);
    const value = this.form.getRawValue();
    this.form.markAllAsTouched();
    if (!value.classCode && !value.ncm) {
      this.markFields(['classCode', 'ncm'], IBS_CBS_SIMULATION_ERROR_MESSAGES[IBS_CBS_SIMULATION_ERRORS.codeRequired]);
    }
    if (this.dateRequired() && !value.operationDate) {
      this.markFields(['operationDate'], IBS_CBS_SIMULATION_ERROR_MESSAGES[IBS_CBS_SIMULATION_ERRORS.dateRequired]);
    }
    const request = buildRequest(value);
    if (!request || this.form.invalid) return;

    this.loading.set(true);
    this.result.set(null);
    this.service.simulate(request).subscribe({
      next: (simulation) => {
        this.loading.set(false);
        this.periods.set([]);
        this.result.set(simulation);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.handleError(error);
      },
    });
  }

  clear(): void {
    this.form.reset({ year: defaultYear(this.years(), new Date().getFullYear()), amount: '', classCode: '', ncm: '', operationDate: '' });
    this.periods.set([]);
    this.result.set(null);
    this.failure.set(null);
  }

  /** Escolhe a data de uma das linhas do ano (o início da vigência dentro do ano) e calcula de novo. */
  usePeriod(period: IbsCbsSimulationPeriodDTO): void {
    this.form.controls.operationDate.setValue(periodStartInYear(period, this.year()));
    this.submit();
  }

  private handleError(error: unknown): void {
    const view = simulationErrorView(error);
    switch (view.kind) {
      case 'disabled':
        // 404 de recurso desligado (CA-RN-01): o menu some e a tela volta para o início.
        this.features.reload();
        void this.router.navigate(['/home']);
        return;
      case 'dateRequired':
        this.periods.set(view.periods);
        this.markFields(view.fields, 'Informe a data da operação.');
        return;
      case 'field':
        this.markFields(view.fields, view.message);
        this.failure.set(view.fields.length ? null : view.message);
        return;
      default:
        this.failure.set(view.message);
    }
  }

  private markFields(fields: IbsCbsSimulationField[], message: string): void {
    for (const field of fields) {
      const control = this.form.controls[field];
      control.setErrors({ ...(control.errors ?? {}), server: message });
      control.markAsTouched();
    }
  }
}
