import { FiscalDocumentStatus, FiscalDocumentType } from './fiscal-xml.model';
import { Page } from './page.model';

/**
 * CT-e da empresa (spec captura SIEG por NSU, seções 5A e 6.1; `GET /transport-documents`). Os valores chegam em
 * `BigDecimal` (2 casas; a alíquota, 4) e as datas com hora em ISO sem fuso (horário de Recife): a tela só formata.
 * Nenhum total de CT-e entra em total de nota, apuração ou relatório (CX-RN-40).
 */

/** Papéis da empresa no CT-e (qualquer um dos marcados em `CteParticipation`). */
export type CteRole = 'ISSUER' | 'SENDER' | 'SHIPPER' | 'RECEIVER' | 'RECIPIENT' | 'TAKER';

export const CTE_ROLES: readonly CteRole[] = ['ISSUER', 'SENDER', 'SHIPPER', 'RECEIVER', 'RECIPIENT', 'TAKER'];

export const CTE_ROLE_LABELS: Record<CteRole, string> = {
  ISSUER: 'Emitente',
  SENDER: 'Remetente',
  SHIPPER: 'Expedidor',
  RECEIVER: 'Recebedor',
  RECIPIENT: 'Destinatário',
  TAKER: 'Tomador',
};

export const CTE_STATUSES: readonly FiscalDocumentStatus[] = ['AUTHORIZED', 'CANCELED'];

export const CTE_STATUS_LABELS: Record<FiscalDocumentStatus, string> = {
  AUTHORIZED: 'Autorizado',
  CANCELED: 'Cancelado',
};

/** Origem de um CT-e (CTD-RN-15): SIEG, distribuição da SEFAZ ou upload. */
export type CteSource = 'SIEG' | 'SEFAZ_DFE' | 'UPLOAD';

export const CTE_SOURCES: readonly CteSource[] = ['SIEG', 'SEFAZ_DFE', 'UPLOAD'];

/** Selo curto da origem. */
export const CTE_SOURCE_LABELS: Record<CteSource, string> = {
  SIEG: 'SIEG',
  SEFAZ_DFE: 'SEFAZ',
  UPLOAD: 'Upload',
};

/** Como o CT-e chegou por aquela origem (`mode`); `NONE` e valores desconhecidos não têm texto. */
export const CTE_SOURCE_MODE_LABELS: Record<string, string> = {
  PERIOD: 'por período',
  NSU: 'por NSU',
  CURSOR: 'pela distribuição da SEFAZ',
};

export interface TransportSourceDTO {
  source: CteSource | string;
  mode: string | null;
  /** ISO com -03:00. */
  firstSeenAt: string | null;
}

/** Ordenações aceitas (`sort`); o padrão da API é `issueDate,desc`. */
export type CteSortField = 'issueDate' | 'serviceTotal' | 'number';
export type CteSortDirection = 'asc' | 'desc';

export interface TransportDocumentFilter {
  companyId: string;
  /** "aaaa-mm-dd"; as duas datas são obrigatórias e cabem em 366 dias. */
  issuedFrom: string;
  issuedTo: string;
  roles?: CteRole[];
  status?: FiscalDocumentStatus;
  /** Chave de 44 dígitos de uma NF-e transportada. */
  nfeAccessKey?: string;
  /** Número, nome ou dígitos do documento de um participante. */
  search?: string;
  /** Só os CT-e que chegaram por esta origem. */
  source?: CteSource;
  page: number;
  size: number;
  sort?: string;
}

export interface TransportDocumentSummaryDTO {
  id: string;
  accessKey: string | null;
  number: string | null;
  series: string | null;
  issueDate: string | null;
  status: FiscalDocumentStatus | null;
  /** Todos os papéis da empresa neste CT-e. */
  roles: CteRole[];
  primaryRole: CteRole | null;
  issuerName: string | null;
  /** Papel do tomador no CT-e (`SENDER`, `SHIPPER`, `RECEIVER`, `RECIPIENT` ou `OTHER`): NÃO é papel da empresa (esses são `roles`). */
  takerRole: string | null;
  /** Descrição pronta do `takerRole` (Remetente, Expedidor, Recebedor, Destinatário, Outro); nulo = mostrar o código. */
  takerRoleLabel: string | null;
  takerName: string | null;
  originUf: string | null;
  destinationUf: string | null;
  /** `vTPrest`: valor do serviço (frete). */
  serviceTotal: number | null;
  icmsAmount: number | null;
  nfeRefCount: number;
  linkedNfeCount: number;
  /** false = CT-e copiado sem leitura completa: só os campos que existem. */
  parsed: boolean;
  /** Origens do CT-e, a primeira vista primeiro (CTD-RN-15); ausente em backend sem o recurso. */
  sources?: TransportSourceDTO[] | null;
}

export interface TransportParticipantDTO {
  /** CNPJ ou CPF; o CPF vem mascarado (`***.456.789-**`). */
  document: string | null;
  documentType: string | null;
  name: string | null;
  uf: string | null;
}

export interface TransportRouteDTO {
  originCityCode: string | null;
  originUf: string | null;
  destinationCityCode: string | null;
  destinationUf: string | null;
}

export interface TransportIcmsDTO {
  group: string | null;
  cst: string | null;
  base: number | null;
  rate: number | null;
  amount: number | null;
}

export interface TransportNfeRefDTO {
  referencedAccessKey: string;
  /** Preenchido quando a NF-e/NFC-e é da mesma empresa e já está no Taxify. */
  referencedDocumentId: string | null;
  nfeNumber: string | null;
  nfeIssuerName: string | null;
  fiscalDocumentType: FiscalDocumentType | null;
}

export interface TransportEventDTO {
  type: string;
  date: string | null;
}

export interface TransportDocumentDetailDTO extends TransportDocumentSummaryDTO {
  cteType: string | null;
  serviceType: string | null;
  modal: string | null;
  /** Descrições prontas dos códigos; nulas quando o código não tem descrição (a tela mostra o código). */
  cteTypeLabel: string | null;
  serviceTypeLabel: string | null;
  modalLabel: string | null;
  cfop: string | null;
  operationNature: string | null;
  issuer: TransportParticipantDTO | null;
  sender: TransportParticipantDTO | null;
  shipper: TransportParticipantDTO | null;
  receiver: TransportParticipantDTO | null;
  recipient: TransportParticipantDTO | null;
  taker: TransportParticipantDTO | null;
  route: TransportRouteDTO | null;
  amountReceivable: number | null;
  cargoValue: number | null;
  icms: TransportIcmsDTO | null;
  canceledAt: string | null;
  nfeRefs: TransportNfeRefDTO[];
  events: TransportEventDTO[];
  /** false = o arquivo foi expurgado: sem download do XML. */
  xmlAvailable: boolean;
}

export type TransportDocumentPage = Page<TransportDocumentSummaryDTO>;

/** Codes de erro das telas de CT-e. */
export const TRANSPORT_ERRORS = {
  notFound: 'error.transport.document.not.found',
  filterInvalid: 'error.transport.filter.invalid',
  documentFilterInvalid: 'error.document.filter.invalid',
} as const;

/** Texto de reserva por code (a `message` da API vale mais). */
export const TRANSPORT_ERROR_FALLBACKS: Record<string, string> = {
  [TRANSPORT_ERRORS.notFound]: 'CT-e não encontrado.',
  [TRANSPORT_ERRORS.filterInvalid]: 'Filtro inválido.',
  [TRANSPORT_ERRORS.documentFilterInvalid]: 'Filtro inválido.',
};
