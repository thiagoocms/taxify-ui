/**
 * Calculadora de IBS/CBS (spec 2026-11-28-calculadora-ibs-cbs, F-CA-01). Contrato de
 * `POST /reform/ibs-cbs-simulations` e de `ibsCbsSimulation` em `GET /reform/features`, conferido contra os DTOs do
 * backend (`IbsCbsSimulationDTO`, `IbsCbsSimulationRequestDTO`).
 *
 * **Nada aqui calcula** (CA-CA-11): alíquota, redução, valores, memória e avisos chegam prontos. Alíquotas e reduções
 * chegam em % com 4 casas (`0.9000` = 0,9%); valores com 2 casas; datas `AAAA-MM-DD`.
 */
import { IbsCbsRateStatus } from './ibs-cbs-rate.model';

export type IbsCbsSimulationOutcome = 'CALCULATED' | 'NOT_CALCULATED';
export type IbsCbsSimulationResultType = 'OFFICIAL' | 'REFERENCE';
export type IbsCbsSimulatedTax = 'CBS' | 'IBS_STATE' | 'IBS_MUNICIPAL';
export type ClassCodeSituation = 'NOT_INFORMED' | 'NO_TABLE' | 'UNKNOWN' | 'NOT_IN_FORCE' | 'IN_FORCE';
export type NcmSituation = 'NOT_INFORMED' | 'NOT_CHECKED' | 'UNKNOWN' | 'NOT_IN_FORCE' | 'IN_FORCE';
export type OfficialTableSituation = 'OK' | 'STALE' | 'NO_TABLE';

/** Corpo do POST: `classCode`, `ncm` e `operationDate` vão nulos quando vazios (pelo menos um dos dois códigos). */
export interface IbsCbsSimulationRequestDTO {
  year: number;
  amount: number;
  classCode: string | null;
  ncm: string | null;
  operationDate: string | null;
}

/** Motivo de não cálculo ou aviso: o `code` da lista fechada e o texto pronto em pt. */
export interface IbsCbsSimulationMessageDTO {
  code: string;
  text: string;
}

export interface IbsCbsSimulationRateDTO {
  year: number;
  status: IbsCbsRateStatus;
  cbsRate: number | null;
  ibsStateRate: number | null;
  ibsMunicipalRate: number | null;
  legalBasis: string | null;
  sourceUrl: string | null;
}

export interface IbsCbsSimulationClassificationDTO {
  situation: ClassCodeSituation;
  classCode: string | null;
  cst: string | null;
  cstDescription: string | null;
  description: string | null;
  validFrom: string | null;
  validTo: string | null;
  ibsReduction: number | null;
  cbsReduction: number | null;
  tableVersionLabel: string | null;
  tablePublishedOn: string | null;
  tableSourceUrl: string | null;
  tableSituation: OfficialTableSituation | null;
}

export interface IbsCbsSimulationNcmDTO {
  situation: NcmSituation;
  code: string | null;
  description: string | null;
  tableVersionLabel: string | null;
}

export interface IbsCbsSimulationTaxDTO {
  tax: IbsCbsSimulatedTax;
  base: number;
  nominalRate: number | null;
  reduction: number | null;
  effectiveRate: number | null;
  amount: number;
}

export interface IbsCbsSimulationTotalsDTO {
  cbsAmount: number;
  ibsStateAmount: number;
  ibsMunicipalAmount: number;
  ibsAmount: number;
  totalAmount: number;
}

/** Passo da memória de cálculo: `formula` e `value` já formatados no backend. */
export interface IbsCbsSimulationStepDTO {
  order: number;
  label: string;
  formula: string;
  value: string;
}

export interface IbsCbsSimulationDTO {
  year: number;
  amount: number;
  classCode: string | null;
  ncm: string | null;
  operationDate: string | null;
  outcome: IbsCbsSimulationOutcome;
  reasons: IbsCbsSimulationMessageDTO[];
  resultType: IbsCbsSimulationResultType | null;
  rate: IbsCbsSimulationRateDTO | null;
  classification: IbsCbsSimulationClassificationDTO | null;
  ncmInfo: IbsCbsSimulationNcmDTO | null;
  taxes: IbsCbsSimulationTaxDTO[];
  totals: IbsCbsSimulationTotalsDTO | null;
  calculationSteps: IbsCbsSimulationStepDTO[];
  warnings: IbsCbsSimulationMessageDTO[];
  /** ISO 8601 com o deslocamento de Recife. */
  calculatedAt: string | null;
}

/** Linha do ano que o 400 `date.required` devolve (campo `periods`, no topo do corpo do erro). */
export interface IbsCbsSimulationPeriodDTO {
  validFrom: string | null;
  validTo: string | null;
  cst: string | null;
  ibsReduction: number | null;
  cbsReduction: number | null;
}

/** Campos que `invalidField` pode apontar. */
export type IbsCbsSimulationField = 'year' | 'amount' | 'classCode' | 'ncm' | 'operationDate';

export const IBS_CBS_SIMULATION_ERRORS = {
  disabled: 'error.reform.simulation.disabled',
  yearInvalid: 'error.reform.simulation.year.invalid',
  amountInvalid: 'error.reform.simulation.amount.invalid',
  classCodeInvalid: 'error.reform.simulation.class.code.invalid',
  ncmInvalid: 'error.reform.simulation.ncm.invalid',
  dateInvalid: 'error.reform.simulation.date.invalid',
  codeRequired: 'error.reform.simulation.code.required',
  dateRequired: 'error.reform.simulation.date.required',
} as const;

/** Textos de reserva (seção 5), usados só quando a API não manda a `message`. */
export const IBS_CBS_SIMULATION_ERROR_MESSAGES: Record<string, string> = {
  [IBS_CBS_SIMULATION_ERRORS.disabled]: 'Recurso não encontrado.',
  [IBS_CBS_SIMULATION_ERRORS.yearInvalid]: 'Ano inválido. Use de 2026 a 2040.',
  [IBS_CBS_SIMULATION_ERRORS.amountInvalid]: 'Valor inválido: use um valor maior que zero, com até 2 casas decimais.',
  [IBS_CBS_SIMULATION_ERRORS.classCodeInvalid]: 'cClassTrib inválido: informe 6 dígitos.',
  [IBS_CBS_SIMULATION_ERRORS.ncmInvalid]: 'NCM inválido: informe 8 dígitos.',
  [IBS_CBS_SIMULATION_ERRORS.dateInvalid]: 'Data inválida: use uma data do ano escolhido.',
  [IBS_CBS_SIMULATION_ERRORS.codeRequired]: 'Informe o cClassTrib ou o NCM.',
  [IBS_CBS_SIMULATION_ERRORS.dateRequired]: 'Este cClassTrib muda dentro do ano. Informe a data da operação.',
};

export const IBS_CBS_SIMULATION_LIMITS = {
  minYear: 2026,
  maxYear: 2040,
  classCodeLength: 6,
  ncmLength: 8,
  /** 9.999.999.999,99: 12 dígitos. */
  amountMaxDigits: 12,
} as const;

export const IBS_CBS_TAX_LABELS: Record<IbsCbsSimulatedTax, string> = {
  CBS: 'CBS',
  IBS_STATE: 'IBS estadual (UF)',
  IBS_MUNICIPAL: 'IBS municipal',
};

export const IBS_CBS_RESULT_TYPE_LABELS: Record<IbsCbsSimulationResultType, string> = {
  OFFICIAL: 'Oficial',
  REFERENCE: 'Referência',
};

export const IBS_CBS_RESULT_TYPE_HINTS: Record<IbsCbsSimulationResultType, string> = {
  OFFICIAL: 'Alíquotas do ano com ato oficial publicado (status Lei).',
  REFERENCE: 'Alíquotas do ano ainda sem lei (pendente ou estimativa): número de referência, não oficial.',
};

export const CLASS_CODE_SITUATION_LABELS: Record<ClassCodeSituation, string> = {
  NOT_INFORMED: 'Não informado (tributação integral)',
  NO_TABLE: 'Tabela oficial não carregada',
  UNKNOWN: 'Código não encontrado na tabela',
  NOT_IN_FORCE: 'Fora de vigência',
  IN_FORCE: 'Vigente',
};

export const NCM_SITUATION_LABELS: Record<NcmSituation, string> = {
  NOT_INFORMED: 'Não informado',
  NOT_CHECKED: 'Não conferido (tabela de NCM indisponível)',
  UNKNOWN: 'Não encontrado na tabela',
  NOT_IN_FORCE: 'Fora de vigência',
  IN_FORCE: 'Vigente',
};

export const TABLE_SITUATION_LABELS: Record<OfficialTableSituation, string> = {
  OK: 'Atualizada',
  STALE: 'Desatualizada',
  NO_TABLE: 'Sem tabela',
};

/** Texto de reserva quando o backend manda um motivo sem `text`. */
export const IBS_CBS_REASON_FALLBACK = 'Não foi possível calcular esta simulação.';
