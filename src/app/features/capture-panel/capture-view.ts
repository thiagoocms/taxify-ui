import {
  CapturePanelRowDTO,
  CapturePriorityRequestDTO,
  CaptureQueueHealth,
  CaptureScope,
  CaptureStatus,
  displayPosition,
} from '../../core/models/capture-panel.model';
import { READ_ONLY_HINT } from '../../core/models/firm-access.model';
import { shortDateTime, timeOf } from './capture-format';
import { SYNC_ALL_TOOLTIP, SYNC_SIEG_ONLY_TOOLTIP } from './capture-sync-sources';

/** Ícone junto do texto da situação: legível sem cor (daltonismo, impressão). Nomes do Font Awesome (fas). */
export const CAPTURE_STATUS_ICONS: Record<CaptureStatus, string> = {
  EM_DIA: 'circle-check',
  PENDENTE: 'hourglass-half',
  ATRASADA: 'clock',
  COM_ERRO: 'circle-xmark',
  NUNCA_TENTADA: 'circle-pause',
  NOT_CONFIGURED: 'circle-minus',
  NOT_APPLICABLE: 'minus',
  INCOMPLETE_REGISTRATION: 'triangle-exclamation',
  FORA_DO_PLANO: 'ban',
  BLOQUEADA: 'lock',
};

/** Pedido em aberto: ainda não atendido (o botão vira "Na fila"). */
export function isOpenRequest(request: CapturePriorityRequestDTO | null | undefined): boolean {
  return !!request && (request.status === 'PENDING' || request.status === 'RESERVED');
}

/**
 * "Na fila: posição 1 · estimativa 27/11 10:05 · Pedido por Carla às 10:01" (CP-RN-15 e CP-RN-19). No escritório,
 * o pedido da plataforma aparece como "Pedido pela CS Hub".
 */
export function priorityRequestText(request: CapturePriorityRequestDTO, scope: CaptureScope): string {
  const parts: string[] = [];
  if (request.status === 'RESERVED') {
    parts.push('Sendo atendida nesta rodada');
  } else if (request.status === 'PENDING') {
    const position = displayPosition(request.position);
    parts.push(position != null ? `Na fila: posição ${position}` : 'Na fila');
    if (request.estimatedAt) {
      parts.push(`estimativa ${shortDateTime(request.estimatedAt)}`);
    }
  } else {
    parts.push(
      request.status === 'SERVED' ? 'Pedido atendido' : request.status === 'CANCELED' ? 'Pedido cancelado' : 'Pedido expirado',
    );
  }
  const at = request.requestedAt ? ` às ${timeOf(request.requestedAt)}` : '';
  if (request.requestedByLabel) {
    parts.push(request.requestedByLabel); // texto pronto do backend ("Pedido pela CS Hub às 10:01")
  } else if (request.requestedByPlatform && scope === 'firm') {
    parts.push(`Pedido pela CS Hub${at}`);
  } else if (request.requestedByName) {
    parts.push(`Pedido por ${request.requestedByName}${at}`);
  }
  return parts.join(' · ');
}

export interface SyncButtonView {
  /** ADMIN do escritório ou admin da plataforma (o FISCAL não vê o botão - P-CP-02). */
  show: boolean;
  disabled: boolean;
  /** Por que está desabilitado (title do botão e texto no detalhe). */
  reason: string | null;
  /** Estado "na fila" com a posição somando 1. */
  queued: string | null;
  busy: boolean;
  /** Ação de escrita do escritório: o app-button desabilita sozinho no somente leitura (padrão da fase 1). */
  write: boolean;
  /** Dica do botão: todas as fontes (chave ligada) ou só o SIEG. */
  tooltip: string;
  /** Aviso sob o botão no detalhe; nulo com a chave ligada (o botão já cobre tudo). */
  scopeNote: string | null;
}

export interface SyncContext {
  scope: CaptureScope;
  /** Pode pedir: ADMIN no escritório; admin da plataforma na plataforma. */
  allowed: boolean;
  readOnly: boolean;
  queueHealth: CaptureQueueHealth | null;
  busy: boolean;
  /** `syncNowAllSources` do painel: o botão busca em todas as fontes (SNA-RN-14). Ausente = só o SIEG, como antes. */
  allSources?: boolean;
}

/** Situações em que um canal não pode ser buscado pelo botão: fora do plano ou sem certificado/chave. */
const UNUSABLE_CHANNEL: ReadonlySet<CaptureStatus> = new Set<CaptureStatus>(['FORA_DO_PLANO', 'NOT_CONFIGURED']);

/** Todos os canais que a linha traz estão fora do plano ou sem certificado: nenhuma fonte se aplica. */
export function noSourceUsable(row: Pick<CapturePanelRowDTO, 'channels'>): boolean {
  const statuses = Object.values(row.channels ?? {})
    .map((channel) => (channel as { status?: CaptureStatus } | undefined)?.status)
    .filter((status): status is CaptureStatus => !!status);
  return statuses.length > 0 && statuses.every((status) => UNUSABLE_CHANNEL.has(status));
}

/**
 * Estado do "Sincronizar agora" de uma empresa. A primeira razão que se aplica explica o botão desabilitado. Com a
 * chave de todas as fontes ligada, só o somente leitura e "nada se aplica" desabilitam: fila SIEG parada, pedido já na
 * fila ou SIEG fora do plano não impedem SEFAZ e Ambiente Nacional.
 */
export function syncButtonView(row: CapturePanelRowDTO, context: SyncContext): SyncButtonView {
  const request = row.channels?.SIEG?.priorityRequest ?? null;
  const queued = isOpenRequest(request) ? priorityRequestText(request!, context.scope) : null;
  const write = context.scope === 'firm';
  let reason: string | null = null;
  if (context.scope === 'firm' && context.readOnly) {
    reason = READ_ONLY_HINT;
  } else if (row.status === 'BLOQUEADA') {
    reason = 'Escritório em somente leitura: capturas paradas. Reative o escritório para voltar à fila.';
  } else if (context.allSources) {
    if (noSourceUsable(row)) {
      reason = 'Nenhuma fonte se aplica: a empresa está fora do plano ou sem certificado.';
    }
  } else if (row.channels?.SIEG?.status === 'FORA_DO_PLANO') {
    reason = 'O plano vigente não tem importação de XML pelo SIEG.';
  } else if (context.queueHealth === 'DISABLED') {
    reason = 'A captura SIEG está desligada neste ambiente.';
  } else if (queued) {
    reason = 'A empresa já tem um pedido na fila.';
  }
  return {
    show: context.allowed,
    disabled: !!reason || context.busy,
    reason,
    queued,
    busy: context.busy,
    write,
    tooltip: context.allSources ? SYNC_ALL_TOOLTIP : SYNC_SIEG_ONLY_TOOLTIP,
    scopeNote: context.allSources ? null : 'Só o SIEG. A SEFAZ tem o "Capturar agora" na aba Certificado da empresa.',
  };
}

/** Empresa com SEFAZ ou ADN sem certificado (a empresa pode estar "Em dia" pelo SIEG e ainda precisar do certificado). */
export function needsCertificate(row: Pick<CapturePanelRowDTO, 'status' | 'channels'>): boolean {
  return row.status === 'NOT_CONFIGURED' || row.channels?.SEFAZ?.status === 'NOT_CONFIGURED' || row.channels?.ADN?.status === 'NOT_CONFIGURED' || row.channels?.SEFAZ_CTE?.status === 'NOT_CONFIGURED';
}

export const CERTIFICATE_GUIDANCE = 'Peça ao administrador do escritório para enviar o certificado A1 desta empresa (ou da matriz).';

export type CertificateActionView =
  | { kind: 'upload'; disabled: boolean; reason: string | null }
  | { kind: 'guidance'; text: string }
  | null;

/**
 * O que mostrar para quem precisa do certificado: o ADMIN do escritório ganha "Enviar certificado" (desabilitado com o
 * motivo no somente leitura); o FISCAL, a orientação; a plataforma e quem não precisa do certificado, nada.
 */
export function certificateActionView(
  row: Pick<CapturePanelRowDTO, 'status' | 'channels'>,
  context: { scope: CaptureScope; isAdmin: boolean; readOnly: boolean },
): CertificateActionView {
  if (context.scope !== 'firm' || !needsCertificate(row)) return null;
  if (!context.isAdmin) return { kind: 'guidance', text: CERTIFICATE_GUIDANCE };
  return { kind: 'upload', disabled: context.readOnly, reason: context.readOnly ? READ_ONLY_HINT : null };
}

/** Etapa gravada como `CERT_MISSING`: histórico de "sem certificado", cinza e sem "Falha". */
export function isMissingCertificateStage(stage: { failureCode: string | null }): boolean {
  return stage.failureCode === 'CERT_MISSING';
}
