import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { apiErrorCode } from '../models/api-error.model';
import { CollectorPingReply } from '../models/state-portal-contract';
import { STATE_PORTAL_ERRORS } from '../models/state-portal.model';
import { errorText } from '../../features/state-portal/state-portal-view';
import { CollectorExtensionService } from './collector-extension.service';
import { FirmAccessService } from './firm-access.service';
import { StatePortalService } from './state-portal.service';

export type LaunchResult = { ok: true; ping: CollectorPingReply } | { ok: false; notInstalled: boolean; message: string };

/**
 * Fluxo "Importar saídas de PE" (PES-RN-26 passo 1), o mesmo no indicador do topo e na aba da extensão: emite o token
 * do coletor e entrega à extensão, que abre o e-Fisco (login com certificado se preciso) e mostra só o captcha.
 */
@Injectable({ providedIn: 'root' })
export class CollectorLauncherService {
  private readonly service = inject(StatePortalService);
  private readonly extension = inject(CollectorExtensionService);
  private readonly firmAccess = inject(FirmAccessService);

  async launch(): Promise<LaunchResult> {
    let token: { token: string; expiresAt: string };
    try {
      token = await firstValueFrom(this.service.issueCollectorToken());
    } catch (error) {
      if (apiErrorCode(error) === STATE_PORTAL_ERRORS.firmBlocked) this.firmAccess.reload();
      return { ok: false, notInstalled: false, message: errorText(error, 'Não foi possível conectar a extensão. Tente de novo.') };
    }
    const reply = await this.extension.connect(token.token, token.expiresAt, true);
    if (reply.ok) return { ok: true, ping: reply.value };
    return {
      ok: false,
      notInstalled: reply.reason === 'NOT_INSTALLED',
      message: reply.message ?? 'A extensão não respondeu. Confira se ela está instalada e ativa neste Chrome.',
    };
  }
}
