import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Page } from '../models/page.model';
import {
  ServiceInvoiceDetailDTO,
  ServiceInvoiceFilter,
  ServiceInvoiceSummaryDTO,
  ServiceInvoiceTotalsDTO,
} from '../models/service-invoice.model';

@Injectable({ providedIn: 'root' })
export class ServiceInvoiceService {
  private readonly baseUrl = `${environment.apiUrl}/notas-servico`;

  constructor(private readonly http: HttpClient) {}

  search(filter: ServiceInvoiceFilter): Observable<Page<ServiceInvoiceSummaryDTO>> {
    return this.http.post<Page<ServiceInvoiceSummaryDTO>>(`${this.baseUrl}/buscar`, filter);
  }

  totals(filter: ServiceInvoiceFilter): Observable<ServiceInvoiceTotalsDTO> {
    return this.http.post<ServiceInvoiceTotalsDTO>(`${this.baseUrl}/totais`, filter);
  }

  /** ZIP dos XMLs da lista: o mesmo corpo da busca, sem `page` e `size`. */
  exportZip(filter: ServiceInvoiceFilter): Observable<HttpResponse<Blob>> {
    const { page: _page, size: _size, ...body } = filter;
    return this.http.post(`${this.baseUrl}/zip`, body, { observe: 'response', responseType: 'blob' });
  }

  detail(id: string): Observable<ServiceInvoiceDetailDTO> {
    return this.http.get<ServiceInvoiceDetailDTO>(`${this.baseUrl}/${id}`);
  }

  xml(id: string): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/${id}/xml`, { responseType: 'blob' });
  }

  /** PDF (DANFSe) da nota, em blob; o servidor não declara o tipo, então o `Content-Type` vem da resposta. */
  pdf(id: string): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/${id}/pdf`, { responseType: 'blob' });
  }

  /** Relatório de NFS-e em PDF do período de emissão (empresa e período obrigatórios). */
  reportPdf(companyId: string, dataEmissaoInicio: string, dataEmissaoFim: string): Observable<HttpResponse<Blob>> {
    const params = new HttpParams()
      .set('companyId', companyId)
      .set('dataEmissaoInicio', dataEmissaoInicio)
      .set('dataEmissaoFim', dataEmissaoFim);
    return this.http.get(`${this.baseUrl}/relatorio.pdf`, { params, observe: 'response', responseType: 'blob' });
  }

  /** Busca as NFS-e do período no SIEG em segundo plano. */
  fetchFromSieg(companyId: string, inicio: string, fim: string): Observable<{ iniciado: boolean }> {
    const params = new HttpParams().set('companyId', companyId).set('inicio', inicio).set('fim', fim);
    return this.http.post<{ iniciado: boolean }>(`${this.baseUrl}/sincronizar`, {}, { params });
  }
}
