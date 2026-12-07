import { FiscalXmlDetailDTO, FiscalXmlSummaryDTO } from '../../core/models/fiscal-xml.model';
import { InvoiceSearchState, InvoiceStateService, patchSavedXml, reviewPatch } from './invoice-state.service';

const row = (id: string, extra: Partial<FiscalXmlSummaryDTO> = {}): FiscalXmlSummaryDTO =>
  ({ id, quantidadeItens: 1, retificada: false, ownIssue: false, reviewStatus: 'PENDING', ...extra }) as FiscalXmlSummaryDTO;
const state = (xmls: FiscalXmlSummaryDTO[]) => ({ xmls }) as InvoiceSearchState;

describe('InvoiceStateService: linha da lista guardada', () => {
  it('patchSavedXml muda só a linha da nota e não toca nas outras', () => {
    const result = patchSavedXml(state([row('a'), row('b')]), 'b', { reviewStatus: 'REVIEWED' })!;
    expect(result.xmls[0].reviewStatus).toBe('PENDING');
    expect(result.xmls[1].reviewStatus).toBe('REVIEWED');
  });

  it('nota fora da cópia ou sem busca guardada: estado intacto', () => {
    const s = state([row('a')]);
    expect(patchSavedXml(s, 'zzz', { retificada: true })).toBe(s);
    expect(patchSavedXml(null, 'a', { retificada: true })).toBeNull();
  });

  it('applyReview usa a conferência e a retificada do detalhe', () => {
    const svc = new InvoiceStateService();
    svc.search.set(state([row('a')]));
    const detail = { id: 'a', reviewStatus: 'DIVERGENT', retificada: false } as FiscalXmlDetailDTO;
    expect(reviewPatch(detail)).toEqual({ reviewStatus: 'DIVERGENT', retificada: false });
    svc.applyReview(detail);
    expect(svc.search()!.xmls[0].reviewStatus).toBe('DIVERGENT');
    svc.patchXml('a', { retificada: true });
    expect(svc.search()!.xmls[0].retificada).toBeTrue();
  });
});
