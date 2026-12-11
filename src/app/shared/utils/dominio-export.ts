import { HttpErrorResponse, HttpResponse } from '@angular/common/http';
import { apiErrorBody, apiErrorCode, apiErrorMessage, withJsonErrorBody } from '../../core/models/api-error.model';
import {
  DOMINIO_ERRORS,
  DOMINIO_FALLBACK_TEXT,
  DominioAccumulatorScope,
  DominioFormat,
  DominioSettings,
  DominioXmlVersion,
  DominioPreviewCfop,
  DominioZipResult,
} from '../../core/models/dominio-export.model';
import { filenameFromDisposition } from '../../core/models/xml-export.model';
import { PageButton } from '../components/page/page';

/** Dias de período aceitos pela exportação (DOM-RN-01), contando o primeiro e o último. */
export const DOMINIO_MAX_PERIOD_DAYS = 31;

const fmt = (n: number): string => n.toLocaleString('pt-BR');

export const DOMINIO_REASON_LABELS: Record<string, string> = {
  CANCELADA: 'Nota cancelada',
  EMISSAO_PROPRIA: 'Emitida pela própria empresa (não é entrada de terceiros)',
  RESUMO_SEM_XML_COMPLETO: 'Só o resumo da SEFAZ, sem o XML completo',
  SEM_XML: 'XML não guardado no Taxify',
  DIVERGENTE: 'Marcada com divergência na conferência',
  SEM_REGRA: 'Produto sem regra fiscal cadastrada',
  REGRA_INVALIDA: 'Regra com CFOP que não é de entrada',
  SEM_IDDEST: 'Nota sem o indicador de destino da operação',
  SEM_ACUMULADOR: 'CFOP de entrada sem acumulador cadastrado',
  XML_ILEGIVEL: 'XML guardado, mas não foi possível ler o arquivo',
  CFOP_RETIFICADO_SAIDA: 'Retificada com CFOP de saída (corrija a regra para um CFOP de entrada)',
  CFOP_RETIFICADO_INVALIDO: 'Retificada com CFOP inválido',
  RETIFICADA_INCONSISTENTE: 'XML retificado diferente do Taxify (retifique a nota de novo)',
  ESPELHO: 'CFOP espelho',
};

export const DOMINIO_WARNING_LABELS: Record<string, string> = {
  NOTA_DIVIDIDA_EM_CFOPS: 'nota(s) com itens em mais de um CFOP: saem em lançamentos separados, um por CFOP.',
  SOMA_DIFERENTE_VNF:
    'Nota dividida em CFOPs cuja soma difere do valor da nota (ICMS desonerado, II ou IPI devolvido): confira no arquivo de memória',
};

export const DOMINIO_XML_WARNING_LABELS: Record<string, (notes: number, items: number) => string> = {
  RETIFICACAO_ANTERIOR_A_REGRA: (n) =>
    `${fmt(n)} nota(s) foram retificadas antes da última mudança de regra. O XML vai com o CFOP da retificação guardada. Para usar a regra atual, abra a nota e clique em Retificar.`,
  NAO_RETIFICADA_COM_REGRA: (n) =>
    `${fmt(n)} nota(s) têm regra de CFOP mas não foram retificadas. Elas vão no XML original e o Domínio usa a conversão dele.`,
  ESPELHO_DIFERENTE_DO_FORNECEDOR: (_n, i) =>
    `${fmt(i)} item(ns) vão com um CFOP que o fornecedor não usou (ex.: 6556 numa nota emitida com 6102). Confira a tabela de conversão do Domínio.`,
};

/** Aviso fixo do formato XML (seção 10 da spec). */
export const DOMINIO_XML_ALTERED_NOTICE =
  'Atenção: nas notas retificadas, o XML foi alterado para o Domínio: o CFOP de cada item retificado vai trocado pelo espelho de saída (ex.: 2124 → 6124), para o Domínio converter de volta. A assinatura digital desses XMLs fica inválida. Use estes arquivos só para importar no Domínio; não envie ao cliente nem ao fisco. As notas não retificadas vão no XML original.';

export const DOMINIO_FORMAT_LABELS: Record<DominioFormat, string> = {
  XML_ESPELHO: 'XML (Importação Padrão)',
  TXT: 'TXT (Leiaute com Separador, em homologação)',
};

export function formatLabel(format: DominioFormat | null | undefined): string {
  return format === 'XML_ESPELHO' ? 'XML' : 'TXT';
}

/** Formatos disponíveis; backend sem o campo (antigo) = só TXT. */
export function dominioFormats(settings: DominioSettings): DominioFormat[] {
  if (!settings.enabled) return [];
  return settings.formats ?? ['TXT'];
}

/** Formato inicial do diálogo: o padrão da API se estiver disponível, senão o primeiro. */
export function dominioDefaultFormat(settings: DominioSettings): DominioFormat | null {
  const formats = dominioFormats(settings);
  if (!settings.enabled) return null;
  return settings.defaultFormat && formats.includes(settings.defaultFormat) ? settings.defaultFormat : (formats[0] ?? null);
}

/** Linha do aviso da prévia XML (seção 4.3). */
export function xmlWarningLine(code: string, notes: number, items: number): string {
  const text = DOMINIO_XML_WARNING_LABELS[code];
  return text ? text(notes, items) : `${code}: ${fmt(notes)} nota(s).`;
}

/** "{a} originais · {b} retificadas · {c} com CFOP espelho"; só exibição. */
export function versionSummary(byVersion: Partial<Record<DominioXmlVersion, number>>): string {
  return [
    `${fmt(byVersion.ORIGINAL ?? 0)} originais`,
    `${fmt(byVersion.RETIFICADA ?? 0)} retificadas`,
    `${fmt(byVersion.RETIFICADA_COM_ESPELHO ?? 0)} com CFOP espelho`,
  ].join(' · ');
}

export function reasonLabel(reason: string): string {
  return DOMINIO_REASON_LABELS[reason] ?? reason;
}

export function warningText(code: string): string {
  return DOMINIO_WARNING_LABELS[code] ?? code;
}

/** Linha do aviso da prévia: o texto do code com a quantidade de notas. */
export function warningLine(code: string, notes: number): string {
  const n = notes.toLocaleString('pt-BR');
  return code === 'SOMA_DIFERENTE_VNF' ? `${warningText(code)} (${n} nota(s)).` : `${n} ${warningText(code)}`;
}

/** Dias entre duas datas ISO (aaaa-mm-dd), contando as duas pontas; null se alguma faltar ou for inválida. */
export function periodDays(start: string | null | undefined, end: string | null | undefined): number | null {
  const parse = (v: string | null | undefined): number | null => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v ?? '');
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : null;
  };
  const a = parse(start);
  const b = parse(end);
  if (a === null || b === null || b < a) return null;
  return Math.round((b - a) / 86_400_000) + 1;
}

export const PERIOD_HINT = 'Escolha um período de até 31 dias.';

export interface DominioButtonState {
  companyId: string | null | undefined;
  searched: boolean;
  loading: boolean;
  periodStart: string | null | undefined;
  periodEnd: string | null | undefined;
  exporting: boolean;
}

/** Motivo de o botão estar desabilitado, ou null. */
export function dominioDisabledReason(state: DominioButtonState): string | null {
  if (state.exporting) return 'Exportando...';
  if (!state.companyId) return 'Escolha a empresa para exportar.';
  if (!state.searched || state.loading) return 'Busque antes de exportar.';
  const days = periodDays(state.periodStart, state.periodEnd);
  if (days === null || days > DOMINIO_MAX_PERIOD_DAYS) return PERIOD_HINT;
  return null;
}

/** Botão de página: só existe com a chave ligada e fora de NFC-e. É ação de leitura (sem `write`). */
export function dominioButton(
  state: DominioButtonState & { enabled: boolean; invoiceType: string },
  handler: () => void,
): PageButton {
  const reason = dominioDisabledReason(state);
  return {
    id: 'export-dominio',
    label: 'Exportar para o Domínio',
    icon: 'file-export',
    variant: 'outlined',
    severity: 'secondary',
    isShow: state.enabled && state.invoiceType !== 'NFCE',
    isDisabled: reason !== null,
    tooltip: reason ?? undefined,
    handler,
  };
}

/** CFOP de entrada do acumulador: 4 dígitos começando com 1, 2 ou 3. Devolve o erro ou null. */
export function validateEntryCfop(value: string): string | null {
  return /^[123]\d{3}$/.test(value) ? null : DOMINIO_FALLBACK_TEXT[DOMINIO_ERRORS.accumulatorCfopInvalid];
}

export function validateAccumulatorCode(value: string): string | null {
  return /^\d{1,10}$/.test(value) ? null : DOMINIO_FALLBACK_TEXT[DOMINIO_ERRORS.accumulatorInvalid];
}

export function scopeLabel(scope: DominioAccumulatorScope | null): string {
  return scope === 'COMPANY' ? 'Empresa' : scope === 'FIRM' ? 'Escritório' : '';
}

/** CFOPs da prévia sem acumulador (destacados em vermelho). */
export function cfopsWithoutAccumulator(cfops: readonly DominioPreviewCfop[]): DominioPreviewCfop[] {
  return cfops.filter((c) => !c.accumulatorCode);
}

/** Valor em texto (BigDecimal) para "R$ 1.234,56"; só exibição. */
export function formatAmountText(value: string | number | null | undefined): string {
  const n = Number(value);
  return Number.isFinite(n)
    ? n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/ /g, ' ')
    : '—';
}

function headerNumber(response: HttpResponse<Blob>, name: string): number | null {
  const raw = response.headers.get(name);
  if (raw === null || raw.trim() === '') return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

export function toDominioZipResult(response: HttpResponse<Blob>): DominioZipResult {
  return {
    blob: response.body ?? new Blob(),
    filename: filenameFromDisposition(response.headers.get('Content-Disposition')),
    exportId: response.headers.get('X-Export-Id'),
    notes: headerNumber(response, 'X-Export-Notes'),
    items: headerNumber(response, 'X-Export-Items'),
    excluded: headerNumber(response, 'X-Export-Excluded'),
    mirroredNotes: headerNumber(response, 'X-Export-Mirrored-Notes'),
    mirroredItems: headerNumber(response, 'X-Export-Mirrored-Items'),
  };
}

/** Toast depois do download (seção 11 da spec). */
export function dominioExportToast(result: DominioZipResult): { type: 'success' | 'warning'; text: string } {
  const notes = result.notes === null ? 'Notas exportadas' : `${fmt(result.notes)} nota(s) exportada(s)`;
  const excluded = result.excluded ?? 0;
  if (excluded > 0) {
    return {
      type: 'warning',
      text: `${notes} para o Domínio. ${fmt(excluded)} ficaram de fora: veja _fora-da-exportacao.csv no ZIP.`,
    };
  }
  return { type: 'success', text: `${notes} para o Domínio.` };
}

/** Toast do XML depois do download (seção 10 da spec). */
export function dominioXmlToast(result: DominioZipResult): { type: 'success' | 'warning'; text: string } {
  const notes = result.notes === null ? 'XMLs' : `${fmt(result.notes)} XML(s)`;
  const mirrored = result.mirroredNotes === null ? '' : `, ${fmt(result.mirroredNotes)} com CFOP espelho`;
  const excluded = result.excluded ?? 0;
  const base = `${notes} para o Domínio${mirrored}.`;
  if (excluded > 0) {
    return { type: 'warning', text: `${base} ${fmt(excluded)} nota(s) ficaram de fora: veja _fora-da-exportacao.csv no ZIP.` };
  }
  return { type: 'success', text: base };
}

function numberOf(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Texto do erro: a `message` da API quando vier; senão o de reserva do `code`. */
export function dominioErrorText(error: unknown): string {
  if (!(error instanceof HttpErrorResponse) || error.status === 0) return DOMINIO_FALLBACK_TEXT['network'];
  const code = apiErrorCode(error);
  const body = apiErrorBody(error);
  // A mensagem de homologação é fixa (decisão do Tony), qualquer que seja o texto do servidor.
  if (code === DOMINIO_ERRORS.layoutNotConfigured) return DOMINIO_FALLBACK_TEXT[code];
  const message = apiErrorMessage(error);
  if (message) return message;
  if (code === DOMINIO_ERRORS.tooMany) {
    const total = numberOf(body?.['total']);
    const limit = numberOf(body?.['limit']);
    if (total !== null && limit !== null) {
      return `São ${fmt(total)} notas com estes filtros e o limite é ${fmt(limit)} por arquivo. Reduza o período ou use mais filtros.`;
    }
  }
  if (code && DOMINIO_FALLBACK_TEXT[code]) return DOMINIO_FALLBACK_TEXT[code];
  return error.status === 429 ? DOMINIO_FALLBACK_TEXT[DOMINIO_ERRORS.busy] : DOMINIO_FALLBACK_TEXT['generic'];
}

/** Erro de um pedido em blob (lê o JSON do corpo antes). */
export async function dominioErrorMessage(error: unknown): Promise<string> {
  return dominioErrorText(await withJsonErrorBody(error));
}

/** Botão visível: chave ligada e ao menos um formato disponível. */
export function dominioAvailable(settings: DominioSettings): boolean {
  return dominioFormats(settings).length > 0;
}
