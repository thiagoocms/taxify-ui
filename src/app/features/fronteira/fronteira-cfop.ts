import { FronteiraCfopCountDTO, FronteiraCfopSwapDTO, FronteiraItemCalcDTO, FronteiraCfopFilterDTO, FronteiraRuleItemDTO, FronteiraRuleItemsDTO, FronteiraLineDTO, FronteiraUnchargedDTO } from '../../core/models/fronteira.model';

/**
 * Recorte por CFOP (CF-RN-24): o relatório vem inteiro e o bloco `cfopFilter` diz quais linhas casam.
 * Sem o bloco (sem filtro, ou backend que não o devolveu) nada é cortado.
 */
export function scopeLines(lines: readonly FronteiraLineDTO[], filter?: FronteiraCfopFilterDTO | null): FronteiraLineDTO[] {
  if (!filter) return [...lines];
  const wanted = new Set(filter.matchingLines);
  return lines.filter((line) => wanted.has(line.linha));
}

export function scopeUncharged(list: readonly FronteiraUnchargedDTO[], filter?: FronteiraCfopFilterDTO | null): FronteiraUnchargedDTO[] {
  if (!filter) return [...list];
  const wanted = new Set(filter.matchingUncharged);
  return list.filter((item) => wanted.has(item.documentId));
}

/** Rótulo da faixa de totais (CF-RN-26): "Notas com CFOP 6102, 6403". */
export function cfopBandTitle(cfops: readonly string[]): string {
  return `Notas com CFOP ${cfops.join(', ')}`;
}

/** Aviso das linhas sem XML (CF-RN-22); null quando não há nenhuma. */
export function withoutXmlMessage(count: number): string | null {
  if (count <= 0) return null;
  return count === 1
    ? '1 linha do extrato sem XML não entra no filtro de CFOP.'
    : `${count} linhas do extrato sem XML não entram no filtro de CFOP.`;
}

/** FR-CF-11: "CFOP 6102, 6403"; acima de 3, "CFOP 6102, 6403, 6910 +2" (a lista completa vai no tooltip). Sem CFOP, null. */
export function ruleCfopLabel(cfops: readonly string[] | null | undefined): string | null {
  if (!cfops?.length) return null;
  const shown = cfops.slice(0, 3).join(', ');
  const rest = cfops.length - 3;
  return rest > 0 ? `CFOP ${shown} +${rest}` : `CFOP ${shown}`;
}

/** Tooltip com a lista completa (só quando a rótulo resume). */
export function ruleCfopTitle(cfops: readonly string[] | null | undefined): string | null {
  return cfops && cfops.length > 3 ? `CFOP ${cfops.join(', ')}` : null;
}

/** Mensagens do campo de CFOP da regra (FR-CF 6.5): iguais às do filtro, com "na regra". */
export const ruleCfopDuplicateMessage = (value: string): string => `CFOP ${value} já está na regra.`;
export const ruleCfopLimitMessage = (max: number): string => `Limite de ${max} CFOPs na regra.`;

/** Campos do rascunho da regra que a busca de itens usa; mudar um deles deixa o resultado desatualizado. */
const RULE_CRITERIA_KEYS = ['kind', 'ncm', 'cest', 'codigoProduto', 'cnpjFornecedor', 'cfops', 'validFrom', 'validUntil', 'regiaoOrigem', 'fornecedorSimples'];

export function touchesRuleCriteria(patch: object): boolean {
  return Object.keys(patch).some((key) => RULE_CRITERIA_KEYS.includes(key));
}

/** "6910 → 2910"; nota retificada com CFOP trocado (FR-RV-05): "6102 → 2551" (o selo "retificado" vai ao lado). */
export function itemCfopPath(item: Pick<FronteiraRuleItemDTO, 'cfopFornecedor' | 'cfopEfetivo' | 'cfopEntrada' | 'cfopRetificado'>): string {
  const supplier = item.cfopFornecedor || '—';
  if (item.cfopRetificado) return `${supplier} → ${item.cfopEfetivo || item.cfopEntrada || '—'}`;
  return `${supplier} → ${item.cfopEntrada || '—'}`;
}

export const CFOP_RECTIFIED_BADGE = 'retificado';

/** Tooltip do selo "retificado" (FR-RV-04). */
export function cfopSwapTitle(supplier: string, rectified: string): string {
  return `O fornecedor emitiu ${supplier}; a nota foi retificada para ${rectified}. O cálculo parte de ${rectified}.`;
}

/** Tooltip do selo na nota: junta todas as trocas. */
export function cfopSwapsTitle(swaps: readonly FronteiraCfopSwapDTO[] | null | undefined): string | null {
  if (!swaps?.length) return null;
  return swaps.map((s) => cfopSwapTitle(s.fornecedor, s.retificado)).join(' ');
}

/** "CFOP 6102 → 2551, 6403" (FR-RV-04): o CFOP do fornecedor trocado pelo retificado; sem CFOP, null. */
export function noteCfopText(cfops: readonly string[] | null | undefined, swaps?: readonly FronteiraCfopSwapDTO[] | null): string | null {
  if (!cfops?.length) return null;
  const byOrigin = new Map<string, string[]>();
  for (const swap of swaps ?? []) byOrigin.set(swap.fornecedor, [...(byOrigin.get(swap.fornecedor) ?? []), swap.retificado]);
  const parts = cfops.map((c) => (byOrigin.has(c) ? `${c} → ${byOrigin.get(c)!.join(', ')}` : c));
  return `CFOP ${parts.join(', ')}`;
}

/** Cabeçalho do item: "CFOP 6102 → 2551" quando retificado; senão "CFOP 6102". */
export function itemHeaderCfop(item: Pick<FronteiraItemCalcDTO, 'cfop' | 'cfopEfetivo' | 'cfopRetificado'>): string {
  const supplier = item.cfop || '—';
  return item.cfopRetificado && item.cfopEfetivo ? `CFOP ${supplier} → ${item.cfopEfetivo}` : `CFOP ${supplier}`;
}

/** "entrada 2551 (retificado)"; com origem SUPPLIER (ou ausente) não acrescenta nada. */
export function itemEntryNote(item: Pick<FronteiraItemCalcDTO, 'cfopEntrada' | 'cfopOrigem' | 'cfopOrigemLabel'>): string | null {
  if (!item.cfopEntrada || !item.cfopOrigem || item.cfopOrigem === 'SUPPLIER') return null;
  const label = item.cfopOrigemLabel || (item.cfopOrigem === 'RECTIFIED' ? 'retificado' : 'regra do produto');
  return `entrada ${item.cfopEntrada} (${label})`;
}

/** Tooltip do chip de CFOP do mês com itens vindos de retificação (FR-RV-05). */
export function cfopCountRectifiedTitle(c: Pick<FronteiraCfopCountDTO, 'itensRetificados'>): string | null {
  const n = c.itensRetificados ?? 0;
  return n > 0 ? `${n} ${n === 1 ? 'item com este CFOP veio' : 'itens com este CFOP vieram'} de retificação` : null;
}

export function ruleItemsHeadline(result: Pick<FronteiraRuleItemsDTO, 'totalItens' | 'totalNotas'>, monthText: string): string {
  return `${result.totalItens} ${result.totalItens === 1 ? 'item' : 'itens'} em ${result.totalNotas} ${result.totalNotas === 1 ? 'nota' : 'notas'} de ${monthText} satisfazem estes critérios.`;
}

export function ruleItemsTotalPages(result: Pick<FronteiraRuleItemsDTO, 'totalItens' | 'size'>): number {
  return result.size > 0 ? Math.ceil(result.totalItens / result.size) : 0;
}
