import { FronteiraCfopFilterDTO, FronteiraLineDTO, FronteiraUnchargedDTO } from '../../core/models/fronteira.model';
import { ruleCfopLabel, ruleCfopTitle, cfopBandTitle, scopeLines, scopeUncharged, withoutXmlMessage } from './fronteira-cfop';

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
