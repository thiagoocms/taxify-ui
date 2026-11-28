import { FronteiraCfopFilterDTO, FronteiraLineDTO, FronteiraUnchargedDTO } from '../../core/models/fronteira.model';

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
