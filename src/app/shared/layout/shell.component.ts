import { afterNextRender, Component, computed, DestroyRef, ElementRef, HostListener, inject, Injector, NgZone, OnDestroy, OnInit, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, interval } from 'rxjs';
import { WorkContextService } from '../../core/services/work-context.service';
import { FirmAccessService } from '../../core/services/firm-access.service';
import { FeatureFlagsService } from '../../core/services/feature-flags.service';
import { ReformFeaturesService } from '../../core/services/reform-features.service';
import { TermsAcceptanceService } from '../../core/services/terms-acceptance.service';
import { AccessBannerComponent } from './access-banner/access-banner.component';
import { HeaderComponent } from './header/header.component';
import { SidebarComponent } from './sidebar/sidebar.component';
import { TermsAcceptanceComponent } from './terms-acceptance/terms-acceptance.component';

/** Releitura da situação do escritório ao trocar de tela, no máximo uma vez a cada 5 minutos. */
const ACCESS_MAX_AGE_MS = 5 * 60 * 1000;

/** Releitura do mapa de funcionalidades (ROM-RN-12): a cada 5 minutos. */
const FEATURES_REFRESH_MS = 5 * 60 * 1000;

const DRAWER_QUERY = '(max-width: 767.98px)';

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, HeaderComponent, SidebarComponent, AccessBannerComponent, TermsAcceptanceComponent],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss',
})
export class ShellComponent implements OnInit, OnDestroy {
  private readonly firmAccess = inject(FirmAccessService);
  private readonly reformFeatures = inject(ReformFeaturesService);
  private readonly featureFlags = inject(FeatureFlagsService);
  private readonly terms = inject(TermsAcceptanceService);
  private readonly router = inject(Router);
  private readonly workContext = inject(WorkContextService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly ngZone = inject(NgZone);

  private readonly injector = inject(Injector);
  private readonly header = viewChild(HeaderComponent);
  private readonly sidebar = viewChild(SidebarComponent);
  private readonly drawerQuery = window.matchMedia(DRAWER_QUERY);

  readonly sidebarOpen = signal(false);
  private readonly mainContent = viewChild<ElementRef<HTMLElement>>('mainContent');
  /** Texto da região `aria-live` ("Contexto limpo"). */
  readonly announcement = signal('');
  /** Abaixo de 768 px o menu é gaveta; acima, fica fixo na página. */
  private readonly drawerMode = signal(this.drawerQuery.matches);
  /** Gaveta recolhida: fora da tela, então fora do foco e do leitor de tela (MENU-RN-12). */
  readonly drawerClosed = computed(() => this.drawerMode() && !this.sidebarOpen());

  ngOnInit(): void {
    const onQueryChange = (event: MediaQueryListEvent) => this.drawerMode.set(event.matches);
    this.drawerQuery.addEventListener('change', onQueryChange);
    this.destroyRef.onDestroy(() => this.drawerQuery.removeEventListener('change', onQueryChange));
    // Situação do escritório (faixas, somente leitura, limite do teste, menu "Plataforma").
    this.firmAccess.reload();
    // Recursos da Reforma ligados no ambiente (menu "Reforma Tributária").
    this.reformFeatures.reload();
    // Funcionalidades ligadas para o usuário (menus e telas da Reforma): no login e a cada 5 minutos.
    this.featureFlags.reload();
    // Fora da zona: o temporizador não pode manter a aplicação "instável" (testes e SSR esperam a estabilidade).
    this.ngZone.runOutsideAngular(() =>
      interval(FEATURES_REFRESH_MS)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(() => this.featureFlags.reload()),
    );
    // Uma conferência por carga da página de que a empresa do contexto ainda é acessível (CTX-RN-19).
    this.workContext.revalidate();
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.firmAccess.reloadIfStale(ACCESS_MAX_AGE_MS));
  }

  ngOnDestroy(): void {
    // Saiu da área logada (logout/sessão vencida): o próximo usuário não vê a situação deste.
    this.firmAccess.clear();
    this.reformFeatures.clear();
    this.featureFlags.clear();
    this.terms.clear();
  }

  /** "Limpar" do cabeçalho: o foco vai para o conteúdo e o leitor de tela anuncia (CTX-RN-23). */
  onContextCleared(): void {
    this.mainContent()?.nativeElement.focus();
    this.announcement.set('');
    setTimeout(() => this.announcement.set('Contexto limpo'));
    setTimeout(() => this.announcement.set(''), 4000);
  }

  toggleSidebar(): void {
    this.sidebarOpen.update((open) => !open);
    if (this.sidebarOpen() && this.drawerMode()) {
      // Com a gaveta aberta (já sem `inert`), o foco vai para o primeiro item do menu.
      afterNextRender(() => this.sidebar()?.focusFirstItem(), { injector: this.injector });
    }
  }

  /** Esc fecha a gaveta e devolve o foco ao botão do menu. */
  @HostListener('document:keydown.escape', ['$event'])
  onEscape(event?: Event): void {
    // Esc já tratado por outro painel (modal, menu da conta) não fecha a gaveta também.
    if (event?.defaultPrevented) {
      return;
    }
    if (this.sidebarOpen() && this.drawerMode()) {
      this.closeSidebar();
      this.header()?.focusMenuToggle();
    }
  }

  closeSidebar(): void {
    this.sidebarOpen.set(false);
  }
}
