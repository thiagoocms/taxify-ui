import { Component, computed, DestroyRef, ElementRef, HostListener, inject, NgZone, OnInit, signal, ViewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { CollectorPingReply, STATE_PORTAL_FEATURE_KEYS } from '../../../core/models/state-portal-contract';
import { AuthService } from '../../../core/services/auth.service';
import { CollectorExtensionService } from '../../../core/services/collector-extension.service';
import { CollectorLauncherService } from '../../../core/services/collector-launcher.service';
import { FeatureFlagsService } from '../../../core/services/feature-flags.service';
import { StatePortalService } from '../../../core/services/state-portal.service';
import { indicatorView } from './efisco-indicator-view';

const POLL_MS = 30_000;

/**
 * Indicador do e-Fisco na barra do topo (decisão do Tony, 04/12/2026): só para quem é do escritório, tem a coleta
 * liberada (`state-portal-collector`) e empresas de PE. Com a sessão expirada ou desconectada, o clique dispara o
 * fluxo (login com certificado se preciso, e só o captcha); conectado, abre o menu com o progresso, Parar e o link da
 * cobertura. Consulta só a extensão (local, a cada 30 s com a aba visível): nada vai ao e-Fisco por aqui.
 */
@Component({
  selector: 'app-efisco-indicator',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './efisco-indicator.component.html',
  styleUrl: './efisco-indicator.component.scss',
})
export class EfiscoIndicatorComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly features = inject(FeatureFlagsService);
  private readonly statePortal = inject(StatePortalService);
  private readonly extension = inject(CollectorExtensionService);
  private readonly launcher = inject(CollectorLauncherService);
  private readonly toastr = inject(ToastrService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  @ViewChild('trigger') private trigger?: ElementRef<HTMLButtonElement>;

  /** Empresas de PE na carteira (6.2 com `size=1`); nulo até saber. */
  readonly hasPeCompanies = signal<boolean | null>(null);
  readonly ping = signal<CollectorPingReply | null>(null);
  readonly notInstalled = signal(false);
  readonly menuOpen = signal(false);
  readonly busy = signal(false);

  readonly enabled = computed(
    () => this.auth.can('INVOICES_SYNC') && this.features.isEnabled(STATE_PORTAL_FEATURE_KEYS.collector) && this.hasPeCompanies() === true,
  );
  readonly view = computed(() => indicatorView(this.ping(), this.notInstalled()));

  constructor() {
    // Fora da zona: o relógio não deixa a página "ocupada" (estabilidade, testes); os signals atualizam a tela.
    const timer = inject(NgZone).runOutsideAngular(() =>
      setInterval(() => {
        if (this.enabled() && document.visibilityState === 'visible') this.refresh();
      }, POLL_MS),
    );
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  ngOnInit(): void {
    if (!this.auth.can('INVOICES_SYNC')) return;
    this.statePortal.coverage({ status: null, model: null, companyId: null, page: 0 }, 'PE', 1).subscribe({
      next: (page) => {
        this.hasPeCompanies.set(page.totalElements > 0);
        if (page.totalElements > 0) this.refresh();
      },
      error: () => this.hasPeCompanies.set(false), // desligado (404) ou sem acesso: sem indicador
    });
  }

  async refresh(): Promise<void> {
    const reply = await this.extension.ping();
    if (reply.ok) {
      this.ping.set(reply.value);
      this.notInstalled.set(false);
    } else {
      this.ping.set(null);
      this.notInstalled.set(reply.reason === 'NOT_INSTALLED');
    }
  }

  async onClick(): Promise<void> {
    const view = this.view();
    if (view.action === 'menu') {
      this.menuOpen.update((open) => !open);
      return;
    }
    if (view.action === 'install') {
      this.router.navigate(['/captura/saidas-pe'], { queryParams: { aba: 'guia' } });
      return;
    }
    if (this.busy()) return;
    this.busy.set(true);
    const result = await this.launcher.launch();
    this.busy.set(false);
    if (result.ok) {
      this.ping.set(result.ping);
      this.toastr.info('Confirme o captcha quando a janela da SEFAZ aparecer. A extensão segue sozinha depois.', 'e-Fisco');
    } else {
      this.notInstalled.set(result.notInstalled);
      this.toastr.warning(result.message, 'e-Fisco');
    }
  }

  async stop(): Promise<void> {
    await this.extension.stop();
    this.closeMenu(true);
    await this.refresh();
  }

  closeMenu(focusTrigger = false): void {
    this.menuOpen.set(false);
    if (focusTrigger) this.trigger?.nativeElement.focus();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (this.menuOpen() && !this.host.nativeElement.contains(event.target as Node)) this.menuOpen.set(false);
  }
}
