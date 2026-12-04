import { HttpClient, HttpEvent, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { quietErrors } from '../http/quiet-errors';
import { CollectorTokenDTO, STATE_PORTAL_ROUTES } from '../models/state-portal-contract';
import {
  CollectionRunDTO,
  LinkedListDTO,
  LinkedRefreshDTO,
  StatePortalCoverageFilter,
  StatePortalCoverageResponseDTO,
  StatePortalImportHistoryDTO,
  StatePortalImportResultDTO,
  StatePortalPageDTO,
} from '../models/state-portal.model';

export const STATE_PORTAL_UF = 'PE';
export const COVERAGE_PAGE_SIZE = 50;
export const HISTORY_PAGE_SIZE = 20;

/**
 * Captura das saídas no portal estadual (spec 2026-12-04-captura-saidas-por-uf, seção 6). ADMIN vê o escritório e
 * FISCAL a carteira: o backend filtra. Rotas fora da spec estão em `state-portal-contract.ts`.
 * Toda chamada vai com `quietErrors()`: cada tela mostra a message da API no lugar (limites, desligado, bloqueio), sem
 * toast genérico; o 401 continua encerrando a sessão.
 */
@Injectable({ providedIn: 'root' })
export class StatePortalService {
  private readonly http = inject(HttpClient);

  /** 6.1: vários ZIP/XML no campo `files`, com o progresso do envio (o processamento é síncrono no backend). */
  importFiles(files: readonly File[], uf = STATE_PORTAL_UF): Observable<HttpEvent<StatePortalImportResultDTO>> {
    const body = new FormData();
    for (const file of files) {
      body.append('files', file, file.name);
    }
    return this.http.post<StatePortalImportResultDTO>(STATE_PORTAL_ROUTES.imports(uf), body, {
      reportProgress: true,
      observe: 'events',
      context: quietErrors(),
    });
  }

  /** 6.2: só os filtros informados vão na query. */
  coverage(filter: StatePortalCoverageFilter, uf = STATE_PORTAL_UF, size = COVERAGE_PAGE_SIZE): Observable<StatePortalCoverageResponseDTO> {
    let params = new HttpParams().set('uf', uf).set('page', filter.page).set('size', size);
    if (filter.status) params = params.set('status', filter.status);
    if (filter.model) params = params.set('model', filter.model);
    if (filter.companyId) params = params.set('companyId', filter.companyId);
    return this.http.get<StatePortalCoverageResponseDTO>(STATE_PORTAL_ROUTES.coverage, { params, context: quietErrors() });
  }

  /** 6.3. */
  importHistory(page: number, size = HISTORY_PAGE_SIZE): Observable<StatePortalPageDTO<StatePortalImportHistoryDTO>> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<StatePortalPageDTO<StatePortalImportHistoryDTO>>(STATE_PORTAL_ROUTES.importHistory, { params, context: quietErrors() });
  }

  /** Histórico das execuções do coletor (SUPOSIÇÃO 2 do contrato). */
  collectionRuns(page: number, size = HISTORY_PAGE_SIZE): Observable<StatePortalPageDTO<CollectionRunDTO>> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<StatePortalPageDTO<CollectionRunDTO>>(STATE_PORTAL_ROUTES.collectionRuns, { params, context: quietErrors() });
  }

  /** 6.8. */
  linked(uf = STATE_PORTAL_UF): Observable<LinkedListDTO> {
    return this.http.get<LinkedListDTO>(STATE_PORTAL_ROUTES.linked(uf), { context: quietErrors() });
  }

  /** 6.8 (ADMIN): 202 `STARTED`/`ALREADY_RUNNING`. */
  refreshLinked(uf = STATE_PORTAL_UF): Observable<LinkedRefreshDTO> {
    return this.http.post<LinkedRefreshDTO>(STATE_PORTAL_ROUTES.linkedRefresh(uf), {}, { context: quietErrors() });
  }

  /** Token do coletor para a extensão (SUPOSIÇÃO 1 do contrato). */
  issueCollectorToken(uf = STATE_PORTAL_UF): Observable<CollectorTokenDTO> {
    return this.http.post<CollectorTokenDTO>(STATE_PORTAL_ROUTES.collectorToken(uf), {}, { context: quietErrors() });
  }

  revokeCollectorToken(uf = STATE_PORTAL_UF): Observable<void> {
    return this.http.delete<void>(STATE_PORTAL_ROUTES.collectorToken(uf), { context: quietErrors() });
  }
}
