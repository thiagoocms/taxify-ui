import { apiErrorBody, apiErrorCode, apiErrorMessage } from '../../core/models/api-error.model';
import {
  FirmPlanDTO,
  FirmPlanRowDTO,
  PLAN_ASSIGNMENT_ERRORS,
  PLAN_ASSIGNMENT_FALLBACKS,
  PLAN_DIRECTION_LABELS,
  PLAN_KIND_LABELS,
  PlanAssignmentDTO,
  PlanAssignmentRequestDTO,
  PlanOverLimitDTO,
  PlanQuoteResponseDTO,
  TierRangeDTO,
} from '../../core/models/firm-plan.model';
import { CurrentPlanDTO, PLAN_CYCLE_LABELS, PlanCycle } from '../../core/models/plan-catalog.model';
import { formatCurrency, formatLocalDate } from './format';
import { usageText } from './plan-limit';
import { tierRangeLabel } from './plan-view';

/**
 * Funções puras de exibição do vínculo escritório-plano (spec 2026-11-29 vínculo escritório-plano). Os valores, a
 * faixa e a memória de cálculo vêm prontos do backend; aqui só se formata e se monta o corpo do pedido.
 */

// ----------------------------------------------------------------- Datas --

/** Soma dias a uma data aaaa-mm-dd (sem fuso: conta em UTC e volta como texto). */
export function addDaysIso(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/**
 * Janela do início comercial (VP-RN-06): primeiro vínculo de hoje − 365 dias a hoje + 60; troca de
 * max(hoje, início do atual) a hoje + 60. O backend decide; o mínimo/máximo só guia o campo.
 */
export function startsOnRange(today: string, currentStartsOn: string | null): { min: string; max: string } {
  const max = addDaysIso(today, 60);
  if (!currentStartsOn) return { min: addDaysIso(today, -365), max };
  return { min: currentStartsOn > today ? currentStartsOn : today, max };
}

// ---------------------------------------------------------- Resumo (tela) --

export interface PlanSummaryView {
  planName: string;
  versionNumber: number;
  provisional: boolean;
  cycleLabel: string;
  startsOn: string;
  /** "51 a 100 empresas" quando o plano é por faixa. */
  tierText: string | null;
  /** Nulos = o perfil não vê o valor. */
  cycleAmountText: string | null;
  cycleAmountUnit: string;
  monthlyEquivalentText: string | null;
  limits: { label: string; text: string }[];
  /** Acima do limite (VP-RN-10) e faixa divergente (VP-RN-14), já em frase. */
  overLimitText: string | null;
  tierMismatchText: string | null;
  modules: string[];
  memory: string[];
}

const cycleUnit = (cycle: PlanCycle): string => (cycle === 'ANNUAL' ? 'por ano' : 'por mês');

/** "Seu uso agora está na faixa 51 a 100. A CS Hub vai ajustar o valor." */
export function tierMismatchText(
  mismatch: { from: number; to: number | null; monthlyAmount: number | null } | null,
  showAmount: boolean,
): string | null {
  if (!mismatch) return null;
  const range = mismatch.to == null ? `${mismatch.from} ou mais` : `${mismatch.from} a ${mismatch.to}`;
  const amount = showAmount && mismatch.monthlyAmount != null ? ` (${formatCurrency(mismatch.monthlyAmount)} por mês)` : '';
  return `Seu uso agora está na faixa ${range}${amount}. A CS Hub vai ajustar o valor.`;
}

/**
 * "Seu escritório tem 34 empresas em uso e o plano Fixo Maior permite 30. …" - a frase depende da chave dos limites:
 * desligada, os novos cadastros só ficam bloqueados quando a CS Hub ativar os limites.
 */
export function overLimitSentence(
  planName: string,
  usage: { companiesInUse: number; usersInUse: number },
  limits: { maxCompanies: number | null; maxUsers: number | null },
  over: { companies: boolean; users: boolean },
  enforced: boolean,
): string | null {
  const items: string[] = [];
  if (over.companies && limits.maxCompanies != null) {
    items.push(`${usage.companiesInUse} empresas em uso e o plano ${planName} permite ${limits.maxCompanies}`);
  }
  if (over.users && limits.maxUsers != null) {
    items.push(`${usage.usersInUse} usuários em uso e o plano ${planName} permite ${limits.maxUsers}`);
  }
  if (!items.length) return null;
  const head = items.map((item) => `Seu escritório tem ${item}.`).join(' ');
  return enforced
    ? `${head} Novos cadastros ficam bloqueados até ficar abaixo do limite.`
    : `${head} A partir de quando a CS Hub ativar os limites, novos cadastros ficam bloqueados até ficar abaixo do limite.`;
}

function summaryBase(
  planName: string,
  versionNumber: number,
  provisional: boolean,
  cycle: PlanCycle,
  startsOn: string,
  tier: TierRangeDTO | null,
  limits: { maxCompanies: number | null; maxUsers: number | null },
  usage: { companiesInUse: number; usersInUse: number },
): Omit<PlanSummaryView, 'cycleAmountText' | 'monthlyEquivalentText' | 'overLimitText' | 'tierMismatchText' | 'modules' | 'memory'> {
  return {
    planName,
    versionNumber,
    provisional,
    cycleLabel: PLAN_CYCLE_LABELS[cycle],
    startsOn,
    tierText: tier ? tierRangeLabel(tier.from, tier.to) : null,
    cycleAmountUnit: cycleUnit(cycle),
    limits: [
      { label: 'Empresas', text: usageText(usage.companiesInUse, limits.maxCompanies, 'empresas') },
      { label: 'Usuários', text: usageText(usage.usersInUse, limits.maxUsers, 'usuários') },
    ],
  };
}

/** Resumo do console (vínculo atual do escritório) a partir de `GET …/plan`. */
export function summaryFromFirmPlan(plan: FirmPlanDTO): PlanSummaryView | null {
  const a = plan.current;
  if (!a) return null;
  const name = a.currentPlanName ?? a.planName;
  return {
    ...summaryBase(name, a.versionNumber, a.priceStatus === 'PROVISIONAL', a.cycle, a.startsOn, a.tier, a.limits, plan.usage),
    cycleAmountText: formatCurrency(a.cycleAmount),
    monthlyEquivalentText: a.cycle === 'ANNUAL' ? formatCurrency(a.cycleAmount / 12) : null,
    overLimitText: overLimitSentence(name, plan.usage, a.limits, plan.overLimit, plan.limitsEnforced),
    tierMismatchText: tierMismatchText(plan.tierMismatch, true),
    modules: a.modules.map((module) => module.label),
    memory: a.memory,
  };
}

/** Resumo do escritório em `/assinatura`: valor e memória nulos (perfil que não é ADMIN) não aparecem. */
export function summaryFromCurrentPlan(plan: CurrentPlanDTO): PlanSummaryView {
  const showAmount = plan.cycleAmount != null;
  return {
    ...summaryBase(plan.planName, plan.versionNumber, plan.priceStatus === 'PROVISIONAL', plan.cycle, plan.startsOn, plan.tier, plan.limits, plan.usage),
    cycleAmountText: showAmount ? formatCurrency(plan.cycleAmount) : null,
    monthlyEquivalentText: plan.cycle === 'ANNUAL' && plan.monthlyEquivalent != null ? formatCurrency(plan.monthlyEquivalent) : null,
    overLimitText: overLimitSentence(plan.planName, plan.usage, plan.limits, plan.overLimit, plan.limitsEnforced),
    tierMismatchText: tierMismatchText(plan.tierMismatch, showAmount),
    modules: plan.modules.map((module) => module.label),
    memory: showAmount ? (plan.memory ?? []) : [],
  };
}

/** Resumo da cotação (antes de gravar): o aviso de acima do limite é o da confirmação (VP-RN-10). */
export function summaryFromQuote(response: PlanQuoteResponseDTO): PlanSummaryView {
  const a = response.quote;
  const usage = { companiesInUse: a.companiesCounted, usersInUse: a.usersCounted };
  const over = response.warnings.overLimit;
  return {
    ...summaryBase(a.planName, a.versionNumber, a.priceStatus === 'PROVISIONAL', a.cycle, a.startsOn, a.tier, a.limits, usage),
    cycleAmountText: formatCurrency(a.cycleAmount),
    monthlyEquivalentText: a.cycle === 'ANNUAL' ? formatCurrency(a.cycleAmount / 12) : null,
    overLimitText: over ? overLimitWarningText(over) : null,
    tierMismatchText: null,
    modules: a.modules.map((module) => module.label),
    memory: a.memory,
  };
}

// ------------------------------------------------------------- Histórico --

/** "Troca de plano · valor sobe". */
export function assignmentKindText(a: Pick<PlanAssignmentDTO, 'kind' | 'direction'>): string {
  const kind = PLAN_KIND_LABELS[a.kind] ?? a.kind;
  return a.direction ? `${kind} · ${PLAN_DIRECTION_LABELS[a.direction]}` : kind;
}

/** Período comercial: "desde 01/11/2026" (atual), "01/11/2026 a 14/12/2026" ou "Substituído antes de começar". */
export function assignmentPeriodText(a: Pick<PlanAssignmentDTO, 'startsOn' | 'endsOn' | 'endedAt'>): string {
  if (!a.endedAt && !a.endsOn) return `desde ${formatLocalDate(a.startsOn)}`;
  if (a.endsOn && a.endsOn < a.startsOn) return 'Substituído antes de começar';
  return `${formatLocalDate(a.startsOn)} a ${formatLocalDate(a.endsOn)}`;
}

// ------------------------------------------------------------------ Lista --

/** Coluna "Plano" da lista: "Fixo Teste · Mensal" ou "Sem plano"; acima do limite vira selo. */
export function firmPlanCell(plan: FirmPlanRowDTO | null | undefined, exempt: boolean): { text: string; overLimit: boolean } {
  if (exempt) return { text: 'Isento', overLimit: false };
  if (!plan) return { text: 'Sem plano', overLimit: false };
  return { text: `${plan.planName} · ${PLAN_CYCLE_LABELS[plan.cycle]}`, overLimit: plan.overLimit };
}

/**
 * Escritório que só ganha plano junto com "Liberar" (VP-RN-02): em teste ou bloqueado por outro motivo que não a
 * decisão manual. ACTIVE e PAST_DUE vinculam pelo `PUT`; suspenso, cancelado e isento não vinculam.
 */
export function assignsOnRelease(row: { status: string; reason: string | null; exempt: boolean }): boolean {
  if (row.exempt) return false;
  return row.status === 'TRIAL' || (row.status === 'BLOCKED' && row.reason !== 'MANUAL');
}

/** Motivo do botão "Vincular plano" desabilitado. */
export function notAssignableText(reason: string | null): string {
  return (reason && PLAN_ASSIGNMENT_FALLBACKS[reason]) || 'Este escritório não pode ter plano agora.';
}

// ---------------------------------------------------------- Filtro na URL --

interface ParamReader {
  get(name: string): string | null;
}

export interface FirmListFilter {
  q: string;
  status: string;
  unreviewed: boolean;
  /** '' (todos), `NONE`, `ANY` ou o id de um plano. */
  plan: string;
  page: number;
}

export const DEFAULT_FIRM_FILTER: FirmListFilter = { q: '', status: '', unreviewed: false, plan: '', page: 0 };

const FIRM_STATUSES = ['TRIAL', 'ACTIVE', 'BLOCKED', 'SUSPENDED', 'CANCELED', 'PENDING_VERIFICATION'];

/** Restaura o filtro dos escritórios pela URL; valor desconhecido usa o padrão e a página começa em 0. */
export function firmFilterFromParams(params: ParamReader): FirmListFilter {
  const status = params.get('situacao') ?? '';
  const plan = (params.get('plano') ?? '').trim();
  const page = Number(params.get('pagina'));
  return {
    q: (params.get('busca') ?? '').trim(),
    status: FIRM_STATUSES.includes(status) ? status : '',
    unreviewed: params.get('naoRevisados') === '1',
    plan: /^[\w-]{1,64}$/.test(plan) ? plan : '',
    page: Number.isInteger(page) && page > 0 ? page : 0,
  };
}

/** Parâmetros da URL (nulo = sai da URL). `page` na URL é por pessoa; na API começa em 0. */
export function firmFilterToParams(filter: FirmListFilter): Record<string, string | null> {
  return {
    busca: filter.q || null,
    situacao: filter.status || null,
    naoRevisados: filter.unreviewed ? '1' : null,
    plano: filter.plan || null,
    pagina: filter.page > 0 ? String(filter.page) : null,
  };
}

/**
 * Parâmetros de "Liberar com este plano" (VP-RN-17): abrem o Gerenciar do escritório do pedido com o formulário
 * preenchido. A busca pelo nome garante que o escritório está na lista; os parâmetros saem da URL depois de lidos.
 */
export function releaseWithPlanQuery(request: {
  id: string;
  firmId: string;
  firmName: string;
  planId?: string | null;
  planVersionId?: string | null;
  planVersionNumber?: number | null;
  quotedAmount?: number | null;
  planName: string | null;
  cycle: PlanCycle | null;
}): Record<string, string> {
  const query: Record<string, string> = { busca: request.firmName, abrir: request.firmId, pedido: request.id };
  if (request.planId) query['planoPedido'] = request.planId;
  if (request.planVersionId) query['versaoPedidoId'] = request.planVersionId;
  if (request.planVersionNumber != null) query['versaoPedido'] = String(request.planVersionNumber);
  if (request.quotedAmount != null) query['valorPedido'] = String(request.quotedAmount);
  if (request.cycle) query['cicloPedido'] = request.cycle;
  return query;
}

// ----------------------------------------------------------------- Pedido --

export interface AssignmentFormValue {
  planId: string;
  planVersionId: string;
  cycle: PlanCycle;
  tierFromCompanies: string | number | null;
  startsOn: string;
  note: string;
  reason: string;
}

export interface AssignmentContext {
  expectedCurrentAssignmentId: string | null;
  contactRequestId?: string | null;
  acknowledgeOverLimit: boolean;
}

/** Corpo do `quote` e do `PUT`: texto vazio vira ausente; faixa vazia = a calculada. */
export function buildAssignmentRequest(value: AssignmentFormValue, context: AssignmentContext): PlanAssignmentRequestDTO {
  const tier = value.tierFromCompanies === '' || value.tierFromCompanies == null ? null : Number(value.tierFromCompanies);
  const note = value.note.trim();
  const reason = value.reason.trim();
  return {
    planId: value.planId,
    planVersionId: value.planVersionId,
    cycle: value.cycle,
    tierFromCompanies: tier,
    startsOn: value.startsOn,
    note: note || null,
    reason: reason || null,
    contactRequestId: context.contactRequestId ?? null,
    expectedCurrentAssignmentId: context.expectedCurrentAssignmentId,
    acknowledgeOverLimit: context.acknowledgeOverLimit,
  };
}

// ------------------------------------------------------------------ Erros --

/** "O escritório tem 34 empresas em uso e o plano permite 30. Nada será apagado; …" (VP-RN-10). */
export function overLimitWarningText(o: PlanOverLimitDTO): string {
  const parts: string[] = [];
  if (o.maxCompanies != null && o.companiesInUse > o.maxCompanies) {
    parts.push(`${o.companiesInUse} empresas em uso e o plano permite ${o.maxCompanies}`);
  }
  if (o.maxUsers != null && o.usersInUse > o.maxUsers) {
    parts.push(`${o.usersInUse} usuários em uso e o plano permite ${o.maxUsers}`);
  }
  const head = parts.length ? `O escritório tem ${parts.join('; ')}.` : 'O escritório passa do limite deste plano.';
  return `${head} Nada será apagado; novos cadastros ficam bloqueados até o uso ficar abaixo do limite ou o plano mudar.`;
}

function numberExtra(body: Record<string, unknown> | null, key: string): number | null {
  const value = body?.[key];
  return typeof value === 'number' ? value : null;
}

/** Texto do erro do vínculo: a `message` da API vence; senão o de reserva por code, com os extras do topo do corpo. */
export function assignmentErrorText(error: unknown, fallback = 'Não foi possível concluir. Tente de novo.'): string {
  const message = apiErrorMessage(error);
  if (message) return message;
  const code = apiErrorCode(error);
  const body = apiErrorBody(error);
  if (code === PLAN_ASSIGNMENT_ERRORS.tierBelowUsage) {
    const from = numberExtra(body, 'calculatedTierFrom');
    const to = numberExtra(body, 'calculatedTierTo');
    const n = numberExtra(body, 'companiesInUse');
    if (from != null && n != null) {
      return `O escritório tem ${n} empresas em uso: a faixa mínima é ${tierRangeLabel(from, to)}.`;
    }
  }
  if (code === PLAN_ASSIGNMENT_ERRORS.startInvalid) {
    const min = typeof body?.['minDate'] === 'string' ? (body['minDate'] as string) : null;
    const max = typeof body?.['maxDate'] === 'string' ? (body['maxDate'] as string) : null;
    if (min && max) return `Informe um início entre ${formatLocalDate(min)} e ${formatLocalDate(max)}.`;
  }
  return (code && PLAN_ASSIGNMENT_FALLBACKS[code]) || fallback;
}
