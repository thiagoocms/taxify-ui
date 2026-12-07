import { Injectable, signal } from '@angular/core';
import { CompanyDTO } from '../../core/models/company.model';
import { InvoiceTypeParam } from './invoice-type-filter';
import { FiscalDirection, FiscalXmlDetailDTO, FiscalXmlSearchFilterDTO, FiscalXmlSummaryDTO, FiscalXmlTotalsDTO } from '../../core/models/fiscal-xml.model';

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

  /** Atualiza na hora a linha da nota na cópia guardada da lista (no-op se a nota não está lá). */
  patchXml(documentId: string, patch: Partial<FiscalXmlSummaryDTO>): void {
    this.search.update((state) => patchSavedXml(state, documentId, patch));
  }

  /** Reflete na lista guardada o resultado de conferir/desfazer/divergência devolvido pelo detalhe. */
  applyReview(detail: FiscalXmlDetailDTO): void {
    this.patchXml(detail.id, reviewPatch(detail));
  }
}

/** Campos da linha da lista que a conferência muda, tirados do DTO do detalhe. */
export function reviewPatch(detail: FiscalXmlDetailDTO): Partial<FiscalXmlSummaryDTO> {
  return { reviewStatus: detail.reviewStatus, retificada: detail.retificada };
}

/** Função pura: devolve o mesmo estado se a nota não estiver na cópia. */
export function patchSavedXml(
  state: InvoiceSearchState | null,
  documentId: string,
  patch: Partial<FiscalXmlSummaryDTO>,
): InvoiceSearchState | null {
  if (!state || !state.xmls.some((x) => x.id === documentId)) {
    return state;
  }
  return { ...state, xmls: state.xmls.map((x) => (x.id === documentId ? { ...x, ...patch } : x)) };
}
