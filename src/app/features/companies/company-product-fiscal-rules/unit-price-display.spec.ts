import { SuggestionUnitPrice } from '../../../core/models/product-fiscal-rule.model';
import { otherUnitsWarning, unitPriceMain, unitPriceRange, unitPriceTooltip } from './unit-price-display';

const nb = (s: string) => s.replace(/ /g, ' ');

const ct01: SuggestionUnitPrice = {
  average: 14.7,
  min: 12,
  max: 15.5,
  unit: 'UN',
  itemsConsidered: 3,
  totalQuantity: 100,
  otherUnits: [{ unit: 'CX', itemsConsidered: 1 }],
};

describe('unit price display', () => {
  it('CT-01: destaque, faixa e aviso', () => {
    expect(unitPriceMain(ct01)).toBe(`${nb('R$ 14,70')} / UN`);
    expect(unitPriceRange(ct01)).toBe(`mín ${nb('R$ 12,00')} · máx ${nb('R$ 15,50')}`);
    expect(otherUnitsWarning(ct01)).toBe('também em CX (1 item)');
  });

  it('CT-02: mostra 2 casas e guarda o valor exato (4 casas) no tooltip', () => {
    const price = { ...ct01, average: 10.0001, min: 10, max: 10.0001, otherUnits: [] };
    expect(unitPriceMain(price)).toBe(`${nb('R$ 10,00')} / UN`);
    expect(unitPriceTooltip(price)).toContain(`Valor exato ${nb('R$ 10,0001')}`);
  });

  it('CT-04: menor igual ao maior vira "preço único" e várias unidades somam os itens', () => {
    const price = { ...ct01, average: 3, min: 3, max: 3, otherUnits: [{ unit: 'CX', itemsConsidered: 1 }, { unit: 'KG', itemsConsidered: 2 }] };
    expect(unitPriceRange(price)).toBe('preço único');
    expect(otherUnitsWarning(price)).toBe('também em CX, KG (3 itens)');
  });

  it('CT-06: sem preço mostra "—" e nenhuma outra linha', () => {
    for (const none of [null, undefined]) {
      expect(unitPriceMain(none)).toBe('—');
      expect(unitPriceRange(none)).toBeNull();
      expect(otherUnitsWarning(none)).toBeNull();
      expect(unitPriceTooltip(none)).toBeNull();
    }
  });

  it('sem unidades extras não há aviso', () => {
    expect(otherUnitsWarning({ ...ct01, otherUnits: [] })).toBeNull();
  });

  it('CT-09 e CT-10: unidade "—" e preço abaixo de R$ 1', () => {
    expect(unitPriceMain({ ...ct01, average: 3, unit: '—' })).toBe(`${nb('R$ 3,00')} / —`);
    const cheap = { ...ct01, average: 0.035, min: 0.035, max: 0.035, totalQuantity: 1000, itemsConsidered: 1, otherUnits: [] };
    expect(unitPriceMain(cheap)).toBe(`${nb('R$ 0,04')} / UN`);
    expect(unitPriceTooltip(cheap)).toContain(`Valor exato ${nb('R$ 0,0350')}`);
    expect(unitPriceTooltip(cheap)).toContain('1.000 UN em 1 item.');
  });

  it('PU-RN-11: texto da memória', () => {
    expect(unitPriceTooltip(ct01)).toBe(
      `Média ponderada pela quantidade: 100 UN em 3 itens. Valor exato ${nb('R$ 14,7000')}. ` +
        'Considera só UN, notas não canceladas recebidas pela empresa, sem desconto, frete ou impostos.',
    );
  });
});
