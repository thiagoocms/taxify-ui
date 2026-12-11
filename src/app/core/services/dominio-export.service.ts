import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { quietErrors } from '../http/quiet-errors';
import {
  DominioAccumulator,
  DominioAccumulatorCreate,
  DominioExportFilter,
  DominioExportHistory,
  DominioPreview,
  DominioSettings,
  DominioXmlPreview,
} from '../models/dominio-export.model';
import { FiscalXmlSearchFilterDTO } from '../models/fiscal-xml.model';
import { Page } from '../models/page.model';

/** Filtro atual da lista de NF-e no corpo da exportação (sem tipo de documento nem paginação). */
export function toDominioFilter(filter: FiscalXmlSearchFilterDTO, includeDivergent: boolean): DominioExportFilter {
  return {
    companyId: filter.companyId,
    dataEmissaoInicio: filter.dataEmissaoInicio ?? '',
    dataEmissaoFim: filter.dataEmissaoFim ?? '',
    numero: filter.numero,
    participant: filter.participant,
    reviewStatus: filter.reviewStatus,
    origem: filter.origem,
    fonte: filter.fonte,
    divergencia: filter.divergencia,
    cfops: filter.cfops,
    includeDivergent,
  };
}

@Injectable({ providedIn: 'root' })
export class DominioExportService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/dominio-exports`;
  private requested = false;
  private readonly settingsSignal = signal<DominioSettings>({ enabled: false });

  /** Chave ligada ou não; desligada (ou falha na leitura) esconde botão e aba. */
  readonly settings = this.settingsSignal.asReadonly();

  loadSettings(): void {
    if (this.requested) return;
    this.requested = true;
    this.http.get<DominioSettings>(`${this.baseUrl}/settings`, { context: quietErrors() }).subscribe({
      next: (settings) => this.settingsSignal.set(settings?.enabled ? settings : { enabled: false }),
      error: () => (this.requested = false),
    });
  }

  preview(filter: DominioExportFilter): Observable<DominioPreview> {
    return this.http.post<DominioPreview>(`${this.baseUrl}/preview`, filter);
  }

  /** ZIP em blob; a resposta inteira, para ler `Content-Disposition` e `X-Export-*`. */
  export(filter: DominioExportFilter): Observable<HttpResponse<Blob>> {
    return this.http.post(this.baseUrl, filter, { observe: 'response', responseType: 'blob' });
  }

  /** Prévia do XML com CFOP espelho; `page` começa em 0. */
  xmlPreview(filter: DominioExportFilter, page: number, size: number): Observable<DominioXmlPreview> {
    return this.http.post<DominioXmlPreview>(`${this.baseUrl}/xml/preview`, { ...filter, page, size });
  }

  /** ZIP de XMLs em blob, como o `export`. */
  exportXml(filter: DominioExportFilter): Observable<HttpResponse<Blob>> {
    return this.http.post(`${this.baseUrl}/xml`, filter, { observe: 'response', responseType: 'blob' });
  }

  history(companyId: string, page: number, size: number): Observable<Page<DominioExportHistory>> {
    const params = new HttpParams().set('companyId', companyId).set('page', page).set('size', size);
    return this.http.get<Page<DominioExportHistory>>(this.baseUrl, { params });
  }

  /** Sem `companyId`: só os do escritório. */
  accumulators(companyId?: string): Observable<DominioAccumulator[]> {
    const params = companyId ? new HttpParams().set('companyId', companyId) : new HttpParams();
    return this.http.get<DominioAccumulator[]>(`${this.baseUrl}/accumulators`, { params });
  }

  createAccumulator(body: DominioAccumulatorCreate): Observable<DominioAccumulator> {
    return this.http.post<DominioAccumulator>(`${this.baseUrl}/accumulators`, body);
  }

  updateAccumulator(id: string, accumulatorCode: string): Observable<DominioAccumulator> {
    return this.http.put<DominioAccumulator>(`${this.baseUrl}/accumulators/${id}`, { accumulatorCode });
  }

  deleteAccumulator(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/accumulators/${id}`);
  }
}
