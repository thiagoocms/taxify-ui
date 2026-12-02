import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { environment } from '../../../environments/environment';
import { quietErrors } from '../http/quiet-errors';
import { XmlExportLimitsDTO } from '../models/xml-export.model';

/** Limite de documentos por ZIP (`GET /exports/xml/limits`), lido uma vez por sessão. */
@Injectable({ providedIn: 'root' })
export class ExportLimitsService {
  private readonly http = inject(HttpClient);
  private requested = false;
  private readonly maxDocumentsSignal = signal<number | null>(null);

  /** null enquanto não leu (ou se a leitura falhou: o botão não bloqueia, o backend recusa se passar). */
  readonly maxDocuments = this.maxDocumentsSignal.asReadonly();

  load(): void {
    if (this.requested) return;
    this.requested = true;
    this.http.get<XmlExportLimitsDTO>(`${environment.apiUrl}/exports/xml/limits`, { context: quietErrors() }).subscribe({
      next: (limits) => this.maxDocumentsSignal.set(limits.maxDocuments),
      error: () => (this.requested = false),
    });
  }
}
