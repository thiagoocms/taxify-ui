import { CteSefazStatusDTO } from '../../../core/models/company.model';
import { formatLocalDateTime } from '../../../shared/utils/format';

export type CteSefazTone = 'ok' | 'warn' | 'error' | 'muted';

export interface CteSefazView {
  /** Captura desligada no ambiente: só o aviso. */
  off: boolean;
  /** Texto da situação da última consulta (ícone + texto, nunca só cor). */
  statusLabel: string | null;
  tone: CteSefazTone;
  lastRun: string | null;
  counts: string | null;
  nextQuery: string | null;
  failure: string | null;
  warning: string | null;
}

export const CTE_OFF_TEXT = 'A captura de CT-e pela SEFAZ está desligada neste ambiente.';
const STATUS_LABELS: Record<string, string> = { OK: 'Documentos recebidos', SEM_MOVIMENTO: 'Sem movimento', ERRO: 'Erro' };
const FAILURE_FALLBACK = 'A última consulta de CT-e não foi concluída. Tente de novo mais tarde.';
const WARNING_FALLBACKS: Record<string, string> = {
  SEFAZ_CONSUMO_INDEVIDO: 'A SEFAZ pediu para aguardar antes da próxima consulta de CT-e.',
};

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Monta o que o bloco "CT-e pela SEFAZ" mostra. Só formata o que o backend entrega. `now` só decide se a próxima consulta ainda vale. */
export function cteSefazView(cte: CteSefazStatusDTO, now: Date = new Date()): CteSefazView {
  if (!cte.enabled) {
    return { off: true, statusLabel: null, tone: 'muted', lastRun: null, counts: null, nextQuery: null, failure: null, warning: null };
  }
  const countParts: string[] = [];
  if (cte.lastNewDocuments != null) countParts.push(plural(cte.lastNewDocuments, 'CT-e novo', 'CT-e novos'));
  if (cte.lastEvents != null) countParts.push(plural(cte.lastEvents, 'evento', 'eventos'));
  const next = cte.nextQueryAt && new Date(cte.nextQueryAt).getTime() > now.getTime() ? formatLocalDateTime(cte.nextQueryAt) : null;
  const failed = cte.lastStatus === 'ERRO' || !!cte.failureCode;
  const warning = cte.warningCode || cte.warningMessage || cte.nsuJumped
    ? cte.warningMessage || (cte.warningCode && WARNING_FALLBACKS[cte.warningCode]) || WARNING_FALLBACKS['SEFAZ_CONSUMO_INDEVIDO']
    : null;
  return {
    off: false,
    statusLabel: cte.lastStatus ? (STATUS_LABELS[cte.lastStatus] ?? null) : null,
    tone: failed ? 'error' : warning ? 'warn' : cte.lastStatus === 'OK' ? 'ok' : 'muted',
    lastRun: cte.lastRunAt ? formatLocalDateTime(cte.lastRunAt) : null,
    counts: cte.lastRunAt && countParts.length ? countParts.join(' · ') : null,
    nextQuery: next,
    failure: failed ? cte.failureMessage || FAILURE_FALLBACK : null,
    warning,
  };
}
