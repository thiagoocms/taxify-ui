import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  FirmPlanDTO,
  PlanAssignmentDTO,
  PlanAssignmentRequestDTO,
  PlanChangeDTO,
  PlanEndRequestDTO,
  PlanQuoteResponseDTO,
} from '../models/firm-plan.model';
import { Page } from '../models/page.model';

/** Vínculo do escritório a um plano, no console da plataforma (`@PlatformAdminOnly`; 403 para os demais). */
@Injectable({ providedIn: 'root' })
export class PlatformFirmPlanService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/platform/firms`;

  private url(firmId: string, path = ''): string {
    return `${this.baseUrl}/${firmId}/plan${path}`;
  }

  get(firmId: string): Observable<FirmPlanDTO> {
    return this.http.get<FirmPlanDTO>(this.url(firmId));
  }

  /** Histórico dos vínculos, mais novo primeiro; a página na API começa em 0. */
  history(firmId: string, page = 0, size = 10): Observable<Page<PlanAssignmentDTO>> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<Page<PlanAssignmentDTO>>(this.url(firmId, '/history'), { params });
  }

  /** Cotação sem gravar: valor, memória, tipo da troca e avisos. */
  quote(firmId: string, body: PlanAssignmentRequestDTO): Observable<PlanQuoteResponseDTO> {
    return this.http.post<PlanQuoteResponseDTO>(this.url(firmId, '/quote'), body);
  }

  /** Vincula (primeiro vínculo) ou troca. */
  assign(firmId: string, body: PlanAssignmentRequestDTO): Observable<PlanChangeDTO> {
    return this.http.put<PlanChangeDTO>(this.url(firmId), body);
  }

  end(firmId: string, body: PlanEndRequestDTO): Observable<{ ended: PlanAssignmentDTO }> {
    return this.http.post<{ ended: PlanAssignmentDTO }>(this.url(firmId, '/end'), body);
  }
}
