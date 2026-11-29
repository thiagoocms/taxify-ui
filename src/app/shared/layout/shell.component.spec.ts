import { EMPTY } from 'rxjs';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { ToastrService } from 'ngx-toastr';
import { AuthService } from '../../core/services/auth.service';
import { FirmAccessService } from '../../core/services/firm-access.service';
import { FeatureFlagsService } from '../../core/services/feature-flags.service';
import { ReformFeaturesService } from '../../core/services/reform-features.service';
import { ShellComponent } from './shell.component';

/** Gaveta do menu (MENU-RN-12; CT-MENU-13 e 14) com `matchMedia` simulado: 390 px = gaveta, 1366 px = menu fixo. */
describe('ShellComponent: gaveta do menu', () => {
  let fixture: ComponentFixture<ShellComponent>;
  const root = () => fixture.nativeElement as HTMLElement;
  const aside = () => root().querySelector<HTMLElement>('#app-sidebar')!;
  const button = () => root().querySelector<HTMLButtonElement>('.menu-toggle')!;

  async function setup(drawer: boolean): Promise<void> {
    spyOn(window, 'matchMedia').and.callFake(
      (query: string) =>
        ({ matches: drawer, media: query, addEventListener: () => {}, removeEventListener: () => {} }) as unknown as MediaQueryList,
    );
    TestBed.configureTestingModule({
      imports: [ShellComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToastrService, useValue: jasmine.createSpyObj('ToastrService', ['success', 'warning', 'error']) },
        {
          provide: AuthService,
          useValue: { isAdmin: true, can: () => true, userId: signal('u-1'), tenantId: signal('t-1'), isAuthenticated: signal(true), sessionReset$: EMPTY, userName: signal('Admin Exemplo'), logout: () => {} },
        },
        {
          provide: FirmAccessService,
          useValue: {
            platformAdmin: signal(false),
            capturePanelPlatformEnabled: signal(false),
            access: signal(null),
            readOnly: signal(false),
            reload: () => {},
            reloadIfStale: () => {},
            clear: () => {},
          },
        },
        { provide: FeatureFlagsService, useValue: { isEnabled: () => false, reload: () => {}, clear: () => {} } },
        { provide: ReformFeaturesService, useValue: { stockCreditEnabled: signal(false), ibsCbsSimulationEnabled: signal(false), reload: () => {}, clear: () => {} } },
      ],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    fixture = TestBed.createComponent(ShellComponent);
    document.body.appendChild(root());
    fixture.detectChanges();
    await fixture.whenStable();
    button().style.display = 'flex'; // o CSS esconde o botão em telas largas; aqui só o comportamento importa
  }

  afterEach(() => root()?.remove());

  async function openDrawer(): Promise<void> {
    button().click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('CT-MENU-14: gaveta fechada fica inert e o botão anuncia aria-expanded=false', async () => {
    await setup(true);
    expect(aside().hasAttribute('inert')).toBeTrue();
    expect(button().getAttribute('aria-controls')).toBe('app-sidebar');
    expect(button().getAttribute('aria-expanded')).toBe('false');
  });

  it('CT-MENU-13: ao abrir, tira o inert e leva o foco ao primeiro item do menu', async () => {
    await setup(true);
    await openDrawer();
    expect(aside().hasAttribute('inert')).toBeFalse();
    expect(button().getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(aside().querySelector('a, button'));
  });

  it('Esc fecha a gaveta e devolve o foco ao botão do menu', async () => {
    await setup(true);
    await openDrawer();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(aside().hasAttribute('inert')).toBeTrue();
    expect(button().getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(button());
  });

  it('Esc já tratado por outro painel (defaultPrevented) não fecha a gaveta', async () => {
    await setup(true);
    await openDrawer();
    const handled = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    document.addEventListener('keydown', (e) => e.preventDefault(), { capture: true, once: true });
    document.dispatchEvent(handled);
    fixture.detectChanges();
    expect(handled.defaultPrevented).toBeTrue();
    expect(button().getAttribute('aria-expanded')).toBe('true');
  });

  it('no desktop o menu é fixo: nunca fica inert e Esc não faz nada', async () => {
    await setup(false);
    expect(aside().hasAttribute('inert')).toBeFalse();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(aside().hasAttribute('inert')).toBeFalse();
  });
});
