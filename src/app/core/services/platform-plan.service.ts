import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Page } from '../models/page.model';
import {
  ContactRequestStatus,
  PlanEventDTO,
  PlanFeatureDTO,
  PlanListFilter,
  PlanPreviewQuery,
  PlanShowcaseDTO,
  PlanVersionDTO,
  PlanVersionUpdateDTO,
  PlatformContactRequestDTO,
  PlatformPlanDetailDTO,
  PlatformPlanSaveDTO,
  PlatformPlanSummaryDTO,
} from '../models/plan-catalog.model';

/** Catálogo de planos no console da plataforma (`@PlatformAdminOnly`): planos, versões, publicação, histórico e preview. */
@Injectable({ providedIn: 'root' })
export class PlatformPlanService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/platform/plans`;

  list(filter: PlanListFilter = {}): Observable<PlatformPlanSummaryDTO[]> {
    let params = new HttpParams();
    if (filter.active !== undefined) params = params.set('active', filter.active);
    if (filter.visibility) params = params.set('visibility', filter.visibility);
    return this.http.get<PlatformPlanSummaryDTO[]>(this.baseUrl, { params });
  }

  /** Lista fechada de limites e módulos (rótulos em pt definidos no backend). */
  features(): Observable<PlanFeatureDTO[]> {
    return this.http.get<PlanFeatureDTO[]>(`${this.baseUrl}/modules`);
  }

  getById(id: string): Observable<PlatformPlanDetailDTO> {
    return this.http.get<PlatformPlanDetailDTO>(`${this.baseUrl}/${id}`);
  }

  create(body: PlatformPlanSaveDTO): Observable<PlatformPlanDetailDTO> {
    return this.http.post<PlatformPlanDetailDTO>(this.baseUrl, body);
  }

  update(id: string, body: PlatformPlanSaveDTO): Observable<PlatformPlanDetailDTO> {
    return this.http.put<PlatformPlanDetailDTO>(`${this.baseUrl}/${id}`, body);
  }

  /** Lista completa dos escritórios de um plano PRIVATE (substitui a anterior). */
  replaceFirms(id: string, firmIds: string[]): Observable<{ firmIds: string[] }> {
    return this.http.put<{ firmIds: string[] }>(`${this.baseUrl}/${id}/firms`, { firmIds });
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }

  /** Novo rascunho, cópia da versão publicada. */
  createVersion(id: string): Observable<PlanVersionDTO> {
    return this.http.post<PlanVersionDTO>(`${this.baseUrl}/${id}/versions`, {});
  }

  updateVersion(id: string, versionId: string, body: PlanVersionUpdateDTO): Observable<PlanVersionDTO> {
    return this.http.put<PlanVersionDTO>(`${this.baseUrl}/${id}/versions/${versionId}`, body);
  }

  publish(id: string, versionId: string, reason: string): Observable<PlanVersionDTO> {
    return this.http.post<PlanVersionDTO>(`${this.baseUrl}/${id}/versions/${versionId}/publish`, { reason });
  }

  history(id: string, page: number, size = 20): Observable<Page<PlanEventDTO>> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<Page<PlanEventDTO>>(`${this.baseUrl}/${id}/history`, { params });
  }

  /** A vitrine como o escritório `firmId` a veria (sem ele, como um escritório qualquer). */
  preview(query: PlanPreviewQuery = {}): Observable<PlanShowcaseDTO> {
    let params = new HttpParams();
    if (query.firmId) params = params.set('firmId', query.firmId);
    if (query.includeDrafts) params = params.set('includeDrafts', true);
    if (query.companies != null) params = params.set('companies', query.companies);
    return this.http.get<PlanShowcaseDTO>(`${this.baseUrl}/preview`, { params });
  }
}

/** Pedidos de contratação no console da plataforma (CC-RN-04, CC-RN-22). */
@Injectable({ providedIn: 'root' })
export class PlatformContactRequestService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/platform/billing/contact-requests`;

  /** Mais novos primeiro. A página na API começa em 0. */
  list(status: ContactRequestStatus | '', page: number, size = 20): Observable<Page<PlatformContactRequestDTO>> {
    let params = new HttpParams().set('page', page).set('size', size);
    if (status) params = params.set('status', status);
    return this.http.get<Page<PlatformContactRequestDTO>>(this.baseUrl, { params });
  }

  handle(id: string, note: string): Observable<PlatformContactRequestDTO> {
    return this.http.post<PlatformContactRequestDTO>(`${this.baseUrl}/${id}/handle`, { note: note.trim() || null });
  }
}
