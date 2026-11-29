import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Page } from '../models/page.model';
import {
  TransportDocumentDetailDTO,
  TransportDocumentFilter,
  TransportDocumentSummaryDTO,
} from '../models/transport-document.model';

/**
 * CT-e da empresa (spec captura SIEG por NSU, seção 6.1). Só leitura. O download do XML é a rota das notas
 * (`FiscalXmlService.downloadXml`, que já aceita CT-e): não há rota nova de XML.
 */
@Injectable({ providedIn: 'root' })
export class TransportDocumentService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/transport-documents`;

  /** Só os filtros informados vão na query; `roles` vai repetido (`?roles=A&roles=B`); a página começa em 0. */
  list(filter: TransportDocumentFilter): Observable<Page<TransportDocumentSummaryDTO>> {
    let params = new HttpParams()
      .set('companyId', filter.companyId)
      .set('issuedFrom', filter.issuedFrom)
      .set('issuedTo', filter.issuedTo)
      .set('page', filter.page)
      .set('size', filter.size);
    for (const role of filter.roles ?? []) {
      params = params.append('roles', role);
    }
    if (filter.status) params = params.set('status', filter.status);
    const key = filter.nfeAccessKey?.trim();
    if (key) params = params.set('nfeAccessKey', key);
    const search = filter.search?.trim();
    if (search) params = params.set('search', search);
    if (filter.source) params = params.set('source', filter.source);
    if (filter.sort) params = params.set('sort', filter.sort);
    return this.http.get<Page<TransportDocumentSummaryDTO>>(this.baseUrl, { params });
  }

  getById(id: string): Observable<TransportDocumentDetailDTO> {
    return this.http.get<TransportDocumentDetailDTO>(`${this.baseUrl}/${encodeURIComponent(id)}`);
  }

  /** CT-e da mesma empresa que referenciam a nota (sem paginação; mais recentes primeiro). */
  ofNote(documentId: string): Observable<TransportDocumentSummaryDTO[]> {
    return this.http.get<TransportDocumentSummaryDTO[]>(
      `${environment.apiUrl}/integrations/xmls/${encodeURIComponent(documentId)}/transport-documents`,
    );
  }
}
