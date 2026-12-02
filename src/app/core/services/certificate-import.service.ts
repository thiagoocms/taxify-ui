import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { concatMap, from, Observable, retry, scan, switchMap, throwError, timer } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  CERTIFICATE_IMPORT_ERRORS,
  CertificateImportBatchDTO,
  CertificateImportBatchStart,
  CertificateImportItemResult,
  CertificateImportPage,
  CertificateImportRequestItem,
  CertificateImportResponse,
  CertificateImportSettings,
} from '../models/certificate-import.model';

/** Um arquivo a enviar. O nome do arquivo fica só no navegador: nunca entra no corpo (CI-RN-04). */
export interface CertificateImportEntry {
  ref: number;
  file: File;
  password: string;
  targetCompanyId?: string | null;
}

export interface CertificateImportProgress {
  /** Arquivos já respondidos. */
  done: number;
  total: number;
  /** Resultados do último bloco. */
  items: CertificateImportItemResult[];
}

export const CERTIFICATE_IMPORT_CHUNK = 25;
export const BUSY_RETRIES = 3;
export const BUSY_DEFAULT_WAIT_SECONDS = 5;

export function splitInChunks<T>(list: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < list.length; i += Math.max(1, size)) {
    chunks.push(list.slice(i, i + Math.max(1, size)));
  }
  return chunks;
}

/** Lê o arquivo em memória e devolve só o base64 (sem o prefixo `data:`). */
export function readFileAsBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      const text = String(reader.result ?? '');
      resolve(text.slice(text.indexOf(',') + 1));
    };
    reader.readAsDataURL(file);
  });
}

@Injectable({ providedIn: 'root' })
export class CertificateImportService {
  private readonly baseUrl = `${environment.apiUrl}/certificate-imports`;

  constructor(private readonly http: HttpClient) {}

  settings(): Observable<CertificateImportSettings> {
    return this.http.get<CertificateImportSettings>(`${this.baseUrl}/settings`);
  }

  /** Conferência: nada é gravado. */
  preview(items: CertificateImportRequestItem[]): Observable<CertificateImportResponse> {
    return this.http.post<CertificateImportResponse>(`${this.baseUrl}/preview`, { items });
  }

  createBatch(expectedFiles: number): Observable<CertificateImportBatchStart> {
    return this.http.post<CertificateImportBatchStart>(this.baseUrl, { expectedFiles });
  }

  sendItems(batchId: string, items: CertificateImportRequestItem[]): Observable<CertificateImportResponse> {
    return this.http.post<CertificateImportResponse>(`${this.baseUrl}/${batchId}/items`, { items });
  }

  finish(batchId: string): Observable<CertificateImportBatchDTO> {
    return this.http.post<CertificateImportBatchDTO>(`${this.baseUrl}/${batchId}/finish`, null);
  }

  /** Histórico do escritório; a página na API começa em 0. */
  history(page: number, size = 20): Observable<CertificateImportPage> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<CertificateImportPage>(this.baseUrl, { params });
  }

  /**
   * Envia os arquivos em blocos, um de cada vez (nunca em paralelo). O base64 de cada bloco é lido na hora de
   * enviar, para não guardar centenas de arquivos duplicados em memória. `send` é a conferência ou a importação.
   */
  sendInChunks(
    entries: readonly CertificateImportEntry[],
    send: (items: CertificateImportRequestItem[]) => Observable<CertificateImportResponse>,
    chunkSize = CERTIFICATE_IMPORT_CHUNK,
  ): Observable<CertificateImportProgress> {
    const total = entries.length;
    return from(splitInChunks(entries, chunkSize)).pipe(
      concatMap((chunk) =>
        from(this.toRequestItems(chunk)).pipe(
          switchMap((items) => send(items).pipe(retry({ count: BUSY_RETRIES, delay: (error) => busyDelay(error) }))),
        ),
      ),
      scan(
        (acc, response): CertificateImportProgress => ({
          done: acc.done + response.items.length,
          total,
          items: response.items,
        }),
        { done: 0, total, items: [] } as CertificateImportProgress,
      ),
    );
  }

  private async toRequestItems(chunk: readonly CertificateImportEntry[]): Promise<CertificateImportRequestItem[]> {
    const items: CertificateImportRequestItem[] = [];
    for (const entry of chunk) {
      items.push({
        ref: entry.ref,
        contentBase64: await readFileAsBase64(entry.file),
        password: entry.password,
        ...(entry.targetCompanyId ? { targetCompanyId: entry.targetCompanyId } : {}),
      });
    }
    return items;
  }
}

/** 429 `busy`: espera o tempo que a API pediu (padrão 5 s) e tenta de novo; qualquer outro erro sobe. */
function busyDelay(error: unknown): Observable<number> {
  if (error instanceof HttpErrorResponse && error.status === 429 && error.error?.code === CERTIFICATE_IMPORT_ERRORS.busy) {
    const seconds = Number(error.error?.retryAfterSeconds);
    return timer((seconds > 0 ? seconds : BUSY_DEFAULT_WAIT_SECONDS) * 1000);
  }
  return throwError(() => error);
}
