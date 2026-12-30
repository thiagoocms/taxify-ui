import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { ACTION_LABELS, RectificationEvent } from '../../../core/models/manual-rectification.model';
import { FiscalXmlService } from '../../../core/services/fiscal-xml.service';
import { LoaderComponent } from '../../../shared/components/loader/loader';
import { formatDate } from '../invoice-format';

/** Histórico por campo da retificação manual (quem, quando em Recife, antes, depois, regra e motivo). */
@Component({
  selector: 'app-manual-rectification-history',
  standalone: true,
  imports: [LoaderComponent],
  templateUrl: './manual-rectification-history.component.html',
  styleUrl: './manual-rectification-history.component.scss',
})
export class ManualRectificationHistoryComponent {
  private readonly service = inject(FiscalXmlService);

  readonly documentId = input.required<string>();
  /** Muda quando a nota é corrigida: recarrega o histórico. */
  readonly refreshKey = input<number>(0);

  readonly events = signal<RectificationEvent[]>([]);
  readonly loading = signal(false);
  readonly failed = signal(false);
  readonly formatDate = formatDate;
  readonly actionLabel = (e: RectificationEvent): string => ACTION_LABELS[e.acao] ?? e.acao;

  constructor() {
    effect(() => {
      const id = this.documentId();
      this.refreshKey();
      untracked(() => this.load(id));
    });
  }

  load(id = this.documentId()): void {
    this.loading.set(true);
    this.failed.set(false);
    this.service.historicoRetificacaoManual(id).subscribe({
      next: (page) => {
        this.events.set(page.content);
        this.loading.set(false);
      },
      error: () => {
        this.events.set([]);
        this.failed.set(true);
        this.loading.set(false);
      },
    });
  }
}
