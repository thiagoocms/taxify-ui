import { FronteiraCfopFilterDTO, FronteiraLineDTO, FronteiraUnchargedDTO } from '../../core/models/fronteira.model';
import { cfopCountRectifiedTitle, itemEntryNote, itemHeaderCfop, noteCfopText, cfopSwapsTitle, itemCfopPath, ruleItemsHeadline, ruleItemsTotalPages, touchesRuleCriteria, ruleCfopLabel, ruleCfopTitle, cfopBandTitle, selectionBandTitle, selectionText, monthUfs, ufSuggestions, ruleUfLabel, ruleUfTitle, ruleScopeTitle, scopeLines, scopeUncharged, withoutXmlMessage } from './fronteira-cfop';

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

  it('shows the cfop path and the rectified one', () => {
    expect(itemCfopPath({ cfopFornecedor: '6910', cfopEfetivo: '6910', cfopEntrada: '2910' })).toBe('6910 → 2910');
    expect(itemCfopPath({ cfopFornecedor: '6102', cfopEfetivo: '2551', cfopEntrada: '2551', cfopRetificado: true })).toBe('6102 → 2551');
  });

  it('formats the note cfop with the swap', () => {
    expect(noteCfopText(['6102', '6403'], [{ fornecedor: '6102', retificado: '2551' }])).toBe('CFOP 6102 → 2551, 6403');
    expect(noteCfopText(['6102'], [{ fornecedor: '6102', retificado: '2551' }, { fornecedor: '6102', retificado: '2556' }])).toBe('CFOP 6102 → 2551, 2556');
    expect(noteCfopText(['6102'], undefined)).toBe('CFOP 6102');
    expect(noteCfopText([], [])).toBeNull();
    expect(cfopSwapsTitle([])).toBeNull();
    expect(cfopSwapsTitle([{ fornecedor: '6102', retificado: '2551' }])).toContain('retificada para 2551');
  });

  it('formats the item header and the entry origin', () => {
    expect(itemHeaderCfop({ cfop: '6102', cfopEfetivo: '2551', cfopRetificado: true })).toBe('CFOP 6102 → 2551');
    expect(itemHeaderCfop({ cfop: '6102' })).toBe('CFOP 6102');
    expect(itemEntryNote({ cfopEntrada: '2551', cfopOrigem: 'RECTIFIED', cfopOrigemLabel: 'retificado' })).toBe('entrada 2551 (retificado)');
    expect(itemEntryNote({ cfopEntrada: '1556', cfopOrigem: 'PRODUCT_RULE' })).toBe('entrada 1556 (regra do produto)');
    expect(itemEntryNote({ cfopEntrada: '2102', cfopOrigem: 'SUPPLIER' })).toBeNull();
    expect(itemEntryNote({})).toBeNull();
  });

  it('explains the rectified chip', () => {
    expect(cfopCountRectifiedTitle({ itensRetificados: 1 })).toBe('1 item com este CFOP veio de retificação');
    expect(cfopCountRectifiedTitle({ itensRetificados: 3 })).toContain('3 itens');
    expect(cfopCountRectifiedTitle({})).toBeNull();
  });

  it('builds the headline and the page count', () => {
    expect(ruleItemsHeadline({ totalItens: 3, totalNotas: 2 }, 'dezembro/2026')).toBe('3 itens em 2 notas de dezembro/2026 satisfazem estes critérios.');
    expect(ruleItemsHeadline({ totalItens: 1, totalNotas: 1 }, 'dezembro/2026')).toContain('1 item em 1 nota');
    expect(ruleItemsTotalPages({ totalItens: 120, size: 50 })).toBe(3);
    expect(ruleItemsTotalPages({ totalItens: 0, size: 50 })).toBe(0);
  });
});

describe('filtro por UF (funções de exibição)', () => {
  it('rótulo do recorte combinado', () => {
    expect(selectionBandTitle(['2102'], [])).toBe('Notas com CFOP 2102');
    expect(selectionBandTitle(['2102'], ['MG', 'RN'])).toBe('Notas de MG, RN com CFOP 2102');
    expect(selectionBandTitle([], ['MG', 'RN'])).toBe('Notas de MG, RN');
    expect(selectionText(['2102'], ['RN'])).toBe('de RN com CFOP 2102');
    expect(selectionText([], ['RN'])).toBe('de RN');
  });
  it('aviso de linha sem XML só com CFOP', () => {
    expect(withoutXmlMessage(1, false)).toBeNull();
    expect(withoutXmlMessage(1)).toContain('sem XML');
  });
  it('UFs do mês: nota, extrato e entrada sem cobrança, e sugestões com as do mês primeiro', () => {
    const rep = {
      lines: [{ uf: 'RN', nota: { emitenteUf: 'mg' } }, { uf: 'sp', nota: null }, { uf: null, nota: null }],
      semCobranca: [{ emitenteUf: 'BA' }],
    } as never;
    expect(monthUfs(rep)).toEqual(['BA', 'MG', 'SP']);
    expect(ufSuggestions(['MG'], ['AC', 'MG', 'RN']).map((s) => s.value)).toEqual(['MG', 'AC', 'RN']);
  });
  it('rótulo da regra: até 3 por extenso, acima +N com tooltip', () => {
    expect(ruleUfLabel([])).toBeNull();
    expect(ruleUfLabel(['MG', 'RN'])).toBe('UF MG, RN');
    expect(ruleUfLabel(['MG', 'RN', 'SP', 'BA', 'CE'])).toBe('UF MG, RN, SP +2');
    expect(ruleUfTitle(['MG', 'RN', 'SP', 'BA'])).toBe('UF MG, RN, SP, BA');
    expect(ruleScopeTitle({ cfops: ['1'], ufs: ['MG', 'RN', 'SP', 'BA'] })).toBe('UF MG, RN, SP, BA');
  });
});
