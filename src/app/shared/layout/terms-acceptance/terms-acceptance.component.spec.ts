import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { environment } from '../../../../environments/environment';
import { TermsAcceptanceDTO } from '../../../core/models/terms-acceptance.model';
import { ToastrService } from 'ngx-toastr';
import { AuthService } from '../../../core/services/auth.service';
import { TermsAcceptanceService } from '../../../core/services/terms-acceptance.service';
import { TermsAcceptanceComponent } from './terms-acceptance.component';

const url = `${environment.apiUrl}/terms-acceptance`;

const pending = (extra: Partial<TermsAcceptanceDTO> = {}): TermsAcceptanceDTO => ({
  required: true,
  currentVersion: '2026-12',
  acceptedVersion: '2026-06',
  acceptedAt: '2026-06-10T09:30:00',
  canAccept: true,
  termsUrl: 'https://cshub.example/termos',
  privacyUrl: 'https://cshub.example/privacidade',
  dpaUrl: 'javascript:alert(1)',
  ...extra,
});

describe('TermsAcceptanceComponent (F-NSU-06)', () => {
  let fixture: ComponentFixture<TermsAcceptanceComponent>;
  let controller: HttpTestingController;
  let terms: TermsAcceptanceService;
  let reload: jasmine.Spy;
  let logout: jasmine.Spy;
  let toastr: jasmine.SpyObj<ToastrService>;

  function setup(): void {
    logout = jasmine.createSpy('logout');
    toastr = jasmine.createSpyObj('ToastrService', ['info', 'success', 'warning', 'error']);
    TestBed.configureTestingModule({
      imports: [TermsAcceptanceComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), { provide: AuthService, useValue: { logout } }, { provide: ToastrService, useValue: toastr }],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    controller = TestBed.inject(HttpTestingController);
    terms = TestBed.inject(TermsAcceptanceService);
    fixture = TestBed.createComponent(TermsAcceptanceComponent);
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    reload = spyOn(fixture.componentInstance as unknown as { reload(): void }, 'reload');
    fixture.detectChanges();
  }

  function open(body: TermsAcceptanceDTO): HTMLElement {
    terms.markRequired({ termsVersion: '2026-12', canAccept: body.canAccept });
    fixture.detectChanges();
    controller.expectOne(url).flush(body);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => controller.verify());

  it('sem aceite pendente não aparece nada', () => {
    setup();
    expect((fixture.nativeElement as HTMLElement).querySelector('[role=alertdialog]')).toBeNull();
  });

  it('ADMIN: mostra só os links http(s), exige o "li e aceito" e aceita com a versão que viu', () => {
    setup();
    const el = open(pending());
    expect(el.querySelector('[role=alertdialog]')?.getAttribute('aria-modal')).toBe('true');
    const links = [...el.querySelectorAll('.terms-links a')].map((a) => a.getAttribute('href'));
    expect(links).toEqual(['https://cshub.example/termos', 'https://cshub.example/privacidade']); // o javascript: some
    expect(el.textContent).toContain('versão 2026-12');
    expect(el.textContent).toContain('Último aceite: versão 2026-06 em 10/06/2026 09:30');

    const accept = [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Aceitar e continuar')) as HTMLButtonElement;
    expect(accept.disabled).toBeTrue();
    const check = el.querySelector('input[type=checkbox]') as HTMLInputElement;
    check.click();
    fixture.detectChanges();
    expect(accept.disabled).toBeFalse();

    accept.click();
    const req = controller.expectOne(url);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ termsVersion: '2026-12' });
    req.flush(pending({ required: false, acceptedVersion: '2026-12' }));
    expect(terms.required()).toBeFalse();
    expect(reload).toHaveBeenCalled();
  });

  it('não-ADMIN: só o aviso (nada de aceitar) e a saída do sistema', () => {
    setup();
    const el = open(pending({ canAccept: false }));
    expect(el.textContent).toContain('Só o administrador do escritório pode aceitar');
    expect(el.querySelector('input[type=checkbox]')).toBeNull();
    expect([...el.querySelectorAll('button')].some((b) => b.textContent?.includes('Aceitar'))).toBeFalse();
    const out = [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Sair do sistema')) as HTMLButtonElement;
    out.click();
    expect(logout).toHaveBeenCalled();
    expect(terms.required()).toBeFalse();
  });

  it('409 de versão: mostra a mensagem, desmarca o aceite e relê a situação', () => {
    setup();
    const el = open(pending());
    (el.querySelector('input[type=checkbox]') as HTMLInputElement).click();
    fixture.detectChanges();
    (fixture.componentInstance as TermsAcceptanceComponent).accept();
    controller
      .expectOne(url)
      .flush({ status: 409, code: 'error.terms.acceptance.version.mismatch', termsVersion: '2026-12b' }, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    expect(el.textContent).toContain('Os termos foram atualizados');
    controller.expectOne(url).flush(pending({ currentVersion: '2026-12b' }));
    fixture.detectChanges();
    expect(fixture.componentInstance.confirmed()).toBeFalse();
    expect(el.textContent).toContain('versão 2026-12b');
    expect(reload).not.toHaveBeenCalled();
  });

  it('o GET já diz que não é mais exigido (outro ADMIN aceitou): fecha a janela e avisa, SEM recarregar (evita laço)', () => {
    setup();
    open(pending({ required: false }));
    expect(terms.required()).toBeFalse();
    expect(reload).not.toHaveBeenCalled();
    expect(toastr.info).toHaveBeenCalled();
  });

  it('o foco fica preso na janela: Tab no último vai ao primeiro, Shift+Tab no primeiro vai ao último', () => {
    setup();
    const el = open(pending());
    (el.querySelector('input[type=checkbox]') as HTMLInputElement).click();
    fixture.detectChanges();
    const focusable = [...el.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled])')];
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    last.focus();
    const tab = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true, bubbles: true });
    last.dispatchEvent(tab);
    expect(tab.defaultPrevented).toBeTrue();
    expect(document.activeElement).toBe(first);
    const back = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, cancelable: true, bubbles: true });
    first.dispatchEvent(back);
    expect(back.defaultPrevented).toBeTrue();
    expect(document.activeElement).toBe(last);
  });

  it('falha ao carregar: mostra o erro com "Tentar de novo"', () => {
    setup();
    terms.markRequired({ canAccept: true });
    fixture.detectChanges();
    controller.expectOne(url).flush({ status: 500 }, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Não foi possível concluir');
    expect([...el.querySelectorAll('button')].some((b) => b.textContent?.includes('Tentar de novo'))).toBeTrue();
  });
});
