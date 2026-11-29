import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { IbsCbsSimulationService } from './ibs-cbs-simulation.service';

describe('IbsCbsSimulationService', () => {
  let http: HttpTestingController;
  let service: IbsCbsSimulationService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(IbsCbsSimulationService);
  });

  afterEach(() => http.verify());

  it('POST /reform/ibs-cbs-simulations com o corpo da entrada, sem nenhum cálculo', () => {
    const body = { year: 2026, amount: 1000, classCode: '200010', ncm: null, operationDate: '2026-03-10' };
    service.simulate(body).subscribe();
    const req = http.expectOne(`${environment.apiUrl}/reform/ibs-cbs-simulations`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(body);
    req.flush({});
  });
});
