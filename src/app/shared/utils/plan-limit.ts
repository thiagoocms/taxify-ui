import { FirmPlanLimitsDTO } from '../../core/models/firm-access.model';
import { planLimitSentence, planNameInSentence } from '../../core/models/api-error.model';

/** Funções puras do limite de empresas e usuários (VP-RN-09 e VP-RN-10). Sem regra fiscal; o backend decide. */

export type LimitKind = 'COMPANY' | 'USER';

/** Máximo nulo = ilimitado: nunca "atingido". */
export function limitReached(inUse: number, max: number | null | undefined): boolean {
  return max != null && inUse >= max;
}

function figures(limits: FirmPlanLimitsDTO, kind: LimitKind): { inUse: number; max: number | null } {
  return kind === 'USER'
    ? { inUse: limits.usersInUse, max: limits.maxUsers }
    : { inUse: limits.companiesInUse, max: limits.maxCompanies };
}

/** Limite do plano com a chave desligada: só aviso. Sem `limitSource` (backend antigo) o limite é o do teste. */
export function limitIsAdvisory(limits: FirmPlanLimitsDTO): boolean {
  return limits.limitSource === 'PLAN' && limits.limitsEnforced !== true;
}

/** O botão de criar fica desabilitado: limite atingido e (teste, ou plano com a chave ligada). */
export function limitBlocks(limits: FirmPlanLimitsDTO | null, kind: LimitKind): boolean {
  if (!limits || limitIsAdvisory(limits)) return false;
  const { inUse, max } = figures(limits, kind);
  return limitReached(inUse, max);
}

export interface LimitNotice {
  /** true = o cadastro está bloqueado; false = só aviso (chave desligada). */
  blocking: boolean;
  title: string;
  text: string;
}

/** Aviso acima das listas de empresas e usuários; nulo quando não há o que dizer. */
export function limitNotice(limits: FirmPlanLimitsDTO | null, kind: LimitKind): LimitNotice | null {
  if (!limits) return null;
  const { inUse, max } = figures(limits, kind);
  if (!limitReached(inUse, max) || max == null) return null;
  const what = kind === 'USER' ? 'usuários' : 'empresas';
  if (limits.limitSource === 'PLAN') {
    const name = limits.planName?.trim() || 'contratado';
    if (limits.limitsEnforced === true) {
      return {
        blocking: true,
        title: 'Limite do plano atingido.',
        text: planLimitSentence(kind, limits.planName, max, inUse, 'PLAN'),
      };
    }
    return {
      blocking: false,
      title: 'Aviso de limite do plano.',
      text:
        `Seu escritório tem ${inUse} ${what} em uso e o plano ${name} permite ${max}. ` +
        'A partir de quando a CS Hub ativar os limites, novos cadastros ficam bloqueados até ficar abaixo do limite.',
    };
  }
  const name = planNameInSentence(limits.planName);
  return {
    blocking: true,
    title: 'Limite do teste atingido.',
    text:
      kind === 'USER'
        ? `O ${name} permite ${max} usuários (contando o administrador) e o escritório já tem ${inUse}. Fale com a CS Hub para contratar.`
        : `O ${name} permite ${max} empresas e o escritório já tem ${inUse} em uso. Empresas inativas não contam. Fale com a CS Hub para contratar.`,
  };
}

/** "12 de 30 empresas" ou, sem limite, "12 empresas (ilimitado)". */
export function usageText(inUse: number, max: number | null | undefined, unit: 'empresas' | 'usuários'): string {
  if (max == null) return `${inUse} ${unit} (ilimitado)`;
  return `${inUse} de ${max} ${unit}`;
}
