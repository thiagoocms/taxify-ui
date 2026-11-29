/**
 * Saúde do NSU por escritório e erros de leitura (spec captura NSU fase 2, seção 6.3). Console da plataforma
 * (`/platform/capture-panel/nsu/...`) e canal SIEG do painel. Só nome de escritório e contagens: nunca empresa, CNPJ,
 * chave de acesso nem a chave do SIEG.
 */
import { CaptureEffectiveMode } from './capture-provider.model';

export type NsuHealth = 'CRITICAL' | 'ATTENTION' | 'FIRST_LOAD_WAITING' | 'FIRST_LOAD' | 'OK';

/** Do pior para o melhor (a ordem do `sort=health,desc` da API). */
export const NSU_HEALTH_ORDER: NsuHealth[] = ['CRITICAL', 'ATTENTION', 'FIRST_LOAD_WAITING', 'FIRST_LOAD', 'OK'];

export type NsuHealthReason =
  | 'CREDENTIAL_MISSING'
  | 'PROVIDER_AUTH_FAILED'
  | 'FAILING_CRITICAL'
  | 'STALE_CRITICAL'
  | 'GAP_NOT_RECOVERED'
  | 'FAILING'
  | 'STALE'
  | 'READ_FAILURES_PENDING'
  | 'READ_FAILURES_STILL_FAILING'
  | 'SKIPPED_NSU'
  | 'PARALLEL_OVERDUE'
  | 'CREDENTIAL_CHANGED'
  | 'FIRST_LOAD'
  | 'FIRST_LOAD_WAITING';

export interface NsuFirstLoadDTO {
  remainingNsu: number;
  /** Nulo sem ciclo medido. */
  estimatedEndAt: string | null;
}

export interface NsuTodayDTO {
  requests: number;
  fetched: number;
  storedNew: number;
  unmatched: number;
  parseErrors: number;
  skippedNsu: number;
  discardedTooOld: number;
}

export interface NsuParallelSummaryDTO {
  streakDays: number;
  requiredDays: number;
  ready: boolean;
  overdue: boolean;
}

export interface NsuFirmHealthDTO {
  firmId: string;
  firmName: string;
  effectiveMode: CaptureEffectiveMode;
  health: NsuHealth;
  reasons: NsuHealthReason[];
  lagNsu: number | null;
  lastUpToDateAt: string | null;
  lastSuccessAt: string | null;
  consecutiveFailures: number;
  failureCode: string | null;
  warningCode: string | null;
  firstLoad: NsuFirstLoadDTO | null;
  today: NsuTodayDTO | null;
  readFailuresPending: number;
  parallel: NsuParallelSummaryDTO | null;
}

export type ReadFailureReason =
  | 'EMPTY_FILE'
  | 'NOT_XML'
  | 'UNKNOWN_ROOT'
  | 'EVENT_WITHOUT_KEY'
  | 'EVENT_WITHOUT_DATE'
  | 'DOCUMENT_WITHOUT_DATE'
  | 'NFSE_UNPARSED'
  | 'INGESTION_REJECTED'
  | 'STORE_SKIPPED'
  | 'NOT_DELIVERED';

export type ReadFailureStatus = 'PENDING' | 'RESOLVED' | 'STILL_FAILING' | 'IGNORED_TYPE' | 'EXPIRED';

export interface ReadFailureDTO {
  id: string;
  firmId: string;
  firmName: string;
  lotFrom: number;
  lotTo: number;
  nsu: number | null;
  reason: ReadFailureReason;
  rootElement: string | null;
  status: ReadFailureStatus;
  attempts: number;
  detectedAt: string;
  lastAttemptAt: string | null;
  readerVersion: number;
}

export interface ReadFailureSummaryRowDTO {
  reason: ReadFailureReason;
  rootElement: string | null;
  status: ReadFailureStatus;
  count: number;
}

export interface ReadFailureReprocessRequestDTO {
  firmId: string;
  ids?: string[];
}

export interface ReadFailureReprocessQueuedDTO {
  queued: number;
}

export type NsuFirmsSort = 'health,desc' | 'lagNsu,desc' | 'lagNsu,asc' | 'firmName,asc' | 'firmName,desc';

export interface NsuFirmsFilter {
  health: NsuHealth | null;
  mode: CaptureEffectiveMode | null;
  sort: NsuFirmsSort;
  /** Começa em 0, como na API. */
  page: number;
}

export interface ReadFailuresFilter {
  firmId: string | null;
  status: ReadFailureStatus | null;
  reason: ReadFailureReason | null;
  page: number;
}

export const NSU_HEALTH_LABELS: Record<NsuHealth, string> = {
  CRITICAL: 'Crítico',
  ATTENTION: 'Atenção',
  FIRST_LOAD_WAITING: 'Primeira carga na fila',
  FIRST_LOAD: 'Primeira carga',
  OK: 'Em ordem',
};

export const NSU_HEALTH_HINTS: Record<NsuHealth, string> = {
  CRITICAL: 'A captura por NSU está parada ou muito atrasada: precisa de ação.',
  ATTENTION: 'A captura continua, mas há algo para olhar.',
  FIRST_LOAD_WAITING: 'A primeira carga espera a vez de um escritório que já está carregando.',
  FIRST_LOAD: 'A primeira carga do histórico da conta está em andamento.',
  OK: 'Sem problema conhecido.',
};

/** Tom da etiqueta (classes `state-badge` do projeto) e ícone: o texto sempre acompanha. */
export const NSU_HEALTH_TONES: Record<NsuHealth, string> = {
  CRITICAL: 'danger',
  ATTENTION: 'warn',
  FIRST_LOAD_WAITING: 'info',
  FIRST_LOAD: 'info',
  OK: 'ok',
};

export const NSU_HEALTH_ICONS: Record<NsuHealth, string> = {
  CRITICAL: 'circle-xmark',
  ATTENTION: 'triangle-exclamation',
  FIRST_LOAD_WAITING: 'hourglass-half',
  FIRST_LOAD: 'arrows-rotate',
  OK: 'circle-check',
};

export const NSU_REASON_LABELS: Record<NsuHealthReason, string> = {
  CREDENTIAL_MISSING: 'Sem chave do SIEG',
  PROVIDER_AUTH_FAILED: 'SIEG recusou a chave',
  FAILING_CRITICAL: 'Falhas seguidas há muito tempo',
  STALE_CRITICAL: 'Sem ficar em dia há muito tempo',
  GAP_NOT_RECOVERED: 'Lacuna de NSU sem recuperação',
  FAILING: 'Falhas seguidas',
  STALE: 'Sem ficar em dia há um tempo',
  READ_FAILURES_PENDING: 'Erros de leitura pendentes',
  READ_FAILURES_STILL_FAILING: 'Erros de leitura que continuam falhando',
  SKIPPED_NSU: 'NSU pulados hoje',
  PARALLEL_OVERDUE: 'Paralelo passou da data-alvo',
  CREDENTIAL_CHANGED: 'Chave do SIEG trocada',
  FIRST_LOAD: 'Primeira carga em andamento',
  FIRST_LOAD_WAITING: 'Primeira carga esperando a vez',
};

export const READ_FAILURE_REASON_LABELS: Record<ReadFailureReason, string> = {
  EMPTY_FILE: 'Arquivo vazio',
  NOT_XML: 'Não é um XML válido',
  UNKNOWN_ROOT: 'Tipo de XML que o leitor não conhece',
  EVENT_WITHOUT_KEY: 'Evento sem chave de acesso',
  EVENT_WITHOUT_DATE: 'Evento sem data',
  DOCUMENT_WITHOUT_DATE: 'Documento sem data de referência',
  NFSE_UNPARSED: 'NFS-e que o leitor não conseguiu ler',
  INGESTION_REJECTED: 'Recusado na gravação',
  STORE_SKIPPED: 'Pulado ao gravar o lote',
  NOT_DELIVERED: 'Não entregue pelo SIEG (em reconsulta)',
};

/** Explicação de motivos que pedem uma (tooltip e texto de apoio na lista). */
export const READ_FAILURE_REASON_HINTS: Partial<Record<ReadFailureReason, string>> = {
  NOT_DELIVERED:
    'O SIEG não entregou este NSU; o Taxify tenta de novo automaticamente (5, 10, 20 min… até 12 h). Se não aparecer, o fluxo marca buraco não recuperado.',
};

export const READ_FAILURE_STATUS_LABELS: Record<ReadFailureStatus, string> = {
  PENDING: 'Pendente',
  RESOLVED: 'Resolvido',
  STILL_FAILING: 'Continua falhando',
  IGNORED_TYPE: 'Tipo ignorado',
  EXPIRED: 'Expirado',
};

export const READ_FAILURE_STATUS_TONES: Record<ReadFailureStatus, string> = {
  PENDING: 'warn',
  RESOLVED: 'ok',
  STILL_FAILING: 'danger',
  IGNORED_TYPE: '',
  EXPIRED: '',
};

export const READ_FAILURE_STATUS_ICONS: Record<ReadFailureStatus, string> = {
  PENDING: 'hourglass-half',
  RESOLVED: 'circle-check',
  STILL_FAILING: 'circle-xmark',
  IGNORED_TYPE: 'ban',
  EXPIRED: 'clock',
};

/** Situações abertas: as que o "Reprocessar todas" atinge. */
export const OPEN_READ_FAILURE_STATUSES: ReadFailureStatus[] = ['PENDING', 'STILL_FAILING'];

/** Campo recusado no 400 (`invalidField`) para o texto de reserva. */
export const NSU_CONSOLE_FIELD_LABELS: Record<string, string> = {
  health: 'a saúde',
  mode: 'o modo',
  sort: 'a ordem',
  page: 'a página',
  size: 'o tamanho da página',
  status: 'a situação',
  reason: 'o motivo',
  firmId: 'o escritório',
  ids: 'a seleção',
  days: 'o período em dias',
};
