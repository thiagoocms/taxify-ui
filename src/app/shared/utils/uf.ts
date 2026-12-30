/** Filtro por UF do fornecedor (Fronteira): as 27 siglas, normalização e `?ufs=` na URL, no molde do CFOP. */

export const UF_LIST: readonly string[] = [
  'AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR',
  'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO',
];

export const UF_MAX_ITEMS = UF_LIST.length;

/** Tira espaços e põe em maiúsculas ("mg" -> "MG"). */
export function normalizeUf(raw: string): string {
  return (raw ?? '').trim().toUpperCase();
}

/** Sigla de estado válida; devolve o texto do erro ou null. */
export function validateUf(value: string): string | null {
  return UF_LIST.includes(value) ? null : `UF ${value} inválida: use a sigla do estado (ex.: MG).`;
}

export const ufDuplicateMessage = (value: string): string => `UF ${value} já está no filtro.`;
export const ruleUfDuplicateMessage = (value: string): string => `UF ${value} já está na regra.`;
export const ufLimitMessage = (max: number): string => `Limite de ${max} UFs no filtro.`;
export const ruleUfLimitMessage = (max: number): string => `Limite de ${max} UFs na regra.`;

/** Lê `?ufs=MG,RN` descartando em silêncio o que é inválido ou repetido (valor desconhecido usa o padrão: sem UF). */
export function parseUfsParam(raw: string | null | undefined): string[] {
  const result: string[] = [];
  for (const part of (raw ?? '').split(',')) {
    const value = normalizeUf(part);
    if (validateUf(value) === null && !result.includes(value)) {
      result.push(value);
    }
  }
  return result;
}

/** "MG,RN"; sem UF, null (o parâmetro sai da URL). */
export function ufsToParam(ufs: readonly string[]): string | null {
  return ufs.length ? ufs.join(',') : null;
}
