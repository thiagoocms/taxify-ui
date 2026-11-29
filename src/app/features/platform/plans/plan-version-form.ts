import { PlanPriceStatus, PlanPricingModel, PlanTierDTO, PlanVersionDTO, PlanVersionUpdateDTO } from '../../../core/models/plan-catalog.model';
import {
  deriveTierFrom,
  moneyInputText,
  parseLimitInput,
  parseMoneyInput,
  parsePercentInput,
  tiersProblem,
} from '../../../shared/utils/plan-view';

/** O que o formulário da versão guarda (textos como o usuário digitou; o corpo da API sai de `buildVersionBody`). */
export interface VersionFormValue {
  priceStatus: PlanPriceStatus;
  pricingModel: PlanPricingModel;
  monthlyAmount: string;
  /** Só o "até" (vazio = sem teto) e o valor de cada faixa: o "de" é sempre o fim da anterior mais 1. */
  tiers: { to: number | string | null; amount: string }[];
  annualEnabled: boolean;
  annualDiscount: string;
  maxCompanies: number | string | null;
  maxUsers: number | string | null;
}

export interface VersionBuildResult {
  body: PlanVersionUpdateDTO | null;
  /** Texto por campo: `monthlyAmount`, `annualDiscount`, `maxCompanies`, `maxUsers`, `tiers`, `tier.N.amount`. */
  errors: Record<string, string>;
}

const PRICE_MSG = 'Use um valor maior que zero, com até 2 casas decimais.';

/** Formulário a partir da versão gravada (rascunho). */
export function versionToFormValue(version: PlanVersionDTO | null): VersionFormValue {
  if (!version) {
    return {
      priceStatus: 'TO_DEFINE',
      pricingModel: 'FIXED',
      monthlyAmount: '',
      tiers: [],
      annualEnabled: false,
      annualDiscount: '',
      maxCompanies: null,
      maxUsers: null,
    };
  }
  return {
    priceStatus: version.priceStatus,
    pricingModel: version.pricingModel,
    monthlyAmount: moneyInputText(version.monthlyAmount),
    tiers: [...(version.tiers ?? [])]
      .sort((a, b) => a.fromCompanies - b.fromCompanies)
      .map((tier) => ({ to: tier.toCompanies, amount: moneyInputText(tier.monthlyAmount) })),
    annualEnabled: version.annualEnabled,
    annualDiscount: version.annualDiscountPercent == null ? '' : String(version.annualDiscountPercent).replace('.', ','),
    maxCompanies: version.limits?.maxCompanies ?? null,
    maxUsers: version.limits?.maxUsers ?? null,
  };
}

/**
 * Corpo do PUT da versão. Regras de forma (as de negócio são do backend): TO_DEFINE vai sem valores; FIXED com o valor
 * mensal e sem faixas; faixas com o valor de cada uma e sem valor mensal. Nada é arredondado: mais de 2 casas é erro.
 */
export function buildVersionBody(value: VersionFormValue, modules: string[]): VersionBuildResult {
  const errors: Record<string, string> = {};

  const maxCompanies = parseLimitInput(value.maxCompanies);
  if (!maxCompanies.valid) errors['maxCompanies'] = 'Use 1 ou mais (vazio = ilimitado).';
  const maxUsers = parseLimitInput(value.maxUsers);
  if (!maxUsers.valid) errors['maxUsers'] = 'Use 1 ou mais (vazio = ilimitado).';
  const discount = parsePercentInput(value.annualDiscount);
  if (!discount.valid) errors['annualDiscount'] = 'Use de 0 a 100, com até 2 casas decimais.';

  let monthlyAmount: number | null = null;
  let tiers: PlanTierDTO[] = [];

  if (value.priceStatus !== 'TO_DEFINE') {
    if (value.pricingModel === 'FIXED') {
      const money = parseMoneyInput(value.monthlyAmount);
      if (!money.valid || money.value == null) errors['monthlyAmount'] = PRICE_MSG;
      monthlyAmount = money.value;
    } else {
      const rows = value.tiers;
      const problem = tiersProblem(
        rows.map((row, index) => ({ to: index === rows.length - 1 ? (maxCompanies.value ?? null) : toNumber(row.to) })),
        maxCompanies.valid ? maxCompanies.value : null,
      );
      if (problem) errors['tiers'] = problem;
      let previousTo: number | null = null;
      tiers = rows.map((row, index) => {
        const money = parseMoneyInput(row.amount);
        if (!money.valid || money.value == null) errors[`tier.${index + 1}.amount`] = PRICE_MSG;
        const from = deriveTierFrom(previousTo, index);
        const last = index === rows.length - 1;
        const to = last ? (maxCompanies.valid ? maxCompanies.value : null) : toNumber(row.to);
        previousTo = to;
        return { fromCompanies: from, toCompanies: to, monthlyAmount: money.value };
      });
    }
  }

  if (Object.keys(errors).length) return { body: null, errors };
  return {
    errors,
    body: {
      priceStatus: value.priceStatus,
      pricingModel: value.pricingModel,
      monthlyAmount,
      tiers,
      annualEnabled: value.annualEnabled,
      annualDiscountPercent: value.annualEnabled ? discount.value : null,
      limits: { maxCompanies: maxCompanies.value, maxUsers: maxUsers.value },
      modules,
    },
  };
}

function toNumber(value: number | string | null): number | null {
  if (value == null || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}
