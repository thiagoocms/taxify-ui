import { Component, computed, effect, ElementRef, inject, signal, untracked, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { apiErrorCode, apiErrorMessage } from '../../../core/models/api-error.model';
import { TERMS_ERROR_FALLBACKS, TERMS_ERRORS, TermsAcceptanceDTO } from '../../../core/models/terms-acceptance.model';
import { AuthService } from '../../../core/services/auth.service';
import { TermsAcceptanceService } from '../../../core/services/terms-acceptance.service';
import { Button } from '../../components/button/button';
import { LoaderComponent } from '../../components/loader/loader';
import { formatLocalDateTime } from '../../utils/format';
import { safeExternalUrl } from '../../utils/safe-url';

interface TermsLink {
  label: string;
  url: string;
}

/** Texto de um erro do aceite: a mensagem da API, ou a de reserva do code, ou uma genérica. */
export function termsErrorText(error: unknown): string {
  const message = apiErrorMessage(error);
  if (message) return message;
  const code = apiErrorCode(error);
  return (code && TERMS_ERROR_FALLBACKS[code]) || 'Não foi possível concluir. Tente de novo.';
}

/**
 * Novo aceite dos termos (NSU-RN-38, F-NSU-06). Aparece sobre o sistema quando uma rota responde 403
 * `error.terms.acceptance.required`: o ADMIN lê os documentos (links da API), marca que leu e aceita; os demais
 * perfis veem o aviso de que só o administrador pode aceitar. Não fecha com Esc nem clicando fora: o escritório está
 * travado até o aceite. A única saída é sair do sistema.
 */
@Component({
  selector: 'app-terms-acceptance',
  standalone: true,
  imports: [FaIconComponent, Button, LoaderComponent],
  templateUrl: './terms-acceptance.component.html',
  styleUrl: './terms-acceptance.component.scss',
})
export class TermsAcceptanceComponent {
  private readonly terms = inject(TermsAcceptanceService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toastr = inject(ToastrService);

  readonly required = this.terms.required;
  readonly info = signal<TermsAcceptanceDTO | null>(null);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly confirmed = signal(false);
  readonly accepting = signal(false);
  readonly acceptError = signal<string | null>(null);
  readonly done = signal(false);

  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');

  /** O GET manda; o `canAccept` do 403 só vale enquanto o GET não chegou. */
  readonly canAccept = computed(() => this.info()?.canAccept ?? this.terms.canAcceptHint() ?? false);
  readonly version = computed(() => this.info()?.currentVersion ?? this.terms.requiredVersion());
  readonly links = computed<TermsLink[]>(() => {
    const info = this.info();
    const all: [string, string | null | undefined][] = [
      ['Termos de uso', info?.termsUrl],
      ['Política de privacidade', info?.privacyUrl],
      ['Acordo de operador de dados (DPA)', info?.dpaUrl],
    ];
    return all.flatMap(([label, url]) => {
      const safe = safeExternalUrl(url);
      return safe ? [{ label, url: safe }] : [];
    });
  });
  readonly acceptedText = computed(() => {
    const info = this.info();
    return info?.acceptedVersion
      ? `Último aceite: versão ${info.acceptedVersion}${info.acceptedAt ? ' em ' + formatLocalDateTime(info.acceptedAt) : ''}.`
      : null;
  });

  constructor() {
    // Apareceu: busca a situação (links e `canAccept`) e põe o foco na janela.
    effect(() => {
      if (this.terms.required()) {
        untracked(() => this.load());
      }
    });
    effect(() => {
      this.panel()?.nativeElement.focus();
    });
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.terms.current().subscribe({
      next: (info) => {
        this.info.set(info);
        this.loading.set(false);
        // O aceite já foi feito (por outro ADMIN, nesse meio tempo): fecha a janela e avisa, sem recarregar
        // (recarregar aqui poderia entrar em laço se a tela voltasse a receber o 403).
        if (!info.required) {
          this.terms.clear();
          this.toastr.info('Os termos já foram aceitos pelo escritório. Pode continuar; se a tela ficou sem dados, abra-a de novo.', 'Termos aceitos');
        }
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.loadError.set(termsErrorText(error));
      },
    });
  }

  setConfirmed(event: Event): void {
    this.confirmed.set((event.target as HTMLInputElement).checked);
  }

  accept(): void {
    if (!this.canAccept() || !this.confirmed() || this.accepting()) return;
    this.accepting.set(true);
    this.acceptError.set(null);
    this.terms.accept(this.version()).subscribe({
      next: () => {
        this.accepting.set(false);
        this.finish();
      },
      error: (error: unknown) => {
        this.accepting.set(false);
        this.acceptError.set(termsErrorText(error));
        // Versão mudou (409): relê a situação para o usuário ver os links e a versão atuais.
        if (apiErrorCode(error) === TERMS_ERRORS.versionMismatch) {
          this.confirmed.set(false);
          this.load();
        }
      },
    });
  }

  /** Aceite registrado (POST com sucesso): fecha e recarrega a tela, que tinha falhado com o 403. */
  private finish(): void {
    this.done.set(true);
    this.terms.clear();
    this.reload();
  }

  protected reload(): void {
    window.location.reload();
  }

  /** Prende o foco na janela: Tab no último volta ao primeiro e Shift+Tab no primeiro vai ao último. */
  trapFocus(event: KeyboardEvent): void {
    const panel = this.panel()?.nativeElement;
    if (!panel || event.key !== 'Tab') return;
    const focusable = [...panel.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled])')];
    if (!focusable.length) {
      event.preventDefault();
      panel.focus();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === panel)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    } else if (!panel.contains(active)) {
      event.preventDefault();
      first.focus();
    }
  }

  logout(): void {
    this.terms.clear();
    this.auth.logout();
    this.router.navigate(['/auth/login']);
  }
}
