import { Component, computed, input } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faBan, faCircleCheck, faCircleXmark, faFlask, faUsers } from '@fortawesome/free-solid-svg-icons';
import { FeatureEffectiveSummary, PlatformFeatureDTO } from '../../../core/models/feature-flag.model';
import { summaryBadge } from '../../../shared/utils/feature-flag-view';

const ICONS = { 'circle-check': faCircleCheck, 'circle-xmark': faCircleXmark, flask: faFlask, users: faUsers, ban: faBan };

/** Situação real da funcionalidade (o `effectiveSummary` do backend): ícone, texto e cor, nunca só cor. */
@Component({
  selector: 'app-feature-status',
  standalone: true,
  imports: [FaIconComponent],
  template: `<span [class]="'badge-status ' + badge().tone"><fa-icon [icon]="icon()" aria-hidden="true"></fa-icon>{{ badge().label }}</span>`,
  styles: `
    .badge-status { display: inline-flex; align-items: center; gap: 6px; border-radius: 999px; padding: 2px 10px; font-size: 12px; font-weight: 600; background: #eef1f6; color: #4b5563; }
    .info { background: #e6f0fb; color: #1f5fa8; }
    .ok { background: #e7f4ec; color: #2f7d4f; }
    .warn { background: #fff4d6; color: #8a6100; }
    .danger { background: #fde8e8; color: #b42318; }
  `,
})
export class FeatureStatusComponent {
  readonly summary = input.required<FeatureEffectiveSummary>();
  readonly feature = input<Pick<PlatformFeatureDTO, 'ceiling' | 'failValue'> | null>(null);
  readonly badge = computed(() => summaryBadge(this.summary(), this.feature() ?? undefined));
  readonly icon = computed(() => ICONS[this.badge().icon]);
}
