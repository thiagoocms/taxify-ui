import { WorkPeriod } from '../../core/models/work-context.model';
import { periodLabel } from './work-period';

/** Nome da empresa no indicador do cabeçalho: até 32 caracteres, o resto vira "…" (o nome inteiro vai no `title`). */
export const CONTEXT_NAME_MAX = 32;

export function contextCompanyName(name: string | null | undefined): string {
  const value = (name ?? '').trim();
  return value.length > CONTEXT_NAME_MAX ? `${value.slice(0, CONTEXT_NAME_MAX)}…` : value;
}

export function contextPeriodText(period: WorkPeriod | null): string {
  return period ? periodLabel(period) : '';
}

/** Texto lido pelo leitor de tela: "Empresa ALFA, período Outubro de 2026". Só o que existe no contexto. */
export function contextSummary(name: string | null | undefined, period: WorkPeriod | null): string {
  const parts: string[] = [];
  if (name) {
    parts.push(`Empresa ${name}`);
  }
  if (period) {
    parts.push(`período ${periodLabel(period).toLowerCase()}`);
  }
  return parts.join(', ');
}
