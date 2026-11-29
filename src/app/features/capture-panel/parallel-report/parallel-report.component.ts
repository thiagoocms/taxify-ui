import { Component, computed, input, signal, TemplateRef, viewChild, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FaIconComponent, FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { faArrowsRotate, faBan, faCircleCheck, faCircleQuestion, faCircleXmark, faClock, faHourglassHalf, faMinus, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { ParallelCheckId, ParallelDayDTO, ParallelReportDTO } from '../../../core/models/capture-provider.model';
import { Button } from '../../../shared/components/button/button';
import { Table, TableColumn, TableConfig } from '../../../shared/components/table/table';
import { formatLocalDate } from '../../../shared/utils/format';
import {
  CHECK_HINTS,
  CHECK_IDS,
  CHECK_LABELS,
  checkCell,
  checkDetailText,
  checkValueText,
  DAY_RESULT_ICONS,
  DAY_RESULT_LABELS,
  DAY_RESULT_TONES,
  latestDay,
  NO_DAYS_TEXT,
  notReadyReason,
  OVERDUE_TEXT,
  REPORT_DAYS_COLLAPSED,
  streakText,
  visibleDays,
} from './parallel-report';

const COLUMN_NAMES: Record<ParallelCheckId, string> = { C1: 'C1', C2: 'C2', C3: 'C3', C4: 'C4', C5: 'C5' };

/**
 * Relatório do critério de saída do paralelo (data-alvo, sequência, verificações do dia e tabela dos dias). Só exibe o que
 * o backend mandou; o console da plataforma e o painel do escritório usam o mesmo componente.
 */
@Component({
  selector: 'app-parallel-report',
  standalone: true,
  imports: [RouterLink, FaIconComponent, Button, Table],
  templateUrl: './parallel-report.component.html',
  styleUrl: './parallel-report.component.scss',
})
export class ParallelReportComponent {
  readonly report = input.required<ParallelReportDTO>();
  /** Mostra o link para a comparação NSU × período (só no painel do escritório). */
  readonly compareLink = input(false);

  readonly showAll = signal(false);

  readonly checkIds = CHECK_IDS;
  readonly checkLabels = CHECK_LABELS;
  readonly checkHints = CHECK_HINTS;
  readonly resultLabels: Record<string, string> = DAY_RESULT_LABELS;
  readonly resultTones: Record<string, string> = DAY_RESULT_TONES;
  readonly resultIcons: Record<string, string> = DAY_RESULT_ICONS;
  readonly collapsedDays = REPORT_DAYS_COLLAPSED;
  readonly overdueText = OVERDUE_TEXT;
  readonly noDaysText = NO_DAYS_TEXT;
  readonly formatDate = formatLocalDate;
  readonly cell = checkCell;
  readonly detail = checkDetailText;
  readonly value = checkValueText;

  readonly streak = computed(() => streakText(this.report().streakDays, this.report().requiredDays));
  readonly progress = computed(() => {
    const { streakDays, requiredDays } = this.report();
    return requiredDays > 0 ? Math.min(100, Math.round((streakDays / requiredDays) * 100)) : 0;
  });
  readonly blocker = computed(() => notReadyReason(this.report()));
  readonly latest = computed(() => latestDay(this.report()));
  readonly rows = computed(() => visibleDays(this.report().days, this.showAll()));
  readonly hiddenDays = computed(() => Math.max(0, this.report().days.length - REPORT_DAYS_COLLAPSED));

  private readonly resultCell = viewChild.required<TemplateRef<unknown>>('resultCell');

  readonly columns = computed<TableColumn[]>(() => [
    { name: 'Dia', property: 'checkDate', format: (value: string) => formatLocalDate(value) },
    { name: 'Resultado', cellTemplate: this.resultCell() },
    ...CHECK_IDS.map<TableColumn>((id) => ({
      name: COLUMN_NAMES[id],
      property: 'checkDate',
      format: (_value: string, row: ParallelDayDTO) => checkCell(row, id).text,
    })),
  ]);
  readonly tableConfig: TableConfig = { headerVisible: true };

  constructor() {
    inject(FaIconLibrary).addIcons(faArrowsRotate, faBan, faCircleCheck, faCircleQuestion, faCircleXmark, faClock, faHourglassHalf, faMinus, faTriangleExclamation);
  }

  toggleAll(): void {
    this.showAll.update((value) => !value);
  }
}
