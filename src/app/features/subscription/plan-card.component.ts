import { Component, computed, input, output } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faCheck, faCircleCheck, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import {
  PLAN_VERSION_STATUS_LABELS,
  PLAN_VISIBILITY_LABELS,
  PlanCardDTO,
  PlanCycle,
  PlanTierDTO,
} from '../../core/models/plan-catalog.model';
import { Button } from '../../shared/components/button/button';
import { formatCurrency } from '../../shared/utils/format';
import { cardPrice, isQuotedTier, limitLabel, priceStatusBadge, tierRangeLabel } from '../../shared/utils/plan-view';

/**
 * Card de um plano da vitrine (CC-RN-03): preço no ciclo escolhido ("Preço a definir" e "Preço provisório" como tais),
 * limites, módulos com o rótulo do backend, faixas e a memória de cálculo a um clique. Serve ao escritório
 * (/assinatura) e à pré-visualização do console. Os valores vêm cotados do backend.
 */
@Component({
  selector: 'app-plan-card',
  standalone: true,
  imports: [FaIconComponent, Button],
  templateUrl: './plan-card.component.html',
  styleUrl: './plan-card.component.scss',
})
export class PlanCardComponent {
  readonly card = input.required<PlanCardDTO>();
  readonly cycle = input<PlanCycle>('MONTHLY');
  readonly selected = input(false);
  /** Escritório liberado sem plano: sem limite, então a linha "cabe no seu uso" não se aplica. */
  readonly hideUsage = input(false);
  /** Mostra o botão "Escolher este plano". */
  readonly selectable = input(false);
  readonly chosen = output<PlanCardDTO>();

  readonly okIcon = faCircleCheck;
  readonly checkIcon = faCheck;
  readonly warnIcon = faTriangleExclamation;
  readonly formatCurrency = formatCurrency;
  readonly tierRangeLabel = tierRangeLabel;
  readonly visibilityLabels = PLAN_VISIBILITY_LABELS;
  readonly versionLabels = PLAN_VERSION_STATUS_LABELS;

  readonly price = computed(() => cardPrice(this.card(), this.cycle()));
  readonly badge = computed(() => priceStatusBadge(this.card().priceStatus));
  readonly showPriceBadge = computed(() => this.card().priceStatus === 'PROVISIONAL');
  readonly companiesLimit = computed(() => limitLabel(this.card().limits.maxCompanies, 'empresas'));
  readonly usersLimit = computed(() => limitLabel(this.card().limits.maxUsers, 'usuários'));
  readonly cycleFallbackNote = computed(
    () => this.cycle() === 'ANNUAL' && !this.card().annualEnabled && this.card().priceStatus !== 'TO_DEFINE',
  );

  quoted(tier: PlanTierDTO): boolean {
    return isQuotedTier(this.card(), tier);
  }

  choose(): void {
    this.chosen.emit(this.card());
  }
}
