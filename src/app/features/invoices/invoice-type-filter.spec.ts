import {
  documentTypesFor,
  INVOICE_TYPE_LABELS,
  invoiceTypeToParam,
  parseInvoiceType,
} from './invoice-type-filter';

describe('filtro de tipo da lista de notas', () => {
  it('lê o tipo da URL e usa NF-e quando falta ou é desconhecido', () => {
    expect(parseInvoiceType('NFCE')).toBe('NFCE');
    expect(parseInvoiceType('NFE_NFCE')).toBe('NFE_NFCE');
    expect(parseInvoiceType('NFE')).toBe('NFE');
    expect(parseInvoiceType(null)).toBe('NFE');
    expect(parseInvoiceType('CTE')).toBe('NFE');
    expect(parseInvoiceType('nfce')).toBe('NFE');
    expect(parseInvoiceType('')).toBe('NFE');
  });

  it('manda `documentTypes` por tipo, sem nunca incluir CT-e', () => {
    expect(documentTypesFor('NFE')).toEqual(['NFE']);
    expect(documentTypesFor('NFCE')).toEqual(['NFCE']);
    expect(documentTypesFor('NFE_NFCE')).toEqual(['NFE', 'NFCE']);
  });

  it('devolve cópias: mudar o resultado não muda o filtro seguinte', () => {
    documentTypesFor('NFE').push('CTE');
    expect(documentTypesFor('NFE')).toEqual(['NFE']);
  });

  it('o padrão sai da URL; os outros ficam', () => {
    expect(invoiceTypeToParam('NFE')).toBeNull();
    expect(invoiceTypeToParam('NFCE')).toBe('NFCE');
    expect(invoiceTypeToParam('NFE_NFCE')).toBe('NFE_NFCE');
  });

  it('rótulos em pt', () => {
    expect(INVOICE_TYPE_LABELS['NFE_NFCE']).toBe('NF-e e NFC-e');
  });
});
