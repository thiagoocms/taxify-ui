import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { Subject } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { FeatureFlagsService } from '../services/feature-flags.service';
import { FirmAccessService } from '../services/firm-access.service';
import { TermsAcceptanceService } from '../services/terms-acceptance.service';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor', () => {
  let http: HttpClient;
  let controller: HttpTestingController;
  let toastr: jasmine.SpyObj<ToastrService>;
  let firmAccess: jasmine.SpyObj<FirmAccessService>;

  beforeEach(() => {
    toastr = jasmine.createSpyObj<ToastrService>('ToastrService', ['warning', 'error', 'success']);
    firmAccess = jasmine.createSpyObj<FirmAccessService>('FirmAccessService', ['reload']);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: ToastrService, useValue: toastr },
        { provide: FirmAccessService, useValue: firmAccess },
      ],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('404 de rota de funcionalidade desligada: relê o mapa de funcionalidades', () => {
    const flags = TestBed.inject(FeatureFlagsService);
    spyOn(flags, 'reload');
    http.get('/api/reform/ibs-cbs-simulations/x').subscribe({ error: () => undefined });
    controller.expectOne('/api/reform/ibs-cbs-simulations/x').flush(
      { status: 404, code: 'error.reform.simulation.disabled', message: 'Recurso não disponível.' },
      { status: 404, statusText: 'Not Found' },
    );
    expect(flags.reload).toHaveBeenCalled();
  });

  it('o mapa /features/me falhando não gera toast', () => {
    http.get('/api/features/me').subscribe({ error: () => undefined });
    controller.expectOne('/api/features/me').flush({}, { status: 500, statusText: 'Server Error' });
    expect(toastr.error).not.toHaveBeenCalled();
    expect(toastr.warning).not.toHaveBeenCalled();
  });

  it('403 de escrita bloqueada: toast de somente leitura e atualiza a situação', () => {
    http.post('/api/companies', {}).subscribe({ error: () => undefined });
    controller.expectOne('/api/companies').flush(
      {
        timestamp: '2026-12-10T10:00:00',
        status: 403,
        code: 'error.firm.access.blocked',
        firmStatus: 'BLOCKED',
        message: 'Escritório em somente leitura.',
        reason: 'TRIAL_EXPIRED',
        blockedSince: '2026-12-10',
      },
      { status: 403, statusText: 'Forbidden' },
    );
    expect(toastr.warning).toHaveBeenCalledWith('Escritório em somente leitura.', 'Somente leitura');
    expect(firmAccess.reload).toHaveBeenCalled();
  });

  it('409 de limite do teste: mensagem com limite e uso', () => {
    http.post('/api/companies', {}).subscribe({ error: () => undefined });
    controller.expectOne('/api/companies').flush(
      { status: 409, code: 'error.plan.limit.companies', kind: 'COMPANY', limit: 5, inUse: 5, planName: 'Teste grátis' },
      { status: 409, statusText: 'Conflict' },
    );
    expect(toastr.warning).toHaveBeenCalledWith(
      'O teste grátis permite 5 empresas e o escritório já tem 5. Fale com a CS Hub para contratar. Toque aqui para ver os planos.',
      'Limite do teste grátis',
    );
    expect(firmAccess.reload).toHaveBeenCalled();
  });

  it('erros do catálogo de planos, da vitrine e dos pedidos de contratação ficam com a tela (sem toast)', () => {
    http.put('/api/platform/plans/p1/versions/v1', {}).subscribe({ error: () => undefined });
    controller.expectOne('/api/platform/plans/p1/versions/v1').flush({ code: 'error.platform.plan.price.invalid', invalidField: 'monthlyAmount' }, { status: 400, statusText: 'Bad Request' });
    http.post('/api/billing-taxify/contact-request', {}).subscribe({ error: () => undefined });
    controller.expectOne('/api/billing-taxify/contact-request').flush({ code: 'error.billing.admin.only' }, { status: 403, statusText: 'Forbidden' });
    http.post('/api/platform/billing/contact-requests/r1/handle', {}).subscribe({ error: () => undefined });
    controller.expectOne('/api/platform/billing/contact-requests/r1/handle').flush({ code: 'error.platform.contact.request.not.found' }, { status: 404, statusText: 'Not Found' });
    expect(toastr.warning).not.toHaveBeenCalled();
    expect(toastr.error).not.toHaveBeenCalled();
  });

  it('tocar no aviso do limite do teste leva à vitrine de planos (/assinatura)', () => {
    const tap = new Subject<void>();
    toastr.warning.and.returnValue({ onTap: tap.asObservable() } as unknown as ReturnType<ToastrService['warning']>);
    const router = TestBed.inject(Router);
    const navigate = spyOn(router, 'navigate').and.resolveTo(true);
    http.post('/api/companies', {}).subscribe({ error: () => undefined });
    controller.expectOne('/api/companies').flush(
      { status: 409, code: 'error.plan.limit.companies', kind: 'COMPANY', limit: 5, inUse: 5, planName: 'Teste grátis' },
      { status: 409, statusText: 'Conflict' },
    );
    expect(navigate).not.toHaveBeenCalled();
    tap.next();
    expect(navigate).toHaveBeenCalledWith(['/assinatura']);
  });

  it('erros do cadastro e o login não verificado ficam com a tela (sem toast)', () => {
    http.post('/api/signup', {}).subscribe({ error: () => undefined });
    controller.expectOne('/api/signup').flush({ code: 'error.signup.rate.limited' }, { status: 429, statusText: 'Too Many' });
    http.post('/api/auth', {}).subscribe({ error: () => undefined });
    controller.expectOne('/api/auth').flush({ code: 'error.signup.email.not.verified' }, { status: 403, statusText: 'Forbidden' });
    expect(toastr.warning).not.toHaveBeenCalled();
    expect(toastr.error).not.toHaveBeenCalled();
  });

  it('401 nas telas que tratam o erro sozinhas (console) ainda leva ao login', () => {
    const auth = TestBed.inject(AuthService);
    spyOnProperty(auth, 'token', 'get').and.returnValue('token-ficticio');
    const logout = spyOn(auth, 'logout');
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    http.put('/api/platform/firms/f1/contact', {}).subscribe({ error: () => undefined });
    controller.expectOne('/api/platform/firms/f1/contact').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(logout).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/auth/login'], jasmine.objectContaining({ state: { notice: 'error.auth.session.expired' } }));
  });

  it('login/CPF duplicado no /users fica com o formulário (sem toast); outros 409 continuam com toast', () => {
    http.post('/api/users', {}).subscribe({ error: () => undefined });
    controller.expectOne('/api/users').flush(
      { status: 409, code: 'error.user.login.already.exists', message: 'Já existe um usuário com esse login.' },
      { status: 409, statusText: 'Conflict' },
    );
    http.put('/api/users/u1', {}).subscribe({ error: () => undefined });
    controller.expectOne('/api/users/u1').flush(
      { status: 400, code: 'error.user.password.invalid' },
      { status: 400, statusText: 'Bad Request' },
    );
    expect(toastr.warning).not.toHaveBeenCalled();
    http.post('/api/users', {}).subscribe({ error: () => undefined });
    controller.expectOne('/api/users').flush(
      { status: 409, code: 'error.plan.limit.users', kind: 'USER', limit: 2, inUse: 2, planName: 'Teste grátis' },
      { status: 409, statusText: 'Conflict' },
    );
    expect(toastr.warning).toHaveBeenCalledTimes(1);
  });

  // Bloqueio por motivo e limite do teste (F1-3, F1-4, CA1-15, CT1-17, CT1-25, CT1-28).

  ['TRIAL_EXPIRED', 'ACCESS_EXPIRED', 'NON_PAYMENT', 'MANUAL'].forEach((reason) => {
    it(`403 bloqueado (${reason}) sem mensagem da API: toast de somente leitura em português e a faixa é recarregada`, () => {
      http.put('/api/users/u1', {}).subscribe({ error: () => undefined });
      controller.expectOne('/api/users/u1').flush(
        { status: 403, code: 'error.firm.access.blocked', firmStatus: 'BLOCKED', reason, blockedSince: '2026-12-10' },
        { status: 403, statusText: 'Forbidden' },
      );
      expect(toastr.warning).toHaveBeenCalledTimes(1);
      const [message, title] = toastr.warning.calls.mostRecent().args as [string, string];
      expect(title).toBe('Somente leitura');
      expect(message).toContain('somente leitura');
      expect(message).not.toContain('Acesso negado');
      expect(firmAccess.reload).toHaveBeenCalledTimes(1);
    });
  });

  it('403 comum (sem permissão) continua "Acesso negado" e NÃO recarrega a situação do escritório', () => {
    http.get('/api/companies').subscribe({ error: () => undefined });
    controller.expectOne('/api/companies').flush({ status: 403, code: 'error.access.denied' }, { status: 403, statusText: 'Forbidden' });
    expect(toastr.warning).toHaveBeenCalledWith('Você não tem permissão para executar esta ação.', 'Acesso negado');
    expect(firmAccess.reload).not.toHaveBeenCalled();
  });

  it('409 de limite de usuários sem mensagem da API: monta o texto com limite e uso reais (CT1-28: 2 e 2)', () => {
    http.post('/api/users', {}).subscribe({ error: () => undefined });
    controller.expectOne('/api/users').flush(
      { status: 409, code: 'error.plan.limit.users', kind: 'USER', limit: 2, inUse: 2, planName: 'Teste grátis' },
      { status: 409, statusText: 'Conflict' },
    );
    expect(toastr.warning).toHaveBeenCalledWith(
      'O teste grátis permite 2 usuários e o escritório já tem 2. Fale com a CS Hub para contratar. Toque aqui para ver os planos.',
      'Limite do teste grátis',
    );
    expect(firmAccess.reload).toHaveBeenCalled();
  });

  it('409 de limite usa a mensagem da API quando ela vem pronta', () => {
    http.post('/api/companies', {}).subscribe({ error: () => undefined });
    controller.expectOne('/api/companies').flush(
      { status: 409, code: 'error.plan.limit.companies', limit: 5, inUse: 5, planName: 'Teste grátis', message: 'O teste grátis permite 5 empresas e o escritório já tem 5. Fale com a CS Hub para contratar.' },
      { status: 409, statusText: 'Conflict' },
    );
    expect(toastr.warning).toHaveBeenCalledWith(
      'O teste grátis permite 5 empresas e o escritório já tem 5. Fale com a CS Hub para contratar. Toque aqui para ver os planos.',
      'Limite do teste grátis',
    );
  });

  it('409 "limit.busy" pede para tentar de novo e não recarrega a faixa', () => {
    http.post('/api/companies', {}).subscribe({ error: () => undefined });
    controller.expectOne('/api/companies').flush({ status: 409, code: 'error.plan.limit.busy' }, { status: 409, statusText: 'Conflict' });
    expect(toastr.warning.calls.mostRecent().args[1]).toBe('Tente de novo');
    expect(firmAccess.reload).not.toHaveBeenCalled();
  });

  it('a consulta de fundo /firm-access que falha (500) não enche a tela de toasts', () => {
    http.get('/api/firm-access').subscribe({ error: () => undefined });
    controller.expectOne('/api/firm-access').flush({}, { status: 500, statusText: 'Server Error' });
    expect(toastr.error).not.toHaveBeenCalled();
    expect(toastr.warning).not.toHaveBeenCalled();
  });

  it('403 de bloqueio decide pelo code: firmStatus SUSPENDED/CANCELED também é somente leitura', () => {
    ['SUSPENDED', 'CANCELED'].forEach((firmStatus) => {
      http.post('/api/companies', {}).subscribe({ error: () => undefined });
      controller.expectOne('/api/companies').flush(
        { status: 403, code: 'error.firm.access.blocked', firmStatus, reason: 'MANUAL', blockedSince: '2026-12-10' },
        { status: 403, statusText: 'Forbidden' },
      );
    });
    expect(toastr.warning.calls.allArgs().map((args) => args[1])).toEqual(['Somente leitura', 'Somente leitura']);
    expect(firmAccess.reload).toHaveBeenCalledTimes(2);
  });

  it('409 com code não tratado: toast com a message da API (fallback genérico)', () => {
    http.post('/api/plans', {}).subscribe({ error: () => undefined });
    controller.expectOne('/api/plans').flush(
      { status: 409, code: 'error.plan.name.already.exists', message: 'Já existe um plano com esse nome.' },
      { status: 409, statusText: 'Conflict' },
    );
    expect(toastr.warning).toHaveBeenCalledWith('Já existe um plano com esse nome.', 'Conflito');
  });

  // Senha e sessão (spec 2026-11-27: SN-RN-09, SN-RN-11, F-SN-4).

  it('401 error.auth.session.expired desloga com "Sua sessão expirou. Entre de novo." e guarda a tela para voltar', () => {
    const auth = TestBed.inject(AuthService);
    spyOnProperty(auth, 'token', 'get').and.returnValue('token-ficticio');
    const logout = spyOn(auth, 'logout');
    const router = TestBed.inject(Router);
    spyOnProperty(router, 'url', 'get').and.returnValue('/pendencias?severidade=ALTA');
    const navigate = spyOn(router, 'navigate').and.resolveTo(true);
    http.get('/api/companies').subscribe({ error: () => undefined });
    controller
      .expectOne('/api/companies')
      .flush({ status: 401, code: 'error.auth.session.expired' }, { status: 401, statusText: 'Unauthorized' });
    expect(toastr.warning).toHaveBeenCalledWith('Sua sessão expirou. Entre de novo.', 'Sessão expirada');
    expect(logout).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/auth/login'], {
      queryParams: { returnUrl: '/pendencias?severidade=ALTA' },
      state: { notice: 'error.auth.session.expired' },
    });
  });

  it('401 de uma chamada que saiu com o token antigo, depois da troca da senha, não derruba a sessão nova', () => {
    const auth = TestBed.inject(AuthService);
    auth.replaceToken('token-antigo');
    const logout = spyOn(auth, 'logout');
    http.get('/api/companies').subscribe({ error: () => undefined });
    const pending = controller.expectOne('/api/companies');
    expect(pending.request.headers.get('Authorization')).toBe('Bearer token-antigo');
    auth.replaceToken('token-novo');
    pending.flush({ status: 401, code: 'error.auth.session.expired' }, { status: 401, statusText: 'Unauthorized' });
    expect(logout).not.toHaveBeenCalled();
    expect(toastr.warning).not.toHaveBeenCalled();
    localStorage.clear();
  });

  it('rotas anônimas de senha vão sem o token e sem toast (a tela mostra o erro)', () => {
    const auth = TestBed.inject(AuthService);
    spyOnProperty(auth, 'token', 'get').and.returnValue('token-velho');
    http.post('/api/auth/password/forgot', { identifier: 'x' }).subscribe({ error: () => undefined });
    const forgot = controller.expectOne('/api/auth/password/forgot');
    expect(forgot.request.headers.has('Authorization')).toBeFalse();
    forgot.flush({ status: 503, code: 'error.password.reset.unavailable' }, { status: 503, statusText: 'Unavailable' });
    http.post('/api/auth/password/reset', {}).subscribe({ error: () => undefined });
    controller
      .expectOne('/api/auth/password/reset')
      .flush({ status: 400, code: 'error.password.reset.token.invalid' }, { status: 400, statusText: 'Bad Request' });
    expect(toastr.warning).not.toHaveBeenCalled();
    expect(toastr.error).not.toHaveBeenCalled();
  });

  it('troca da própria senha: 400 da senha atual e 429 ficam com a tela, sem toast e sem deslogar', () => {
    const auth = TestBed.inject(AuthService);
    spyOnProperty(auth, 'token', 'get').and.returnValue('token-ficticio');
    const logout = spyOn(auth, 'logout');
    http.put('/api/users/me/password', {}).subscribe({ error: () => undefined });
    controller
      .expectOne('/api/users/me/password')
      .flush({ status: 400, code: 'error.user.password.current.invalid' }, { status: 400, statusText: 'Bad Request' });
    http.put('/api/users/me/password', {}).subscribe({ error: () => undefined });
    controller
      .expectOne('/api/users/me/password')
      .flush({ status: 429, code: 'error.user.password.change.rate.limited' }, { status: 429, statusText: 'Too Many' });
    expect(toastr.warning).not.toHaveBeenCalled();
    expect(logout).not.toHaveBeenCalled();
  });

  it('formulário de usuário: error.user.password.use.self.change e error.user.login.invalid.char ficam com o formulário', () => {
    http.put('/api/users/u1', {}).subscribe({ error: () => undefined });
    controller
      .expectOne('/api/users/u1')
      .flush({ status: 400, code: 'error.user.password.use.self.change' }, { status: 400, statusText: 'Bad Request' });
    http.post('/api/users', {}).subscribe({ error: () => undefined });
    controller
      .expectOne('/api/users')
      .flush({ status: 400, code: 'error.user.login.invalid.char' }, { status: 400, statusText: 'Bad Request' });
    http.put('/api/users/u1', {}).subscribe({ error: () => undefined });
    controller
      .expectOne('/api/users/u1')
      .flush({ status: 400, code: 'error.user.login.self.change' }, { status: 400, statusText: 'Bad Request' });
    expect(toastr.warning).not.toHaveBeenCalled();
  });

  it('várias chamadas com 401 ao mesmo tempo: só a primeira mostra o toast e navega, até o próximo login', () => {
    const auth = TestBed.inject(AuthService);
    auth.replaceToken('token-ficticio');
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    ['/api/companies', '/api/plans', '/api/firm-access'].forEach((url) => http.get(url).subscribe({ error: () => undefined }));
    ['/api/companies', '/api/plans', '/api/firm-access'].forEach((url) =>
      controller.expectOne(url).flush({ status: 401, code: 'error.auth.session.expired' }, { status: 401, statusText: 'Unauthorized' }),
    );
    expect(toastr.warning).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledTimes(1);
    localStorage.clear();
  });

  it('401 de outra chamada durante a troca da senha espera o PUT: com sucesso (token novo) é ignorado', () => {
    const auth = TestBed.inject(AuthService);
    auth.replaceToken('token-antigo');
    const logout = spyOn(auth, 'logout').and.callThrough();
    auth.beginPasswordChange();
    http.get('/api/companies').subscribe({ error: () => undefined });
    controller.expectOne('/api/companies').flush({ status: 401 }, { status: 401, statusText: 'Unauthorized' });
    expect(toastr.warning).not.toHaveBeenCalled();
    // O PUT termina com sucesso: token novo e fim da troca.
    auth.replaceToken('token-novo');
    auth.endPasswordChange();
    expect(logout).not.toHaveBeenCalled();
    expect(toastr.warning).not.toHaveBeenCalled();
    localStorage.clear();
  });

  it('401 de outra chamada durante a troca da senha: se o PUT falhar (token não mudou), a sessão acaba', () => {
    const auth = TestBed.inject(AuthService);
    auth.replaceToken('token-antigo');
    const logout = spyOn(auth, 'logout').and.callThrough();
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    auth.beginPasswordChange();
    http.get('/api/companies').subscribe({ error: () => undefined });
    controller.expectOne('/api/companies').flush({ status: 401 }, { status: 401, statusText: 'Unauthorized' });
    expect(logout).not.toHaveBeenCalled();
    auth.endPasswordChange();
    expect(logout).toHaveBeenCalledTimes(1);
    expect(toastr.warning).toHaveBeenCalledWith('Sua sessão expirou. Entre de novo.', 'Sessão expirada');
  });

  it('401 vindo do callback da Conta Azul não guarda o returnUrl com o code do OAuth', () => {
    const auth = TestBed.inject(AuthService);
    spyOnProperty(auth, 'token', 'get').and.returnValue('token-ficticio');
    spyOn(auth, 'logout');
    const router = TestBed.inject(Router);
    spyOnProperty(router, 'url', 'get').and.returnValue('/integracoes/conta-azul/callback?code=abc&state=x');
    const navigate = spyOn(router, 'navigate').and.resolveTo(true);
    http.get('/api/companies').subscribe({ error: () => undefined });
    controller.expectOne('/api/companies').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(navigate).toHaveBeenCalledWith(['/auth/login'], jasmine.objectContaining({ queryParams: undefined }));
  });

  it('chamada cancelada enquanto espera o fim da troca de senha: a assinatura é desfeita e nada acontece depois', () => {
    const auth = TestBed.inject(AuthService);
    auth.replaceToken('token-antigo');
    const logout = spyOn(auth, 'logout').and.callThrough();
    const settled = (auth as unknown as { passwordChangeSettledSubject: { observed: boolean } }).passwordChangeSettledSubject;
    auth.beginPasswordChange();
    const subscription = http.get('/api/companies').subscribe({ error: () => undefined });
    controller.expectOne('/api/companies').flush({ status: 401 }, { status: 401, statusText: 'Unauthorized' });
    expect(settled.observed).toBeTrue();
    subscription.unsubscribe();
    expect(settled.observed).toBeFalse();
    // A troca termina sem token novo: como a chamada foi cancelada, ela não encerra a sessão.
    auth.endPasswordChange();
    expect(logout).not.toHaveBeenCalled();
    expect(toastr.warning).not.toHaveBeenCalled();
    localStorage.clear();
  });

  describe('novo aceite dos termos (NSU-RN-38)', () => {
    const termsBody = { status: 403, code: 'error.terms.acceptance.required', message: 'Aceite os termos.', termsVersion: '2026-12', canAccept: false };

    it('403 error.terms.acceptance.required abre a janela do aceite, com a versão e o canAccept do topo do corpo, sem toast', () => {
      const terms = TestBed.inject(TermsAcceptanceService);
      http.get('/api/notas').subscribe({ error: () => undefined });
      controller.expectOne('/api/notas').flush(termsBody, { status: 403, statusText: 'Forbidden' });
      expect(terms.required()).toBeTrue();
      expect(terms.requiredVersion()).toBe('2026-12');
      expect(terms.canAcceptHint()).toBeFalse();
      expect(toastr.warning).not.toHaveBeenCalled();
      expect(toastr.error).not.toHaveBeenCalled();
    });

    it('também nas telas que tratam o próprio erro (painel de captura), sem toast', () => {
      const terms = TestBed.inject(TermsAcceptanceService);
      http.get('/api/v1/capture-panel').subscribe({ error: () => undefined });
      controller.expectOne('/api/v1/capture-panel').flush(termsBody, { status: 403, statusText: 'Forbidden' });
      expect(terms.required()).toBeTrue();
      expect(toastr.warning).not.toHaveBeenCalled();
    });

    it('o erro do próprio aceite (só ADMIN aceita) não vira toast nem reabre a janela', () => {
      const terms = TestBed.inject(TermsAcceptanceService);
      http.post('/api/v1/terms-acceptance', {}).subscribe({ error: () => undefined });
      controller.expectOne('/api/v1/terms-acceptance').flush(
        { status: 403, code: 'error.terms.acceptance.admin.only', message: 'Só o ADMIN aceita.' },
        { status: 403, statusText: 'Forbidden' },
      );
      expect(toastr.warning).not.toHaveBeenCalled();
      expect(terms.required()).toBeFalse();
    });

    it('um 403 de outro tipo continua com o toast de sempre', () => {
      http.get('/api/notas').subscribe({ error: () => undefined });
      controller.expectOne('/api/notas').flush({ status: 403, code: 'error.forbidden', message: 'Sem permissão.' }, { status: 403, statusText: 'Forbidden' });
      expect(toastr.warning).toHaveBeenCalledWith('Sem permissão.', 'Acesso negado');
      expect(TestBed.inject(TermsAcceptanceService).required()).toBeFalse();
    });
  });

  it('CT-e: 404 e filtro inválido são mostrados na própria tela, sem toast', () => {
    http.get('/api/v1/transport-documents/x').subscribe({ error: () => undefined });
    controller.expectOne('/api/v1/transport-documents/x').flush({ status: 404, code: 'error.transport.document.not.found' }, { status: 404, statusText: 'Not Found' });
    http.get('/api/v1/integrations/xmls/n1/transport-documents').subscribe({ error: () => undefined });
    controller.expectOne('/api/v1/integrations/xmls/n1/transport-documents').flush({ status: 500 }, { status: 500, statusText: 'Server Error' });
    expect(toastr.warning).not.toHaveBeenCalled();
    expect(toastr.error).not.toHaveBeenCalled();
  });
});
