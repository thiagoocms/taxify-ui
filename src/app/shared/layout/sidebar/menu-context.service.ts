import { computed, inject, Injectable } from '@angular/core';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/services/auth.service';
import { FirmAccessService } from '../../../core/services/firm-access.service';
import { ReformFeaturesService } from '../../../core/services/reform-features.service';
import { MENU, MenuContext, MenuEntry, visibleMenu } from './sidebar-menu';

/** Contexto de visibilidade do menu, compartilhado pelo menu lateral e pela Início (fonte única das regras). */
@Injectable({ providedIn: 'root' })
export class MenuContextService {
  private readonly authService = inject(AuthService);
  private readonly firmAccess = inject(FirmAccessService);
  private readonly reformFeatures = inject(ReformFeaturesService);

  readonly context = computed<MenuContext>(() => ({
    can: (permission) => this.authService.can(permission),
    isAdmin: this.authService.isAdmin,
    platformAdmin: this.firmAccess.platformAdmin(),
    capturePanelPlatformEnabled: this.firmAccess.capturePanelPlatformEnabled() === true,
    stockCreditEnabled: this.reformFeatures.stockCreditEnabled(),
    ibsCbsSimulationEnabled: this.reformFeatures.ibsCbsSimulationEnabled(),
    nfceMenu: environment.features.nfceMenu,
    cteMenu: environment.features.cteMenu,
  }));

  readonly menu = computed<MenuEntry[]>(() => visibleMenu(this.context(), MENU));
}
