import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  NsuFirmHealthDTO,
  NsuFirmsFilter,
  ReadFailureDTO,
  ReadFailureReprocessQueuedDTO,
  ReadFailureSummaryRowDTO,
  ReadFailuresFilter,
} from '../models/nsu-health.model';
import { Page } from '../models/page.model';

export const NSU_CONSOLE_PAGE_SIZE = 50;

/** Saúde do NSU por escritório e erros de leitura (console da plataforma, só admin da plataforma). */
@Injectable({ providedIn: 'root' })
export class NsuConsoleService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/platform/capture-panel/nsu`;

  /** Só os filtros informados vão na query; a página começa em 0. */
  firms(filter: NsuFirmsFilter, size = NSU_CONSOLE_PAGE_SIZE): Observable<Page<NsuFirmHealthDTO>> {
    let params = new HttpParams().set('page', filter.page).set('size', size).set('sort', filter.sort);
    if (filter.health) params = params.set('health', filter.health);
    if (filter.mode) params = params.set('mode', filter.mode);
    return this.http.get<Page<NsuFirmHealthDTO>>(`${this.baseUrl}/firms`, { params });
  }

  readFailures(filter: ReadFailuresFilter, size = NSU_CONSOLE_PAGE_SIZE): Observable<Page<ReadFailureDTO>> {
    let params = new HttpParams().set('page', filter.page).set('size', size);
    if (filter.firmId) params = params.set('firmId', filter.firmId);
    if (filter.status) params = params.set('status', filter.status);
    if (filter.reason) params = params.set('reason', filter.reason);
    return this.http.get<Page<ReadFailureDTO>>(`${this.baseUrl}/read-failures`, { params });
  }

  readFailuresSummary(firmId: string | null): Observable<ReadFailureSummaryRowDTO[]> {
    let params = new HttpParams();
    if (firmId) params = params.set('firmId', firmId);
    return this.http.get<ReadFailureSummaryRowDTO[]>(`${this.baseUrl}/read-failures/summary`, { params });
  }

  /** 202 `{queued}`. Sem `ids`: todas as pendentes e que continuam falhando do escritório. */
  reprocess(firmId: string, ids?: string[]): Observable<ReadFailureReprocessQueuedDTO> {
    return this.http.post<ReadFailureReprocessQueuedDTO>(`${this.baseUrl}/read-failures/reprocess`, ids?.length ? { firmId, ids } : { firmId });
  }
}
