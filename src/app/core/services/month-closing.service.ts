import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  BOARD_PAGE_SIZE,
  BoardDTO,
  BoardFilter,
  MarkRequestDTO,
  SheetDTO,
  SheetObligationDTO,
} from '../models/month-closing.model';

/**
 * Fechamento do mês (contrato f1): painel por empresa, ficha de digitação e marcação da obrigação. Com a
 * funcionalidade desligada todas as rotas respondem 404 `error.feature.not.available` (a tela explica).
 */
@Injectable({ providedIn: 'root' })
export class MonthClosingService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/fiscal/month-closing`;

  /** Listas em CSV; busca e vazios não vão; a página da API começa em 0. */
  boardParams(competence: string, filter: BoardFilter, size = BOARD_PAGE_SIZE): HttpParams {
    let params = new HttpParams().set('competence', competence).set('page', filter.page).set('size', size);
    if (filter.status.length) params = params.set('status', filter.status.join(','));
    if (filter.obligationCode.length) params = params.set('obligationCode', filter.obligationCode.join(','));
    if (filter.regime.length) params = params.set('regime', filter.regime.join(','));
    const search = filter.search.trim();
    if (search) params = params.set('search', search);
    return params;
  }

  board(competence: string, filter: BoardFilter): Observable<BoardDTO> {
    return this.http.get<BoardDTO>(this.baseUrl, { params: this.boardParams(competence, filter) });
  }

  sheet(companyId: string, competence: string): Observable<SheetDTO> {
    return this.http.get<SheetDTO>(`${this.baseUrl}/${encodeURIComponent(companyId)}`, {
      params: new HttpParams().set('competence', competence),
    });
  }

  mark(companyId: string, obligationCode: string, competence: string, body: MarkRequestDTO): Observable<SheetObligationDTO> {
    return this.http.put<SheetObligationDTO>(
      `${this.baseUrl}/${encodeURIComponent(companyId)}/obligations/${encodeURIComponent(obligationCode)}`,
      body,
      { params: new HttpParams().set('competence', competence) },
    );
  }
}
