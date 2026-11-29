import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  CaptureProviderDTO,
  CaptureProviderRequestDTO,
  ParallelExitRequestDTO,
  ParallelReportDTO,
} from '../models/capture-provider.model';

/** Modo de captura do SIEG de um escritório e saída do paralelo (console da plataforma). Só admin da plataforma. */
@Injectable({ providedIn: 'root' })
export class CaptureProviderService {
  private readonly baseUrl = `${environment.apiUrl}/platform/firms`;

  constructor(private readonly http: HttpClient) {}

  get(firmId: string): Observable<CaptureProviderDTO> {
    return this.http.get<CaptureProviderDTO>(this.url(firmId));
  }

  update(firmId: string, body: CaptureProviderRequestDTO): Observable<CaptureProviderDTO> {
    return this.http.put<CaptureProviderDTO>(this.url(firmId), body);
  }

  /** Aprova a saída do paralelo (idempotente). 409 `not.ready` / `not.active`; 400 `invalidField` (`kind`, `reason`). */
  parallelExit(firmId: string, body: ParallelExitRequestDTO): Observable<CaptureProviderDTO> {
    return this.http.post<CaptureProviderDTO>(`${this.url(firmId)}/parallel-exit`, body);
  }

  /** Critério de saída dos últimos `days` dias (padrão da API: 60; máximo 120). Só contagens. */
  parallelReport(firmId: string, days?: number): Observable<ParallelReportDTO> {
    let params = new HttpParams();
    if (days) params = params.set('days', days);
    return this.http.get<ParallelReportDTO>(`${this.url(firmId)}/parallel-report`, { params });
  }

  /** 202 `{queued: true}`: a rodada sai no próximo minuto. */
  runParallelCheck(firmId: string): Observable<{ queued: boolean }> {
    return this.http.post<{ queued: boolean }>(`${this.url(firmId)}/parallel-check/run`, {});
  }

  private url(firmId: string): string {
    return `${this.baseUrl}/${encodeURIComponent(firmId)}/capture-providers`;
  }
}
