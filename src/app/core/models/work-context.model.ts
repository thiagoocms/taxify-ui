/**
 * Contexto de trabalho: a empresa e o período que acompanham o usuário entre as telas (CTX-RN-01 a 04).
 * Só navegação: nada disto vai para o servidor.
 */

/** sessionStorage da aba: `{ v, userId, tenantId, company, period }`. */
export const WORK_CONTEXT_KEY = 'taxify_work_context';
/** Memória antiga (só a empresa, com o DTO inteiro): migrada na primeira leitura e apagada (CTX-RN-05). */
export const LEGACY_COMPANY_KEY = 'taxify_current_company';
export const WORK_CONTEXT_VERSION = 1;

/** O mínimo da empresa: rótulo "NOME - CNPJ" do autocomplete e aceite da Fronteira (CTX-RN-03). */
export interface WorkCompany {
  id: string;
  name: string;
  documentNumber: string;
  uf: string | null;
}

export type PeriodPreset = 'current-month' | 'last-month' | 'last-90' | 'all';

/** Os presets ficam relativos e são resolvidos na leitura, com a data de hoje do navegador (CTX-RN-04). */
export type WorkPeriod =
  | { kind: 'preset'; preset: PeriodPreset }
  | { kind: 'range'; from: string; to: string }
  | { kind: 'month'; month: string };

export interface StoredWorkContext {
  v: number;
  userId: string;
  tenantId: string;
  company: WorkCompany | null;
  period: WorkPeriod | null;
}
