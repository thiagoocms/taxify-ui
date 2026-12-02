import { HttpErrorResponse } from '@angular/common/http';
import { CertificateImportItemResult, CertificateImportResult } from '../../../core/models/certificate-import.model';
import {
  applyPassword,
  applyPasswordFromNames,
  buildResultCsv,
  csvCell,
  filterRows,
  ImportRow,
  importErrorText,
  markDuplicates,
  passwordFromFileName,
  resultMessage,
  rowsToCheck,
  rowsToImport,
  showExpiringSoon,
  summarize,
} from './certificate-import-view';

function item(ref: number, result: CertificateImportResult, extra: Partial<CertificateImportItemResult> = {}): CertificateImportItemResult {
  return { ref, result, certificate: null, company: null, current: null, sameRootCompanies: [], message: null, ...extra };
}

function row(ref: number, name: string, result: CertificateImportItemResult | null = null, extra: Partial<ImportRow> = {}): ImportRow {
  return { ref, file: new File(['x'], name), password: '', selected: true, result, targetCompanyId: null, imported: false, ...extra };
}

describe('certificate-import-view', () => {
  it('senha do nome: depois do último separador, sem a extensão', () => {
    const rule = { separator: '-', position: 'AFTER_LAST' as const };
    expect(passwordFromFileName('ALFA LTDA-senha123.pfx', rule)).toBe('senha123');
    expect(passwordFromFileName('ALFA-LTDA-a-b.P12', rule)).toBe('b');
    expect(passwordFromFileName('SEM_SEPARADOR.pfx', rule)).toBe('');
    expect(passwordFromFileName('x-y.pfx', { separator: '', position: 'AFTER_LAST' })).toBe('');
  });

  it('senha do nome: antes do primeiro separador', () => {
    expect(passwordFromFileName('abc_def_ghi.pfx', { separator: '_', position: 'BEFORE_FIRST' })).toBe('abc');
  });

  it('extrair do nome respeita selecionados, sem senha e linhas já importadas', () => {
    const rule = { separator: '-', position: 'AFTER_LAST' as const };
    const rows = [
      row(1, 'a-s1.pfx'),
      row(2, 'b-s2.pfx', null, { selected: false }),
      row(3, 'c-s3.pfx', null, { password: 'ja' }),
      row(4, 'd-s4.pfx', null, { imported: true }),
    ];
    expect(applyPasswordFromNames(rows, rule, false).map((r) => r.password)).toEqual(['s1', '', 's3', '']);
    expect(applyPasswordFromNames(rows, rule, true).map((r) => r.password)).toEqual(['s1', 's2', 'ja', '']);
  });

  it('aplicar senha: só selecionados, ou só os sem senha; limpa o resultado de senha errada', () => {
    const rows = [
      row(1, 'a.pfx', item(1, 'WRONG_PASSWORD'), { password: 'x' }),
      row(2, 'b.pfx', null, { selected: false }),
      row(3, 'c.pfx'),
    ];
    const selected = applyPassword(rows, 'nova', false);
    expect(selected.map((r) => r.password)).toEqual(['nova', '', 'nova']);
    expect(selected[0].result).toBeNull();
    expect(applyPassword(rows, 'nova', true).map((r) => r.password)).toEqual(['x', 'nova', 'nova']);
  });

  it('só confere de novo os sem resultado ou com erro corrigível', () => {
    const rows = [row(1, 'a', item(1, 'LINKED')), row(2, 'b', item(2, 'WRONG_PASSWORD')), row(3, 'c'), row(4, 'd', item(4, 'EXPIRED'))];
    expect(rowsToCheck(rows, false).length).toBe(4);
    const withImported = [...rows, row(5, 'e', item(5, 'LINKED'), { imported: true })];
    expect(rowsToCheck(withImported, false).map((r) => r.ref)).toEqual([1, 2, 3, 4]);
    expect(rowsToCheck(withImported, true).map((r) => r.ref)).toEqual([2, 3]);
    expect(rowsToCheck(rows, true).map((r) => r.ref)).toEqual([2, 3]);
  });

  it('importa só o que grava, e a filial escolhida quando a matriz não existe', () => {
    const rows = [
      row(1, 'a', item(1, 'LINKED')),
      row(2, 'b', item(2, 'REPLACED')),
      row(3, 'c', item(3, 'KEPT_CURRENT')),
      row(4, 'd', item(4, 'COMPANY_NOT_FOUND')),
      row(5, 'e', item(5, 'COMPANY_NOT_FOUND'), { targetCompanyId: 'f1' }),
      row(6, 'f', item(6, 'LINKED'), { imported: true }),
    ];
    expect(rowsToImport(rows).map((r) => r.ref)).toEqual([1, 2, 5]);
  });

  it('duplicado entre blocos: o segundo com o mesmo CNPJ e validade vira DUPLICATE só na exibição', () => {
    const cert = { cnpj: '11222333000181', holderName: 'A', validFrom: null, validUntil: '2027-11-15T10:00:00-03:00', expiringSoon: false };
    const rows = markDuplicates([
      row(1, 'a', item(1, 'LINKED', { certificate: cert })),
      row(2, 'b', item(2, 'LINKED', { certificate: cert })),
      row(3, 'c', item(3, 'LINKED', { certificate: { ...cert, validUntil: '2028-01-01T10:00:00-03:00' } })),
    ]);
    expect(rows.map((r) => r.result?.result)).toEqual(['LINKED', 'DUPLICATE', 'LINKED']);
  });

  it('resumo e filtro por resultado', () => {
    const rows = [row(1, 'a', item(1, 'LINKED')), row(2, 'b', item(2, 'LINKED')), row(3, 'c')];
    expect(summarize(rows).LINKED).toBe(2);
    expect(summarize(rows).ERROR).toBe(0);
    expect(filterRows(rows, 'LINKED').length).toBe(2);
    expect(filterRows(rows, 'PENDING').map((r) => r.ref)).toEqual([3]);
    expect(filterRows(rows, 'ALL').length).toBe(3);
  });

  it('texto da linha: a message da API, senão o de reserva em pt', () => {
    expect(resultMessage(item(1, 'WRONG_PASSWORD', { message: 'Senha incorreta (api).' }))).toBe('Senha incorreta (api).');
    expect(resultMessage(item(1, 'WRONG_PASSWORD'))).toBe('Senha incorreta.');
  });

  it('CSV: colunas, formato brasileiro e proteção contra fórmula', () => {
    const cert = { cnpj: '11222333000181', holderName: '=CMD', validFrom: null, validUntil: '2027-11-15T10:00:00-03:00', expiringSoon: false };
    const csv = buildResultCsv([
      row(1, 'alfa.pfx', item(1, 'LINKED', { certificate: cert, company: { id: '1', name: 'Alfa; Ltda', cnpj: '11222333000181' } })),
      row(2, 'beta.pfx'),
    ]);
    const lines = csv.split('\r\n');
    expect(lines[0]).toBe('Arquivo;Resultado;CNPJ;Titular;Empresa;Vence em');
    expect(lines[1]).toBe("alfa.pfx;Vinculado;11.222.333/0001-81;'=CMD;\"Alfa; Ltda\";15/11/2027");
    expect(lines[2]).toBe('beta.pfx;Não conferido;;;;');
    expect(csvCell('a"b')).toBe('"a""b"');
  });

  it('erro: message da API, senão texto por code, senão genérico', () => {
    const http = (error: object) => new HttpErrorResponse({ status: 409, error });
    expect(importErrorText(http({ code: 'error.certificate.import.batch.closed', message: 'da API' }))).toBe('da API');
    expect(importErrorText(http({ code: 'error.certificate.import.batch.closed' }))).toContain('encerrada');
    expect(importErrorText(http({ code: 'x' }))).toContain('Tente de novo');
  });
});

describe('showExpiringSoon', () => {
  const cert = { cnpj: '1', holderName: 'X', validUntil: '2026-01-01', expiringSoon: true } as CertificateImportItemResult['certificate'];

  it('mostra o selo quando vence em breve', () => {
    expect(showExpiringSoon(item(1, 'LINKED', { certificate: cert }))).toBeTrue();
  });

  it('esconde o selo quando o resultado é EXPIRED, mesmo com expiringSoon', () => {
    expect(showExpiringSoon(item(1, 'EXPIRED', { certificate: cert }))).toBeFalse();
  });

  it('esconde o selo sem certificado', () => {
    expect(showExpiringSoon(item(1, 'INVALID_FILE'))).toBeFalse();
  });
});
