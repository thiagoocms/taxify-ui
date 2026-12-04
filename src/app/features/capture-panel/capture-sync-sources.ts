import {
  CAPTURE_ERRORS,
  CaptureNotApplicableReason,
  CaptureSyncNowResponseDTO,
  CaptureSyncSource,
  CaptureSyncSourceDTO,
  displayPosition,
} from '../../core/models/capture-panel.model';
import { shortDateTime, timeOf } from './capture-format';
import { SOURCE_LABEL as STATE_PORTAL_LABEL, SYNC_REASON_TEXT as STATE_PORTAL_REASONS } from '../state-portal/state-portal-view';

/**
 * "Sincronizar agora" em todas as fontes (spec 2026-12-03-sincronizar-agora-todas-as-fontes, SNA-RN-14 e item 6).
 * Só texto de exibição: o status de cada fonte, o `retryAt` e os motivos vêm prontos do backend.
 */

export const SYNC_SOURCE_LABEL: Record<CaptureSyncSource, string> = {
  SIEG: 'SIEG',
  SEFAZ_NFE: 'SEFAZ NF-e',
  SEFAZ_CTE: 'SEFAZ CT-e',
  ADN: 'Ambiente Nacional (NFS-e)',
  STATE_PORTAL: STATE_PORTAL_LABEL,
};

/** Textos do botão (SNA-RN-14). Sem a chave, os de antes (só SIEG). */
export const SYNC_ALL_TOOLTIP =
  'Busca agora em todas as fontes da empresa (SIEG, SEFAZ NF-e, SEFAZ CT-e e Ambiente Nacional), respeitando as esperas de cada uma';
export const SYNC_ALL_CONFIRM =
  'Buscar agora as notas desta empresa em todas as fontes? Fontes em espera obrigatória ou já em andamento não são chamadas de novo.';
export const SYNC_SIEG_ONLY_TOOLTIP = 'Coloca a empresa no início da fila SIEG';

const NOT_APPLICABLE_TEXT: Record<CaptureNotApplicableReason, string> = {
  SOURCE_DISABLED: 'fonte desligada neste ambiente',
  NOT_IN_PLAN: 'fora do plano',
  NO_CERTIFICATE: 'sem certificado A1',
  UF_NOT_COVERED: 'UF não coberta',
  NO_CREDENTIAL: 'sem chave do SIEG no escritório',
  ...STATE_PORTAL_REASONS,
};

/** Por que a espera existe (SNA-RN-03); o SIEG usa o motivo do code. */
const WAITING_REASON: Record<CaptureSyncSource, string> = {
  SIEG: 'a empresa foi sincronizada há pouco',
  SEFAZ_NFE: 'a SEFAZ pede 1 hora entre consultas quando a empresa está em dia ou depois de aviso de consumo indevido',
  SEFAZ_CTE: 'a SEFAZ pede 1 hora entre consultas quando a empresa está em dia ou depois de aviso de consumo indevido',
  ADN: 'o Ambiente Nacional pediu um intervalo entre consultas',
  STATE_PORTAL: 'o portal estadual pediu um intervalo entre consultas',
};

const REFUSED_TEXT: Record<string, string> = {
  [CAPTURE_ERRORS.syncBusy]: 'Muitas sincronizações em andamento. Tente de novo em alguns minutos.',
  [CAPTURE_ERRORS.notInPlan]: 'O plano vigente não tem importação de XML pelo SIEG.',
  [CAPTURE_ERRORS.unavailable]: 'Indisponível agora. Tente de novo em instantes.',
  [CAPTURE_ERRORS.cooldown]: 'A empresa foi sincronizada há pouco.',
  [CAPTURE_ERRORS.firmOpenLimit]: 'O escritório já tem o máximo de pedidos aguardando na fila.',
  [CAPTURE_ERRORS.firmDailyLimit]: 'O escritório já fez todos os pedidos de hoje.',
  [CAPTURE_ERRORS.firmBlocked]: 'O escritório está bloqueado e a captura está parada.',
};

export interface SyncSourceLine {
  source: CaptureSyncSource;
  label: string;
  /** "Disparada", "Já em andamento", "Aguardando até 11:12", "Não se aplica: fora do plano" ou o texto da recusa. */
  text: string;
  /** Detalhe da espera ou da recusa; nulo nas outras. */
  note: string | null;
  tone: 'success' | 'info' | 'warning' | 'neutral' | 'danger';
  icon: string;
}

/** Hora da espera: "11:12"; em outro dia, "04/12 00:30". */
export function waitUntilText(retryAt: string | null | undefined, today: Date = new Date()): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(retryAt ?? '');
  if (!match) {
    return timeOf(retryAt);
  }
  const sameDay = Number(match[1]) === today.getFullYear() && Number(match[2]) === today.getMonth() + 1 && Number(match[3]) === today.getDate();
  return sameDay ? timeOf(retryAt) : shortDateTime(retryAt);
}

/** Uma linha por fonte, na ordem recebida (a API manda SIEG, NF-e, CT-e, ADN). Status desconhecido vira texto neutro. */
export function syncSourceLines(
  sources: readonly CaptureSyncSourceDTO[] | null | undefined,
  response?: Pick<CaptureSyncNowResponseDTO, 'position' | 'outcome'> | null,
  today: Date = new Date(),
): SyncSourceLine[] {
  return (sources ?? []).map((item) => {
    const label = SYNC_SOURCE_LABEL[item.source] ?? String(item.source);
    const base = { source: item.source, label };
    switch (item.status) {
      case 'STARTED': {
        const position = item.source === 'SIEG' && response?.outcome !== 'RESOLVED_BY_NSU' ? displayPosition(response?.position) : null;
        return { ...base, text: position != null ? `Na fila: posição ${position}` : 'Disparada', note: null, tone: 'success', icon: 'circle-check' };
      }
      case 'ALREADY_RUNNING':
        return { ...base, text: 'Já em andamento', note: null, tone: 'info', icon: 'hourglass-half' };
      case 'WAITING':
        return {
          ...base,
          text: `Aguardando até ${waitUntilText(item.retryAt, today)}`,
          note: WAITING_REASON[item.source] ?? null,
          tone: 'warning',
          icon: 'clock',
        };
      case 'NOT_APPLICABLE': {
        const reason = item.notApplicableReason ? NOT_APPLICABLE_TEXT[item.notApplicableReason] : null;
        return { ...base, text: reason ? `Não se aplica: ${reason}` : 'Não se aplica', note: null, tone: 'neutral', icon: 'circle-minus' };
      }
      case 'REFUSED':
        return {
          ...base,
          text: (item.code && REFUSED_TEXT[item.code]) || 'Recusada. Tente de novo em instantes.',
          note: null,
          tone: 'danger',
          icon: 'circle-xmark',
        };
      default:
        return { ...base, text: 'Sem informação', note: null, tone: 'neutral', icon: 'circle-minus' };
    }
  });
}

/** Resumo curto para o aviso: "2 fontes disparadas; 1 aguardando; 1 não se aplica". */
export function syncSourcesSummary(lines: readonly SyncSourceLine[], sources: readonly CaptureSyncSourceDTO[]): string {
  const count = (status: CaptureSyncSourceDTO['status']) => sources.filter((item) => item.status === status).length;
  const parts: string[] = [];
  const started = count('STARTED');
  if (started) parts.push(`${started} ${started === 1 ? 'fonte disparada' : 'fontes disparadas'}`);
  const running = count('ALREADY_RUNNING');
  if (running) parts.push(`${running} já em andamento`);
  const waiting = count('WAITING');
  if (waiting) parts.push(`${waiting} aguardando`);
  const refused = count('REFUSED');
  if (refused) parts.push(`${refused} recusada${refused > 1 ? 's' : ''}`);
  const na = count('NOT_APPLICABLE');
  if (na) parts.push(`${na} não se aplica`);
  return parts.length ? parts.join('; ') : `${lines.length} fontes`;
}

/** `sources` do corpo do 409 `nothing.applicable` (campo no topo, ou em `details` por segurança). */
export function sourcesFromError(error: unknown): CaptureSyncSourceDTO[] {
  const body = (error as { error?: Record<string, unknown> } | null)?.error;
  const direct = body?.['sources'];
  const details = body?.['details'];
  const nested = details && typeof details === 'object' ? (details as Record<string, unknown>)['sources'] : undefined;
  const value = Array.isArray(direct) ? direct : Array.isArray(nested) ? nested : [];
  return value as CaptureSyncSourceDTO[];
}
