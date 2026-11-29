import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, ElementRef, EventEmitter, inject, Output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faChevronDown } from '@fortawesome/free-solid-svg-icons';
import { filter } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/services/auth.service';
import { FirmAccessService } from '../../../core/services/firm-access.service';
import { ReformFeaturesService } from '../../../core/services/reform-features.service';
import { GroupStates, readGroupStates, writeGroupStates } from './sidebar-groups-storage';
import {
  findActive,
  MENU,
  MenuContext,
  MenuGroup,
  MenuGroupId,
  MenuItem,
  parseMenuLocation,
  visibleMenu,
} from './sidebar-menu';

/**
 * Menu lateral agrupado e recolhível (spec 2026-11-28-menu-lateral-agrupado). O que aparece e o que está ativo vem de
 * `sidebar-menu.ts`; aqui ficam o estado dos grupos (lembrado por usuário) e o desenho.
 *
 * Abrir/fechar: só o clique no cabeçalho é gravado (MENU-RN-05). O grupo da tela atual abre a cada navegação sem
 * gravar (MENU-RN-06): fica em `autoOpened` até o usuário mexer naquele grupo.
 */
@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [NgTemplateOutlet, RouterLink, FaIconComponent],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.scss',
})
export class SidebarComponent {
  private readonly authService = inject(AuthService);
  private readonly firmAccess = inject(FirmAccessService);
  private readonly reformFeatures = inject(ReformFeaturesService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  @Output() linkClicked = new EventEmitter<void>();

  readonly chevronIcon = faChevronDown;

  /** Escolhas explícitas do usuário (lidas do storage na criação e gravadas a cada clique). */
  private readonly explicit = signal<GroupStates>(readGroupStates(this.authService.userId()));
  /** Grupos abertos pela navegação (não gravados). */
  private readonly autoOpened = signal<ReadonlySet<MenuGroupId>>(new Set());
  private readonly currentUrl = signal(this.router.url);
  private readonly navigations = signal(0);

  private readonly context = computed<MenuContext>(() => ({
    can: (permission) => this.authService.can(permission),
    isAdmin: this.authService.isAdmin,
    platformAdmin: this.firmAccess.platformAdmin(),
    capturePanelPlatformEnabled: this.firmAccess.capturePanelPlatformEnabled() === true,
    stockCreditEnabled: this.reformFeatures.stockCreditEnabled(),
    ibsCbsSimulationEnabled: this.reformFeatures.ibsCbsSimulationEnabled(),
    nfceCteMenu: environment.features.nfceCteMenu,
  }));

  readonly menu = computed(() => visibleMenu(this.context(), MENU));
  private readonly active = computed(() =>
    findActive(this.menu(), parseMenuLocation(this.currentUrl()), this.context()),
  );
  readonly activeItemId = computed(() => this.active()?.itemId ?? null);
  private readonly activeGroupId = computed(() => this.active()?.groupId ?? null);

  constructor() {
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((event) => {
        this.currentUrl.set((event as NavigationEnd).urlAfterRedirects);
        this.navigations.update((count) => count + 1);
      });

    // A cada navegação (e na carga, quando o menu termina de montar) o grupo da tela atual abre.
    effect(() => {
      this.navigations();
      const groupId = this.activeGroupId();
      if (groupId) {
        untracked(() => this.autoOpened.update((open) => new Set(open).add(groupId)));
      }
    });
  }

  isOpen(groupId: MenuGroupId): boolean {
    return this.autoOpened().has(groupId) || (this.explicit()[groupId] ?? true);
  }

  toggleGroup(groupId: MenuGroupId): void {
    const next = !this.isOpen(groupId);
    this.autoOpened.update((open) => {
      const copy = new Set(open);
      copy.delete(groupId);
      return copy;
    });
    this.explicit.update((states) => ({ ...states, [groupId]: next }));
    writeGroupStates(this.authService.userId(), this.explicit());
  }

  isActive(item: MenuItem): boolean {
    return this.activeItemId() === item.id;
  }

  groupId(group: MenuGroup): string {
    return `nav-group-${group.id}`;
  }

  /** Foco no primeiro item do menu (a gaveta chama ao abrir). */
  focusFirstItem(): void {
    this.host.nativeElement.querySelector<HTMLElement>('a, button')?.focus();
  }
}
