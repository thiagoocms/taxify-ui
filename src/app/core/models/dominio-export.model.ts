import { FiscalXmlOrigin, ReviewStatus } from './fiscal-xml.model';

/** Codes de erro da exportação para o Domínio (spec exportacao-dominio-entradas, seção 6.6). */
export const DOMINIO_ERRORS = {
  disabled: 'error.dominioExport.disabled',
  filterInvalid: 'error.dominioExport.filter.invalid',
  empty: 'error.dominioExport.empty',
  tooMany: 'error.dominioExport.too.many',
  nothingExportable: 'error.dominioExport.nothing.exportable',
  layoutNotConfigured: 'error.dominioExport.layout.notConfigured',
  xmlMirrorDisabled: 'error.dominioExport.xmlMirror.disabled',
  busy: 'error.export.busy',
  accumulatorCfopInvalid: 'error.dominioExport.accumulator.cfop.invalid',
  accumulatorInvalid: 'error.dominioExport.accumulator.invalid',
  accumulatorDuplicate: 'error.dominioExport.accumulator.duplicate',
  accumulatorFirmAdminOnly: 'error.dominioExport.accumulator.firm.admin.only',
  accumulatorNotFound: 'error.dominioExport.accumulator.not.found',
  companyNotFound: 'error.Company.not.found',
} as const;

/** Textos de reserva (pt) quando a API não manda a `message`. */
export const DOMINIO_FALLBACK_TEXT: Record<string, string> = {
  [DOMINIO_ERRORS.disabled]: 'A exportação para o Domínio não está disponível.',
  [DOMINIO_ERRORS.filterInvalid]: 'Os filtros da exportação são inválidos. Confira o período (até 31 dias).',
  [DOMINIO_ERRORS.empty]: 'Nenhuma nota de entrada com estes filtros.',
  [DOMINIO_ERRORS.tooMany]: 'São notas demais com estes filtros para um arquivo só. Reduza o período ou use mais filtros.',
  [DOMINIO_ERRORS.nothingExportable]: 'Nenhuma nota do filtro pode ser exportada: veja os motivos na prévia.',
  [DOMINIO_ERRORS.layoutNotConfigured]: 'A exportação para o Domínio ainda está em homologação: faltam os códigos do leiaute',
  [DOMINIO_ERRORS.xmlMirrorDisabled]: 'Exportação em XML para o Domínio não disponível.',
  [DOMINIO_ERRORS.busy]: 'Há outras exportações em andamento. Tente de novo em alguns segundos.',
  [DOMINIO_ERRORS.accumulatorCfopInvalid]: 'CFOP de entrada inválido: informe 4 dígitos começando com 1, 2 ou 3.',
  [DOMINIO_ERRORS.accumulatorInvalid]: 'Código do acumulador inválido.',
  [DOMINIO_ERRORS.accumulatorDuplicate]: 'Já existe um acumulador para este CFOP neste escopo.',
  [DOMINIO_ERRORS.accumulatorFirmAdminOnly]: 'Só o administrador do escritório altera os acumuladores do escritório.',
  [DOMINIO_ERRORS.accumulatorNotFound]: 'Acumulador não encontrado. A lista foi atualizada.',
  [DOMINIO_ERRORS.companyNotFound]: 'Empresa não encontrada.',
  network: 'Não deu para concluir a operação. Tente de novo.',
  generic: 'Não foi possível concluir a operação com o Domínio. Tente de novo.',
};

export type DominioFormat = 'XML_ESPELHO' | 'TXT';

export type DominioSettings =
  | { enabled: false }
  | {
      enabled: true;
      maxDocuments: number;
      accumulatorRequired: boolean;
      /** Disponíveis, XML primeiro. Ausente em backend antigo: só TXT. */
      formats?: DominioFormat[];
      defaultFormat?: DominioFormat | null;
      txtAvailable?: boolean;
      xmlMirrorAvailable?: boolean;
    };

/** Corpo do `POST /dominio-exports` e `/preview`. */
export interface DominioExportFilter {
  companyId: string;
  dataEmissaoInicio: string;
  dataEmissaoFim: string;
  numero?: string;
  participant?: string;
  reviewStatus?: ReviewStatus;
  origem?: FiscalXmlOrigin;
  fonte?: 'SO_SIEG' | 'SO_SEFAZ';
  divergencia?: boolean;
  cfops?: string[];
  includeDivergent: boolean;
}

export type DominioExclusionReason =
  | 'CANCELADA'
  | 'EMISSAO_PROPRIA'
  | 'RESUMO_SEM_XML_COMPLETO'
  | 'SEM_XML'
  | 'DIVERGENTE'
  | 'SEM_REGRA'
  | 'REGRA_INVALIDA'
  | 'SEM_IDDEST'
  | 'SEM_ACUMULADOR'
  | 'XML_ILEGIVEL'
  | 'CFOP_RETIFICADO_SAIDA'
  | 'CFOP_RETIFICADO_INVALIDO'
  | 'RETIFICADA_INCONSISTENTE';

export type DominioAccumulatorScope = 'FIRM' | 'COMPANY';

export interface DominioExcludedReason {
  reason: DominioExclusionReason | string;
  notes: number;
}

export interface DominioPreviewCfop {
  cfop: string;
  notes: number;
  items: number;
  /** BigDecimal em texto. */
  productsAmount: string;
  accumulatorCode: string | null;
  accumulatorScope: DominioAccumulatorScope | null;
}

export interface DominioProductWithoutRule {
  productCode: string;
  description: string | null;
  supplierDocument: string | null;
  supplierCfop: string | null;
  occurrences: number;
}

export interface DominioProductInvalidRule {
  productCode: string;
  ruleId: string;
  ruleCfop: string;
  occurrences: number;
}

export interface DominioWarning {
  code: string;
  notes: number;
}

export interface DominioPreview {
  companyId: string;
  periodStart: string;
  periodEnd: string;
  notesInFilter: number;
  exportableNotes: number;
  exportableItems: number;
  excludedByReason: DominioExcludedReason[];
  cfops: DominioPreviewCfop[];
  productsWithoutRule: DominioProductWithoutRule[];
  productsWithoutRuleTotal: number;
  productsWithInvalidRule: DominioProductInvalidRule[];
  warnings: DominioWarning[];
  limit: number;
}

export interface DominioExportHistory {
  id: string;
  createdDate: string;
  userName: string;
  periodStart: string;
  periodEnd: string;
  exportedNotes: number;
  exportedItems: number;
  excludedNotes: number;
  fileSha256: string;
  /** Linhas antigas: TXT. */
  format?: DominioFormat;
  /** Só no XML. */
  mirroredNotes?: number | null;
  mirroredItems?: number | null;
}

export type DominioXmlVersion = 'ORIGINAL' | 'RETIFICADA' | 'RETIFICADA_COM_ESPELHO';
export type DominioMirrorStatus = 'ESPELHO' | 'CFOP_RETIFICADO_SAIDA' | 'CFOP_RETIFICADO_INVALIDO';

export interface DominioXmlWarning {
  code: string;
  notes: number;
  items: number;
}

export interface DominioMirrorSummary {
  supplierCfop: string;
  rectifiedCfop: string;
  mirrorCfop: string;
  sameAsSupplier: boolean;
  /** true: os 3 últimos dígitos mudaram em relação ao fornecedor. Ausente = sem alerta. */
  operationChanged?: boolean;
  notes: number;
  items: number;
}

export interface DominioMirrorItem {
  documentId: string;
  number: string;
  series: string;
  issueDate: string;
  accessKey: string | null;
  supplierDocument: string | null;
  supplierName: string | null;
  itemNumber: number;
  productCode: string;
  description: string | null;
  supplierCfop: string;
  rectifiedCfop: string;
  mirrorCfop: string | null;
  sameAsSupplier: boolean;
  /** true: os 3 últimos dígitos mudaram em relação ao fornecedor. Ausente = sem alerta. */
  operationChanged?: boolean;
  status: DominioMirrorStatus;
}

export interface DominioXmlItemsPage {
  content: DominioMirrorItem[];
  page: number;
  size: number;
  totalElements: number;
}

/** Resposta do `POST /dominio-exports/xml/preview`. */
export interface DominioXmlPreview {
  companyId: string;
  periodStart: string;
  periodEnd: string;
  notesInFilter: number;
  exportableNotes: number;
  byVersion: Partial<Record<DominioXmlVersion, number>>;
  mirroredItems: number;
  excludedByReason: DominioExcludedReason[];
  warnings: DominioXmlWarning[];
  mirrorSummary: DominioMirrorSummary[];
  items: DominioXmlItemsPage;
  limit: number;
}

export interface DominioAccumulator {
  id: string;
  companyId: string | null;
  scope: DominioAccumulatorScope;
  entryCfop: string;
  accumulatorCode: string;
  effective: boolean;
}

export interface DominioAccumulatorCreate {
  companyId: string | null;
  entryCfop: string;
  accumulatorCode: string;
}

/** O ZIP com o que os cabeçalhos informam. */
export interface DominioZipResult {
  blob: Blob;
  filename: string | null;
  exportId: string | null;
  notes: number | null;
  items: number | null;
  excluded: number | null;
  /** Só no XML. */
  mirroredNotes: number | null;
  mirroredItems: number | null;
}
