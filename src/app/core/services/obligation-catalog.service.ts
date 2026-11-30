import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  HolidayDTO,
  HolidaySaveDTO,
  ObligationSettingDTO,
  ObligationSettingSaveDTO,
  ObligationTypeDTO,
} from '../models/obligation-catalog.model';

/** Catálogo de obrigações (leitura para o escritório, escrita da plataforma), ajuste por empresa e feriados. */
@Injectable({ providedIn: 'root' })
export class ObligationCatalogService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  /** Confirmadas e vigentes hoje (qualquer usuário logado). */
  confirmed(): Observable<ObligationTypeDTO[]> {
    return this.http.get<ObligationTypeDTO[]>(`${this.api}/obligation-types`);
  }

  // ---- Plataforma: catálogo
  platformList(): Observable<ObligationTypeDTO[]> {
    return this.http.get<ObligationTypeDTO[]>(`${this.api}/platform/obligation-types`);
  }

  platformCreate(body: ObligationTypeDTO): Observable<ObligationTypeDTO> {
    return this.http.post<ObligationTypeDTO>(`${this.api}/platform/obligation-types`, body);
  }

  /** `DRAFT` altera no lugar; `CONFIRMED` (a versão mais nova) cria a próxima versão em `DRAFT`. */
  platformUpdate(id: string, body: ObligationTypeDTO): Observable<ObligationTypeDTO> {
    return this.http.put<ObligationTypeDTO>(`${this.api}/platform/obligation-types/${encodeURIComponent(id)}`, body);
  }

  platformConfirm(id: string): Observable<ObligationTypeDTO> {
    return this.http.post<ObligationTypeDTO>(`${this.api}/platform/obligation-types/${encodeURIComponent(id)}/confirm`, {});
  }

  // ---- Plataforma: feriados
  holidays(year: number): Observable<HolidayDTO[]> {
    return this.http.get<HolidayDTO[]>(`${this.api}/platform/holidays`, { params: new HttpParams().set('year', year) });
  }

  createHoliday(body: HolidaySaveDTO): Observable<HolidayDTO> {
    return this.http.post<HolidayDTO>(`${this.api}/platform/holidays`, body);
  }

  deleteHoliday(id: string): Observable<void> {
    return this.http.delete<void>(`${this.api}/platform/holidays/${encodeURIComponent(id)}`);
  }

  // ---- Ajuste por empresa
  settings(companyId: string): Observable<ObligationSettingDTO[]> {
    return this.http.get<ObligationSettingDTO[]>(`${this.api}/companies/${encodeURIComponent(companyId)}/obligation-settings`);
  }

  /** `mode: null` remove o ajuste que começa na competência; responde a lista inteira. */
  saveSetting(companyId: string, body: ObligationSettingSaveDTO): Observable<ObligationSettingDTO[]> {
    return this.http.put<ObligationSettingDTO[]>(
      `${this.api}/companies/${encodeURIComponent(companyId)}/obligation-settings`,
      body,
    );
  }
}
