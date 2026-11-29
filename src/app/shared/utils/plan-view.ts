import {
  apiErrorBody,
  apiErrorCode,
  apiErrorMessage,
} from '../../core/models/api-error.model';
import {
  PLAN_ERROR_FALLBACKS,
  PLAN_PRICE_STATUS_LABELS,
  PLAN_PRICING_MODEL_LABELS,
  PLAN_VERSION_STATUS_LABELS,
  PLAN_VISIBILITY_LABELS,
  PlanCardDTO,
  PlanCycle,
  PlanEventDTO,
  PlanListFilter,
  PlanPriceStatus,
  PlanTierDTO,
  PlanVisibility,
  TaxifyBillingDTO,
} from '../../core/models/plan-catalog.model';
import { formatCurrency } from './format';

/** Funções puras de exibição do catálogo de planos e da vitrine (sem regra fiscal: os valores vêm do backend). */

export type BadgeTone = 'ok' | 'warn' | 'info' | 'danger' | '';

export function priceStatusBadge(status: PlanPriceStatus): { label: string; tone: BadgeTone } {
  const tone: BadgeTone = status === 'FINAL' ? 'ok' : status === 'PROVISIONAL' ? 'warn' : '';
  return { label: PLAN_PRICE_STATUS_LABELS[status], tone };
}

/** "1 a 10 empresas", "51 ou mais empresas", "1 empresa". */
export function tierRangeLabel(from: number, to: number | null): string {
  if (to == null) return `${from} ou mais empresas`;
  if (to === from) return `${from} ${from === 1 ? 'empresa' : 'empresas'}`;
  return `${from} a ${to} empresas`;
}

/** Limite do plano: nulo = ilimitado. */
export function limitLabel(value: number | null | undefined, unit: 'empresas' | 'usuários'): string {
  if (value == null) return unit === 'empresas' ? 'Empresas ilimitadas' : 'Usuários ilimitados';
  const singular = unit === 'empresas' ? 'empresa' : 'usuário';
  return `Até ${value} ${value === 1 ? singular : unit}`;
}

/** O ciclo que vale para o card: anual só se o plano oferece. */
export function effectiveCycle(card: Pick<PlanCardDTO, 'annualEnabled'>, cycle: PlanCycle): PlanCycle {
  return cycle === 'ANNUAL' && card.annualEnabled ? 'ANNUAL' : 'MONTHLY';
}

export interface CardPrice {
  kind: 'to-define' | 'over-limit' | 'priced' | 'tiers-only';
  /** Valor em destaque ("R$ 250,00") ou o texto da situação. */
  main: string;
  /** "/ mês" ou "/ ano". */
  unit: string;
  /** Linha de apoio: equivalente anual, desconto, faixa. */
  note: string | null;
}

/** O preço do card para o ciclo escolhido, só formatando o que o backend cotou. */
export function cardPrice(card: PlanCardDTO, cycle: PlanCycle): CardPrice {
  if (card.priceStatus === 'TO_DEFINE') {
    return { kind: 'to-define', main: 'Preço a definir', unit: '', note: 'A CS Hub informa o valor na contratação.' };
  }
  if (!card.fitsUsage) {
    return { kind: 'over-limit', main: 'Seu uso passa do limite deste plano', unit: '', note: null };
  }
  const quote = card.quote;
  if (!quote) {
    return { kind: 'tiers-only', main: 'Veja as faixas abaixo', unit: '', note: null };
  }
  const annual = effectiveCycle(card, cycle) === 'ANNUAL' && quote.annualAmount != null;
  const discount = card.annualDiscountPercent ? ` (com ${formatPlanPercent(card.annualDiscountPercent)} de desconto)` : '';
  return {
    kind: 'priced',
    main: formatCurrency(annual ? quote.annualAmount : quote.monthlyAmount),
    unit: annual ? '/ ano' : '/ mês',
    note: annual
      ? `Equivale a ${formatCurrency((quote.annualAmount as number) / 12)} por mês${card.annualDiscountPercent ? `, com ${formatPlanPercent(card.annualDiscountPercent)} de desconto` : ''}`
      : card.annualEnabled && quote.annualAmount != null
        ? `ou ${formatCurrency(quote.annualAmount)} por ano${discount}`
        : null,
  };
}

function formatPlanPercent(value: number): string {
  return `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(value)}%`;
}

/** Faixa onde caiu a cotação (para destacar a linha). */
export function isQuotedTier(card: PlanCardDTO, tier: PlanTierDTO): boolean {
  const quoted = card.quote?.tier;
  return !!quoted && quoted.from === tier.fromCompanies;
}

// ---------------------------------------------------------------- Entrada --

/** "123,45" ou "123.45" → número; vazio → null; mais de 2 casas, zero ou negativo → inválido (nunca arredonda). */
export function parseMoneyInput(text: string | null | undefined): { value: number | null; valid: boolean } {
  const raw = (text ?? '').trim();
  if (!raw) return { value: null, valid: true };
  const normalized = raw.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return { value: null, valid: false };
  const value = Number(normalized);
  return value > 0 ? { value, valid: true } : { value: null, valid: false };
}

/** Número em texto de campo: 123.4 → "123,40"; nulo → "". */
export function moneyInputText(value: number | null | undefined): string {
  return value == null ? '' : value.toFixed(2).replace('.', ',');
}

/** Percentual de 0 a 100 com até 2 casas. */
export function parsePercentInput(text: string | null | undefined): { value: number | null; valid: boolean } {
  const raw = (text ?? '').trim();
  if (!raw) return { value: null, valid: true };
  const normalized = raw.replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return { value: null, valid: false };
  const value = Number(normalized);
  return value >= 0 && value <= 100 ? { value, valid: true } : { value: null, valid: false };
}

/** Inteiro ≥ 1 ou vazio (= sem limite). */
export function parseLimitInput(value: unknown): { value: number | null; valid: boolean } {
  if (value == null || value === '') return { value: null, valid: true };
  const number = Number(value);
  return Number.isInteger(number) && number >= 1 ? { value: number, valid: true } : { value: null, valid: false };
}

/** A faixa N começa onde a anterior terminou, mais 1 (a primeira em 1): o editor só pede o "até". */
export function deriveTierFrom(previousTo: number | null | undefined, index: number): number {
  return index === 0 ? 1 : (previousTo ?? 0) + 1;
}

/**
 * Confere as faixas antes de enviar (o backend é quem decide; isto só evita a ida e volta): cada "até" maior ou igual
 * ao "de"; só a última pode ficar aberta e só se não houver limite de empresas; com limite, a última termina nele.
 * Devolve o texto do problema ou null.
 */
export function tiersProblem(
  rows: { to: number | null }[],
  maxCompanies: number | null,
): string | null {
  if (!rows.length) return 'Informe ao menos uma faixa.';
  let from = 1;
  for (let i = 0; i < rows.length; i++) {
    const to = rows[i].to;
    const last = i === rows.length - 1;
    if (to == null && !last) return `A faixa ${i + 1} precisa de um limite: só a última pode ficar sem teto.`;
    if (to != null && to < from) return `A faixa ${i + 1} termina antes de começar (de ${from}).`;
    if (last) {
      if (maxCompanies == null && to != null) return 'Sem limite de empresas, a última faixa fica sem teto.';
      if (maxCompanies != null && to !== maxCompanies) return `A última faixa precisa terminar em ${maxCompanies} (o limite de empresas).`;
    }
    from = (to ?? from) + 1;
  }
  return null;
}

// ------------------------------------------------------------------ Erros --

export interface PlanErrorView {
  code: string | null;
  message: string;
  /** Campo marcado pelo backend (`invalidField`); `firmId` e `module` também vêm no topo. */
  field: string | null;
  /** Posição (1) da faixa com problema. */
  tier: number | null;
}

/** Mensagem da API quando vier; senão o texto de reserva por code; senão o genérico. */
export function planErrorView(error: unknown, fallback = 'Não foi possível concluir. Tente de novo.'): PlanErrorView {
  const code = apiErrorCode(error);
  const body = apiErrorBody(error);
  const field = typeof body?.['invalidField'] === 'string' ? (body['invalidField'] as string) : null;
  const tier = typeof body?.['tier'] === 'number' ? (body['tier'] as number) : null;
  const message = apiErrorMessage(error) ?? (code ? PLAN_ERROR_FALLBACKS[code] : undefined) ?? fallback;
  return { code, message, field, tier };
}

// ------------------------------------------------------- Filtros na URL --

interface ParamReader {
  get(name: string): string | null;
}

export type ActiveFilterValue = 'all' | 'active' | 'inactive';

export interface PlanListUrlState {
  active: ActiveFilterValue;
  visibility: PlanVisibility | '';
}

/** Restaura o filtro da lista de planos pela URL; valor desconhecido usa o padrão. */
export function parsePlanListState(params: ParamReader): PlanListUrlState {
  const active = params.get('situacao');
  const visibility = params.get('visibilidade');
  return {
    active: active === 'ativos' ? 'active' : active === 'inativos' ? 'inactive' : 'all',
    visibility: visibility === 'PUBLIC' || visibility === 'PRIVATE' ? visibility : '',
  };
}

export function planListQueryParams(state: PlanListUrlState): Record<string, string | null> {
  return {
    situacao: state.active === 'active' ? 'ativos' : state.active === 'inactive' ? 'inativos' : null,
    visibilidade: state.visibility || null,
  };
}

export function planListApiFilter(state: PlanListUrlState): PlanListFilter {
  return {
    active: state.active === 'all' ? undefined : state.active === 'active',
    visibility: state.visibility || undefined,
  };
}

// ------------------------------------------------------------ Contratação --

export interface ContractView {
  /** O botão "Quero contratar" aparece (ADMIN, escritório que pode contratar). */
  canRequest: boolean;
  /** Texto no lugar do botão quando não pode. */
  blockedText: string | null;
  /** Mostra o link do WhatsApp como alternativa. */
  showWhatsapp: boolean;
}

/** Quem pode pedir a contratação (CC-RN-03): o backend manda `canSubscribe`; a tela só explica o motivo. */
export function contractView(billing: TaxifyBillingDTO): ContractView {
  if (billing.canSubscribe && billing.isAdmin) {
    return { canRequest: true, blockedText: null, showWhatsapp: true };
  }
  if (!billing.isAdmin) {
    return { canRequest: false, blockedText: 'Peça ao administrador do escritório para contratar.', showWhatsapp: false };
  }
  if (billing.firmStatus === 'SUSPENDED' || billing.blockedReason === 'MANUAL') {
    return {
      canRequest: false,
      blockedText: 'O acesso foi suspenso pela CS Hub. Contratar não tira a suspensão: fale com a CS Hub.',
      showWhatsapp: true,
    };
  }
  return { canRequest: false, blockedText: 'A contratação não está disponível para este escritório. Fale com a CS Hub.', showWhatsapp: true };
}

/** "CNPJ, telefone" dos dados de cobrança que faltam. */
export function missingBillingText(missing: string[], labels: Record<string, string>): string {
  return missing.map((key) => labels[key] ?? key).join(', ');
}

// -------------------------------------------------------------- Histórico --

const FIELD_LABELS: Record<string, string> = {
  code: 'Código', name: 'Nome', description: 'Descrição', displayOrder: 'Ordem na vitrine', visibility: 'Visibilidade', active: 'Ativo',
  status: 'Status', priceStatus: 'Status do preço', pricingModel: 'Modelo de preço', monthlyAmount: 'Valor mensal', tiers: 'Faixas',
  annualEnabled: 'Ciclo anual', annualDiscountPercent: 'Desconto anual', limits: 'Limites', modules: 'Módulos', firmIds: 'Escritórios',
  maxCompanies: 'Máximo de empresas', maxUsers: 'Máximo de usuários', version: 'Versão', number: 'Número da versão', publishedAt: 'Publicada em', publishedBy: 'Publicada por',
  supersededAt: 'Substituída em', reason: 'Motivo',
};

/** Chaves técnicas que não dizem nada ao usuário. */
const HIDDEN_KEYS = new Set(['id', 'planId']);

const ENUM_LABELS: Record<string, string> = {
  ...PLAN_VISIBILITY_LABELS, ...PLAN_PRICE_STATUS_LABELS, ...PLAN_PRICING_MODEL_LABELS, ...PLAN_VERSION_STATUS_LABELS,
};

/** Uma linha por campo que mudou ("Valor mensal: R$ 490,00 → R$ 590,00"), com rótulos em pt; campo desconhecido usa o nome técnico. */
export function eventChangeLines(
  event: Pick<PlanEventDTO, 'before' | 'after'>,
  moduleLabels: Record<string, string> = {},
): string[] {
  const before = event.before ?? {};
  const after = event.after ?? {};
  const keys = Array.from(new Set([...Object.keys(before), ...Object.keys(after)]));
  const lines: string[] = [];
  for (const key of keys) {
    if (HIDDEN_KEYS.has(key)) continue;
    const was = display(key, before[key], moduleLabels);
    const now = display(key, after[key], moduleLabels);
    if (was === now) continue;
    const label = FIELD_LABELS[key] ?? key;
    lines.push(event.before ? `${label}: ${was} → ${now}` : `${label}: ${now}`);
  }
  return lines;
}

function money(value: unknown): string {
  const n = Number(value);
  return Number.isFinite(n) ? formatCurrency(n) : String(value);
}

function percent(value: unknown): string {
  const n = Number(value);
  return Number.isFinite(n) ? formatPlanPercent(n) : String(value);
}

function display(key: string, value: unknown, moduleLabels: Record<string, string>): string {
  if (value == null || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'sim' : 'não';
  if (key === 'monthlyAmount') return money(value);
  if (key === 'annualDiscountPercent') return percent(value);
  if (key === 'tiers' && Array.isArray(value)) {
    return (
      value.map((t: any) => `${t.fromCompanies}–${t.toCompanies ?? 'sem teto'}: ${money(t.monthlyAmount)}`).join('; ') || '—'
    );
  }
  if (key === 'limits' && typeof value === 'object') {
    const l = value as Record<string, unknown>;
    return `empresas ${l['maxCompanies'] ?? 'ilimitadas'}, usuários ${l['maxUsers'] ?? 'ilimitados'}`;
  }
  if (key === 'modules' && Array.isArray(value)) {
    return value.map((c) => moduleLabels[String(c)] ?? String(c)).join(', ') || '—';
  }
  if (Array.isArray(value)) return value.map((v) => ENUM_LABELS[String(v)] ?? String(v)).join(', ') || '—';
  if (typeof value === 'object') {
    return (
      Object.entries(value as Record<string, unknown>)
        .filter(([k]) => !HIDDEN_KEYS.has(k))
        .map(([k, v]) => `${FIELD_LABELS[k] ?? k}: ${display(k, v, moduleLabels)}`)
        .join('; ') || '—'
    );
  }
  return ENUM_LABELS[String(value)] ?? String(value);
}
