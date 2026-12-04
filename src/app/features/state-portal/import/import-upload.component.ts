import { HttpEventType } from '@angular/common/http';
import { Component, computed, inject, output, signal } from '@angular/core';
import { FaIconComponent, FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { faCircleCheck, faUpload, faFileZipper, faTrash, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { Subscription } from 'rxjs';
import { apiErrorCode } from '../../../core/models/api-error.model';
import { STATE_PORTAL_ERRORS, StatePortalImportResultDTO } from '../../../core/models/state-portal.model';
import { FirmAccessService } from '../../../core/services/firm-access.service';
import { StatePortalService } from '../../../core/services/state-portal.service';
import { Button } from '../../../shared/components/button/button';
import { acceptedFile, errorText, fileSizeText } from '../state-portal-view';
import { ImportResultComponent } from './import-result.component';

interface PickedFile {
  file: File;
  id: number;
}

let nextId = 0;

/**
 * "Importar ZIP do e-Fisco" (F-PES-01, 6.1): vários ZIP/XML de uma vez, de várias empresas e períodos. O Taxify acha a
 * emitente de cada nota. Quantidade e tamanho máximos são do backend (configuráveis): a tela não fixa os limites e
 * mostra o erro com o limite que a API devolver.
 */
@Component({
  selector: 'app-import-upload',
  standalone: true,
  imports: [FaIconComponent, Button, ImportResultComponent],
  templateUrl: './import-upload.component.html',
  styleUrl: './import-upload.component.scss',
})
export class ImportUploadComponent {
  private readonly service = inject(StatePortalService);
  private readonly firmAccess = inject(FirmAccessService);

  /** Importou: a tela atualiza a cobertura e o histórico. */
  readonly imported = output<StatePortalImportResultDTO>();

  readonly files = signal<PickedFile[]>([]);
  readonly refused = signal<string[]>([]);
  readonly dragging = signal(false);
  readonly uploading = signal(false);
  /** 0-100 durante o envio; nulo quando o servidor está processando. */
  readonly progress = signal<number | null>(null);
  readonly error = signal<string | null>(null);
  readonly result = signal<StatePortalImportResultDTO | null>(null);
  private uploadSub: Subscription | null = null;

  readonly totalSize = computed(() => fileSizeText(this.files().reduce((sum, item) => sum + item.file.size, 0)));
  readonly sizeText = fileSizeText;
  readonly buttonLabel = computed(() => {
    const count = this.files().length;
    return count === 1 ? 'Importar 1 arquivo' : `Importar ${count} arquivos`;
  });

  constructor() {
    inject(FaIconLibrary).addIcons(faCircleCheck, faUpload, faFileZipper, faTrash, faTriangleExclamation);
  }

  onPick(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.add(Array.from(input.files ?? []));
    input.value = '';
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(true);
  }

  onDragLeave(): void {
    this.dragging.set(false);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    this.add(Array.from(event.dataTransfer?.files ?? []));
  }

  /** Só ZIP e XML; o mesmo arquivo (nome e tamanho) não entra duas vezes. */
  add(picked: File[]): void {
    if (this.uploading()) return;
    const current = this.files();
    const accepted: PickedFile[] = [];
    const refused: string[] = [];
    for (const file of picked) {
      if (!acceptedFile(file.name)) {
        refused.push(file.name);
        continue;
      }
      const duplicate = [...current, ...accepted].some((item) => item.file.name === file.name && item.file.size === file.size);
      if (!duplicate) accepted.push({ file, id: ++nextId });
    }
    this.files.set([...current, ...accepted]);
    this.refused.set(refused);
    if (accepted.length) {
      this.error.set(null);
      this.result.set(null);
    }
  }

  remove(id: number): void {
    this.files.update((items) => items.filter((item) => item.id !== id));
  }

  clear(): void {
    this.files.set([]);
    this.refused.set([]);
    this.error.set(null);
  }

  upload(): void {
    const files = this.files().map((item) => item.file);
    if (!files.length || this.uploading()) return;
    this.uploading.set(true);
    this.progress.set(0);
    this.error.set(null);
    this.result.set(null);
    this.uploadSub = this.service.importFiles(files).subscribe({
      next: (event) => {
        if (event.type === HttpEventType.UploadProgress) {
          const pct = event.total ? Math.round((event.loaded / event.total) * 100) : null;
          this.progress.set(pct != null && pct < 100 ? pct : null);
        } else if (event.type === HttpEventType.Response && event.body) {
          this.uploading.set(false);
          this.progress.set(null);
          this.result.set(event.body);
          this.files.set([]);
          this.refused.set([]);
          this.imported.emit(event.body);
        }
      },
      error: (error: unknown) => {
        this.uploading.set(false);
        this.progress.set(null);
        this.error.set(errorText(error, 'Não foi possível importar os arquivos. Tente de novo.'));
        if (apiErrorCode(error) === STATE_PORTAL_ERRORS.firmBlocked) {
          this.firmAccess.reload();
        }
      },
    });
  }

  cancel(): void {
    this.uploadSub?.unsubscribe();
    this.uploading.set(false);
    this.progress.set(null);
  }
}
