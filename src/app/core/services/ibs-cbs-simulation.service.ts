import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { IbsCbsSimulationDTO, IbsCbsSimulationRequestDTO } from '../models/ibs-cbs-simulation.model';

/**
 * Calculadora de IBS/CBS: `POST /reform/ibs-cbs-simulations`. Só lê (nada é gravado, CA-RN-10): vale também com o
 * escritório em somente leitura. Todo número da resposta vem do backend.
 */
@Injectable({ providedIn: 'root' })
export class IbsCbsSimulationService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/reform/ibs-cbs-simulations`;

  simulate(request: IbsCbsSimulationRequestDTO): Observable<IbsCbsSimulationDTO> {
    return this.http.post<IbsCbsSimulationDTO>(this.url, request);
  }
}
