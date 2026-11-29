import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { TermsAcceptanceDTO, TermsRequiredBody } from '../models/terms-acceptance.model';

/**
 * Novo aceite dos termos (NSU-RN-38). O interceptor avisa (`markRequired`) quando uma rota responde 403
 * `error.terms.acceptance.required`; a tela do aceite (no shell) aparece enquanto `required()` for verdadeiro. O estado
 * vale só na memória: nada de termo ou versão em storage.
 */
@Injectable({ providedIn: 'root' })
export class TermsAcceptanceService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/terms-acceptance`;

  /** Há um aceite pendente: a tela do aceite fica aberta. */
  readonly required = signal(false);
  /** Versão exigida, quando o 403 trouxe. */
  readonly requiredVersion = signal<string | null>(null);
  /** `canAccept` do 403 (a tela confirma com o GET). */
  readonly canAcceptHint = signal<boolean | null>(null);

  markRequired(body?: Partial<TermsRequiredBody> | null): void {
    this.required.set(true);
    if (typeof body?.termsVersion === 'string') this.requiredVersion.set(body.termsVersion);
    if (typeof body?.canAccept === 'boolean') this.canAcceptHint.set(body.canAccept);
  }

  clear(): void {
    this.required.set(false);
    this.requiredVersion.set(null);
    this.canAcceptHint.set(null);
  }

  current(): Observable<TermsAcceptanceDTO> {
    return this.http.get<TermsAcceptanceDTO>(this.baseUrl);
  }

  /** Só o ADMIN; manda a versão que o usuário viu (409 se mudou nesse meio tempo). */
  accept(termsVersion: string | null): Observable<TermsAcceptanceDTO> {
    return this.http.post<TermsAcceptanceDTO>(this.baseUrl, { termsVersion });
  }
}
