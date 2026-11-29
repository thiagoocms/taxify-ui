import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { FeatureEventDTO } from '../../../core/models/feature-flag.model';
import { PlatformFeatureService } from '../../../core/services/platform-feature.service';
import { Button } from '../../../shared/components/button/button';
import { LoaderComponent } from '../../../shared/components/loader/loader';
import { Pagination } from '../../../shared/components/pagination/pagination';
import { FEATURE_EVENT_LABELS, eventSummary, featureErrorView } from '../../../shared/utils/feature-flag-view';
import { formatLocalDateTime } from '../../../shared/utils/format';

/** Histórico paginado da funcionalidade (ROM-RN-11): quem, quando, o que mudou e o motivo. Recarrega quando `reloadToken` muda. */
@Component({
  selector: 'app-feature-history',
  standalone: true,
  imports: [Button, LoaderComponent, Pagination],
  template: `
    @if (error()) {
      <div class="notice" role="alert">
        <p class="mb-2">{{ error() }}</p>
        <app-button label="Tentar de novo" variant="outlined" (onClick)="load(pageIndex())"></app-button>
      </div>
    } @else if (loading() && !items().length) {
      <app-loader variant="inline" message="Carregando o histórico..."></app-loader>
    } @else if (!items().length) {
      <p class="muted">Nenhuma alteração registrada.</p>
    } @else {
      <ol class="history" [attr.aria-busy]="loading()">
        @for (event of items(); track event.id) {
          <li>
            <div class="head">
              <strong>{{ labels[event.type] ?? event.type }}</strong>
              <span class="muted">
                {{ formatDateTime(event.createdAt) }} · {{ event.actorLogin }}@if (event.actorOwner) { (dono da plataforma) }
              </span>
            </div>
            <div class="what">{{ summary(event) }}</div>
            @if (event.reason) {
              <p class="reason">Motivo: {{ event.reason }}</p>
            }
          </li>
        }
      </ol>
      @if (totalPages() > 1) {
        <app-pagination [pageIndex]="pageIndex()" [totalPages]="totalPages()" (pageIndexChange)="load($event)"></app-pagination>
      }
    }
  `,
  styles: `
    .muted { color: #6c757d; font-size: 12px; }
    .history { list-style: none; margin: 0 0 12px; padding: 0; }
    .history > li { padding: 10px 0; border-bottom: 1px solid #eef1f6; }
    .head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 12px; }
    .what { font-size: 13px; margin-top: 2px; }
    .reason { margin: 4px 0 0; font-size: 13px; overflow-wrap: anywhere; }
  `,
})
export class FeatureHistoryComponent {
  private readonly service = inject(PlatformFeatureService);

  readonly featureKey = input.required<string>();
  readonly reloadToken = input(0);

  readonly items = signal<FeatureEventDTO[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly pageIndex = signal(0);
  readonly totalPages = signal(0);

  readonly labels: Partial<Record<string, string>> = FEATURE_EVENT_LABELS;
  readonly formatDateTime = formatLocalDateTime;
  readonly summary = eventSummary;

  constructor() {
    // Mudou a chave ou houve gravação: volta à primeira página (a mais nova).
    effect(() => {
      this.featureKey();
      this.reloadToken();
      untracked(() => this.load(0));
    });
  }

  /** A página da API começa em 0. */
  load(page: number): void {
    this.loading.set(true);
    this.error.set(null);
    this.service.events(this.featureKey(), page).subscribe({
      next: (result) => {
        this.items.set(result.content);
        this.pageIndex.set(result.number);
        this.totalPages.set(result.totalPages);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.error.set(featureErrorView(error, 'Não foi possível abrir o histórico.').message);
      },
    });
  }
}
