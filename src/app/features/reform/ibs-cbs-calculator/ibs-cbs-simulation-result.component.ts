import { AfterViewInit, Component, ElementRef, Input, OnChanges, signal, viewChild } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faCircleExclamation, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { IBS_CBS_RATE_STATUS_LABELS } from '../../../core/models/ibs-cbs-rate.model';
import {
  CLASS_CODE_SITUATION_LABELS,
  IBS_CBS_TAX_LABELS,
  IbsCbsSimulationDTO,
  NCM_SITUATION_LABELS,
  TABLE_SITUATION_LABELS,
} from '../../../core/models/ibs-cbs-simulation.model';
import { Button } from '../../../shared/components/button/button';
import { Table, TableColumn, TableConfig } from '../../../shared/components/table/table';
import {
  formatCalculatedAt,
  formatDay,
  formatMoney,
  formatRate4,
  httpsLink,
  memoryText,
  reasonTexts,
  resultBadge,
  ResultBadge,
  splitWarnings,
} from './ibs-cbs-calculator-view';

/**
 * Resultado de uma simulação (F-CA-01): selo Oficial/Referência, totais, tabela por tributo, memória de cálculo com
 * "Copiar memória", avisos e, sem cálculo, o motivo em destaque. Só exibe o que o backend devolveu.
 */
@Component({
  selector: 'app-ibs-cbs-simulation-result',
  standalone: true,
  imports: [FaIconComponent, Button, Table],
  templateUrl: './ibs-cbs-simulation-result.component.html',
  styleUrl: './ibs-cbs-simulation-result.component.scss',
})
export class IbsCbsSimulationResultComponent implements OnChanges, AfterViewInit {
  @Input({ required: true }) simulation!: IbsCbsSimulationDTO;

  private readonly title = viewChild<ElementRef<HTMLElement>>('title');

  readonly copyState = signal<'idle' | 'done' | 'failed'>('idle');
  readonly warnIcon = faTriangleExclamation;
  readonly errorIcon = faCircleExclamation;

  readonly rateStatusLabels: Record<string, string> = IBS_CBS_RATE_STATUS_LABELS;
  readonly classSituationLabels: Record<string, string> = CLASS_CODE_SITUATION_LABELS;
  readonly ncmSituationLabels: Record<string, string> = NCM_SITUATION_LABELS;
  readonly tableSituationLabels: Record<string, string> = TABLE_SITUATION_LABELS;

  readonly money = formatMoney;
  readonly rate4 = formatRate4;
  readonly day = formatDay;
  readonly link = httpsLink;

  readonly taxColumns: TableColumn[] = [
    { name: 'Tributo', property: 'tax', format: (tax: string) => (IBS_CBS_TAX_LABELS as Record<string, string>)[tax] ?? tax },
    { name: 'Base', property: 'base', format: formatMoney, cellClass: 'num' },
    { name: 'Alíquota do ano', property: 'nominalRate', format: formatRate4, cellClass: 'num' },
    { name: 'Redução', property: 'reduction', format: formatRate4, cellClass: 'num' },
    { name: 'Alíquota efetiva', property: 'effectiveRate', format: formatRate4, cellClass: 'num' },
    { name: 'Valor', property: 'amount', format: formatMoney, cellClass: 'num amount-cell' },
  ];
  readonly taxConfig: TableConfig = { headerVisible: true };

  badge: ResultBadge | null = null;
  reasons: string[] = [];
  warnings: { main: string[]; footnote: string | null } = { main: [], footnote: null };
  calculatedAt = '—';

  ngOnChanges(): void {
    this.badge = resultBadge(this.simulation);
    this.reasons = this.simulation.outcome === 'NOT_CALCULATED' ? reasonTexts(this.simulation) : [];
    this.warnings = splitWarnings(this.simulation);
    this.calculatedAt = formatCalculatedAt(this.simulation.calculatedAt);
    this.copyState.set('idle');
  }

  /** O foco vai para o título do resultado: teclado e leitor de tela chegam no que acabou de ser calculado. */
  ngAfterViewInit(): void {
    this.title()?.nativeElement.focus();
  }

  copyMemory(): void {
    navigator.clipboard.writeText(memoryText(this.simulation)).then(
      () => this.copyState.set('done'),
      () => this.copyState.set('failed'),
    );
  }
}
