import {
  DUE_RULE_LABELS,
  NON_BUSINESS_LABELS,
  ObligationTypeDTO,
  ObligationTypeStatus,
  PERIODICITY_LABELS,
} from '../../../core/models/obligation-catalog.model';
import { TaxRegime } from '../../../core/models/tax-assessment.model';

/** Regras de exibição e montagem do catálogo de obrigações (console da plataforma): funções puras. */

export type StatusFilter = ObligationTypeStatus | 'ALL';

const STATUS_TONE: Record<ObligationTypeStatus, string> = { DRAFT: 'warn', CONFIRMED: 'ok', RETIRED: '' };

export function typeStatusBadge(status: ObligationTypeStatus | undefined): string {
  return status ? STATUS_TONE[status] : '';
}

/** Regra do prazo em texto, só com o que o cadastro informou (o código não traz prazo fixo). */
export function dueRuleSummary(type: Pick<ObligationTypeDTO, 'dueRule' | 'dueDay' | 'dueMonthOffset' | 'nonBusinessDayRule' | 'periodicity' | 'annualMonth'>): string {
  const parts: string[] = [];
  const offset = type.dueMonthOffset;
  const when = offset == null ? '' : offset === 0 ? ' do próprio mês' : offset === 1 ? ' do mês seguinte' : ` (${offset} meses depois)`;
  if (type.dueRule === 'FIXED_DAY') {
    parts.push(`Dia ${type.dueDay ?? '?'}${when}`);
    if (type.nonBusinessDayRule) parts.push(`dia não útil: ${NON_BUSINESS_LABELS[type.nonBusinessDayRule].toLowerCase()}`);
  } else if (type.dueRule === 'LAST_BUSINESS_DAY') {
    parts.push(`Último dia útil${when}`);
  } else {
    parts.push(DUE_RULE_LABELS.FROM_SOURCE);
  }
  parts.push(PERIODICITY_LABELS[type.periodicity].toLowerCase() + (type.periodicity === 'ANNUAL' && type.annualMonth ? ` (mês ${type.annualMonth})` : ''));
  return parts.join('; ');
}

/** "2026-01-01" → "01/2026"; vazio → "—". */
export function competenceOf(date: string | null | undefined): string {
  const match = /^(\d{4})-(\d{2})/.exec(date ?? '');
  return match ? `${match[2]}/${match[1]}` : '—';
}

export function validityText(type: Pick<ObligationTypeDTO, 'validFrom' | 'validTo'>): string {
  return type.validTo ? `${competenceOf(type.validFrom)} a ${competenceOf(type.validTo)}` : `desde ${competenceOf(type.validFrom)}`;
}

/** Ordem da lista: código, versão mais nova primeiro. */
export function sortTypes(types: ObligationTypeDTO[]): ObligationTypeDTO[] {
  return [...types].sort((a, b) => a.code.localeCompare(b.code) || (b.version ?? 0) - (a.version ?? 0));
}

export function filterByStatus(types: ObligationTypeDTO[], filter: StatusFilter): ObligationTypeDTO[] {
  return filter === 'ALL' ? types : types.filter((type) => type.status === filter);
}

/** Maior versão de cada código (só ela pode ser editada: confirmada gera a próxima versão). */
export function latestVersions(types: ObligationTypeDTO[]): Map<string, number> {
  const latest = new Map<string, number>();
  for (const type of types) latest.set(type.code, Math.max(latest.get(type.code) ?? 0, type.version ?? 0));
  return latest;
}

export function canEdit(type: ObligationTypeDTO, latest: Map<string, number>): boolean {
  if (type.status === 'DRAFT') return true;
  return type.status === 'CONFIRMED' && (type.version ?? 0) >= (latest.get(type.code) ?? 0);
}

export function canConfirm(type: ObligationTypeDTO): boolean {
  return type.status === 'DRAFT';
}

// ---------------------------------------------------------------- Formulário

export interface ObligationTypeForm {
  code: string;
  name: string;
  kind: ObligationTypeDTO['kind'];
  periodicity: ObligationTypeDTO['periodicity'];
  annualMonth: string;
  dueRule: ObligationTypeDTO['dueRule'];
  dueDay: string;
  dueMonthOffset: string;
  nonBusinessDayRule: string;
  regimes: TaxRegime[];
  uf: string;
  cityCode: string;
  requiresStateRegistrationUf: string;
  defaultMode: ObligationTypeDTO['defaultMode'];
  revenueCode: string;
  sourceReference: string;
  sourceUrl: string;
  validFrom: string;
  validTo: string;
}

export type FormErrors = Partial<Record<keyof ObligationTypeForm, string>>;

export const EMPTY_TYPE_FORM: ObligationTypeForm = {
  code: '',
  name: '',
  kind: 'DECLARATION',
  periodicity: 'MONTHLY',
  annualMonth: '',
  dueRule: 'FIXED_DAY',
  dueDay: '',
  dueMonthOffset: '1',
  nonBusinessDayRule: 'NEXT',
  regimes: [],
  uf: '',
  cityCode: '',
  requiresStateRegistrationUf: '',
  defaultMode: 'AUTO',
  revenueCode: '',
  sourceReference: '',
  sourceUrl: '',
  validFrom: '',
  validTo: '',
};

/** Competência do campo mês ("2026-01") → primeiro dia ("2026-01-01"); vazio → null. */
export function monthToDate(month: string): string | null {
  return /^\d{4}-\d{2}$/.test(month) ? `${month}-01` : null;
}

export function formFromType(type: ObligationTypeDTO): ObligationTypeForm {
  return {
    code: type.code,
    name: type.name,
    kind: type.kind,
    periodicity: type.periodicity,
    annualMonth: type.annualMonth != null ? String(type.annualMonth) : '',
    dueRule: type.dueRule,
    dueDay: type.dueDay != null ? String(type.dueDay) : '',
    dueMonthOffset: type.dueMonthOffset != null ? String(type.dueMonthOffset) : '',
    nonBusinessDayRule: type.nonBusinessDayRule ?? '',
    regimes: [...type.regimes],
    uf: type.uf ?? '',
    cityCode: type.cityCode ?? '',
    requiresStateRegistrationUf: type.requiresStateRegistrationUf ?? '',
    defaultMode: type.defaultMode,
    revenueCode: type.revenueCode ?? '',
    sourceReference: type.sourceReference,
    sourceUrl: type.sourceUrl ?? '',
    validFrom: type.validFrom?.slice(0, 7) ?? '',
    validTo: type.validTo?.slice(0, 7) ?? '',
  };
}

function intOrNull(text: string): number | null {
  const trimmed = text.trim();
  return /^\d+$/.test(trimmed) ? Number(trimmed) : null;
}

function textOrNull(text: string): string | null {
  const trimmed = text.trim();
  return trimmed ? trimmed : null;
}

/** Erros que o formulário acusa antes de enviar; o backend continua a validar tudo. */
export function validateTypeForm(form: ObligationTypeForm): FormErrors {
  const errors: FormErrors = {};
  if (!/^[A-Z0-9_]{2,40}$/.test(form.code.trim().toUpperCase())) errors.code = 'Use de 2 a 40 letras, números ou _ (ex.: PGDAS_D).';
  if (!form.name.trim()) errors.name = 'Informe o nome.';
  if (!form.sourceReference.trim()) errors.sourceReference = 'Informe a fonte (norma e artigo).';
  if (!monthToDate(form.validFrom)) errors.validFrom = 'Informe o mês em que passa a valer.';
  if (form.validTo && !monthToDate(form.validTo)) errors.validTo = 'Mês inválido.';
  if (form.validTo && form.validFrom && form.validTo < form.validFrom) errors.validTo = 'O fim não pode ser antes do início.';
  if (form.dueRule === 'FIXED_DAY') {
    const day = intOrNull(form.dueDay);
    if (day == null || day < 1 || day > 31) errors.dueDay = 'Informe o dia do prazo (1 a 31).';
  }
  if (form.dueRule !== 'FROM_SOURCE' && intOrNull(form.dueMonthOffset) == null) errors.dueMonthOffset = 'Informe quantos meses depois (0 = no próprio mês).';
  if (form.periodicity === 'ANNUAL') {
    const month = intOrNull(form.annualMonth);
    if (month == null || month < 1 || month > 12) errors.annualMonth = 'Informe o mês do ano (1 a 12).';
  }
  if (form.sourceUrl.trim() && !/^https?:\/\//i.test(form.sourceUrl.trim())) errors.sourceUrl = 'Use um endereço http(s).';
  if (form.uf.trim() && !/^[A-Za-z]{2}$/.test(form.uf.trim())) errors.uf = 'Use a sigla da UF (2 letras).';
  if (form.requiresStateRegistrationUf.trim() && !/^[A-Za-z]{2}$/.test(form.requiresStateRegistrationUf.trim())) {
    errors.requiresStateRegistrationUf = 'Use a sigla da UF (2 letras).';
  }
  if (form.cityCode.trim() && !/^\d{7}$/.test(form.cityCode.trim())) errors.cityCode = 'Código IBGE com 7 dígitos.';
  return errors;
}

/** Corpo do POST/PUT. Campos que a regra não usa saem nulos (o backend recusa sobra). */
export function buildTypeBody(form: ObligationTypeForm): ObligationTypeDTO {
  const fixed = form.dueRule === 'FIXED_DAY';
  return {
    code: form.code.trim().toUpperCase(),
    name: form.name.trim(),
    kind: form.kind,
    periodicity: form.periodicity,
    annualMonth: form.periodicity === 'ANNUAL' ? intOrNull(form.annualMonth) : null,
    dueRule: form.dueRule,
    dueDay: fixed ? intOrNull(form.dueDay) : null,
    dueMonthOffset: form.dueRule === 'FROM_SOURCE' ? null : intOrNull(form.dueMonthOffset),
    nonBusinessDayRule: fixed ? ((textOrNull(form.nonBusinessDayRule) as ObligationTypeDTO['nonBusinessDayRule']) ?? 'NEXT') : null,
    regimes: [...form.regimes],
    uf: textOrNull(form.uf)?.toUpperCase() ?? null,
    cityCode: textOrNull(form.cityCode),
    requiresStateRegistrationUf: textOrNull(form.requiresStateRegistrationUf)?.toUpperCase() ?? null,
    defaultMode: form.defaultMode,
    revenueCode: textOrNull(form.revenueCode),
    sourceReference: form.sourceReference.trim(),
    sourceUrl: textOrNull(form.sourceUrl),
    validFrom: monthToDate(form.validFrom) ?? '',
    validTo: monthToDate(form.validTo),
  };
}
