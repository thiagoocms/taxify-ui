import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  FeatureEventDTO,
  FeatureListFilter,
  PlatformFeatureDetailDTO,
  PlatformFeaturePageDTO,
} from '../models/feature-flag.model';
import { Page } from '../models/page.model';

/** Console "Funcionalidades" (`@PlatformAdminOnly`): catálogo, estágio, kill switch, escritórios do piloto e histórico. */
@Injectable({ providedIn: 'root' })
export class PlatformFeatureService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/platform/features`;

  /** A página da API começa em 0; `q` vai sem espaços nas pontas e vazio não vai. */
  list(filter: FeatureListFilter = {}, page = 0, size = 50): Observable<PlatformFeaturePageDTO> {
    let params = new HttpParams().set('page', page).set('size', size);
    if (filter.application) params = params.set('application', filter.application);
    if (filter.stage) params = params.set('stage', filter.stage);
    const q = filter.q?.trim();
    if (q) params = params.set('q', q);
    return this.http.get<PlatformFeaturePageDTO>(this.baseUrl, { params });
  }

  getByKey(key: string): Observable<PlatformFeatureDetailDTO> {
    return this.http.get<PlatformFeatureDetailDTO>(this.url(key));
  }

  events(key: string, page = 0, size = 20): Observable<Page<FeatureEventDTO>> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<Page<FeatureEventDTO>>(`${this.url(key)}/events`, { params });
  }

  changeStage(key: string, stage: string, reason: string, version: number): Observable<PlatformFeatureDetailDTO> {
    return this.http.put<PlatformFeatureDetailDTO>(`${this.url(key)}/stage`, { stage, reason: reason.trim(), version });
  }

  changeKillSwitch(key: string, active: boolean, reason: string, version: number): Observable<PlatformFeatureDetailDTO> {
    return this.http.put<PlatformFeatureDetailDTO>(`${this.url(key)}/kill-switch`, { active, reason: reason.trim(), version });
  }

  /** Troca a lista inteira de escritórios. */
  replaceFirms(key: string, firmIds: string[], reason: string, version: number): Observable<PlatformFeatureDetailDTO> {
    return this.http.put<PlatformFeatureDetailDTO>(`${this.url(key)}/firms`, { firmIds, reason: reason.trim(), version });
  }

  private url(key: string): string {
    return `${this.baseUrl}/${encodeURIComponent(key)}`;
  }
}
