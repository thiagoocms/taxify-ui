import { Injectable, signal } from '@angular/core';
import { CompanyDTO } from '../../core/models/company.model';
import { InvoiceTypeParam } from './invoice-type-filter';
import { FiscalDirection, FiscalXmlSearchFilterDTO, FiscalXmlSummaryDTO, FiscalXmlTotalsDTO } from '../../core/models/fiscal-xml.model';

export interface InvoiceSearchState {
  company: CompanyDTO | null;
  dataEmissaoInicio: string;
  dataEmissaoFim: string;
  numero: string;
  participant: string;
  cfops?: string[];
  /** Tipo da lista quando a busca foi feita (a URL manda: outro tipo = busca de novo). */
  invoiceType?: InvoiceTypeParam;
  onlyDivergent?: boolean;
  direction: FiscalDirection | null;
  totals: FiscalXmlTotalsDTO | null;
  period: string;
  pageIndex: number;
  totalPages: number;
  totalElements: number;
  xmls: FiscalXmlSummaryDTO[];
  /** Corpo da busca que gerou a lista (sem a página): é o que o "Exportar XML" manda. */
  appliedFilter?: FiscalXmlSearchFilterDTO | null;
}

/**
 * Keeps the last search of the "Notas fiscais" list alive across navigation, so
 * opening a note's detail page and coming back lands on the same results/page
 * instead of an empty form.
 */
@Injectable({ providedIn: 'root' })
export class InvoiceStateService {
  readonly search = signal<InvoiceSearchState | null>(null);
}
