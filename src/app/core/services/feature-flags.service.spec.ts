import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { FEATURE_KEYS, FeatureMapDTO } from '../models/feature-flag.model';
import { FeatureFlagsService } from './feature-flags.service';

const MAP: FeatureMapDTO = {
  application: 'taxify',
  revision: 42,
  evaluatedAt: '2026-12-01T09:00:00-03:00',
  features: {
    'taxify.reform.ibs-cbs-calculator': true,
    'taxify.reform.stock-credit': false,
    'taxify.menu.nfce': false,
    'taxify.menu.cte': true,
  },
};

describe('FeatureFlagsService', () => {
  let service: FeatureFlagsService;
  let controller: HttpTestingController;
  const url = `${environment.apiUrl}/features/me`;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(FeatureFlagsService);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('sem mapa: o padrão seguro (menus ligados, Reforma desligada)', () => {
    expect(service.isEnabled(FEATURE_KEYS.menuNfce)).toBeTrue();
    expect(service.isEnabled(FEATURE_KEYS.menuCte)).toBeTrue();
    expect(service.isEnabled(FEATURE_KEYS.ibsCbsCalculator)).toBeFalse();
    expect(service.isEnabled(FEATURE_KEYS.stockCredit)).toBeFalse();
    expect(service.isEnabled('taxify.desconhecida')).toBeFalse();
  });

  it('pede application=taxify e passa a ler o mapa do backend (inclusive menu desligado)', () => {
    service.reload();
    const request = controller.expectOne((r) => r.url === url);
    expect(request.request.params.get('application')).toBe('taxify');
    request.flush(MAP);
    expect(service.isEnabled(FEATURE_KEYS.ibsCbsCalculator)).toBeTrue();
    expect(service.isEnabled(FEATURE_KEYS.menuNfce)).toBeFalse();
  });

  it('chave que o backend não mandou usa o padrão seguro dela', () => {
    service.reload();
    controller.expectOne((r) => r.url === url).flush({ ...MAP, features: { 'taxify.menu.cte': false } });
    expect(service.isEnabled(FEATURE_KEYS.menuCte)).toBeFalse();
    expect(service.isEnabled(FEATURE_KEYS.menuNfce)).toBeTrue();
  });

  it('erro na releitura mantém o último mapa; erro sem mapa mantém o padrão', () => {
    service.reload();
    controller.expectOne((r) => r.url === url).flush({}, { status: 500, statusText: 'Server Error' });
    expect(service.map()).toBeNull();
    expect(service.isEnabled(FEATURE_KEYS.menuNfce)).toBeTrue();

    service.reload();
    controller.expectOne((r) => r.url === url).flush(MAP);
    service.reload();
    controller.expectOne((r) => r.url === url).flush({}, { status: 500, statusText: 'Server Error' });
    expect(service.isEnabled(FEATURE_KEYS.ibsCbsCalculator)).toBeTrue();
  });

  it('chamadas juntas dividem uma requisição; ensureLoaded não repete com o mapa em mãos', () => {
    service.reload();
    service.reload();
    controller.expectOne((r) => r.url === url).flush(MAP);
    service.ensureLoaded().subscribe();
    controller.expectNone((r) => r.url === url);
  });

  it('clear (logout): volta ao padrão e descarta a resposta que estava no ar', () => {
    service.reload();
    controller.expectOne((r) => r.url === url).flush(MAP);
    service.clear();
    expect(service.map()).toBeNull();
    expect(service.isEnabled(FEATURE_KEYS.menuNfce)).toBeTrue();

    service.reload();
    const pending = controller.expectOne((r) => r.url === url);
    service.clear();
    pending.flush(MAP);
    expect(service.map()).toBeNull();
  });
});
