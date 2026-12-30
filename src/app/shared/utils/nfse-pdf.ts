import { HttpErrorResponse } from '@angular/common/http';
import { apiErrorBody, apiErrorCode, apiErrorMessage, withJsonErrorBody } from '../../core/models/api-error.model';
import { NFSE_PDF_ERRORS, NFSE_PDF_FALLBACK_TEXT } from '../../core/models/service-invoice.model';

const fmt = (n: number) => n.toLocaleString('pt-BR');

function numberOf(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Texto do erro do PDF/relatório: a `message` da API quando vier; senão o de reserva do `code`. */
export function nfsePdfErrorText(error: unknown): string {
  if (!(error instanceof HttpErrorResponse) || error.status === 0) {
    return NFSE_PDF_FALLBACK_TEXT.network;
  }
  const message = apiErrorMessage(error);
  if (message) return message;
  switch (apiErrorCode(error)) {
    case NFSE_PDF_ERRORS.xmlUnavailable:
      return NFSE_PDF_FALLBACK_TEXT.xmlUnavailable;
    case NFSE_PDF_ERRORS.unreadable:
      return NFSE_PDF_FALLBACK_TEXT.unreadable;
    case NFSE_PDF_ERRORS.companyNotFound:
      return NFSE_PDF_FALLBACK_TEXT.companyNotFound;
    case NFSE_PDF_ERRORS.reportPeriodRequired:
      return NFSE_PDF_FALLBACK_TEXT.periodRequired;
    case NFSE_PDF_ERRORS.reportPeriodInvalid:
      return NFSE_PDF_FALLBACK_TEXT.periodInvalid;
    case NFSE_PDF_ERRORS.reportTooLarge: {
      const body = apiErrorBody(error);
      const count = numberOf(body?.['count']);
      const max = numberOf(body?.['max']);
      return count !== null && max !== null
        ? `São ${fmt(count)} notas neste período e o relatório comporta até ${fmt(max)}. Reduza o período.`
        : NFSE_PDF_FALLBACK_TEXT.tooLarge;
    }
    case NFSE_PDF_ERRORS.reportBusy:
      return NFSE_PDF_FALLBACK_TEXT.busy;
    default:
      return error.status === 429 ? NFSE_PDF_FALLBACK_TEXT.busy : NFSE_PDF_FALLBACK_TEXT.generic;
  }
}

/** Lê o JSON do corpo (que vem como blob) e devolve o texto do erro. */
export async function nfsePdfErrorMessage(error: unknown): Promise<string> {
  return nfsePdfErrorText(await withJsonErrorBody(error));
}

/** Garante o tipo PDF no blob (o servidor não declara `produces`). */
export function asPdf(blob: Blob): Blob {
  return blob.type === 'application/pdf' ? blob : new Blob([blob], { type: 'application/pdf' });
}

/** Período do relatório: exige empresa e as duas datas; devolve null quando falta algo. */
export function reportParams(
  companyId: string | null,
  range: { inicio: string; fim: string },
): { companyId: string; inicio: string; fim: string } | null {
  return companyId && range.inicio && range.fim ? { companyId, inicio: range.inicio, fim: range.fim } : null;
}
