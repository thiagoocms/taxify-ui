import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CaptureProviderDTO, CaptureProviderRequestDTO } from '../models/capture-provider.model';

/** Modo de captura do SIEG de um escritório (console da plataforma). Só admin da plataforma. */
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

  private url(firmId: string): string {
    return `${this.baseUrl}/${encodeURIComponent(firmId)}/capture-providers`;
  }
}
