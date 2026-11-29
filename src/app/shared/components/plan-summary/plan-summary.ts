import { Component, input } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faCircleInfo, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { formatLocalDate } from '../../utils/format';
import { PlanSummaryView } from '../../utils/firm-plan-view';

/**
 * Resumo do plano do escritório (VP-RN-15 e VP-RN-16): plano, versão, ciclo, faixa, valor, limites com o uso, módulos
 * e a memória de cálculo a um clique. Serve ao console e a `/assinatura`; o conteúdo vem montado por
 * `summaryFromFirmPlan` e `summaryFromCurrentPlan`. Valor e memória nulos (perfil sem acesso ao valor) não aparecem.
 */
@Component({
  selector: 'app-plan-summary',
  standalone: true,
  imports: [FaIconComponent],
  templateUrl: './plan-summary.html',
  styleUrl: './plan-summary.scss',
})
export class PlanSummaryComponent {
  readonly view = input.required<PlanSummaryView>();

  readonly warnIcon = faTriangleExclamation;
  readonly infoIcon = faCircleInfo;
  readonly formatDate = formatLocalDate;
}
