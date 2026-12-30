import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { FronteiraAjusteInput } from '../models/fronteira.model';
import { FronteiraService } from './fronteira.service';

describe('FronteiraService: ajustes de ICMS', () => {
  let controller: HttpTestingController;
  let service: FronteiraService;
  const base = environment.apiUrl + '/fronteira/ajustes';

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    controller = TestBed.inject(HttpTestingController);
    service = TestBed.inject(FronteiraService);
  });

  afterEach(() => controller.verify());

  it('salva com PUT e o corpo do contrato (versao null cria)', () => {
    const input: FronteiraAjusteInput = { companyId: 'c1', periodo: '2026-12', documentId: 'd1', numeroItem: null, modo: 'ZERAR', valor: null, motivo: 'Motivo fictício longo', versao: null };
    service.salvarAjuste(input).subscribe();
    const req = controller.expectOne(base);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual(input);
    req.flush({});
  });

  it('desfaz com DELETE levando companyId e versao (obrigatória)', () => {
    service.desfazerAjuste('c1', 'a1', 2).subscribe();
    const req = controller.expectOne((r) => r.url === `${base}/a1`);
    expect(req.request.method).toBe('DELETE');
    expect(req.request.params.get('companyId')).toBe('c1');
    expect(req.request.params.get('versao')).toBe('2');
    req.flush(null);
  });

  it('lê o histórico por empresa, período e documento', () => {
    service.historicoAjustes('c1', '2026-12', 'd1').subscribe();
    const req = controller.expectOne((r) => r.url === `${base}/historico`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('companyId')).toBe('c1');
    expect(req.request.params.get('periodo')).toBe('2026-12');
    expect(req.request.params.get('documentId')).toBe('d1');
    req.flush([]);
  });
});
