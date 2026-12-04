import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FaIconComponent, FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { faCircleCheck, faCircleXmark, faArrowsRotate, faXmark, faCircleMinus, faCircleInfo } from '@fortawesome/free-solid-svg-icons';
import { ToastrService } from 'ngx-toastr';
import { apiErrorCode } from '../../../core/models/api-error.model';
import { CollectorPingReply } from '../../../core/models/state-portal-contract';
import { LinkedListDTO, STATE_PORTAL_ERRORS } from '../../../core/models/state-portal.model';
import { AuthService } from '../../../core/services/auth.service';
import { CollectorExtensionService } from '../../../core/services/collector-extension.service';
import { CollectorLauncherService } from '../../../core/services/collector-launcher.service';
import { FirmAccessService } from '../../../core/services/firm-access.service';
import { StatePortalService } from '../../../core/services/state-portal.service';
import { Button } from '../../../shared/components/button/button';
import { ConfirmDialogService } from '../../../shared/components/confirm-dialog/confirm-dialog.service';
import { LoaderComponent } from '../../../shared/components/loader/loader';
import { errorText, formatDateTimeIso } from '../state-portal-view';
import { extensionStatusView, linkedStatusText, START_CONFIRM } from './collector-view';

/**
 * "Coletar no e-Fisco" (F-PES-04): conecta a extensão do Chrome com o token do coletor (PES-RN-23), desconecta e
 * mostra a lista de empresas vinculadas ao contador (6.8). O captcha é sempre do Fiscal (PES-RN-17).
 */
@Component({
  selector: 'app-collector-connect',
  standalone: true,
  imports: [FaIconComponent, RouterLink, Button, LoaderComponent],
  templateUrl: './collector-connect.component.html',
  styleUrl: './collector-connect.component.scss',
})
export class CollectorConnectComponent implements OnInit {
  private readonly service = inject(StatePortalService);
  private readonly extension = inject(CollectorExtensionService);
  private readonly launcher = inject(CollectorLauncherService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly toastr = inject(ToastrService);
  private readonly firmAccess = inject(FirmAccessService);
  readonly isAdmin = inject(AuthService).isAdmin;

  readonly checking = signal(true);
  readonly ping = signal<CollectorPingReply | null>(null);
  readonly pingProblem = signal<'NOT_INSTALLED' | 'NO_REPLY' | 'REFUSED' | null>(null);
  readonly starting = signal(false);
  readonly actionError = signal<string | null>(null);

  readonly linked = signal<LinkedListDTO | null>(null);
  readonly linkedLoading = signal(false);
  readonly linkedError = signal<string | null>(null);
  readonly linkedUnavailable = signal(false);
  readonly refreshing = signal(false);

  readonly statusView = extensionStatusView;
  readonly linkedStatusText = linkedStatusText;
  readonly formatDateTime = formatDateTimeIso;

  constructor() {
    inject(FaIconLibrary).addIcons(faCircleCheck, faCircleXmark, faArrowsRotate, faXmark, faCircleMinus, faCircleInfo);
  }

  ngOnInit(): void {
    this.checkExtension();
    this.loadLinked();
  }

  async checkExtension(): Promise<void> {
    this.checking.set(true);
    const reply = await this.extension.ping();
    this.checking.set(false);
    if (reply.ok) {
      this.ping.set(reply.value);
      this.pingProblem.set(null);
    } else {
      this.ping.set(null);
      this.pingProblem.set(reply.reason);
    }
  }

  /** Emite o token do coletor e entrega à extensão, que começa uma rodada (o Fiscal só confirma o captcha). */
  async start(): Promise<void> {
    if (this.starting()) return;
    const confirmed = await this.confirmDialog.ask(START_CONFIRM, { title: 'Importar saídas de PE', confirmLabel: 'Começar' });
    if (!confirmed) return;
    this.starting.set(true);
    this.actionError.set(null);
    const result = await this.launcher.launch();
    this.starting.set(false);
    if (result.ok) {
      this.ping.set(result.ping);
      this.pingProblem.set(null);
      this.toastr.success('A extensão começou. Acompanhe pelo ícone dela ou pelo indicador no topo; confirme o captcha quando a janela da SEFAZ aparecer.', 'Importar saídas de PE');
    } else {
      if (result.notInstalled) this.pingProblem.set('NOT_INSTALLED');
      this.actionError.set(result.message);
    }
  }

  /** Revoga o token no Taxify e apaga da extensão. */
  async disconnect(): Promise<void> {
    const confirmed = await this.confirmDialog.ask(
      'Desconectar a extensão? Ela para a rodada em andamento (o que já foi enviado fica gravado) e não roda mais sozinha até você clicar em "Importar saídas de PE" de novo.',
      { title: 'Desconectar a extensão', confirmLabel: 'Desconectar' },
    );
    if (!confirmed) return;
    this.actionError.set(null);
    await this.extension.disconnect();
    this.service.revokeCollectorToken().subscribe({
      next: () => {
        this.toastr.success('Extensão desconectada.', 'Coleta no e-Fisco');
        this.checkExtension();
      },
      error: (error: unknown) => this.actionError.set(errorText(error, 'A extensão apagou o token, mas o Taxify não confirmou a revogação. Tente de novo.')),
    });
  }

  loadLinked(): void {
    this.linkedLoading.set(true);
    this.linkedError.set(null);
    this.service.linked().subscribe({
      next: (list) => {
        this.linked.set(list);
        this.linkedLoading.set(false);
        this.linkedUnavailable.set(false);
      },
      error: (error: unknown) => {
        this.linkedLoading.set(false);
        const code = apiErrorCode(error);
        if (code === STATE_PORTAL_ERRORS.disabled || code === STATE_PORTAL_ERRORS.collectorDisabled) {
          this.linkedUnavailable.set(true);
          return;
        }
        this.linkedError.set(errorText(error, 'Não foi possível carregar a lista de vinculadas.'));
      },
    });
  }

  refreshLinked(): void {
    if (this.refreshing()) return;
    this.refreshing.set(true);
    this.service.refreshLinked().subscribe({
      next: (reply) => {
        this.refreshing.set(false);
        this.toastr.info(
          reply.status === 'ALREADY_RUNNING' ? 'A leitura da lista já está em andamento.' : 'Leitura da lista iniciada. Atualize em alguns minutos.',
          'Empresas vinculadas',
        );
      },
      error: (error: unknown) => {
        this.refreshing.set(false);
        this.toastr.warning(errorText(error, 'Não foi possível pedir a leitura da lista.'), 'Empresas vinculadas');
        if (apiErrorCode(error) === STATE_PORTAL_ERRORS.firmBlocked) this.firmAccess.reload();
      },
    });
  }
}
