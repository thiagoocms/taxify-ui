import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faCertificate } from '@fortawesome/free-solid-svg-icons';
import { ToastrService } from 'ngx-toastr';
import { EfiscoService, FirmCertificateDTO } from '../../../core/services/efisco.service';
import { Button } from '../../../shared/components/button/button';
import { InputComponent } from '../../../shared/components/input/input';
import { ConfirmDialogService } from '../../../shared/components/confirm-dialog/confirm-dialog.service';
import { DisplayDatePipe } from '../../../shared/pipes/display-date.pipe';

/**
 * Integrações → e-Fisco PE: o certificado A1 do contador (e-CPF). Com ele, o Taxify busca sozinho no e-Fisco o
 * extrato do Fronteira das empresas de PE da carteira - de tempos em tempos e pelo "Sincronizar" da tela.
 */
@Component({
  selector: 'app-efisco-certificate-card',
  standalone: true,
  imports: [DisplayDatePipe, FormsModule, Button, InputComponent, FaIconComponent],
  template: `
    @let s = status();
    <div class="integration-card">
      <div class="integration-head">
        <span class="integration-icon"><fa-icon [icon]="icon"></fa-icon></span>
        <div class="integration-info">
          <div class="integration-name">
            e-Fisco PE · certificado do contador
            <span class="status-pill" [class.ok]="s?.present && !s?.expired" [class.danger]="s?.expired">
              {{ !s?.present ? 'Não configurado' : s?.expired ? 'Vencido' : 'Válido' }}
            </span>
          </div>
          @if (s?.present) {
            <div class="integration-desc">
              {{ s?.holder }} · CPF {{ s?.cpf }} · {{ s?.expired ? 'vencido em' : 'válido até' }} {{ s?.validUntil | displayDate: 'date' }}
            </div>
            @if (s?.lastSyncAt) {
              <small class="text-muted d-block">
                Última sincronização: {{ s?.lastSyncAt | displayDate: 'datetime' }} · {{ syncLabel(s?.lastSyncStatus) }}
              </small>
            }
          } @else {
            <div class="integration-desc">
              Com o e-CPF A1 do contador (vinculado às empresas no "Controle de Acesso" do e-Fisco), o Taxify busca sozinho o
              extrato do Fronteira das empresas de PE.
            </div>
          }
        </div>
      </div>
      @if (editing()) {
        <div class="key-edit">
          <input class="form-control form-control-sm" type="file" accept=".pfx,.p12" (change)="pick($event)" />
          <app-input size="sm" type="password" autocomplete="new-password" label="Senha do certificado" [(ngModel)]="password"></app-input>
        </div>
        <small class="text-muted">O arquivo e a senha ficam guardados cifrados. Só e-CPF (pessoa física).</small>
        <div class="integration-actions">
          <app-button label="Cancelar" variant="text" severity="secondary" (onClick)="cancel()"></app-button>
          <app-button [label]="busy() ? 'Enviando...' : 'Salvar'" [disabled]="busy() || !file" [write]="true" (onClick)="upload()"></app-button>
        </div>
      } @else {
        <div class="integration-actions">
          @if (s?.present) {
            <app-button label="Remover" variant="text" severity="danger" [disabled]="busy()" [write]="true" (onClick)="remove()"></app-button>
          }
          <app-button [label]="s?.present ? 'Trocar certificado' : 'Enviar certificado'" variant="outlined" icon="upload"
            (onClick)="editing.set(true)"></app-button>
        </div>
      }
    </div>
  `,
  styleUrl: './efisco-certificate-card.component.scss',
})
export class EfiscoCertificateCardComponent implements OnInit {
  private readonly efisco = inject(EfiscoService);
  private readonly toastr = inject(ToastrService);
  private readonly confirmDialog = inject(ConfirmDialogService);

  readonly icon = faCertificate;
  readonly status = signal<FirmCertificateDTO | null>(null);
  readonly editing = signal(false);
  readonly busy = signal(false);
  file: File | null = null;
  password = '';

  ngOnInit(): void {
    this.efisco.certificate().subscribe({ next: (s) => this.status.set(s), error: () => this.status.set(null) });
  }

  syncLabel(status?: string | null): string {
    switch (status) {
      case 'OK': return 'tudo importado';
      case 'PARCIAL': return 'parte das empresas com problema';
      case 'BLOQUEADO': return 'e-Fisco recusou o acesso';
      case 'ERRO': return 'falhou';
      default: return status ?? '';
    }
  }

  pick(event: Event): void {
    this.file = (event.target as HTMLInputElement).files?.[0] ?? null;
  }

  cancel(): void {
    this.editing.set(false);
    this.file = null;
    this.password = '';
  }

  upload(): void {
    if (!this.file) {
      return;
    }
    this.busy.set(true);
    this.efisco.uploadCertificate(this.file, this.password).subscribe({
      next: (s) => {
        this.status.set(s);
        this.busy.set(false);
        this.cancel();
        this.toastr.success('Certificado do contador salvo.');
      },
      error: () => this.busy.set(false),
    });
  }

  async remove(): Promise<void> {
    const ok = await this.confirmDialog.ask('Sem ele, o Taxify para de buscar os extratos do Fronteira no e-Fisco.',
      { title: 'Remover o certificado do contador', confirmLabel: 'Remover', danger: true });
    if (!ok) {
      return;
    }
    this.busy.set(true);
    this.efisco.deleteCertificate().subscribe({
      next: (s) => {
        this.status.set(s);
        this.busy.set(false);
      },
      error: () => this.busy.set(false),
    });
  }
}
