import { HttpErrorResponse } from '@angular/common/http';
import { apiErrorBody, apiErrorCode, apiErrorMessage, withJsonErrorBody } from '../../core/models/api-error.model';
import { EXPORT_ERRORS, EXPORT_FALLBACK_TEXT, XmlZipResult } from '../../core/models/xml-export.model';
import { PageButton } from '../components/page/page';

/** O que decide se o botão "Exportar XML" pode ser usado (EXZ-RN-13). */
export interface ExportButtonState {
  companyId: string | null | undefined;
  /** A lista já foi buscada com a empresa. */
  searched: boolean;
  loading: boolean;
  /** Documentos que a lista mostra (`totalElements`). */
  total: number;
  /** Limite por arquivo; null enquanto não se sabe (o backend recusa de qualquer forma). */
  limit: number | null;
  exporting: boolean;
}

const fmt = (n: number): string => n.toLocaleString('pt-BR');

/** Motivo de o botão estar desabilitado, ou null quando pode exportar. */
export function exportDisabledReason(state: ExportButtonState): string | null {
  if (!state.companyId) return 'Escolha a empresa para exportar.';
  if (!state.searched || state.loading) return 'Busque antes de exportar.';
  if (state.total <= 0) return 'Nada para exportar com estes filtros.';
  if (state.limit !== null && state.total > state.limit) {
    return `São ${fmt(state.total)} documentos; o limite é ${fmt(state.limit)} por arquivo. Reduza o período ou use mais filtros.`;
  }
  return null;
}

/** O botão de página "Exportar XML": ação de leitura (sem `write`), então segue liberada com o escritório bloqueado. */
export function exportButton(state: ExportButtonState, handler: () => void): PageButton {
  const reason = exportDisabledReason(state);
  return {
    id: 'export-xml',
    label: state.exporting ? 'Exportando...' : 'Exportar XML',
    icon: 'file-zipper',
    variant: 'outlined',
    severity: 'secondary',
    isDisabled: state.exporting || reason !== null,
    tooltip: reason ?? undefined,
    handler,
  };
}

/** Nome de reserva quando o cabeçalho não traz o nome: `{tipo}-{cnpj}.zip`. */
export function fallbackZipName(kind: string, document: string | null | undefined): string {
  const digits = (document ?? '').replace(/\D/g, '');
  return digits ? `${kind}-${digits}.zip` : `${kind}.zip`;
}

/** Toast de pós-download (EXZ-RN-17): tipo e texto. */
export function exportToast(result: XmlZipResult): { type: 'success' | 'warning'; text: string } {
  const missing = result.withoutXml;
  const included = result.total === null ? null : Math.max(result.total - missing, 0);
  const count = included === null ? 'XML(s) exportado(s).' : `${fmt(included)} XML(s) exportado(s).`;
  if (missing > 0) {
    return {
      type: 'warning',
      text: `${count} ${fmt(missing)} documento(s) sem XML no Taxify: veja o arquivo _sem-xml.csv dentro do ZIP.`,
    };
  }
  return { type: 'success', text: count };
}

function numberOf(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Texto do erro: a `message` da API quando vier; senão o de reserva do `code`; rede ou fluxo cortado usa o da EXZ-RN-18. */
export function exportErrorText(error: unknown): string {
  if (!(error instanceof HttpErrorResponse) || error.status === 0) {
    return EXPORT_FALLBACK_TEXT.network;
  }
  const message = apiErrorMessage(error);
  if (message) return message;
  const body = apiErrorBody(error);
  switch (apiErrorCode(error)) {
    case EXPORT_ERRORS.empty:
      return EXPORT_FALLBACK_TEXT.empty;
    case EXPORT_ERRORS.tooMany: {
      const total = numberOf(body?.['total']);
      const limit = numberOf(body?.['limit']);
      return total !== null && limit !== null
        ? `São ${fmt(total)} documentos com estes filtros e o limite é ${fmt(limit)} por arquivo. Reduza o período ou use mais filtros.`
        : EXPORT_FALLBACK_TEXT.tooMany;
    }
    case EXPORT_ERRORS.noXml: {
      const total = numberOf(body?.['total']);
      return total !== null
        ? `Nenhum dos ${fmt(total)} documentos tem o XML guardado no Taxify (o arquivo é guardado por tempo limitado). Baixe os XMLs pelo SIEG ou pelo portal do fisco.`
        : EXPORT_FALLBACK_TEXT.noXml;
    }
    case EXPORT_ERRORS.busy:
      return EXPORT_FALLBACK_TEXT.busy;
    default:
      return error.status === 429 ? EXPORT_FALLBACK_TEXT.busy : EXPORT_FALLBACK_TEXT.generic;
  }
}

/** Erro do pedido em blob em texto para o toast (lê o JSON do corpo antes). */
export async function exportErrorMessage(error: unknown): Promise<string> {
  return exportErrorText(await withJsonErrorBody(error));
}
