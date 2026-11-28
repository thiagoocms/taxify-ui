/** Regras do filtro de CFOP (CF-RN-01 a 04, 30 e 33), iguais nas telas de Notas fiscais e Fronteira. */

export const CFOP_MAX_ITEMS = 20;

/** CF-RN-01: só dígitos ("1.102" → "1102"). */
export function normalizeCfop(raw: string): string {
  return (raw ?? '').replace(/\D/g, '');
}

/** CF-RN-02: exatamente 4 dígitos; devolve o texto do erro ou null. */
export function validateCfop(value: string): string | null {
  return /^\d{4}$/.test(value) ? null : 'CFOP inválido: informe 4 dígitos.';
}

export const cfopDuplicateMessage = (value: string): string => `CFOP ${value} já está no filtro.`;

export const cfopLimitMessage = (max: number): string => `Limite de ${max} CFOPs no filtro.`;

/**
 * CF-RN-33: lê `?cfops=` descartando em silêncio o que é inválido ou repetido, mantendo no máximo os
 * {@link CFOP_MAX_ITEMS} primeiros válidos e a ordem da URL.
 */
export function parseCfopsParam(raw: string | null | undefined): string[] {
  const result: string[] = [];
  for (const part of (raw ?? '').split(',')) {
    const value = normalizeCfop(part);
    if (validateCfop(value) === null && !result.includes(value)) {
      result.push(value);
      if (result.length === CFOP_MAX_ITEMS) break;
    }
  }
  return result;
}

/** CF-RN-30: "1102,5102"; sem CFOP, null (o parâmetro sai da URL). */
export function cfopsToParam(cfops: readonly string[]): string | null {
  return cfops.length ? cfops.join(',') : null;
}
