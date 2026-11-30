import { HOLIDAY_SCOPE_LABELS, HolidayDTO, HolidaySaveDTO, HolidayScope } from '../../../core/models/obligation-catalog.model';

/** Regras de exibição e montagem dos feriados (console da plataforma): funções puras. */

export interface HolidayForm {
  date: string;
  scope: HolidayScope;
  uf: string;
  cityCode: string;
  name: string;
  sourceReference: string;
}

export type HolidayFormErrors = Partial<Record<keyof HolidayForm, string>>;

export const EMPTY_HOLIDAY_FORM: HolidayForm = { date: '', scope: 'NATIONAL', uf: '', cityCode: '', name: '', sourceReference: '' };

/** "Nacional", "Estadual (PE)", "Municipal (2611606)". */
export function scopeText(holiday: Pick<HolidayDTO, 'scope' | 'uf' | 'cityCode'>): string {
  const label = HOLIDAY_SCOPE_LABELS[holiday.scope] ?? holiday.scope;
  if (holiday.scope === 'UF' && holiday.uf) return `${label} (${holiday.uf})`;
  if (holiday.scope === 'CITY' && holiday.cityCode) return `${label} (${holiday.cityCode})`;
  return label;
}

export function sortHolidays(holidays: HolidayDTO[]): HolidayDTO[] {
  return [...holidays].sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}

/** Aviso do ano sem feriado: o prazo considera só o fim de semana (a mesma frase do painel). */
export function emptyYearText(year: number): string {
  return `Nenhum feriado cadastrado em ${year}: os prazos desse ano consideram só fim de semana.`;
}

export function validateHolidayForm(form: HolidayForm, year: number): HolidayFormErrors {
  const errors: HolidayFormErrors = {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date)) errors.date = 'Informe a data.';
  else if (Number(form.date.slice(0, 4)) !== year) errors.date = `A data precisa ser de ${year} (o ano mostrado na lista).`;
  if (!form.name.trim()) errors.name = 'Informe o nome do feriado.';
  if (form.scope === 'UF' && !/^[A-Za-z]{2}$/.test(form.uf.trim())) errors.uf = 'Informe a UF (2 letras).';
  if (form.scope === 'CITY' && !/^\d{7}$/.test(form.cityCode.trim())) errors.cityCode = 'Informe o código IBGE do município (7 dígitos).';
  return errors;
}

/** Corpo do POST: nacional sem UF/município; estadual só `uf`; municipal só `cityCode`. */
export function buildHolidayBody(form: HolidayForm): HolidaySaveDTO {
  return {
    date: form.date,
    scope: form.scope,
    uf: form.scope === 'UF' ? form.uf.trim().toUpperCase() : null,
    cityCode: form.scope === 'CITY' ? form.cityCode.trim() : null,
    name: form.name.trim(),
    sourceReference: form.sourceReference.trim() || null,
  };
}

