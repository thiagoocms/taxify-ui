import { FronteiraCfopFilterDTO, FronteiraLineDTO, FronteiraUnchargedDTO } from '../../core/models/fronteira.model';
import { itemCfopPath, ruleItemsHeadline, ruleItemsTotalPages, touchesRuleCriteria, ruleCfopLabel, ruleCfopTitle, cfopBandTitle, scopeLines, scopeUncharged, withoutXmlMessage } from './fronteira-cfop';

const lines = [1, 2, 3, 4].map((linha) => ({ linha }) as FronteiraLineDTO);
const uncharged = ['u1', 'u2'].map((documentId) => ({ documentId }) as FronteiraUnchargedDTO);
const filter: FronteiraCfopFilterDTO = {
  cfops: ['6102'],
  matchingLines: [1, 4],
  matchingUncharged: ['u1'],
  linesWithoutXml: 1,
  totals: { notes: 2, invoicesAmount: 1900, icmsCharged: 190, icmsCalculated: 200, chargedAbove: 0, chargedBelow: 10, unchargedCount: 1, unchargedPreview: 45 },
};

describe('fronteira cfop scope', () => {
  it('keeps only the matching lines and uncharged entries (CT-30)', () => {
    expect(scopeLines(lines, filter).map((l) => l.linha)).toEqual([1, 4]);
    expect(scopeUncharged(uncharged, filter).map((u) => u.documentId)).toEqual(['u1']);
  });

  it('does not cut anything without the filter block', () => {
    expect(scopeLines(lines, null).length).toBe(4);
    expect(scopeUncharged(uncharged, undefined).length).toBe(2);
  });

  it('shows nothing when no line matches', () => {
    expect(scopeLines(lines, { ...filter, matchingLines: [] })).toEqual([]);
  });

  it('builds the band title and the no-XML notice', () => {
    expect(cfopBandTitle(['6102', '6403'])).toBe('Notas com CFOP 6102, 6403');
    expect(withoutXmlMessage(0)).toBeNull();
    expect(withoutXmlMessage(1)).toBe('1 linha do extrato sem XML não entra no filtro de CFOP.');
    expect(withoutXmlMessage(3)).toBe('3 linhas do extrato sem XML não entram no filtro de CFOP.');
  });
});

describe('fronteira rule cfop label (FR-CF-11)', () => {
  it('shows up to 3 cfops in full', () => {
    expect(ruleCfopLabel(['2102', '6102'])).toBe('CFOP 2102, 6102');
    expect(ruleCfopLabel(['2102', '2910', '6102'])).toBe('CFOP 2102, 2910, 6102');
    expect(ruleCfopTitle(['2102', '2910', '6102'])).toBeNull();
  });

  it('summarizes above 3 and keeps the full list for the tooltip', () => {
    const five = ['2102', '2910', '6102', '6403', '6910'];
    expect(ruleCfopLabel(five)).toBe('CFOP 2102, 2910, 6102 +2');
    expect(ruleCfopTitle(five)).toBe('CFOP 2102, 2910, 6102, 6403, 6910');
  });

  it('has no label without cfops', () => {
    expect(ruleCfopLabel([])).toBeNull();
    expect(ruleCfopLabel(null)).toBeNull();
  });
});

describe('fronteira rule items helpers (F-03)', () => {
  it('marks only criteria fields as stale triggers', () => {
    expect(touchesRuleCriteria({ cfops: ['2910'] })).toBeTrue();
    expect(touchesRuleCriteria({ ncm: '8504' })).toBeTrue();
    expect(touchesRuleCriteria({ aliquota: 18 })).toBeFalse();
    expect(touchesRuleCriteria({ fundamento: 'x' })).toBeFalse();
  });

  it('shows the cfop path and the rectified effective one', () => {
    expect(itemCfopPath({ cfopFornecedor: '6910', cfopEfetivo: '6910', cfopEntrada: '2910' })).toBe('6910 → 2910');
    expect(itemCfopPath({ cfopFornecedor: '6102', cfopEfetivo: '2910', cfopEntrada: '2102' })).toBe('6102 → efetivo 2910 → 2102');
  });

  it('builds the headline and the page count', () => {
    expect(ruleItemsHeadline({ totalItens: 3, totalNotas: 2 }, 'dezembro/2026')).toBe('3 itens em 2 notas de dezembro/2026 satisfazem estes critérios.');
    expect(ruleItemsHeadline({ totalItens: 1, totalNotas: 1 }, 'dezembro/2026')).toContain('1 item em 1 nota');
    expect(ruleItemsTotalPages({ totalItens: 120, size: 50 })).toBe(3);
    expect(ruleItemsTotalPages({ totalItens: 0, size: 50 })).toBe(0);
  });
});
