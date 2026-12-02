import { HttpErrorResponse } from '@angular/common/http';
import { ExportButtonState, exportButton, exportDisabledReason, exportErrorMessage, exportErrorText, exportToast, fallbackZipName } from './xml-export';

const READY: ExportButtonState = { companyId: 'c1', searched: true, loading: false, total: 10, limit: 5000, exporting: false };
const err = (status: number, body: unknown) => new HttpErrorResponse({ status, error: body });

describe('xml-export (regras de exibição do Exportar XML)', () => {
  it('sem empresa, sem busca, vazio e acima do limite: cada um com o seu motivo, nessa ordem', () => {
    expect(exportDisabledReason({ ...READY, companyId: null })).toBe('Escolha a empresa para exportar.');
    expect(exportDisabledReason({ ...READY, searched: false })).toBe('Busque antes de exportar.');
    expect(exportDisabledReason({ ...READY, loading: true })).toBe('Busque antes de exportar.');
    expect(exportDisabledReason({ ...READY, total: 0 })).toBe('Nada para exportar com estes filtros.');
    expect(exportDisabledReason({ ...READY, total: 5001 })).toBe('São 5.001 documentos; o limite é 5.000 por arquivo. Reduza o período ou use mais filtros.');
  });

  it('no limite exato pode; sem o limite conhecido não bloqueia', () => {
    expect(exportDisabledReason({ ...READY, total: 5000 })).toBeNull();
    expect(exportDisabledReason({ ...READY, total: 99999, limit: null })).toBeNull();
  });

  it('botão: rótulo, ícone, ação de leitura (sem write) e desabilitado enquanto exporta', () => {
    const ok = exportButton(READY, () => undefined);
    expect(ok).toEqual(jasmine.objectContaining({ label: 'Exportar XML', icon: 'file-zipper', variant: 'outlined', severity: 'secondary', isDisabled: false }));
    expect(ok.write).toBeUndefined();
    const busy = exportButton({ ...READY, exporting: true }, () => undefined);
    expect(busy.label).toBe('Exportando...');
    expect(busy.isDisabled).toBeTrue();
  });

  it('nome de reserva com o documento só em dígitos', () => {
    expect(fallbackZipName('nfe-nfce', '11.222.333/0001-81')).toBe('nfe-nfce-11222333000181.zip');
    expect(fallbackZipName('cte', null)).toBe('cte.zip');
  });

  it('toast: sem faltantes é sucesso; com faltantes é aviso com o arquivo _sem-xml.csv', () => {
    expect(exportToast({ blob: new Blob(), filename: null, total: 3, withoutXml: 0 })).toEqual({ type: 'success', text: '3 XML(s) exportado(s).' });
    expect(exportToast({ blob: new Blob(), filename: null, total: 5, withoutXml: 2 })).toEqual({
      type: 'warning',
      text: '3 XML(s) exportado(s). 2 documento(s) sem XML no Taxify: veja o arquivo _sem-xml.csv dentro do ZIP.',
    });
  });

  it('erro: a message da API vence; sem ela, o texto do code com os números; rede usa o texto da EXZ-RN-18', () => {
    expect(exportErrorText(err(422, { code: 'error.export.empty', message: 'Texto da API.' }))).toBe('Texto da API.');
    expect(exportErrorText(err(422, { code: 'error.export.empty' }))).toBe('Nenhum documento com estes filtros para exportar.');
    expect(exportErrorText(err(422, { code: 'error.export.too.many', total: 5001, limit: 5000 }))).toContain('São 5.001 documentos com estes filtros e o limite é 5.000 por arquivo');
    expect(exportErrorText(err(422, { code: 'error.export.no.xml', total: 4, withoutXml: 4 }))).toContain('Nenhum dos 4 documentos');
    expect(exportErrorText(err(429, { code: 'error.export.busy' }))).toContain('outras exportações em andamento');
    expect(exportErrorText(err(0, null))).toBe('Não deu para concluir a exportação. Tente de novo.');
  });

  it('erro de pedido em blob: lê o JSON do corpo', async () => {
    const blob = new Blob([JSON.stringify({ code: 'error.export.empty' })], { type: 'application/json' });
    expect(await exportErrorMessage(err(422, blob))).toBe('Nenhum documento com estes filtros para exportar.');
  });
});
