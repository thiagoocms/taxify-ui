import { FiscalXmlCfopItemsDTO } from '../../core/models/fiscal-xml.model';
import { formatCurrency } from '../../shared/utils/format';

export interface ActiveFilters {
  cfops: readonly string[];
  numero: string;
  participant: string;
  /** Rótulo da conferência ("Conferidas"), vazio = todas. */
  reviewLabel: string;
  /** Rótulo da origem/confronto ("Veio do SIEG"), vazio = tudo. */
  sourceLabel: string;
  onlyDivergent: boolean;
}

/** Tooltip do selo "Totais do filtro" (CF-RN-17): "CFOP 1102, 2102 · Nº 12 · Conferidas". */
export function describeActiveFilters(filters: ActiveFilters): string {
  const parts: string[] = [];
  if (filters.cfops.length) parts.push(`CFOP ${filters.cfops.join(', ')}`);
  if (filters.numero.trim()) parts.push(`Nº ${filters.numero.trim()}`);
  if (filters.participant.trim()) parts.push(`Participante "${filters.participant.trim()}"`);
  if (filters.reviewLabel) parts.push(filters.reviewLabel);
  if (filters.sourceLabel) parts.push(filters.sourceLabel);
  if (filters.onlyDivergent) parts.push('Só com divergência');
  return parts.join(' · ');
}

/** Linha do card com os itens nos CFOPs filtrados: "R$ 2.100,00 · ICMS R$ 252,00 · 3 itens". */
export function cfopItemsLine(items: FiscalXmlCfopItemsDTO): string {
  const count = `${items.itemCount} ${items.itemCount === 1 ? 'item' : 'itens'}`;
  return `${formatCurrency(items.itemsAmount)} · ICMS ${formatCurrency(items.icms)} · ${count}`;
}

/**
 * O selo "Totais do filtro" só aparece quando o usuário escolheu algum filtro (o texto dos filtros ativos não é vazio).
 * `filtered` da API também vem `true` só pelo tipo (`documentTypes`, do menu), que não é filtro do usuário.
 */
export function showTotalsFilterBadge(apiFiltered: boolean | undefined, activeFiltersLabel: string): boolean {
  return !!apiFiltered && activeFiltersLabel.trim().length > 0;
}
