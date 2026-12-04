import { StatePortalCollectorStatusDTO } from './state-portal-contract';

/**
 * Captura das saídas (NF-e 55 e NFC-e 65) no portal estadual (spec 2026-12-04-captura-saidas-por-uf, rev. 4, seção 6).
 * Datas sem hora chegam como "aaaa-mm-dd" e com hora em ISO 8601 com `-03:00`: a tela só formata. Situações,
 * "importado até", dias sem importar, dias pendentes e previsão vêm prontos do backend.
 * O que a spec não define está em `state-portal-contract.ts`.
 */

export type StatePortalModel = '55' | '65';

/** Situação do canal por empresa e modelo (PES-RN-14), na ordem da regra. */
export type StatePortalStatus = 'NOT_APPLICABLE' | 'NOT_LINKED' | 'NO_RECENT_EMISSION' | 'NEVER_IMPORTED' | 'STALE' | 'COVERED';

/** Motivo do `NOT_APPLICABLE` (PES-RN-02). */
export type StatePortalNotApplicableReason = 'UF_WITHOUT_PROVIDER' | 'UF_DISABLED' | 'COMPANY_WITHOUT_UF';

// ------------------------------------------------------------------ 6.1 --

export interface StatePortalImportTotalsDTO {
  xmlRead: number;
  stored: number;
  alreadyPresent: number;
  events: number;
  ignoredCteAuthorized: number;
  ignoredPassageRecord: number;
  unsupported: number;
  parseErrors: number;
  notNfe: number;
  inactive: number;
  notInPlan: number;
  notInPortfolio: number;
  notRegistered: number;
  /** Aviso: não entra no `xmlRead`. */
  ufMismatch: number;
}

export interface StatePortalImportCompanyDTO {
  companyId: string;
  companyName: string;
  model: StatePortalModel;
  stored: number;
  alreadyPresent: number;
  coveredUntil: string | null;
}

export interface StatePortalRejectionDTO {
  /** Nome dentro do pacote ("downloadNotas_20261203.zip/abc.xml"). */
  fileName: string;
  code: string;
}

export interface StatePortalImportResultDTO {
  importId: string;
  files: number;
  totals: StatePortalImportTotalsDTO;
  /** Por `companyName` e `model`; só as empresas visíveis ao usuário. */
  companies: StatePortalImportCompanyDTO[];
  /** No máximo 100. */
  rejections: StatePortalRejectionDTO[];
}

// ------------------------------------------------------------------ 6.2 --

export interface StatePortalCoverageModelDTO {
  model: StatePortalModel;
  status: StatePortalStatus;
  reason?: StatePortalNotApplicableReason | null;
  coveredFrom: string | null;
  coveredUntil: string | null;
  daysWithoutImport: number | null;
  lastImportAt: string | null;
  documents: number | null;
  lastOutboundAnySourceAt: string | null;
  /** SUPOSIÇÃO 5 do contrato: dias `PENDING` anteriores a hoje. */
  pendingDays?: number | null;
  /** SUPOSIÇÃO 5 do contrato: dias `TOO_MANY_RESULTS` (acima de 500 no e-Fisco). */
  tooManyResultsDays?: number | null;
}

export interface StatePortalCoverageRowDTO {
  companyId: string;
  companyName: string;
  companyDocument: string | null;
  stateRegistration: string | null;
  status: StatePortalStatus;
  reason?: StatePortalNotApplicableReason | null;
  models: StatePortalCoverageModelDTO[];
}

export interface StatePortalPageDTO<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
}

export interface StatePortalCoverageResponseDTO extends StatePortalPageDTO<StatePortalCoverageRowDTO> {
  summary: Partial<Record<StatePortalStatus, number>>;
  /** SUPOSIÇÃO 4 do contrato. */
  collector?: StatePortalCollectorStatusDTO | null;
}

export interface StatePortalCoverageFilter {
  status: StatePortalStatus | null;
  model: StatePortalModel | null;
  companyId: string | null;
  /** Começa em 0 (como na API). */
  page: number;
}

// ------------------------------------------------------------------ 6.3 --

export interface StatePortalImportHistoryDTO {
  importId: string;
  createdAt: string;
  userName: string | null;
  files: number;
  totals: StatePortalImportTotalsDTO;
}

// ------------------------------------------------------------- 6.5 / 6.7 --

export type CollectorStopReason =
  | 'COMPLETED'
  | 'LIMIT_REACHED'
  | 'LOGGED_OUT'
  | 'HTTP_ERROR'
  | 'UNEXPECTED_PAGE'
  | 'UNEXPECTED_DOWNLOAD'
  | 'TAB_CLOSED'
  | 'IMPORT_FAILED'
  | 'STOPPED_BY_USER'
  | 'CAPTCHA_ABANDONED';

export type CollectorRunType = 'MAIN' | 'INTRADAY' | 'CATCH_UP' | 'MANUAL';
export type CollectorRunStatus = 'STARTED' | 'FINISHED' | 'ABANDONED';

/** Linha do histórico das execuções (`StatePortalDTOs.CollectionRun` do backend): só contagens e códigos. */
export interface CollectionRunDTO {
  collectionRunId: string;
  status: CollectorRunStatus;
  phase: 'INITIAL_LOAD' | 'ROUTINE' | null;
  mode: string | null;
  runType: CollectorRunType | null;
  stopReason: CollectorStopReason | null;
  httpStatus: number | null;
  userName: string | null;
  startedAt: string;
  heartbeatAt: string | null;
  finishedAt: string | null;
  requests: number;
  granted: number;
  captchas: number;
  queries: number;
  pages: number;
  downloads: number;
  skippedTooMany: number;
  daysDone: number;
  zipsAccepted: number;
  importFailures: number;
  /** Totais da importação dos ZIPs da execução; pode faltar numa execução sem download. */
  importTotals: StatePortalImportTotalsDTO | null;
  /** O backend ainda não manda; a tela mostra só se vier. */
  extensionVersion?: string | null;
}

// ------------------------------------------------------------------ 6.8 --

export type LinkedListStatus = 'OK' | 'ERROR' | 'BLOCKED' | 'NEVER_READ';

export interface LinkedListDTO {
  readAt: string | null;
  status: LinkedListStatus | string;
  matchedCount: number;
  unmatchedCount: number;
  companies: { companyId: string; companyName: string; companyDocument?: string | null }[];
}

export interface LinkedRefreshDTO {
  status: 'STARTED' | 'ALREADY_RUNNING';
}

// --------------------------------------------------------- Painel (6.4) --

/** `channels.STATE_PORTAL` do painel de captura. */
export interface CaptureStatePortalChannelDTO {
  status: StatePortalStatus;
  reason?: string | null;
  providerKey: string | null;
  mode: 'ASSISTED' | 'AUTOMATIC';
  coveredUntil: string | null;
  daysWithoutImport: number | null;
}

// ------------------------------------------------------------- Erros --

export const STATE_PORTAL_ERRORS = {
  disabled: 'error.stateportal.disabled',
  providerNotFound: 'error.stateportal.provider.not.found',
  providerDisabled: 'error.stateportal.provider.disabled',
  importEmpty: 'error.stateportal.import.empty',
  importUnreadable: 'error.stateportal.import.unreadable',
  tooManyFiles: 'error.stateportal.import.too.many.files',
  tooLarge: 'error.stateportal.import.too.large',
  noXmlFound: 'error.fiscalXml.import.no.xml.found',
  collectorDisabled: 'error.stateportal.collector.disabled',
  linkedListMissing: 'error.stateportal.collector.linked.list.missing',
  dailyLimit: 'error.stateportal.collector.daily.limit',
  runActive: 'error.stateportal.collector.run.active',
  sessionLimit: 'error.stateportal.collector.session.limit',
  linkedTooSoon: 'error.stateportal.linked.too.soon',
  credentialMissing: 'error.stateportal.credential.missing',
  firmBlocked: 'error.firm.access.blocked',
} as const;

/** Textos de reserva (seção 6) quando a API não manda a `message`. `{maxFiles}` e `{maxMb}` vêm do corpo do erro. */
export const STATE_PORTAL_ERROR_TEXTS: Record<string, string> = {
  [STATE_PORTAL_ERRORS.disabled]: 'A importação do portal estadual não está disponível.',
  [STATE_PORTAL_ERRORS.providerNotFound]: 'Não há importação para este estado.',
  [STATE_PORTAL_ERRORS.providerDisabled]: 'A importação deste estado ainda não está ligada.',
  [STATE_PORTAL_ERRORS.importEmpty]: 'Envie ao menos um arquivo ZIP ou XML baixado do portal.',
  [STATE_PORTAL_ERRORS.tooManyFiles]: 'Envie no máximo {maxFiles} arquivos por vez.',
  [STATE_PORTAL_ERRORS.tooLarge]: 'Os arquivos passam de {maxMb} MB. Envie em partes.',
  [STATE_PORTAL_ERRORS.importUnreadable]: 'O arquivo não pôde ser aberto (ZIP corrompido). Baixe de novo no portal e envie outra vez.',
  [STATE_PORTAL_ERRORS.noXmlFound]: 'Nenhum XML foi encontrado nos arquivos enviados.',
  [STATE_PORTAL_ERRORS.collectorDisabled]: 'A coleta no e-Fisco não está disponível.',
  [STATE_PORTAL_ERRORS.linkedListMissing]: 'Atualize a lista de empresas vinculadas ao contador antes de coletar.',
  [STATE_PORTAL_ERRORS.dailyLimit]: 'O limite diário de consultas ao e-Fisco foi atingido. Tente amanhã.',
  [STATE_PORTAL_ERRORS.runActive]: 'Já existe uma coleta em andamento neste escritório.',
  [STATE_PORTAL_ERRORS.sessionLimit]: 'A rodada atingiu o teto de consultas por sessão.',
  [STATE_PORTAL_ERRORS.linkedTooSoon]: 'A lista foi lida há pouco. Tente de novo mais tarde.',
  [STATE_PORTAL_ERRORS.credentialMissing]: 'Falta o certificado do contador (e-CPF) usado na Fronteira para ler a lista.',
  [STATE_PORTAL_ERRORS.firmBlocked]: 'O escritório está em somente leitura: a importação está parada. Fale com a CS Hub.',
};

/** Códigos das rejeições por arquivo (`rejections[].code`). Code desconhecido aparece como veio. */
export const STATE_PORTAL_REJECTION_TEXTS: Record<string, string> = {
  'error.fiscalXml.import.parse': 'XML que não abre (corrompido ou incompleto)',
  'error.stateportal.import.unreadable': 'arquivo que não abre (ZIP corrompido); baixe de novo no portal',
};
