/** Importação de certificados A1 em lote (spec 2026-12-02-importacao-certificados-a1-em-lote, seção 6). */

export type CertificateImportResult =
  | 'LINKED'
  | 'REPLACED'
  | 'KEPT_CURRENT'
  | 'ALREADY_CURRENT'
  | 'DUPLICATE'
  | 'COMPANY_NOT_FOUND'
  | 'COMPANY_AMBIGUOUS'
  | 'COMPANY_INACTIVE'
  | 'WRONG_PASSWORD'
  | 'INVALID_FILE'
  | 'NO_CNPJ'
  | 'EXPIRED'
  | 'BATCH_LIMIT'
  | 'ERROR';

export const CERTIFICATE_IMPORT_RESULTS: readonly CertificateImportResult[] = [
  'LINKED',
  'REPLACED',
  'KEPT_CURRENT',
  'ALREADY_CURRENT',
  'DUPLICATE',
  'COMPANY_NOT_FOUND',
  'COMPANY_AMBIGUOUS',
  'COMPANY_INACTIVE',
  'WRONG_PASSWORD',
  'INVALID_FILE',
  'NO_CNPJ',
  'EXPIRED',
  'BATCH_LIMIT',
  'ERROR',
];

export type CertificateImportSummary = Record<CertificateImportResult, number>;

export interface CertificateImportSettings {
  enabled: boolean;
  encryptionConfigured: boolean;
  /** Decisão temporária: sem chave, grava sem criptografia. */
  allowWithoutEncryptionKey: boolean;
  maxFilesPerRequest: number;
  maxFilesPerBatch: number;
  maxFileSizeBytes: number;
  expiringWarningDays: number;
}

/** Item enviado: o nome do arquivo nunca vai ao servidor (CI-RN-04). */
export interface CertificateImportRequestItem {
  ref: number;
  contentBase64: string;
  password: string;
  targetCompanyId?: string | null;
}

export interface CertificateImportCompanyRef {
  id: string;
  name: string;
  cnpj: string;
}

export interface CertificateImportCertificate {
  cnpj: string | null;
  holderName: string | null;
  validFrom: string | null;
  validUntil: string | null;
  expiringSoon: boolean;
}

export interface CertificateImportItemResult {
  ref: number;
  result: CertificateImportResult;
  certificate: CertificateImportCertificate | null;
  company: CertificateImportCompanyRef | null;
  current: { validUntil: string | null; source: 'OWN' | 'HEAD_OFFICE' | 'NONE' } | null;
  sameRootCompanies: CertificateImportCompanyRef[];
  message: string | null;
}

export interface CertificateImportResponse {
  items: CertificateImportItemResult[];
  summary: CertificateImportSummary;
}

export interface CertificateImportBatchStart {
  batchId: string;
  startedAt: string;
}

export type CertificateImportBatchStatus = 'OPEN' | 'FINISHED' | 'INTERRUPTED';

export interface CertificateImportBatchDTO {
  batchId: string;
  userName: string;
  startedAt: string;
  finishedAt: string | null;
  status: CertificateImportBatchStatus;
  expectedFiles: number;
  processedFiles: number;
  summary: Partial<CertificateImportSummary>;
}

export interface CertificateImportPage {
  content: CertificateImportBatchDTO[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export const CERTIFICATE_IMPORT_ERRORS = {
  batchNotFound: 'error.certificate.import.batch.not.found',
  batchClosed: 'error.certificate.import.batch.closed',
  encryptionKeyMissing: 'error.certificate.import.encryption.key.missing',
  itemsEmpty: 'error.certificate.import.items.empty',
  itemsTooMany: 'error.certificate.import.items.too.many',
  refDuplicated: 'error.certificate.import.ref.duplicated',
  tooLarge: 'error.certificate.import.too.large',
  busy: 'error.certificate.import.busy',
} as const;

/** Texto de reserva por code, para quando a API não mandar a `message`. */
export const CERTIFICATE_IMPORT_ERROR_FALLBACK: Record<string, string> = {
  [CERTIFICATE_IMPORT_ERRORS.batchNotFound]: 'Importação não encontrada.',
  [CERTIFICATE_IMPORT_ERRORS.batchClosed]: 'Esta importação já foi encerrada. Comece uma nova.',
  [CERTIFICATE_IMPORT_ERRORS.encryptionKeyMissing]:
    'O servidor está sem a chave de criptografia dos certificados. Fale com o suporte antes de importar em lote.',
  [CERTIFICATE_IMPORT_ERRORS.itemsEmpty]: 'Selecione ao menos um certificado.',
  [CERTIFICATE_IMPORT_ERRORS.itemsTooMany]: 'Envie menos certificados por vez.',
  [CERTIFICATE_IMPORT_ERRORS.refDuplicated]: 'Arquivo repetido na mesma remessa.',
  [CERTIFICATE_IMPORT_ERRORS.tooLarge]: 'Remessa grande demais.',
  [CERTIFICATE_IMPORT_ERRORS.busy]: 'Há outra importação em andamento. Tente de novo em instantes.',
};

/** Texto da tela por resultado (seção 6.5), usado quando a API não manda `message` e no CSV. */
export const CERTIFICATE_IMPORT_RESULT_LABEL: Record<CertificateImportResult, string> = {
  LINKED: 'Vinculado',
  REPLACED: 'Substitui o atual',
  KEPT_CURRENT: 'Mantém o atual',
  ALREADY_CURRENT: 'Já cadastrado',
  DUPLICATE: 'Arquivo repetido',
  COMPANY_NOT_FOUND: 'Empresa não encontrada',
  COMPANY_AMBIGUOUS: 'Empresa duplicada',
  COMPANY_INACTIVE: 'Empresa inativa',
  WRONG_PASSWORD: 'Senha incorreta',
  INVALID_FILE: 'Arquivo inválido',
  NO_CNPJ: 'Sem CNPJ',
  EXPIRED: 'Vencido',
  BATCH_LIMIT: 'Limite do lote',
  ERROR: 'Erro ao gravar',
};

export const CERTIFICATE_IMPORT_RESULT_MESSAGE: Record<CertificateImportResult, string> = {
  LINKED: 'Vinculado à empresa.',
  REPLACED: 'Substitui o certificado atual.',
  KEPT_CURRENT: 'Mantido o certificado atual (o enviado vence antes).',
  ALREADY_CURRENT: 'Este certificado já está cadastrado na empresa.',
  DUPLICATE: 'Arquivo repetido nesta importação.',
  COMPANY_NOT_FOUND: 'Nenhuma empresa do escritório com este CNPJ.',
  COMPANY_AMBIGUOUS: 'Há mais de uma empresa com este CNPJ; envie pela tela da empresa.',
  COMPANY_INACTIVE: 'A empresa está inativa; reative-a ou envie pela tela da empresa.',
  WRONG_PASSWORD: 'Senha incorreta.',
  INVALID_FILE: 'Arquivo inválido: não é um certificado A1 (.pfx/.p12) ou é grande demais.',
  NO_CNPJ: 'Certificado sem CNPJ (e-CPF ou outro tipo); não é vinculado em lote.',
  EXPIRED: 'Certificado vencido.',
  BATCH_LIMIT: 'Limite de arquivos por importação atingido.',
  ERROR: 'Não foi possível gravar agora. Tente este arquivo de novo.',
};
