import { SuggestionUnitPrice } from '../../../core/models/product-fiscal-rule.model';
import { formatCurrency, formatCurrencyExact, formatQuantity } from '../../../shared/utils/format';

/** Linha 1 da coluna: "R$ 14,70 / UN"; sem preço, "—". */
export function unitPriceMain(price?: SuggestionUnitPrice | null): string {
  return price ? `${formatCurrency(price.average)} / ${price.unit}` : '—';
}

/** Linha 2: "mín R$ 12,00 · máx R$ 15,50", ou "preço único" quando menor e maior são iguais. */
export function unitPriceRange(price?: SuggestionUnitPrice | null): string | null {
  if (!price) return null;
  return price.min === price.max ? 'preço único' : `mín ${formatCurrency(price.min)} · máx ${formatCurrency(price.max)}`;
}

/** Linha 3 (alerta): "também em CX, KG (3 itens)"; sem outras unidades, nulo. */
export function otherUnitsWarning(price?: SuggestionUnitPrice | null): string | null {
  const others = price?.otherUnits ?? [];
  if (!others.length) return null;
  const items = others.reduce((sum, o) => sum + o.itemsConsidered, 0);
  return `também em ${others.map((o) => o.unit).join(', ')} (${items} ${items === 1 ? 'item' : 'itens'})`;
}

/** Memória do preço (PU-RN-11), para o tooltip da linha 1. */
export function unitPriceTooltip(price?: SuggestionUnitPrice | null): string | null {
  if (!price) return null;
  const items = price.itemsConsidered === 1 ? '1 item' : `${price.itemsConsidered} itens`;
  return (
    `Média ponderada pela quantidade: ${formatQuantity(price.totalQuantity)} ${price.unit} em ${items}. ` +
    `Valor exato ${formatCurrencyExact(price.average)}. ` +
    `Considera só ${price.unit}, notas não canceladas recebidas pela empresa, sem desconto, frete ou impostos.`
  );
}
