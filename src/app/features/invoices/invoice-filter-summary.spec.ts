import { cfopItemsLine, describeActiveFilters, showTotalsFilterBadge } from './invoice-filter-summary';

const none = { cfops: [], numero: '', participant: '', reviewLabel: '', sourceLabel: '', onlyDivergent: false };
// Intl pt-BR usa espaço sem quebra entre "R$" e o número.
const nb = (s: string) => s.replace(/ /g, ' ');

describe('invoice filter summary', () => {
  it('is empty without filters', () => {
    expect(describeActiveFilters(none)).toBe('');
  });

  it('lists every active filter', () => {
    expect(
      describeActiveFilters({ cfops: ['1102', '2102'], numero: ' 12 ', participant: 'alfa', reviewLabel: 'Conferidas', sourceLabel: 'Veio do SIEG', onlyDivergent: true }),
    ).toBe('CFOP 1102, 2102 · Nº 12 · Participante "alfa" · Conferidas · Veio do SIEG · Só com divergência');
  });

  it('describes the items subtotal line', () => {
    const line = cfopItemsLine({ itemCount: 2, itemsAmount: 1100, icms: 132, icmsSt: 0, ipi: 0, pis: 0, cofins: 0 });
    expect(line).toBe(`${nb('R$ 1.100,00')} · ICMS ${nb('R$ 132,00')} · 2 itens`);
    expect(cfopItemsLine({ itemCount: 1, itemsAmount: 1, icms: 0, icmsSt: 0, ipi: 0, pis: 0, cofins: 0 })).toContain('1 item');
  });
});

describe('showTotalsFilterBadge', () => {
  it('não mostra o selo quando só o tipo (menu) restringe: a API manda filtered=true mas não há filtro do usuário', () => {
    expect(showTotalsFilterBadge(true, describeActiveFilters(none))).toBeFalse();
  });

  it('mostra com filtro do usuário e `filtered`; sem `filtered` nunca', () => {
    expect(showTotalsFilterBadge(true, 'CFOP 5102')).toBeTrue();
    expect(showTotalsFilterBadge(false, 'CFOP 5102')).toBeFalse();
    expect(showTotalsFilterBadge(undefined, 'Só com divergência')).toBeFalse();
  });
});
