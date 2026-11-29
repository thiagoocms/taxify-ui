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
import { UserListComponent } from './user-list.component';

function access(limits: FirmPlanLimitsDTO | null): FirmAccessDTO {
  return {
    status: 'ACTIVE', exempt: false, readOnly: false, reason: null, blockedSince: null, trialEndsOn: null, accessUntil: null,
    trialDaysLeft: null, capturesStoppedDays: null, sefazRetentionDays: 90, limits, platformAdmin: false, capturePanelPlatformEnabled: false,
  };
}

/** F-VP-04 na lista de usuários, com o FirmAccessService de verdade. */
describe('UserListComponent (limite do plano, com o serviço real)', () => {
  function create(limits: FirmPlanLimitsDTO | null): HTMLElement {
    TestBed.configureTestingModule({
      imports: [UserListComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToastrService, useValue: jasmine.createSpyObj('ToastrService', ['success', 'warning', 'error']) },
      ],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    const controller = TestBed.inject(HttpTestingController);
    TestBed.inject(FirmAccessService).reload();
    controller.expectOne(`${environment.apiUrl}/firm-access`).flush(access(limits));
    const fixture = TestBed.createComponent(UserListComponent);
    fixture.detectChanges();
    controller.match(() => true).forEach((request) => {
      request.flush(/\/(users|accounting-firms)(\?|$)/.test(request.request.url) ? { content: [], totalPages: 0, totalElements: 0, number: 0, size: 10 } : []);
    });
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const newUser = (host: HTMLElement) => [...host.querySelectorAll('button')].find((b) => b.textContent?.includes('Novo usuário'));

  it('usuários ilimitados (nulo): botão habilitado e sem aviso', () => {
    const host = create({ planName: 'Fixo Teste', maxCompanies: 10, companiesInUse: 3, maxUsers: null, usersInUse: 40, limitSource: 'PLAN', limitsEnforced: true });
    expect(newUser(host)?.disabled).toBeFalse();
    expect(host.querySelector('.notice')).toBeNull();
  });

  it('limite do plano atingido com a chave desligada: só aviso, botão habilitado', () => {
    const host = create({ planName: 'Fixo Teste', maxCompanies: 10, companiesInUse: 3, maxUsers: 2, usersInUse: 3, limitSource: 'PLAN', limitsEnforced: false });
    expect(newUser(host)?.disabled).toBeFalse();
    expect(host.querySelector('.notice')?.textContent).toContain('3 usuários em uso e o plano Fixo Teste permite 2');
  });

  it('limite do plano atingido com a chave ligada: botão desabilitado e frase do plano', () => {
    const host = create({ planName: 'Fixo Teste', maxCompanies: 10, companiesInUse: 3, maxUsers: 2, usersInUse: 2, limitSource: 'PLAN', limitsEnforced: true });
    expect(newUser(host)?.disabled).toBeTrue();
    expect(host.querySelector('.notice')?.textContent).toContain('Exclua os que não usa ou peça a troca de plano em Assinatura.');
  });
});
