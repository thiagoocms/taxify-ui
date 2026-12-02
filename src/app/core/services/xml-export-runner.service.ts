import { HttpResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import { Observable } from 'rxjs';
import { downloadBlob } from '../../shared/utils/download-blob';
import { exportErrorMessage, exportToast } from '../../shared/utils/xml-export';
import { toZipResult } from '../models/xml-export.model';

/**
 * Roda o pedido do ZIP e cuida do que é igual nas três telas: baixa com o nome do servidor, avisa os faltantes
 * (EXZ-RN-17) e mostra o erro com a `message` da API (EXZ-RN-18). `done` roda ao fim, com sucesso ou erro.
 */
@Injectable({ providedIn: 'root' })
export class XmlExportRunner {
  private readonly toastr = inject(ToastrService);

  run(request: Observable<HttpResponse<Blob>>, fallbackName: string, done: () => void): void {
    request.subscribe({
      next: (response) => {
        const result = toZipResult(response);
        downloadBlob(result.blob, result.filename ?? fallbackName);
        const toast = exportToast(result);
        if (toast.type === 'warning') this.toastr.warning(toast.text, 'Exportação concluída');
        else this.toastr.success(toast.text);
        done();
      },
      error: async (error: unknown) => {
        const text = await exportErrorMessage(error);
        this.toastr.warning(text, 'Não foi possível exportar');
        done();
      },
    });
  }
}
