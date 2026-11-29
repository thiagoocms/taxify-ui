import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { ToastrService } from 'ngx-toastr';
import { environment } from '../../../../environments/environment';
import { FirmAccessDTO, FirmPlanLimitsDTO } from '../../../core/models/firm-access.model';
import { FirmAccessService } from '../../../core/services/firm-access.service';
import { CompanyListComponent } from './company-list.component';

function b64(value: object): string {
  return btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function access(limits: FirmPlanLimitsDTO | null, status: FirmAccessDTO['status'] = 'ACTIVE'): FirmAccessDTO {
  return {
    status, exempt: false, readOnly: false, reason: null, blockedSince: null, trialEndsOn: null, accessUntil: null,
    trialDaysLeft: null, capturesStoppedDays: null, sefazRetentionDays: 90, limits, platformAdmin: false, capturePanelPlatformEnabled: false,
  };
}

/**
 * F-VP-04 com o FirmAccessService de verdade (sem falso): máximo nulo = ilimitado; limite do plano atingido só bloqueia
 * com a chave `TAXIFY_PLAN_LIMITS_ENFORCED` ligada; desligada, é aviso e o botão continua ativo; o teste sempre bloqueia.
 */
describe('CompanyListComponent (limite do plano, com o serviço real)', () => {
  let controller: HttpTestingController;

  function create(limits: FirmPlanLimitsDTO | null, status: FirmAccessDTO['status'] = 'ACTIVE') {
    localStorage.setItem('taxify_token', `${b64({ alg: 'none' })}.${b64({ profile: 'ADMIN', exp: 4102444800 })}.x`);
    TestBed.configureTestingModule({
      imports: [CompanyListComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToastrService, useValue: jasmine.createSpyObj('ToastrService', ['success', 'warning', 'error']) },
      ],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    controller = TestBed.inject(HttpTestingController);
    TestBed.inject(FirmAccessService).reload();
    controller.expectOne(`${environment.apiUrl}/firm-access`).flush(access(limits, status));
    const fixture = TestBed.createComponent(CompanyListComponent);
    fixture.detectChanges();
    controller.match(() => true).forEach((request) => {
      const empty = /\/(companies|accounting-firms)(\?|$)/.test(request.request.url)
        ? { content: [], totalPages: 0, totalElements: 0, number: 0, size: 10 }
        : [];
      request.flush(empty);
    });
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const newCompany = (host: HTMLElement) => [...host.querySelectorAll('button')].find((b) => b.textContent?.includes('Nova empresa'));

  afterEach(() => localStorage.removeItem('taxify_token'));

  it('máximo nulo (ilimitado): botão habilitado e sem aviso, mesmo com muitas empresas', () => {
    const host = create({ planName: 'Fixo Ilimitado', maxCompanies: null, companiesInUse: 500, maxUsers: null, usersInUse: 9, limitSource: 'PLAN', limitsEnforced: true });
    expect(newCompany(host)?.disabled).toBeFalse();
    expect(host.querySelector('.notice')).toBeNull();
    expect(host.textContent).not.toContain('null');
  });

  it('limite do plano atingido com a chave desligada: aviso que não bloqueia, botão habilitado e link para os planos', () => {
    const host = create({ planName: 'Fixo Maior', maxCompanies: 30, companiesInUse: 34, maxUsers: 5, usersInUse: 2, limitSource: 'PLAN', limitsEnforced: false });
    expect(newCompany(host)?.disabled).toBeFalse();
    const notice = host.querySelector('.notice')?.textContent ?? '';
    expect(notice).toContain('Aviso de limite do plano.');
    expect(notice).toContain('34 empresas em uso e o plano Fixo Maior permite 30');
    expect(notice).toContain('quando a CS Hub ativar os limites');
    expect(host.querySelector('.notice a')?.getAttribute('href')).toBe('/assinatura');
  });

  it('limite do plano atingido com a chave ligada: botão desabilitado com a frase do plano', () => {
    const host = create({ planName: 'Fixo Maior', maxCompanies: 30, companiesInUse: 30, maxUsers: 5, usersInUse: 2, limitSource: 'PLAN', limitsEnforced: true });
    expect(newCompany(host)?.disabled).toBeTrue();
    const notice = host.querySelector('.notice')?.textContent ?? '';
    expect(notice).toContain('Limite do plano atingido.');
    expect(notice).toContain('Inative as que não usa ou peça a troca de plano em Assinatura.');
  });

  it('limite do teste atingido bloqueia mesmo com a chave dos planos desligada', () => {
    const host = create({ planName: 'Teste grátis', maxCompanies: 5, companiesInUse: 5, maxUsers: 2, usersInUse: 1, limitSource: 'TRIAL', limitsEnforced: false }, 'TRIAL');
    expect(newCompany(host)?.disabled).toBeTrue();
    expect(host.querySelector('.notice')?.textContent).toContain('Limite do teste atingido.');
  });

  it('backend antigo (sem limitSource): continua valendo como limite do teste', () => {
    const host = create({ planName: 'Teste grátis', maxCompanies: 5, companiesInUse: 5, maxUsers: 2, usersInUse: 1 }, 'TRIAL');
    expect(newCompany(host)?.disabled).toBeTrue();
  });
});
