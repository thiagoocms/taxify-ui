import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { LEGACY_COMPANY_KEY, WORK_CONTEXT_KEY } from '../models/work-context.model';
import { AuthService } from './auth.service';

function fakeJwt(claims: Record<string, unknown>): string {
  const encode = (value: unknown) => btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `${encode({ alg: 'none' })}.${encode(claims)}.sig`;
}

describe('AuthService: escritório e contexto de trabalho (CTX-RN-21)', () => {
  let service: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  function login(userId: string, tenantId: string): void {
    service.login('fiscal1@exemplo.test', 'segredo').subscribe();
    http.expectOne(`${environment.apiUrl}/auth`).flush({ token: fakeJwt({ userId, tenantId, profile: 'FISCAL' }), userId, userName: 'Fiscal' });
  }

  it('lê o escritório da claim tenantId do token', () => {
    expect(service.tenantId()).toBeNull();
    login('u1', 't1');
    expect(service.tenantId()).toBe('t1');
  });

  it('CT-20: todo login apaga o contexto da aba, mesmo do mesmo usuário, e avisa quem o guarda na memória', () => {
    sessionStorage.setItem(WORK_CONTEXT_KEY, '{}');
    sessionStorage.setItem(LEGACY_COMPANY_KEY, '{}');
    const reset = jasmine.createSpy('reset');
    service.sessionReset$.subscribe(reset);
    login('u1', 't1');
    expect(sessionStorage.getItem(WORK_CONTEXT_KEY)).toBeNull();
    expect(sessionStorage.getItem(LEGACY_COMPANY_KEY)).toBeNull();
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it('o logout também apaga o contexto', () => {
    login('u1', 't1');
    sessionStorage.setItem(WORK_CONTEXT_KEY, '{}');
    const reset = jasmine.createSpy('reset');
    service.sessionReset$.subscribe(reset);
    service.logout();
    expect(sessionStorage.getItem(WORK_CONTEXT_KEY)).toBeNull();
    expect(reset).toHaveBeenCalledTimes(1);
  });
});
