import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { Component } from '@angular/core';
import { Permission } from '../../../core/models/access.model';
import { AuthService } from '../../../core/services/auth.service';
import { FirmAccessService } from '../../../core/services/firm-access.service';
import { FEATURE_FALLBACK } from '../../../core/models/feature-flag.model';
import { FeatureFlagsService } from '../../../core/services/feature-flags.service';
import { ReformFeaturesService } from '../../../core/services/reform-features.service';
import { sidebarStorageKey } from './sidebar-groups-storage';
import { SidebarComponent } from './sidebar.component';

@Component({ standalone: true, template: '' })
class BlankComponent {}

const ROUTES = [
  '/home', '/pendencias', '/notas-fiscais', '/notas-servico', '/manifestacao', '/captura', '/auditoria', '/fronteira',
  '/retencoes', '/apuracao', '/apuracao/:id', '/relatorios', '/reforma/aliquotas-ibs-cbs', '/cadastro/empresas',
  '/minha-conta',
].map((path) => ({ path: path.slice(1), component: BlankComponent }));

describe('SidebarComponent', () => {
  let fixture: ComponentFixture<SidebarComponent>;
  let router: Router;
  const root = () => fixture.nativeElement as HTMLElement;
  const toggle = (label: string) =>
    Array.from(root().querySelectorAll<HTMLButtonElement>('button.nav-group-toggle')).find((b) => b.textContent?.includes(label))!;
  const link = (label: string) =>
    Array.from(root().querySelectorAll<HTMLAnchorElement>('a.nav-link')).find((a) => a.textContent?.trim() === label);

  async function setup(permissions: Permission[], opts: { admin?: boolean; userId?: string | null } = {}): Promise<void> {
    const admin = opts.admin ?? false;
    TestBed.configureTestingModule({
      imports: [SidebarComponent],
      providers: [
        provideRouter(ROUTES),
        {
          provide: AuthService,
          useValue: {
            isAdmin: admin,
            can: (p: Permission) => admin || permissions.includes(p),
            userId: signal(opts.userId === undefined ? 'u-101' : opts.userId),
          },
        },
        { provide: FirmAccessService, useValue: { platformAdmin: signal(false), capturePanelPlatformEnabled: signal(false) } },
        { provide: FeatureFlagsService, useValue: { isEnabled: (key: string) => FEATURE_FALLBACK[key] ?? false } },
        { provide: ReformFeaturesService, useValue: { stockCreditEnabled: signal(false), ibsCbsSimulationEnabled: signal(false) } },
      ],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(SidebarComponent);
    fixture.detectChanges();
    await fixture.whenStable();
  }

  async function go(url: string): Promise<void> {
    await router.navigateByUrl(url);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => localStorage.removeItem(sidebarStorageKey('u-101')));
  afterEach(() => {
    localStorage.removeItem(sidebarStorageKey('u-101'));
    localStorage.removeItem(sidebarStorageKey('u-102'));
  });

  it('é um nav com nome acessível e grupos com aria-expanded/aria-controls, abertos por padrão', async () => {
    await setup(['INVOICES_VIEW']);
    expect(root().querySelector('nav')!.getAttribute('aria-label')).toBe('Menu principal');
    const button = toggle('Documentos fiscais');
    expect(button.getAttribute('aria-expanded')).toBe('true');
    const group = root().querySelector(`#${button.getAttribute('aria-controls')}`) as HTMLElement;
    expect(group.getAttribute('role')).toBe('group');
    expect(group.getAttribute('aria-labelledby')).toBe(button.id);
    expect(group.hidden).toBeFalse();
  });

  it('não renderiza o grupo Cadastro para quem não tem permissão', async () => {
    await setup(['INVOICES_VIEW']);
    expect(root().textContent).not.toContain('Cadastro');
    expect(link('Planos')).toBeUndefined();
  });

  it('CA-MENU-05: fechar um grupo grava só para o usuário e o reabrir lembra', async () => {
    await setup(['INVOICES_VIEW']);
    toggle('Conferência e apuração').click();
    fixture.detectChanges();
    expect(toggle('Conferência e apuração').getAttribute('aria-expanded')).toBe('false');
    expect(JSON.parse(localStorage.getItem(sidebarStorageKey('u-101'))!)).toEqual({ conference: false });
    expect(localStorage.getItem(sidebarStorageKey('u-102'))).toBeNull();

    fixture.destroy();
    TestBed.resetTestingModule();
    await setup(['INVOICES_VIEW']);
    expect(toggle('Conferência e apuração').getAttribute('aria-expanded')).toBe('false');
    TestBed.resetTestingModule();
    await setup(['INVOICES_VIEW'], { userId: 'u-102' });
    expect(toggle('Conferência e apuração').getAttribute('aria-expanded')).toBe('true');
  });

  it('CT-MENU-12: grupo fechado fica hidden (links fora do Tab)', async () => {
    await setup(['INVOICES_VIEW']);
    toggle('Conferência e apuração').click();
    fixture.detectChanges();
    const group = root().querySelector(`#${toggle('Conferência e apuração').getAttribute('aria-controls')}`) as HTMLElement;
    expect(group.hidden).toBeTrue();
    expect(getComputedStyle(group).display).toBe('none');
  });

  it('CT-MENU-09: grupo gravado como fechado abre na rota dele, sem gravar a abertura', async () => {
    localStorage.setItem(sidebarStorageKey('u-101'), JSON.stringify({ conference: false }));
    await setup(['INVOICES_VIEW', 'TAX_ASSESSMENT_VIEW']);
    expect(toggle('Conferência e apuração').getAttribute('aria-expanded')).toBe('false');
    await go('/apuracao/42');
    expect(toggle('Conferência e apuração').getAttribute('aria-expanded')).toBe('true');
    expect(link('Apuração')!.getAttribute('aria-current')).toBe('page');
    expect(JSON.parse(localStorage.getItem(sidebarStorageKey('u-101'))!)).toEqual({ conference: false });
  });

  it('CT-MENU-10: fechar o grupo da tela atual e navegar para outra tela do grupo reabre', async () => {
    await setup(['INVOICES_VIEW']);
    await go('/fronteira');
    toggle('Conferência e apuração').click();
    fixture.detectChanges();
    expect(toggle('Conferência e apuração').getAttribute('aria-expanded')).toBe('false');
    await go('/auditoria');
    expect(toggle('Conferência e apuração').getAttribute('aria-expanded')).toBe('true');
  });

  it('CT-MENU-11: rota sem item no menu não mexe nos grupos nem marca item', async () => {
    await setup(['INVOICES_VIEW']);
    toggle('Reforma Tributária').click();
    fixture.detectChanges();
    await go('/minha-conta');
    expect(toggle('Reforma Tributária').getAttribute('aria-expanded')).toBe('false');
    expect(root().querySelector('[aria-current="page"]')).toBeNull();
  });

  it('CT-MENU-08: com localStorage lançando erro o clique ainda alterna em memória', async () => {
    spyOn(Storage.prototype, 'getItem').and.throwError('SecurityError');
    spyOn(Storage.prototype, 'setItem').and.throwError('SecurityError');
    await setup(['INVOICES_VIEW']);
    toggle('Documentos fiscais').click();
    fixture.detectChanges();
    expect(toggle('Documentos fiscais').getAttribute('aria-expanded')).toBe('false');
  });

  it('só um item fica com aria-current', async () => {
    await setup(['INVOICES_VIEW']);
    await go('/notas-fiscais');
    expect(root().querySelectorAll('[aria-current="page"]').length).toBe(1);
    expect(link('NF-e')!.getAttribute('aria-current')).toBe('page');
  });
});
