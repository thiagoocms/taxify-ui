import { Component, effect, input, output } from '@angular/core';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Button } from '../button/button';
import { InputComponent } from '../input/input';
import { DateRange, PERIOD_OPTIONS, PeriodKey } from '../../utils/period-filter';

/**
 * Linha de período das listas de notas: atalhos (Este mês, Mês anterior, Últimos 90 dias, Todo o período) e
 * "Personalizado" com as duas datas. Só apresenta e avisa: quem usa guarda o período (e a URL).
 */
@Component({
  selector: 'app-period-chips',
  standalone: true,
  imports: [FormsModule, ReactiveFormsModule, Button, InputComponent],
  templateUrl: './period-chips.component.html',
  styleUrl: './period-chips.component.scss',
})
export class PeriodChipsComponent {
  readonly period = input.required<PeriodKey>();
  /** Datas em vigor ("aaaa-mm-dd"); preenchem os campos do personalizado. */
  readonly from = input('');
  readonly to = input('');
  readonly loading = input(false);
  readonly error = input<string | null>(null);
  readonly ariaLabel = input('Período de emissão');
  readonly fromLabel = input('Emissão de');
  readonly toLabel = input('Emissão até');

  readonly periodChange = output<PeriodKey>();
  readonly rangeApply = output<DateRange>();

  protected readonly options = PERIOD_OPTIONS;
  protected readonly fromControl = new FormControl('', { nonNullable: true });
  protected readonly toControl = new FormControl('', { nonNullable: true });

  constructor() {
    effect(() => {
      this.fromControl.setValue(this.from(), { emitEvent: false });
      this.toControl.setValue(this.to(), { emitEvent: false });
    });
  }

  protected apply(): void {
    this.rangeApply.emit({ inicio: this.fromControl.value, fim: this.toControl.value });
  }
}
