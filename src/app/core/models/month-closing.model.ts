import { TaxRegime } from './tax-assessment.model';

/**
 * Fechamento do mês, fase 1 (spec 2026-11-30-fechamento-mes-etapas-4-a-6 e contrato f1). Dinheiro e percentual chegam
 * como texto decimal; a tela só formata (nenhuma regra fiscal é calculada aqui).
 */

export const MONTH_CLOSING_FEATURE_KEY = 'taxify.fiscal.month-closing-board';

export type ObligationStatus = 'OVERDUE' | 'DUE_SOON' | 'PENDING' | 'DONE' | 'NOT_APPLICABLE' | 'NO_DEADLINE' | 'PAID_AT_SOURCE';
/** Ordem canônica (filtro, cartões e legenda). */
export const OBLIGATION_STATUS_ORDER: readonly ObligationStatus[] = [
  'OVERDUE',
  'DUE_SOON',
  'PENDING',
  'NO_DEADLINE',
  'PAID_AT_SOURCE',
  'DONE',
  'NOT_APPLICABLE',
];

export type ObligationKind = 'DECLARATION' | 'PAYMENT';

/** O que o usuário grava (`PENDING` apaga a marcação). */
export type MarkStatus = 'DONE' | 'NOT_APPLICABLE' | 'PENDING';

export interface BoardSummaryDTO {
  companies: number;
  overdue: number;
  dueSoon: number;
  pending: number;
  done: number;
  notApplicable: number;
  noDeadline: number;
  paidAtSource: number;
}

export interface BoardObligationDTO {
  code: string;
  name: string;
  kind: ObligationKind;
  dueDate: string | null;
  status: ObligationStatus;
  amount: string | null;
  markedBy: string | null;
  markedAt: string | null;
  version: number | null;
}

export interface BoardRowDTO {
  companyId: string;
  name: string;
  document: string;
  taxRegime: TaxRegime | null;
  alerts: string[];
  closingStatus: string;
  estimatedTotalTaxes: string | null;
  obligations: BoardObligationDTO[];
}

export interface BoardDTO {
  competence: string;
  holidaysLoaded: boolean;
  summary: BoardSummaryDTO;
  page: number;
  size: number;
  totalElements: number;
  content: BoardRowDTO[];
}

export interface SheetObligationDTO extends BoardObligationDTO {
  sourceReference: string | null;
  sourceUrl: string | null;
  revenueCode: string | null;
  dueRuleText: string | null;
  doneAt: string | null;
  notes: string | null;
}

export interface BlockLineDTO {
  description: string;
  base?: string | null;
  rate?: string | null;
  amount?: string | null;
  memo?: string | null;
  dueDate?: string | null;
}

export interface BlockDTO {
  /** ASSESSMENT, RETENTIONS ou EFISCO_EXTRACT. */
  origin: string;
  label: string;
  lines: BlockLineDTO[];
  warnings: string[];
}

export interface SheetBlocksDTO {
  simples: BlockDTO | null;
  retentions: BlockDTO | null;
  presumido: BlockDTO | null;
  fronteira: BlockDTO | null;
}

export interface SheetDTO {
  competence: string;
  holidaysLoaded: boolean;
  holidaysWarning: string | null;
  companyId: string;
  name: string;
  document: string;
  taxRegime: TaxRegime | null;
  alerts: string[];
  closingStatus: string;
  estimatedTotalTaxes: string | null;
  obligations: SheetObligationDTO[];
  blocks: SheetBlocksDTO;
}

export interface MarkRequestDTO {
  status: MarkStatus;
  amount: string | null;
  doneAt: string | null;
  notes: string | null;
  version: number | null;
}

/** Filtros do painel (a página começa em 0, como na API). */
export interface BoardFilter {
  status: ObligationStatus[];
  obligationCode: string[];
  regime: TaxRegime[];
  search: string;
  page: number;
}

export const BOARD_PAGE_SIZE = 20;
export const NOTES_MAX = 500;

export const MONTH_CLOSING_ERRORS = {
  featureNotAvailable: 'error.feature.not.available',
  competenceInvalid: 'error.obligation.competence.invalid',
  competenceFuture: 'error.obligation.competence.future',
  statusInvalid: 'error.obligation.status.invalid',
  amountInvalid: 'error.obligation.amount.invalid',
  doneDateInvalid: 'error.obligation.done.date.invalid',
  notesInvalid: 'error.obligation.notes.invalid',
  notApplicable: 'error.obligation.not.applicable',
  typeNotFound: 'error.obligation.type.not.found',
  companyNotFound: 'error.Company.not.found',
  conflict: 'error.obligation.conflict',
} as const;

/** Textos de reserva (a `message` da API vence quando vier). */
export const MONTH_CLOSING_ERROR_FALLBACKS: Record<string, string> = {
  [MONTH_CLOSING_ERRORS.featureNotAvailable]: 'O fechamento do mês não está disponível para o seu escritório.',
  [MONTH_CLOSING_ERRORS.competenceInvalid]: 'Competência inválida: use AAAA-MM.',
  [MONTH_CLOSING_ERRORS.competenceFuture]: 'Não é possível marcar uma obrigação de competência futura.',
  [MONTH_CLOSING_ERRORS.statusInvalid]: 'Situação inválida para a obrigação.',
  [MONTH_CLOSING_ERRORS.amountInvalid]: 'Valor inválido: informe um número maior ou igual a zero, com até 2 casas.',
  [MONTH_CLOSING_ERRORS.doneDateInvalid]: 'Data inválida: informe uma data que não seja futura.',
  [MONTH_CLOSING_ERRORS.notesInvalid]: `Observação inválida: no máximo ${NOTES_MAX} caracteres.`,
  [MONTH_CLOSING_ERRORS.notApplicable]: 'Esta obrigação não se aplica à empresa nesta competência.',
  [MONTH_CLOSING_ERRORS.typeNotFound]: 'Obrigação não encontrada.',
  [MONTH_CLOSING_ERRORS.companyNotFound]: 'Empresa não encontrada na sua carteira.',
  [MONTH_CLOSING_ERRORS.conflict]: 'A obrigação foi alterada por outra pessoa. Recarregamos os dados: confira e tente de novo.',
};

/** Avisos fixos da tela (não vêm da API). */
export const MONTH_CLOSING_DISCLAIMER = 'Os prazos são apoio; confira no portal oficial.';
export const PREVIEW_DISCLAIMER =
  'Valores em prévia pelas notas: não consideram ST/monofásico, fator R, NFS-e na receita nem receita sem nota. Confira antes de digitar no portal oficial.';
export const HOLIDAYS_NOT_LOADED_TEXT = 'Feriados não cadastrados para o ano do prazo: o prazo considera só fim de semana.';
