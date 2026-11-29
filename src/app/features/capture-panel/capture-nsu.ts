import {
  CaptureMode,
  CaptureNsuDTO,
  CaptureSyncNowResponseDTO,
  CaptureSideDTO,
  CaptureSyncReason,
  displayPosition,
  NsuComparisonStatus,
  NsuSide,
  PeriodRequestDTO,
  PeriodRequestOrigin,
  PeriodRequestStatus,
} from '../../core/models/capture-panel.model';
import {
  NSU_HEALTH_HINTS,
  NSU_HEALTH_ICONS,
  NSU_HEALTH_LABELS,
  NSU_HEALTH_TONES,
  NSU_REASON_LABELS,
  NsuHealth,
  NsuHealthReason,
} from '../../core/models/nsu-health.model';
import { formatInstant } from '../../shared/utils/format';
import { shortDateTime } from './capture-format';

/** Regras de exibição do NSU, da comparação do paralelo e da fila de período (funções puras). */

const nf = new Intl.NumberFormat('pt-BR');
const count = (value: number): string => nf.format(value);

export const CAPTURE_MODE_LABELS: Record<CaptureMode, string> = {
  PERIOD: 'Por período',
  NSU: 'Por NSU',
  PARALLEL: 'NSU em paralelo',
};

export const CAPTURE_MODE_HINTS: Record<CaptureMode, string> = {
  PERIOD: 'O SIEG é consultado por mês, empresa por empresa, na fila do painel.',
  NSU: 'Os documentos chegam em ordem de NSU, para o escritório inteiro.',
  PARALLEL: 'O NSU e o modo por período rodam juntos, para comparar o que cada um entrega.',
};

/** Sem o campo (backend sem o NSU) vale o modo por período. */
export function captureMode(mode: CaptureMode | null | undefined): CaptureMode {
  return mode === 'NSU' || mode === 'PARALLEL' ? mode : 'PERIOD';
}

/** "Atraso do NSU: 0 (em dia)" / "1.250 NSU atrás". Sem leitura, "ainda sem leitura". */
export function lagText(nsu: Pick<CaptureNsuDTO, 'lagNsu'> | null | undefined): string {
  const lag = nsu?.lagNsu;
  if (lag == null) return 'Ainda sem leitura do NSU';
  if (lag <= 0) return 'Em dia (nenhum NSU atrás)';
  return `${count(lag)} NSU atrás`;
}

/** "Lacuna entre os NSU 1.200 e 1.250" ou null. */
export function gapText(gap: CaptureNsuDTO['gap'] | undefined): string | null {
  if (!gap || (gap.from == null && gap.to == null)) return null;
  if (gap.from == null || gap.to == null) return `Lacuna no NSU ${count((gap.from ?? gap.to) as number)}`;
  return gap.from === gap.to ? `Lacuna no NSU ${count(gap.from)}` : `Lacuna entre os NSU ${count(gap.from)} e ${count(gap.to)}`;
}

/** Resumo do paralelo do mês: só o que a API mandou, sem recalcular. */
export function parallelLines(parallel: CaptureNsuDTO['parallel'] | undefined): string[] {
  if (!parallel) return [];
  const lines = [
    `${count(parallel.nsuDelivered)} entregues pelo NSU`,
    parallel.providerCount == null ? 'Contagem do SIEG não informada' : `${count(parallel.providerCount)} informadas pelo SIEG`,
    `${count(parallel.onlyPeriod)} só pelo período`,
    `${count(parallel.onlyNsu)} só pelo NSU`,
  ];
  return lines;
}

// ------------------------------------------------------------ Comparação --

export const NSU_STATUS_LABELS: Record<NsuComparisonStatus, string> = {
  MATCHING: 'Iguais',
  NSU_MISSING: 'NSU não trouxe',
  NSU_EXTRA: 'NSU trouxe a mais',
  NOT_IN_PARALLEL: 'Fora do paralelo',
};

export const NSU_STATUS_HINTS: Record<NsuComparisonStatus, string> = {
  MATCHING: 'O NSU e o modo por período entregaram as mesmas notas.',
  NSU_MISSING: 'O modo por período achou chaves que o NSU não trouxe em 24 horas.',
  NSU_EXTRA: 'O NSU trouxe chaves que o modo por período não entregou.',
  NOT_IN_PARALLEL: 'O escritório não usa o NSU: não há o que comparar.',
};

/** Tom e ícone junto do texto (nunca só a cor). */
export const NSU_STATUS_TONES: Record<NsuComparisonStatus, string> = {
  MATCHING: 'ok',
  NSU_MISSING: 'danger',
  NSU_EXTRA: 'warn',
  NOT_IN_PARALLEL: '',
};

export const NSU_STATUS_ICONS: Record<NsuComparisonStatus, string> = {
  MATCHING: 'circle-check',
  NSU_MISSING: 'circle-xmark',
  NSU_EXTRA: 'triangle-exclamation',
  NOT_IN_PARALLEL: 'ban',
};

export const NSU_SIDE_LABELS: Record<NsuSide, string> = { RECEIVED: 'Recebidas', ISSUED: 'Emitidas' };

export function nsuDocTypeLabel(type: string): string {
  return type === 'NFCE' ? 'NFC-e' : type === 'NFE' ? 'NF-e' : type === 'NFSE' ? 'NFS-e' : type;
}

// ----------------------------------------------------------------- Pedidos --

export const PERIOD_STATUS_LABELS: Record<PeriodRequestStatus, string> = {
  PENDING: 'Na fila',
  RUNNING: 'Em andamento',
  DONE: 'Concluído',
  FAILED: 'Desistiu',
};

export const PERIOD_STATUS_TONES: Record<PeriodRequestStatus, string> = { PENDING: 'info', RUNNING: 'info', DONE: 'ok', FAILED: 'danger' };
export const PERIOD_STATUS_ICONS: Record<PeriodRequestStatus, string> = {
  PENDING: 'hourglass-half',
  RUNNING: 'arrows-rotate',
  DONE: 'circle-check',
  FAILED: 'circle-xmark',
};

export const PERIOD_ORIGIN_LABELS: Record<PeriodRequestOrigin, string> = {
  NSU_GAP: 'Lacuna do NSU',
  NEW_COMPANY: 'Empresa nova',
  MANUAL_PERIOD: 'Pedido manual',
  BLOCKED_RECOVERY: 'Recuperação de meses bloqueados',
};

export function periodOriginLabel(origin: string): string {
  return (PERIOD_ORIGIN_LABELS as Record<string, string>)[origin] ?? origin;
}

/** Texto do motivo da desistência; a API só manda o code. */
export function periodFailureText(code: string | null | undefined): string | null {
  if (!code) return null;
  return code === 'GAVE_UP' ? 'Desistiu depois de várias tentativas; este mês não será buscado de novo sozinho.' : code;
}

/** "NF-e recebidas" / "NF-e emitidas" / "NFS-e". */
export function periodTaskLabel(request: Pick<PeriodRequestDTO, 'documentType' | 'side'>): string {
  const type = request.documentType === 'NFSE' ? 'NFS-e' : nsuDocTypeLabel(request.documentType);
  if (!request.side) return type;
  return `${type} ${request.side === 'RECEIVED' ? 'recebidas' : 'emitidas'}`;
}

// -------------------------------------------------------- Sincronizar agora --

export interface SyncOutcomeView {
  kind: 'resolved' | 'queued';
  /** Título do aviso. */
  title: string;
  message: string;
}

const REASON_TEXT: Record<CaptureSyncReason, string> = {
  MISSING: 'Ainda faltam notas do mês depois da consulta ao NSU.',
  COUNT_STALE: 'A contagem do SIEG está desatualizada e precisa ser refeita.',
  NSU_UNAVAILABLE: 'O NSU não pôde ser consultado agora.',
  NSU_NOT_ENABLED: 'Este escritório não usa o NSU.',
};

/** Texto dos documentos que chegaram na consulta ao NSU. */
function arrivedText(response: CaptureSyncNowResponseDTO): string {
  const nsu = response.nsu;
  if (!nsu) return '';
  const notes = nsu.storedNew === 1 ? '1 nota nova' : `${count(nsu.storedNew)} notas novas`;
  const events = nsu.eventsStored > 0 ? ` e ${nsu.eventsStored === 1 ? '1 evento' : `${count(nsu.eventsStored)} eventos`}` : '';
  return `Chegaram ${notes}${events}.`;
}

/**
 * O que dizer depois do "Sincronizar agora" (NSU-RN-27). `RESOLVED_BY_NSU` (200): não há pedido na fila; o aviso diz
 * quantas notas chegaram. `QUEUED` (202, ou o 202 antigo sem `outcome`): na fila, com o motivo e o estado do NSU quando
 * ele participou, a posição somando 1 e a estimativa.
 */
export function syncOutcomeView(response: CaptureSyncNowResponseDTO): SyncOutcomeView {
  if (response.outcome === 'RESOLVED_BY_NSU') {
    const arrived = arrivedText(response);
    return {
      kind: 'resolved',
      title: 'Resolvido pelo NSU',
      message: `${arrived} Não ficou nada na fila.`.trim(),
    };
  }
  const parts: string[] = [];
  const reason = response.reason ? REASON_TEXT[response.reason] : null;
  if (reason) parts.push(reason);
  const nsuStatus = response.nsu?.status;
  if (nsuStatus === 'BUSY') parts.push('O NSU já estava sendo consultado por outra rodada.');
  else if (nsuStatus === 'FAILED') parts.push('A consulta ao NSU falhou.');
  else if (nsuStatus === 'DONE' && response.nsu && response.nsu.storedNew > 0) parts.push(arrivedText(response));
  const position = displayPosition(response.position);
  const queue = position != null ? `Na fila do SIEG: posição ${position}` : 'Na fila do SIEG';
  parts.push(response.estimatedAt ? `${queue}; estimativa ${shortDateTime(response.estimatedAt)}.` : `${queue}.`);
  return { kind: 'queued', title: 'Na fila', message: parts.join(' ') };
}

// ------------------------------------------------------- Saúde do NSU no canal SIEG (N2-RN-38) --

export interface NsuHealthView {
  health: NsuHealth;
  label: string;
  tone: string;
  icon: string;
  hint: string;
  /** Texto pronto do backend para chave ausente, recusada ou trocada (pt). */
  message: string | null;
  /** Motivos em texto; os de chave saem quando a mensagem do backend já os explica. */
  reasons: string[];
  firstLoad: string | null;
  readFailures: string | null;
}

const KEY_REASONS: NsuHealthReason[] = ['CREDENTIAL_MISSING', 'PROVIDER_AUTH_FAILED', 'CREDENTIAL_CHANGED'];

/** Saúde do fluxo do escritório para a tela; `null` quando o backend não mandou (sem NSU, ou versão sem a fase 2). */
export function nsuHealthView(nsu: CaptureNsuDTO | null | undefined): NsuHealthView | null {
  const health = nsu?.health;
  if (!nsu || !health) return null;
  const message = nsu.healthMessage?.trim() || null;
  const reasons = (nsu.reasons ?? [])
    .filter((reason) => reason !== 'FIRST_LOAD' && reason !== 'FIRST_LOAD_WAITING')
    .filter((reason) => !(message && KEY_REASONS.includes(reason)))
    .map((reason) => NSU_REASON_LABELS[reason] ?? reason);
  const pending = nsu.readFailuresPending ?? 0;
  return {
    health,
    label: NSU_HEALTH_LABELS[health] ?? health,
    tone: NSU_HEALTH_TONES[health] ?? '',
    icon: NSU_HEALTH_ICONS[health] ?? 'circle-question',
    hint: NSU_HEALTH_HINTS[health] ?? '',
    message,
    reasons,
    firstLoad: firstLoadLine(nsu.firstLoad),
    readFailures: pending > 0 ? `${count(pending)} ${pending === 1 ? 'documento que o NSU não conseguiu ler' : 'documentos que o NSU não conseguiu ler'}.` : null,
  };
}

/** "Primeira carga: faltam 12.500 NSU; fim previsto 30/11/2026 14:30" (ou "sem previsão ainda"). */
export function firstLoadLine(firstLoad: CaptureNsuDTO['firstLoad'] | undefined): string | null {
  if (!firstLoad) return null;
  const left = `Primeira carga em andamento: faltam ${count(firstLoad.remainingNsu)} NSU`;
  return firstLoad.estimatedEndAt ? `${left}; fim previsto ${formatInstant(firstLoad.estimatedEndAt)}.` : `${left}; ainda sem previsão.`;
}

// ------------------------------------------------- Contagem do SIEG no modo NSU (N2-RN-10c) --

export const NO_COUNT_TEXT = 'Sem contagem (captura pelo NSU)';

/** Horas depois das quais a contagem do SIEG é considerada velha no modo NSU. */
export const STALE_COUNT_HOURS = 48;

/** Instante de `checkedAt`: sem fuso na string vale Recife (-03:00), como a API manda. */
function checkedAtMillis(value: string): number {
  const withZone = /(Z|[+-]\d{2}:?\d{2})$/.test(value) ? value : `${value}-03:00`;
  return new Date(withZone).getTime();
}

/**
 * No modo `NSU` (só NSU: o agendador por período não roda e a contagem do SIEG deixa de ser refeita), a contagem velha
 * (mais de 48 h) ou inexistente não vira "falta": a coluna mostra "Sem contagem (captura pelo NSU)". Em paralelo e por
 * período a contagem continua valendo.
 */
export function noCountInNsu(mode: CaptureMode | null | undefined, side: CaptureSideDTO | null | undefined, now: Date = new Date()): boolean {
  if (mode !== 'NSU' || !side || side.imported == null) return false;
  if (!side.checkedAt) return true;
  const at = checkedAtMillis(side.checkedAt);
  return Number.isNaN(at) || now.getTime() - at > STALE_COUNT_HOURS * 3_600_000;
}
