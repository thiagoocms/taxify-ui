import { HttpResponse } from '@angular/common/http';

/** Codes de erro da exportação de XML em ZIP (spec exportar-xml-zip, seção 6.5). */
export const EXPORT_ERRORS = {
  empty: 'error.export.empty',
  tooMany: 'error.export.too.many',
  noXml: 'error.export.no.xml',
  busy: 'error.export.busy',
} as const;

/** Textos de reserva (pt) por code, para quando a API não mandar a `message`. Os números vêm no topo do corpo. */
export const EXPORT_FALLBACK_TEXT = {
  empty: 'Nenhum documento com estes filtros para exportar.',
  tooMany: 'São documentos demais com estes filtros para um arquivo só. Reduza o período ou use mais filtros.',
  noXml:
    'Nenhum dos documentos tem o XML guardado no Taxify (o arquivo é guardado por tempo limitado). Baixe os XMLs pelo SIEG ou pelo portal do fisco.',
  busy: 'Há outras exportações em andamento. Tente de novo em alguns segundos.',
  network: 'Não deu para concluir a exportação. Tente de novo.',
  generic: 'Não foi possível exportar os XMLs. Tente de novo.',
} as const;

/** Resposta de `GET /exports/xml/limits`. */
export interface XmlExportLimitsDTO {
  maxDocuments: number;
}

/** O ZIP já com o que os cabeçalhos informam (EXZ-RN-14 e 16). */
export interface XmlZipResult {
  blob: Blob;
  /** Nome do `Content-Disposition`; null quando o cabeçalho não veio. */
  filename: string | null;
  /** Documentos do filtro (`X-Export-Total`). */
  total: number | null;
  /** Sem arquivo conhecido antes do fluxo (`X-Export-Without-Xml`). */
  withoutXml: number;
}

function headerNumber(response: HttpResponse<Blob>, name: string): number | null {
  const raw = response.headers.get(name);
  if (raw === null || raw.trim() === '') return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

/** Resposta `observe: 'response'` do ZIP em `XmlZipResult`. */
export function toZipResult(response: HttpResponse<Blob>): XmlZipResult {
  return {
    blob: response.body ?? new Blob(),
    filename: filenameFromDisposition(response.headers.get('Content-Disposition')),
    total: headerNumber(response, 'X-Export-Total'),
    withoutXml: headerNumber(response, 'X-Export-Without-Xml') ?? 0,
  };
}

/** Nome do arquivo do `Content-Disposition` (`filename="x.zip"`, `filename=x.zip` ou `filename*=UTF-8''x.zip`). */
export function filenameFromDisposition(header: string | null | undefined): string | null {
  if (!header) return null;
  const star = /filename\*\s*=\s*(?:[\w-]+'[^']*')?([^;]+)/i.exec(header);
  if (star) {
    try {
      return sanitizeName(decodeURIComponent(star[1].trim().replace(/^"|"$/g, '')));
    } catch {
      /* cai para o filename simples */
    }
  }
  const plain = /filename\s*=\s*("([^"]*)"|[^;]+)/i.exec(header);
  return plain ? sanitizeName((plain[2] ?? plain[1]).trim()) : null;
}

/** Só o nome: sem pasta e sem caracteres que o sistema de arquivos recusa. */
function sanitizeName(name: string): string | null {
  const clean = name.replace(/^.*[\\/]/, '').replace(/[<>:"|?*\u0000-\u001f]/g, '').trim();
  return clean || null;
}
