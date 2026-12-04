import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { Page } from '../models/page.model';
import { environment } from '../../../environments/environment';
import {
  CapturePanelDetailDTO,
  CapturePanelFilter,
  CapturePanelResponseDTO,
  CaptureScope,
  CaptureSyncNowResponseDTO,
  NsuComparisonFilter,
  NsuComparisonKeyDTO,
  NsuComparisonRowDTO,
  NsuDocType,
  NsuKeyKind,
  NsuSide,
  PeriodRequestDTO,
  PeriodRequestFilter,
} from '../models/capture-panel.model';
import { ParallelReportDTO } from '../models/capture-provider.model';

export const CAPTURE_PANEL_PAGE_SIZE = 50;

/**
 * Painel de controle da captura de XML (spec 2026-11-27-painel-captura-xml): visão do escritório (`/capture-panel`,
 * ADMIN = escritório inteiro, FISCAL = carteira) e da plataforma (`/platform/capture-panel`, só o admin da
 * plataforma). A visão da plataforma pode estar desligada no ambiente (`TAXIFY_CAPTURE_PANEL_PLATFORM_ENABLED=false`):
 * a API responde 404 e a tela explica. O item do menu segue o `capturePanelPlatformEnabled` do `GET /firm-access`.
 */
@Injectable({ providedIn: 'root' })
export class CapturePanelService {
  private readonly http = inject(HttpClient);
  private readonly firmUrl = `${environment.apiUrl}/capture-panel`;
  private readonly platformUrl = `${environment.apiUrl}/platform/capture-panel`;

  private base(scope: CaptureScope): string {
    return scope === 'platform' ? this.platformUrl : this.firmUrl;
  }

  /** Só os filtros informados vão na query; `situacao` vai repetido (`?situacao=A&situacao=B`). */
  list(scope: CaptureScope, filter: CapturePanelFilter, size = CAPTURE_PANEL_PAGE_SIZE): Observable<CapturePanelResponseDTO> {
    let params = new HttpParams().set('page', filter.page).set('size', size);
    for (const status of filter.situacao) {
      params = params.append('situacao', status);
    }
    for (const completude of filter.completude) {
      params = params.append('completude', completude);
    }
    if (filter.canal) params = params.set('canal', filter.canal);
    if (filter.tipo) params = params.set('tipo', filter.tipo);
    const busca = filter.busca.trim();
    if (busca) params = params.set('busca', busca);
    if (filter.incluirInativas) params = params.set('incluirInativas', true);
    if (filter.semCertificado) params = params.set('missingCertificate', true);
    if (filter.sort) params = params.set('sort', filter.sort);
    if (filter.statePortalStatus) params = params.set('statePortalStatus', filter.statePortalStatus);
    if (scope === 'platform' && filter.firmId) params = params.set('firmId', filter.firmId);
    return this.http.get<CapturePanelResponseDTO>(this.base(scope), { params });
  }

  detail(scope: CaptureScope, companyId: string): Observable<CapturePanelDetailDTO> {
    return this.http.get<CapturePanelDetailDTO>(`${this.base(scope)}/companies/${encodeURIComponent(companyId)}`);
  }

  /** Comparação do paralelo NSU x período de um mês (ADMIN: escritório; FISCAL: carteira). Só os filtros informados vão. */
  nsuComparison(filter: NsuComparisonFilter, size = CAPTURE_PANEL_PAGE_SIZE): Observable<Page<NsuComparisonRowDTO>> {
    let params = new HttpParams().set('period', filter.period).set('page', filter.page).set('size', size);
    if (filter.companyId) params = params.set('companyId', filter.companyId);
    if (filter.documentType) params = params.set('documentType', filter.documentType);
    if (filter.side) params = params.set('side', filter.side);
    if (filter.sort) params = params.set('sort', filter.sort);
    return this.http.get<Page<NsuComparisonRowDTO>>(`${this.firmUrl}/nsu-comparison`, { params });
  }

  /** Chaves que só um dos modos entregou (ordenadas por emissão); a chave é da carteira do próprio usuário. */
  nsuComparisonKeys(
    query: { companyId: string; period: string; documentType: NsuDocType | null; side: NsuSide | null; kind: NsuKeyKind; page: number },
    size = CAPTURE_PANEL_PAGE_SIZE,
  ): Observable<Page<NsuComparisonKeyDTO>> {
    let params = new HttpParams()
      .set('companyId', query.companyId)
      .set('period', query.period)
      .set('kind', query.kind)
      .set('page', query.page)
      .set('size', size);
    if (query.documentType) params = params.set('documentType', query.documentType);
    if (query.side) params = params.set('side', query.side);
    return this.http.get<Page<NsuComparisonKeyDTO>>(`${this.firmUrl}/nsu-comparison/keys`, { params });
  }

  /** Critério de saída do paralelo do próprio escritório (só ADMIN; FISCAL recebe 403). `days` 1..120, padrão 60 da API. */
  nsuParallel(days?: number): Observable<ParallelReportDTO> {
    let params = new HttpParams();
    if (days) params = params.set('days', days);
    return this.http.get<ParallelReportDTO>(`${this.firmUrl}/nsu-parallel`, { params });
  }

  /** Fila de pedidos de período, do mais novo para o mais antigo. */
  periodRequests(filter: PeriodRequestFilter, size = CAPTURE_PANEL_PAGE_SIZE): Observable<Page<PeriodRequestDTO>> {
    let params = new HttpParams().set('page', filter.page).set('size', size);
    if (filter.companyId) params = params.set('companyId', filter.companyId);
    if (filter.status) params = params.set('status', filter.status);
    if (filter.origin) params = params.set('origin', filter.origin);
    return this.http.get<Page<PeriodRequestDTO>>(`${this.firmUrl}/period-requests`, { params });
  }

  /**
   * 200 `RESOLVED_BY_NSU` (sem pedido) ou 202 `QUEUED` com o pedido (o mesmo se já houver um aberto). Recusas: 403, 404,
   * 409, 429 e 503 (CP-RN-17).
   */
  syncNow(scope: CaptureScope, companyId: string): Observable<CaptureSyncNowResponseDTO> {
    return this.http.post<CaptureSyncNowResponseDTO>(
      `${this.base(scope)}/companies/${encodeURIComponent(companyId)}/sync-now`,
      {},
    );
  }
}
