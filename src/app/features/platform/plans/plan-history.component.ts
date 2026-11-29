import { Component, inject, input, OnInit, output, signal } from '@angular/core';
import { PLAN_EVENT_LABELS, PlanEventDTO } from '../../../core/models/plan-catalog.model';
import { PlatformPlanService } from '../../../core/services/platform-plan.service';
import { Button } from '../../../shared/components/button/button';
import { LoaderComponent } from '../../../shared/components/loader/loader';
import { SidePanel } from '../../../shared/components/side-panel/side-panel';
import { formatLocalDateTime } from '../../../shared/utils/format';
import { eventChangeLines, planErrorView } from '../../../shared/utils/plan-view';

interface HistoryItem {
  event: PlanEventDTO;
  lines: string[];
}

/** Histórico do plano (CC-RN-01e): quem, quando, o motivo da publicação e o antes e depois de cada campo. */
@Component({
  selector: 'app-plan-history',
  standalone: true,
  imports: [SidePanel, Button, LoaderComponent],
  template: `
    <app-side-panel eyebrow="Plano: histórico" [title]="planName()" [busy]="loading()" (closed)="closed.emit()">
      @if (error()) {
        <div class="notice" role="alert">
          <p class="mb-2">{{ error() }}</p>
          <app-button label="Tentar de novo" variant="outlined" (onClick)="load(true)"></app-button>
        </div>
      } @else if (loading() && !items().length) {
        <app-loader variant="inline" message="Carregando o histórico..."></app-loader>
      } @else if (!items().length) {
        <p class="muted">Nenhuma alteração registrada para este plano.</p>
      } @else {
        <ol class="history">
          @for (item of items(); track $index) {
            <li>
              <div class="head">
                <strong>{{ labels[item.event.type] ?? item.event.type }}@if (item.event.versionNumber) { (v{{ item.event.versionNumber }}) }</strong>
                <span class="muted">{{ formatDateTime(item.event.createdAt) }} · {{ item.event.actor }}</span>
              </div>
              @if (item.event.reason) {
                <p class="reason">Motivo: {{ item.event.reason }}</p>
              }
              @if (item.lines.length) {
                <ul>
                  @for (line of item.lines; track line) {
                    <li>{{ line }}</li>
                  }
                </ul>
              }
            </li>
          }
        </ol>
        @if (hasMore()) {
          <app-button label="Carregar mais" variant="outlined" [disabled]="loading()" (onClick)="load()"></app-button>
        }
      }
    </app-side-panel>
  `,
  styles: `
    .muted { color: #6c757d; font-size: 12px; }
    .history { list-style: none; margin: 8px 0 12px; padding: 0; }
    .history > li { padding: 10px 0; border-bottom: 1px solid #eef1f6; }
    .head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 12px; }
    .reason { margin: 6px 0 0; font-size: 13px; }
    ul { margin: 6px 0 0; padding-left: 18px; font-size: 13px; overflow-wrap: anywhere; }
  `,
})
export class PlanHistoryComponent implements OnInit {
  private readonly service = inject(PlatformPlanService);

  readonly planId = input.required<string>();
  readonly planName = input('');
  /** Rótulos dos módulos (de /modules), por código. */
  readonly moduleLabels = input<Record<string, string>>({});
  readonly closed = output<void>();

  readonly items = signal<HistoryItem[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly hasMore = signal(false);
  private nextPage = 0;

  readonly labels: Partial<Record<string, string>> = PLAN_EVENT_LABELS;
  readonly formatDateTime = formatLocalDateTime;

  ngOnInit(): void {
    this.load(true);
  }

  /** Carrega a próxima página (a API começa em 0); `reset` volta ao começo. */
  load(reset = false): void {
    if (reset) {
      this.nextPage = 0;
      this.items.set([]);
    }
    this.loading.set(true);
    this.error.set(null);
    this.service.history(this.planId(), this.nextPage).subscribe({
      next: (page) => {
        const more = page.content.map((event) => ({ event, lines: eventChangeLines(event, this.moduleLabels()) }));
        this.items.update((current) => [...current, ...more]);
        this.nextPage = page.number + 1;
        this.hasMore.set(!page.last);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.error.set(planErrorView(error, 'Não foi possível abrir o histórico.').message);
      },
    });
  }
}
