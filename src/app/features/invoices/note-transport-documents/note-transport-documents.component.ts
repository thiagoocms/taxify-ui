import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { TransportDocumentSummaryDTO } from '../../../core/models/transport-document.model';
import { TransportDocumentService } from '../../../core/services/transport-document.service';
import { Button } from '../../../shared/components/button/button';
import { formatCurrency, formatLocalDate } from '../../../shared/utils/format';
import { CteSourceBadgesComponent } from '../../transport-documents/cte-source-badges/cte-source-badges.component';
import { orderedRoles, roleLabel, routeText, statusLabel, transportErrorText } from '../../transport-documents/transport-view';

/**
 * Bloco "CT-e desta nota" do detalhe da NF-e (NSU-RN-31): os CT-e da mesma empresa que transportaram a nota. Some
 * quando não há nenhum (a maioria das notas); com erro, avisa e oferece tentar de novo. O frete do CT-e não entra nos
 * valores da nota.
 */
@Component({
  selector: 'app-note-transport-documents',
  standalone: true,
  imports: [RouterLink, Button, CteSourceBadgesComponent],
  templateUrl: './note-transport-documents.component.html',
  styleUrl: './note-transport-documents.component.scss',
})
export class NoteTransportDocumentsComponent {
  private readonly service = inject(TransportDocumentService);

  readonly documentId = input.required<string>();

  readonly items = signal<TransportDocumentSummaryDTO[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  private sub: Subscription | null = null;

  readonly formatCurrency = formatCurrency;
  readonly formatDate = formatLocalDate;
  readonly roleLabel = roleLabel;
  readonly statusLabel = statusLabel;
  readonly routeText = routeText;
  readonly orderedRoles = orderedRoles;

  constructor() {
    effect(() => {
      const id = this.documentId();
      untracked(() => this.load(id));
    });
  }

  retry(): void {
    this.load(this.documentId());
  }

  private load(id: string): void {
    this.sub?.unsubscribe();
    this.loading.set(true);
    this.error.set(null);
    this.sub = this.service.ofNote(id).subscribe({
      next: (items) => {
        this.items.set(items);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.items.set([]);
        this.loading.set(false);
        this.error.set(transportErrorText(error));
      },
    });
  }
}
