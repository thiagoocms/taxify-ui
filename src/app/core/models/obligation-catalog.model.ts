import { TaxRegime } from './tax-assessment.model';
import { ObligationKind } from './month-closing.model';

/** Catálogo de obrigações, ajuste por empresa e feriados (contrato f1, seções 4 e 5). */

export type Periodicity = 'MONTHLY' | 'QUARTERLY' | 'ANNUAL';
export type DueRule = 'FIXED_DAY' | 'LAST_BUSINESS_DAY' | 'FROM_SOURCE';
export type NonBusinessDayRule = 'NEXT' | 'PREVIOUS' | 'NONE';
export type DefaultMode = 'AUTO' | 'OPT_IN';
export type ObligationTypeStatus = 'DRAFT' | 'CONFIRMED' | 'RETIRED';
export type SettingMode = 'ALWAYS' | 'NEVER';
export type HolidayScope = 'NATIONAL' | 'UF' | 'CITY';

export const KIND_LABELS: Record<ObligationKind, string> = { DECLARATION: 'Declaração', PAYMENT: 'Pagamento' };
export const PERIODICITY_LABELS: Record<Periodicity, string> = { MONTHLY: 'Mensal', QUARTERLY: 'Trimestral', ANNUAL: 'Anual' };
export const DUE_RULE_LABELS: Record<DueRule, string> = {
  FIXED_DAY: 'Dia fixo',
  LAST_BUSINESS_DAY: 'Último dia útil',
  FROM_SOURCE: 'Vem do dado (extrato do e-Fisco)',
};
export const NON_BUSINESS_LABELS: Record<NonBusinessDayRule, string> = {
  NEXT: 'Próximo dia útil',
  PREVIOUS: 'Dia útil anterior',
  NONE: 'Não ajusta',
};
export const DEFAULT_MODE_LABELS: Record<DefaultMode, string> = {
  AUTO: 'Automática (segue o cadastro)',
  OPT_IN: 'Só com ajuste por empresa',
};
export const TYPE_STATUS_LABELS: Record<ObligationTypeStatus, string> = {
  DRAFT: 'Rascunho',
  CONFIRMED: 'Confirmada',
  RETIRED: 'Encerrada',
};
export const SETTING_MODE_LABELS: Record<SettingMode, string> = { ALWAYS: 'Sempre se aplica', NEVER: 'Nunca se aplica' };
export const HOLIDAY_SCOPE_LABELS: Record<HolidayScope, string> = { NATIONAL: 'Nacional', UF: 'Estadual', CITY: 'Municipal' };

export interface ObligationTypeDTO {
  id?: string;
  code: string;
  version?: number;
  name: string;
  kind: ObligationKind;
  periodicity: Periodicity;
  annualMonth: number | null;
  dueRule: DueRule;
  dueDay: number | null;
  dueMonthOffset: number | null;
  nonBusinessDayRule: NonBusinessDayRule | null;
  regimes: TaxRegime[];
  uf: string | null;
  cityCode: string | null;
  requiresStateRegistrationUf: string | null;
  defaultMode: DefaultMode;
  revenueCode: string | null;
  sourceReference: string;
  sourceUrl: string | null;
  validFrom: string;
  validTo: string | null;
  status?: ObligationTypeStatus;
  confirmedBy?: string | null;
  confirmedAt?: string | null;
}

export interface ObligationSettingDTO {
  obligationCode: string;
  mode: SettingMode;
  fromCompetence: string;
}

export interface ObligationSettingSaveDTO {
  obligationCode: string;
  mode: SettingMode | null;
  fromCompetence?: string;
}

export interface HolidayDTO {
  id: string;
  date: string;
  scope: HolidayScope;
  uf: string | null;
  cityCode: string | null;
  name: string;
  sourceReference: string | null;
}

export interface HolidaySaveDTO {
  date: string;
  scope: HolidayScope;
  uf: string | null;
  cityCode: string | null;
  name: string;
  sourceReference: string | null;
}

export const CATALOG_ERRORS = {
  typeInvalid: 'error.obligation.type.invalid',
  sourceRequired: 'error.obligation.type.source.required',
  overlap: 'error.obligation.type.overlap',
  codeExists: 'error.obligation.type.code.exists',
  notDraft: 'error.obligation.type.not.draft',
  newerExists: 'error.obligation.type.newer.exists',
  holidayInvalid: 'error.obligation.holiday.invalid',
  holidayYearInvalid: 'error.obligation.holiday.year.invalid',
  holidayNotFound: 'error.obligation.holiday.not.found',
  holidayDuplicate: 'error.obligation.holiday.duplicate',
} as const;

export const CATALOG_ERROR_FALLBACKS: Record<string, string> = {
  [CATALOG_ERRORS.typeInvalid]: 'Dados da obrigação inválidos: confira os campos.',
  [CATALOG_ERRORS.sourceRequired]: 'Informe a fonte (norma e artigo) da obrigação.',
  [CATALOG_ERRORS.overlap]: 'Já existe uma versão confirmada desta obrigação para essa vigência.',
  [CATALOG_ERRORS.codeExists]: 'Já existe uma obrigação com este código.',
  [CATALOG_ERRORS.notDraft]: 'Só um rascunho pode ser confirmado.',
  [CATALOG_ERRORS.newerExists]: 'Já existe uma versão mais nova desta obrigação.',
  [CATALOG_ERRORS.holidayInvalid]: 'Feriado inválido: confira a data, o escopo e a UF ou o município.',
  [CATALOG_ERRORS.holidayYearInvalid]: 'Ano inválido.',
  [CATALOG_ERRORS.holidayNotFound]: 'Feriado não encontrado.',
  [CATALOG_ERRORS.holidayDuplicate]: 'Este feriado já está cadastrado.',
};
