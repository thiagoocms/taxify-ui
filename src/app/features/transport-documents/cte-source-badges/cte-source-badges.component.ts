import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TransportSourceDTO } from '../../../core/models/transport-document.model';
import { sourceBadges } from '../transport-view';

/** Selos de origem do CT-e ("SIEG", "SEFAZ", "Upload"), com texto: a dica traz como e quando chegou (CTD-RN-15). */
@Component({
  selector: 'app-cte-source-badges',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (badges().length) {
      <span class="sources" role="group" aria-label="Origem do CT-e">
        @for (badge of badges(); track badge.label) {
          <span class="source-badge" [title]="badge.title">{{ badge.label }}</span>
        }
      </span>
    }
  `,
  styles: `
    .sources { display: inline-flex; flex-wrap: wrap; gap: 6px; }
    .source-badge { font-size: 11px; padding: 1px 8px; border-radius: 4px; border: 1px solid #adb5bd; background: #fff; color: #343a40; font-weight: 600; }
  `,
})
export class CteSourceBadgesComponent {
  readonly sources = input<readonly TransportSourceDTO[] | null | undefined>(null);
  readonly badges = computed(() => sourceBadges(this.sources()));
}
