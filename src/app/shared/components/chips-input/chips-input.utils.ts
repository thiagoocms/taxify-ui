/** Funções puras do chips-input (regras de entrada e de exibição), testadas à parte do componente. */

export interface ChipSuggestion {
  value: string;
  label?: string;
}

export type ChipRejectReason = 'invalid' | 'duplicate' | 'limit';

export interface ChipRejection {
  raw: string;
  value: string;
  reason: ChipRejectReason;
  message: string;
}

export const DEFAULT_SEPARATORS: readonly string[] = [',', ';', ' ', '\n', '\t'];

export const defaultNormalize = (raw: string): string => raw.trim();

/** Padrão: aceita qualquer valor não vazio. */
export const defaultValidate = (value: string): string | null => (value === '' ? 'Valor inválido.' : null);

export const defaultDuplicateMessage = (value: string): string => `${value} já foi adicionado.`;

export const defaultLimitMessage = (max: number): string => `Limite de ${max} itens.`;

/** Texto sem acento e em minúsculas, para comparar sugestões. */
export function foldText(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** Quebra o texto colado pelos separadores; descarta partes vazias. */
export function splitBySeparators(text: string, separators: readonly string[]): string[] {
  if (separators.length === 0) return text.trim() === '' ? [] : [text];
  const parts: string[] = [];
  let current = '';
  for (const ch of text) {
    if (separators.includes(ch)) {
      parts.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  parts.push(current);
  return parts.map((p) => p.trim()).filter((p) => p !== '');
}

export function hasSeparator(text: string, separators: readonly string[]): boolean {
  return [...text.trim()].some((ch) => separators.includes(ch));
}

export interface AttemptConfig {
  normalize: (raw: string) => string;
  validate: (value: string) => string | null;
  maxItems: number | null;
  allowDuplicates: boolean;
  duplicateMessage: (value: string) => string;
  limitMessage: (max: number) => string;
}

export type AttemptResult = { ok: true; value: string } | ({ ok: false } & ChipRejection);

/** CI-RN-04: normaliza, valida, checa duplicado e, por fim, o limite. */
export function attemptAdd(raw: string, current: readonly string[], config: AttemptConfig): AttemptResult {
  const value = config.normalize(raw);
  const invalid = config.validate(value);
  if (invalid !== null) return { ok: false, raw, value, reason: 'invalid', message: invalid };
  if (!config.allowDuplicates && current.includes(value)) {
    return { ok: false, raw, value, reason: 'duplicate', message: config.duplicateMessage(value) };
  }
  if (config.maxItems !== null && current.length >= config.maxItems) {
    return { ok: false, raw, value, reason: 'limit', message: config.limitMessage(config.maxItems) };
  }
  return { ok: true, value };
}

const REASON_LABEL: Record<ChipRejectReason, string> = {
  invalid: 'inválido',
  duplicate: 'já adicionado',
  limit: 'limite atingido',
};

/** CI-RN-05: "2 valores não entraram: 11 (inválido), 1102 (já adicionado)". */
export function summarizeRejections(rejections: readonly ChipRejection[]): string {
  const n = rejections.length;
  const head = n === 1 ? '1 valor não entrou' : `${n} valores não entraram`;
  const items = rejections.map((r) => `${r.value || r.raw} (${REASON_LABEL[r.reason]})`).join(', ');
  return `${head}: ${items}`;
}

/** CI-RN-12: "3 de 20" a partir de 1 chip. */
export function counterText(count: number, maxItems: number | null): string | null {
  return maxItems !== null && count >= 1 ? `${count} de ${maxItems}` : null;
}

/** CI-RN-21: contém o termo em value ou label, sem maiúscula nem acento. */
export function filterStaticSuggestions(list: readonly ChipSuggestion[], term: string): ChipSuggestion[] {
  const needle = foldText(term.trim());
  return list.filter((s) => foldText(s.value).includes(needle) || foldText(s.label ?? '').includes(needle));
}

/** CI-RN-22: tira as sugestões já adicionadas e limita a quantidade. */
export function visibleSuggestions(
  options: readonly ChipSuggestion[],
  current: readonly string[],
  normalize: (raw: string) => string,
  allowDuplicates: boolean,
  max: number,
): ChipSuggestion[] {
  const base = allowDuplicates ? options : options.filter((o) => !current.includes(normalize(o.value)));
  return base.slice(0, max);
}
