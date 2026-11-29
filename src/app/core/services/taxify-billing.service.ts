import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  ContactRequestBody,
  ContactRequestResponse,
  PlanShowcaseDTO,
  TaxifyBillingDTO,
} from '../models/plan-catalog.model';

/** Contratação do Taxify pelo escritório (entrega 1: vitrine e pedido de contratação; sem gateway). */
@Injectable({ providedIn: 'root' })
export class TaxifyBillingService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/billing-taxify`;

  status(): Observable<TaxifyBillingDTO> {
    return this.http.get<TaxifyBillingDTO>(this.baseUrl);
  }

  /** `companies` simula outra quantidade de empresas (1 a 100000); sem ele, o uso atual. */
  plans(companies?: number | null): Observable<PlanShowcaseDTO> {
    let params = new HttpParams();
    if (companies != null) params = params.set('companies', companies);
    return this.http.get<PlanShowcaseDTO>(`${this.baseUrl}/plans`, { params });
  }

  /** Sem gateway: grava o pedido e avisa a CS Hub. Sem plano = "quero conversar". */
  contactRequest(body: ContactRequestBody = {}): Observable<ContactRequestResponse> {
    return this.http.post<ContactRequestResponse>(`${this.baseUrl}/contact-request`, body);
  }
}
