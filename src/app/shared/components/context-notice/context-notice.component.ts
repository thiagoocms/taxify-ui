import { Component, input } from '@angular/core';

/**
 * Aviso curto ao lado do filtro quando o contexto de trabalho não se aplica à tela (período que cruza meses,
 * mês sem extrato...). A região `status` fica sempre no DOM para o leitor de tela anunciar quando o texto entra.
 */
@Component({
  selector: 'app-context-notice',
  standalone: true,
  template: `<p class="context-notice" role="status">{{ message() }}</p>`,
  styles: `
    :host {
      display: block;
    }

    .context-notice {
      margin: 0;
      padding: 0;
      font-size: 13px;
      color: #7a4b00;

      &:empty {
        display: none;
      }
    }
  `,
})
export class ContextNoticeComponent {
  readonly message = input<string | null>(null);
}
