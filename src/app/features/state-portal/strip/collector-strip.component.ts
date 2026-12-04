import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FaIconComponent, FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { faClock, faHourglassHalf, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { StatePortalCollectorStatusDTO } from '../../../core/models/state-portal-contract';
import { collectorStrip } from '../state-portal-view';

/**
 * Faixa da coleta das saídas de PE (PES-RN-28): última importação, faixa amarela com mais de 24 h sem importar e o
 * progresso da carga no modo atraso. Sem o bloco `collector` (1b desligada) não mostra nada.
 */
@Component({
  selector: 'app-collector-strip',
  standalone: true,
  imports: [FaIconComponent, RouterLink],
  template: `
    @if (view(); as v) {
      @if (v.staleBanner) {
        <div class="stale-banner" role="status">
          <fa-icon [icon]="['fas', 'triangle-exclamation']" aria-hidden="true"></fa-icon>
          <span>{{ v.staleBanner }}</span>
          @if (showLink()) {
            <a routerLink="/captura/saidas-pe" [queryParams]="{ aba: 'coletor' }">Abrir a coleta</a>
          }
        </div>
      }
      <p class="strip-line">
        <span><fa-icon [icon]="['fas', 'clock']" aria-hidden="true"></fa-icon> {{ v.lastImport }}</span>
        @if (v.catchUp) {
          <span><fa-icon [icon]="['fas', 'hourglass-half']" aria-hidden="true"></fa-icon> {{ v.catchUp }}</span>
        }
      </p>
    }
  `,
  styles: `
    .stale-banner {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      border: 1px solid #f0d9a8;
      border-left: 4px solid #b58105;
      border-radius: 8px;
      background: #fff8e6;
      color: #6b4700;
      padding: 10px 14px;
      margin-bottom: 8px;
      font-size: 13px;
    }
    .stale-banner a { font-weight: 600; color: #6b4700; text-decoration: underline; }
    .strip-line { display: flex; flex-wrap: wrap; gap: 4px 18px; margin: 0 0 12px; font-size: 12px; color: #4b5563; }
  `,
})
export class CollectorStripComponent {
  readonly collector = input<StatePortalCollectorStatusDTO | null | undefined>(null);
  /** No painel de captura a faixa leva para a tela da coleta. */
  readonly showLink = input(false);
  readonly view = computed(() => collectorStrip(this.collector()));

  constructor() {
    inject(FaIconLibrary).addIcons(faClock, faHourglassHalf, faTriangleExclamation);
  }
}
