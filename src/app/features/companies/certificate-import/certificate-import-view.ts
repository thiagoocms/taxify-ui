import { apiErrorCode, apiErrorMessage } from '../../../core/models/api-error.model';
import {
  CERTIFICATE_IMPORT_ERROR_FALLBACK,
  CERTIFICATE_IMPORT_RESULT_LABEL,
  CERTIFICATE_IMPORT_RESULT_MESSAGE,
  CERTIFICATE_IMPORT_RESULTS,
  CertificateImportCompanyRef,
  CertificateImportItemResult,
  CertificateImportResult,
  CertificateImportSummary,
} from '../../../core/models/certificate-import.model';
import { formatDocument } from '../../../shared/utils/document-mask';
import { formatLocalDate } from '../../../shared/utils/format';

/** Uma linha da tela: o arquivo (só no navegador), a senha digitada e o resultado da conferência ou da importação. */
export interface ImportRow {
  /** Posição do arquivo na tela, a partir de 1: é o `ref` enviado (nunca o nome). */
  ref: number;
  file: File;
  password: string;
  selected: boolean;
  result: CertificateImportItemResult | null;
  /** Filial escolhida como destino quando a matriz não está cadastrada. */
  targetCompanyId: string | null;
  /** Gravado de verdade (importação), não só simulado. */
  imported: boolean;
}

export type ResultTone = 'ok' | 'info' | 'warn' | 'error';

const TONE: Record<CertificateImportResult, ResultTone> = {
  LINKED: 'ok',
  REPLACED: 'ok',
  KEPT_CURRENT: 'info',
  ALREADY_CURRENT: 'info',
  DUPLICATE: 'warn',
  COMPANY_NOT_FOUND: 'warn',
  COMPANY_AMBIGUOUS: 'warn',
  COMPANY_INACTIVE: 'warn',
  WRONG_PASSWORD: 'error',
  INVALID_FILE: 'error',
  NO_CNPJ: 'error',
  EXPIRED: 'error',
  BATCH_LIMIT: 'error',
  ERROR: 'error',
};

export function resultTone(result: CertificateImportResult): ResultTone {
  return TONE[result];
}

export function resultLabel(result: CertificateImportResult): string {
  return CERTIFICATE_IMPORT_RESULT_LABEL[result];
}

/** Texto da linha: a `message` da API quando vier; senão o de reserva em pt. */
export function resultMessage(item: CertificateImportItemResult): string {
  return item.message?.trim() || CERTIFICATE_IMPORT_RESULT_MESSAGE[item.result];
}

/** Selo "Vence em breve": some quando o certificado já venceu (o backend manda `expiringSoon` também nesse caso). */
export function showExpiringSoon(item: CertificateImportItemResult): boolean {
  return item.result !== 'EXPIRED' && !!item.certificate?.expiringSoon;
}

/** Resultados que gravam (ou gravariam) algo. */
export function writesCertificate(result: CertificateImportResult): boolean {
  return result === 'LINKED' || result === 'REPLACED';
}

/** Resultados em que corrigir a senha ou tentar de novo pode resolver. */
export function isRetryable(result: CertificateImportResult): boolean {
  return result === 'WRONG_PASSWORD' || result === 'ERROR';
}

export function emptySummary(): CertificateImportSummary {
  return Object.fromEntries(CERTIFICATE_IMPORT_RESULTS.map((r) => [r, 0])) as CertificateImportSummary;
}

/** Contagem por resultado das linhas já conferidas. */
export function summarize(rows: readonly ImportRow[]): CertificateImportSummary {
  const summary = emptySummary();
  for (const row of rows) {
    if (row.result) {
      summary[row.result.result]++;
    }
  }
  return summary;
}

/**
 * Entre blocos o servidor não vê os repetidos da conferência: o segundo arquivo com o mesmo CNPJ e a mesma validade
 * vira `DUPLICATE` só na exibição (só quando o primeiro grava algo). A ordem é a da tela.
 */
export function markDuplicates(rows: readonly ImportRow[]): ImportRow[] {
  const seen = new Set<string>();
  return rows.map((row) => {
    const item = row.result;
    const cert = item?.certificate;
    if (!item || !cert?.cnpj || !cert.validUntil || row.imported) {
      return row;
    }
    const key = `${cert.cnpj}|${cert.validUntil}`;
    if (item.result === 'DUPLICATE') {
      seen.add(key);
      return row;
    }
    if (seen.has(key)) {
      return { ...row, result: { ...item, result: 'DUPLICATE', message: null } };
    }
    if (writesCertificate(item.result) || item.result === 'ALREADY_CURRENT' || item.result === 'KEPT_CURRENT') {
      seen.add(key);
    }
    return row;
  });
}

export type ResultFilter = 'ALL' | 'PENDING' | CertificateImportResult;

export function filterRows(rows: readonly ImportRow[], filter: ResultFilter): ImportRow[] {
  if (filter === 'ALL') return [...rows];
  if (filter === 'PENDING') return rows.filter((row) => !row.result);
  return rows.filter((row) => row.result?.result === filter);
}

/** Linhas que a "Conferir" envia: todas na primeira vez; depois só as sem resultado ou com erro corrigível. */
export function rowsToCheck(rows: readonly ImportRow[], onlyFailed: boolean): ImportRow[] {
  const pending = rows.filter((row) => !row.imported);
  if (!onlyFailed) return pending;
  return pending.filter((row) => !row.result || isRetryable(row.result.result));
}

/** A linha entra na importação: grava (ou grava com a filial escolhida). */
export function willImport(row: ImportRow): boolean {
  const result = row.result?.result;
  if (!result || row.imported) return false;
  return writesCertificate(result) || (result === 'COMPANY_NOT_FOUND' && !!row.targetCompanyId);
}

export function rowsToImport(rows: readonly ImportRow[]): ImportRow[] {
  return rows.filter(willImport);
}

/** Aplica a mesma senha: `onlyEmpty` preenche só quem está sem senha; senão, só os selecionados. */
export function applyPassword(rows: readonly ImportRow[], password: string, onlyEmpty: boolean): ImportRow[] {
  return rows.map((row) => {
    if (row.imported || (onlyEmpty ? row.password !== '' : !row.selected)) return row;
    return { ...row, password, result: row.result && isRetryable(row.result.result) ? null : row.result };
  });
}

/** Filiais da mesma raiz que o ADMIN pode escolher como destino (CI-RN-10). */
export function targetOptions(item: CertificateImportItemResult | null): CertificateImportCompanyRef[] {
  return item?.result === 'COMPANY_NOT_FOUND' ? item.sameRootCompanies ?? [] : [];
}

export function companyLabel(company: CertificateImportCompanyRef): string {
  return `${company.name} (${formatDocument(company.cnpj)})`;
}

// --- F-CI-04: senha tirada do nome do arquivo, só no navegador -------------------------------------------------

export type PasswordPosition = 'AFTER_LAST' | 'BEFORE_FIRST';

export interface PasswordFromNameRule {
  separator: string;
  position: PasswordPosition;
}

/**
 * Extrai a senha do nome do arquivo (sem a extensão). `AFTER_LAST`: o texto depois do último separador;
 * `BEFORE_FIRST`: o texto antes do primeiro. Sem o separador no nome (ou separador vazio) devolve vazio.
 */
export function passwordFromFileName(fileName: string, rule: PasswordFromNameRule): string {
  const separator = rule.separator;
  if (!separator) return '';
  const base = fileName.replace(/\.(pfx|p12)$/i, '');
  const at = rule.position === 'AFTER_LAST' ? base.lastIndexOf(separator) : base.indexOf(separator);
  if (at < 0) return '';
  return rule.position === 'AFTER_LAST' ? base.slice(at + separator.length) : base.slice(0, at);
}

/** Preenche a senha dos selecionados (ou dos sem senha) a partir do nome; linha sem senha extraível não muda. */
export function applyPasswordFromNames(rows: readonly ImportRow[], rule: PasswordFromNameRule, onlyEmpty: boolean): ImportRow[] {
  return rows.map((row) => {
    if (row.imported || (onlyEmpty ? row.password !== '' : !row.selected)) return row;
    const password = passwordFromFileName(row.file.name, rule);
    if (!password) return row;
    return { ...row, password, result: row.result && isRetryable(row.result.result) ? null : row.result };
  });
}

// --- CSV (gerado no navegador) ---------------------------------------------------------------------------------

export const CSV_HEADER = ['Arquivo', 'Resultado', 'CNPJ', 'Titular', 'Empresa', 'Vence em'] as const;

/** Evita que a planilha execute célula que começa com = + - @ (injeção de fórmula) e escapa aspas e `;`. */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[";\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function buildResultCsv(rows: readonly ImportRow[]): string {
  const lines = [CSV_HEADER.map(csvCell).join(';')];
  for (const row of rows) {
    const item = row.result;
    const cert = item?.certificate;
    const company = item?.company ?? item?.sameRootCompanies?.find((c) => c.id === row.targetCompanyId) ?? null;
    lines.push(
      [
        row.file.name,
        item ? resultLabel(item.result) : 'Não conferido',
        cert?.cnpj ? formatDocument(cert.cnpj) : '',
        cert?.holderName ?? '',
        company?.name ?? '',
        cert?.validUntil ? formatLocalDate(cert.validUntil) : '',
      ]
        .map(csvCell)
        .join(';'),
    );
  }
  return lines.join('\r\n');
}

/** Só os CNPJs sem empresa cadastrada: a lista para cadastrar (P-CI-02). */
export function notFoundRows(rows: readonly ImportRow[]): ImportRow[] {
  return rows.filter((row) => row.result?.result === 'COMPANY_NOT_FOUND');
}

/** Mensagem da API quando vier; senão o texto de reserva por code; senão genérico. Nunca o corpo da requisição. */
export function importErrorText(error: unknown): string {
  const code = apiErrorCode(error);
  return (
    apiErrorMessage(error) ??
    (code ? CERTIFICATE_IMPORT_ERROR_FALLBACK[code] : undefined) ??
    'Não foi possível concluir agora. Tente de novo.'
  );
}

