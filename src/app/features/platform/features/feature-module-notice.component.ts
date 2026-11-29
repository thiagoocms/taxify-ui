import { Component } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { MODULE_OFF_NOTICE } from '../../../shared/utils/feature-flag-view';

/** Faixa de "módulo desligado no servidor" (as leituras funcionam; as gravações são recusadas). */
@Component({
  selector: 'app-feature-module-notice',
  standalone: true,
  imports: [FaIconComponent],
  template: `<div class="module-notice" role="status"><fa-icon [icon]="icon" aria-hidden="true"></fa-icon><span>{{ text }}</span></div>`,
  styles: `
    .module-notice { display: flex; align-items: flex-start; gap: 8px; padding: 10px 14px; margin-bottom: 16px; border: 1px solid #f0d58a; background: #fff4d6; color: #6b4a00; border-radius: 8px; font-size: 13px; font-weight: 600; }
  `,
})
export class FeatureModuleNoticeComponent {
  readonly icon = faTriangleExclamation;
  readonly text = MODULE_OFF_NOTICE;
}
