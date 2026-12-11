import { HttpHeaders, HttpResponse } from '@angular/common/http';
import {
  dominioAvailable,
  dominioDefaultFormat,
  dominioFormats,
  dominioXmlToast,
  formatLabel,
  reasonLabel,
  toDominioZipResult,
  versionSummary,
  xmlWarningLine,
} from './dominio-export';

describe('dominio-export utils (XML)', () => {
  it('formatos: backend antigo = só TXT; desligado = nenhum', () => {
    expect(dominioFormats({ enabled: false })).toEqual([]);
    expect(dominioFormats({ enabled: true, maxDocuments: 1, accumulatorRequired: true })).toEqual(['TXT']);
    expect(dominioAvailable({ enabled: false })).toBeFalse();
    expect(dominioAvailable({ enabled: true, maxDocuments: 1, accumulatorRequired: true, formats: [] })).toBeFalse();
  });

  it('formato padrão: o da API se disponível, senão o primeiro', () => {
    const base = { enabled: true as const, maxDocuments: 1, accumulatorRequired: true };
    expect(dominioDefaultFormat({ ...base, formats: ['XML_ESPELHO', 'TXT'], defaultFormat: 'XML_ESPELHO' })).toBe('XML_ESPELHO');
    expect(dominioDefaultFormat({ ...base, formats: ['TXT'], defaultFormat: 'XML_ESPELHO' })).toBe('TXT');
    expect(dominioDefaultFormat({ ...base, formats: [], defaultFormat: null })).toBeNull();
    expect(dominioDefaultFormat({ enabled: false })).toBeNull();
  });

  it('textos dos motivos novos e rótulo do formato', () => {
    expect(reasonLabel('CFOP_RETIFICADO_SAIDA')).toContain('CFOP de saída');
    expect(reasonLabel('CFOP_RETIFICADO_INVALIDO')).toBe('Retificada com CFOP inválido');
    expect(reasonLabel('RETIFICADA_INCONSISTENTE')).toContain('retifique a nota de novo');
    expect(formatLabel('XML_ESPELHO')).toBe('XML');
    expect(formatLabel(undefined)).toBe('TXT');
  });

  it('resumo por versão e avisos', () => {
    expect(versionSummary({ ORIGINAL: 1090, RETIFICADA: 4 })).toBe('1.090 originais · 4 retificadas · 0 com CFOP espelho');
    expect(xmlWarningLine('ESPELHO_DIFERENTE_DO_FORNECEDOR', 7, 9)).toContain('9 item(ns)');
    expect(xmlWarningLine('RETIFICACAO_ANTERIOR_A_REGRA', 1, 0)).toContain('1 nota(s) foram retificadas');
    expect(xmlWarningLine('NOVO', 2, 0)).toContain('NOVO');
  });

  it('toast do XML, com e sem notas de fora', () => {
    const r = { blob: new Blob(), filename: null, exportId: null, notes: 112, items: null, excluded: 8, mirroredNotes: 18, mirroredItems: 41 };
    expect(dominioXmlToast(r)).toEqual({
      type: 'warning',
      text: '112 XML(s) para o Domínio, 18 com CFOP espelho. 8 nota(s) ficaram de fora: veja _fora-da-exportacao.csv no ZIP.',
    });
    expect(dominioXmlToast({ ...r, excluded: 0 })).toEqual({ type: 'success', text: '112 XML(s) para o Domínio, 18 com CFOP espelho.' });
  });

  it('lê os cabeçalhos X-Export-Mirrored-*', () => {
    const res = new HttpResponse({
      body: new Blob(['x']),
      headers: new HttpHeaders({ 'X-Export-Notes': '5', 'X-Export-Mirrored-Notes': '2', 'X-Export-Mirrored-Items': '3' }),
    });
    const out = toDominioZipResult(res);
    expect(out.mirroredNotes).toBe(2);
    expect(out.mirroredItems).toBe(3);
  });
});
