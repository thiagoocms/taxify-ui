import { computed, inject, Injectable } from '@angular/core';
import { AuthService } from '../../../core/services/auth.service';
import { FEATURE_KEYS } from '../../../core/models/feature-flag.model';
import { FeatureFlagsService } from '../../../core/services/feature-flags.service';
import { FirmAccessService } from '../../../core/services/firm-access.service';
import { MENU, MenuContext, MenuEntry, visibleMenu } from './sidebar-menu';

/** Contexto de visibilidade do menu, compartilhado pelo menu lateral e pela Início (fonte única das regras). */
@Injectable({ providedIn: 'root' })
export class MenuContextService {
  private readonly authService = inject(AuthService);
  private readonly firmAccess = inject(FirmAccessService);
  private readonly flags = inject(FeatureFlagsService);

  readonly context = computed<MenuContext>(() => ({
    can: (permission) => this.authService.can(permission),
    isAdmin: this.authService.isAdmin,
    platformAdmin: this.firmAccess.platformAdmin(),
    capturePanelPlatformEnabled: this.firmAccess.capturePanelPlatformEnabled() === true,
    stockCreditEnabled: this.flags.isEnabled(FEATURE_KEYS.stockCredit),
    ibsCbsSimulationEnabled: this.flags.isEnabled(FEATURE_KEYS.ibsCbsCalculator),
    nfceMenu: this.flags.isEnabled(FEATURE_KEYS.menuNfce),
    cteMenu: this.flags.isEnabled(FEATURE_KEYS.menuCte),
    monthClosing: this.flags.isEnabled(FEATURE_KEYS.monthClosingBoard),
  }));

  readonly menu = computed<MenuEntry[]>(() => visibleMenu(this.context(), MENU));
}
