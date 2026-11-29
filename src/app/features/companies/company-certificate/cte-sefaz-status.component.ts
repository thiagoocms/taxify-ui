import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { CteSefazStatusDTO } from '../../../core/models/company.model';
import { CTE_OFF_TEXT, cteSefazView } from './cte-sefaz-view';

/** Bloco "CT-e pela SEFAZ" da aba Certificado (CTD-RN-18): última consulta, situação, novos e próxima consulta. */
@Component({
  selector: 'app-cte-sefaz-status',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="cte small mt-3" aria-labelledby="cte-sefaz-title">
      <div class="fw-semibold" id="cte-sefaz-title">CT-e pela SEFAZ</div>
      @let v = view();
      @if (v.off) {
        <div class="muted">{{ offText }}</div>
      } @else {
        <div data-test="cte-last">
          Última consulta:
          @if (v.lastRun) {
            {{ v.lastRun }}
            @if (v.statusLabel) {
              <span class="badge ms-1" [class]="'tone-' + v.tone">{{ v.statusLabel }}</span>
            }
            @if (v.counts) { · {{ v.counts }} }
          } @else {
            ainda não rodou
          }
        </div>
        @if (v.failure) {
          <div class="text-danger" role="alert" data-test="cte-failure">{{ v.failure }}</div>
        }
        @if (v.warning) {
          <div class="warn" data-test="cte-warning">Aviso: {{ v.warning }}</div>
        }
        @if (v.nextQuery) {
          <div class="muted" data-test="cte-next">Próxima consulta liberada a partir de {{ v.nextQuery }}.</div>
        }
      }
    </section>
  `,
  styles: `
    .cte { max-width: 900px; }
    .muted { opacity: 0.7; }
    .warn { color: var(--bs-warning-text-emphasis, #664d03); }
    .tone-ok { background: var(--bs-success-bg-subtle, #d1e7dd); color: var(--bs-success-text-emphasis, #0a3622); }
    .tone-warn { background: var(--bs-warning-bg-subtle, #fff3cd); color: var(--bs-warning-text-emphasis, #664d03); }
    .tone-error { background: var(--bs-danger-bg-subtle, #f8d7da); color: var(--bs-danger-text-emphasis, #58151c); }
    .tone-muted { background: var(--bs-secondary-bg-subtle, #e2e3e5); color: var(--bs-secondary-text-emphasis, #2b2f32); }
  `,
})
export class CteSefazStatusComponent {
  readonly cte = input.required<CteSefazStatusDTO>();
  readonly view = computed(() => cteSefazView(this.cte()));
  readonly offText = CTE_OFF_TEXT;
}
