import { FiscalDocumentType } from '../../core/models/fiscal-xml.model';

/**
 * Filtro de tipo da lista de notas (MENU-RN-08 e NSU-RN-33). O parâmetro `tipo` da URL é o que o menu usa
 * (`/notas-fiscais?tipo=NFCE`); a API recebe `documentTypes`. O CT-e tem a própria tela (`/ct-e`).
 */
export type InvoiceTypeParam = 'NFE' | 'NFCE' | 'NFE_NFCE';

export const DEFAULT_INVOICE_TYPE: InvoiceTypeParam = 'NFE';

export const INVOICE_TYPE_LABELS: Record<InvoiceTypeParam, string> = {
  NFE: 'NF-e',
  NFCE: 'NFC-e',
  NFE_NFCE: 'NF-e e NFC-e',
};

const DOCUMENT_TYPES: Record<InvoiceTypeParam, FiscalDocumentType[]> = {
  NFE: ['NFE'],
  NFCE: ['NFCE'],
  NFE_NFCE: ['NFE', 'NFCE'],
};

/** Valor da URL → tipo; ausente ou desconhecido usa o padrão (NF-e). */
export function parseInvoiceType(value: string | null | undefined): InvoiceTypeParam {
  return value === 'NFCE' || value === 'NFE_NFCE' || value === 'NFE' ? value : DEFAULT_INVOICE_TYPE;
}

/** Tipos enviados na lista e nos totais. */
export function documentTypesFor(type: InvoiceTypeParam): FiscalDocumentType[] {
  return [...DOCUMENT_TYPES[type]];
}

/** Valor do `tipo` na URL; o padrão sai da URL (null remove o parâmetro). */
export function invoiceTypeToParam(type: InvoiceTypeParam): InvoiceTypeParam | null {
  return type === DEFAULT_INVOICE_TYPE ? null : type;
}

/** Artigo da Ajuda da lista: NFC-e tem o próprio; NF-e e "NF-e e NFC-e" usam o de NF-e. */
export function helpIdForInvoiceType(type: InvoiceTypeParam): string {
  return type === 'NFCE' ? 'nfce' : 'notas-fiscais';
}
