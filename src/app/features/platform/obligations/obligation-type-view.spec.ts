import { ObligationTypeDTO } from '../../../core/models/obligation-catalog.model';
import {
  buildTypeBody,
  canConfirm,
  canEdit,
  competenceOf,
  dueRuleSummary,
  EMPTY_TYPE_FORM,
  filterByStatus,
  formFromType,
  latestVersions,
  monthToDate,
  sortTypes,
  validateTypeForm,
  validityText,
} from './obligation-type-view';

const type = (patch: Partial<ObligationTypeDTO> = {}): ObligationTypeDTO => ({
  id: 'i', code: 'PGDAS_D', version: 1, name: 'PGDAS-D', kind: 'DECLARATION', periodicity: 'MONTHLY', annualMonth: null,
  dueRule: 'FIXED_DAY', dueDay: 20, dueMonthOffset: 1, nonBusinessDayRule: 'NEXT', regimes: ['SIMPLES_NACIONAL'], uf: null,
  cityCode: null, requiresStateRegistrationUf: null, defaultMode: 'AUTO', revenueCode: null, sourceReference: 'Res. CGSN 140/2018',
  sourceUrl: null, validFrom: '2026-01-01', validTo: null, status: 'CONFIRMED', ...patch,
});

describe('obligation-type-view', () => {
  it('regra do prazo em texto, só com o que o cadastro informou', () => {
    expect(dueRuleSummary(type())).toBe('Dia 20 do mês seguinte; dia não útil: próximo dia útil; mensal');
    expect(dueRuleSummary(type({ dueRule: 'LAST_BUSINESS_DAY', nonBusinessDayRule: null }))).toBe('Último dia útil do mês seguinte; mensal');
    expect(dueRuleSummary(type({ dueRule: 'FROM_SOURCE', dueDay: null, dueMonthOffset: null, nonBusinessDayRule: null }))).toContain('extrato do e-Fisco');
    expect(dueRuleSummary(type({ periodicity: 'ANNUAL', annualMonth: 3 }))).toContain('anual (mês 3)');
  });

  it('competência e vigência', () => {
    expect(competenceOf('2026-01-01')).toBe('01/2026');
    expect(competenceOf(null)).toBe('—');
    expect(validityText(type())).toBe('desde 01/2026');
    expect(validityText(type({ validTo: '2026-12-01' }))).toBe('01/2026 a 12/2026');
  });

  it('ordena por código e versão mais nova primeiro; filtra por status', () => {
    const list = [type({ version: 1 }), type({ code: 'DAS_SN', version: 1 }), type({ version: 2, status: 'DRAFT' })];
    expect(sortTypes(list).map((t) => `${t.code}:${t.version}`)).toEqual(['DAS_SN:1', 'PGDAS_D:2', 'PGDAS_D:1']);
    expect(filterByStatus(list, 'DRAFT').length).toBe(1);
    expect(filterByStatus(list, 'ALL').length).toBe(3);
  });

  it('só edita rascunho ou a confirmada mais nova; só confirma rascunho', () => {
    const list = [type({ version: 1 }), type({ version: 2, status: 'DRAFT' })];
    const latest = latestVersions(list);
    expect(canEdit(list[0], latest)).toBeFalse(); // há versão mais nova
    expect(canEdit(list[1], latest)).toBeTrue();
    expect(canEdit(type({ status: 'RETIRED' }), latestVersions([type()]))).toBeFalse();
    expect(canEdit(type(), latestVersions([type()]))).toBeTrue();
    expect(canConfirm(list[1])).toBeTrue();
    expect(canConfirm(list[0])).toBeFalse();
  });

  describe('formulário', () => {
    const valid = { ...EMPTY_TYPE_FORM, code: 'pgdas_d', name: 'PGDAS-D', dueDay: '20', sourceReference: 'Res. CGSN 140/2018', validFrom: '2026-01' };

    it('campos obrigatórios', () => {
      const errors = validateTypeForm(EMPTY_TYPE_FORM);
      expect(Object.keys(errors).sort()).toEqual(['code', 'dueDay', 'name', 'sourceReference', 'validFrom']);
      expect(validateTypeForm(valid)).toEqual({});
    });

    it('anual pede o mês; fonte do dado dispensa dia e deslocamento', () => {
      expect(validateTypeForm({ ...valid, periodicity: 'ANNUAL' }).annualMonth).toBeTruthy();
      expect(validateTypeForm({ ...valid, dueRule: 'FROM_SOURCE', dueDay: '', dueMonthOffset: '' })).toEqual({});
    });

    it('fim antes do início, UF, IBGE e link inválidos', () => {
      const errors = validateTypeForm({ ...valid, validTo: '2025-12', uf: 'PEX', cityCode: '123', sourceUrl: 'ftp://x' });
      expect(errors.validTo).toBeTruthy();
      expect(errors.uf).toBeTruthy();
      expect(errors.cityCode).toBeTruthy();
      expect(errors.sourceUrl).toBeTruthy();
    });

    it('monta o corpo: código em maiúsculas, mês vira dia 1 e sobra sai nula', () => {
      const body = buildTypeBody({ ...valid, regimes: ['SIMPLES_NACIONAL'], uf: 'pe' });
      expect(body.code).toBe('PGDAS_D');
      expect(body.validFrom).toBe('2026-01-01');
      expect(body.validTo).toBeNull();
      expect(body.uf).toBe('PE');
      expect(body.dueDay).toBe(20);
      const fromSource = buildTypeBody({ ...valid, dueRule: 'FROM_SOURCE' });
      expect(fromSource.dueDay).toBeNull();
      expect(fromSource.dueMonthOffset).toBeNull();
      expect(fromSource.nonBusinessDayRule).toBeNull();
    });

    it('edição devolve o que foi cadastrado', () => {
      const form = formFromType(type({ validTo: '2026-12-01', revenueCode: '1234' }));
      expect(form.validFrom).toBe('2026-01');
      expect(form.validTo).toBe('2026-12');
      expect(buildTypeBody(form)).toEqual(jasmine.objectContaining({ validFrom: '2026-01-01', validTo: '2026-12-01', revenueCode: '1234' }));
    });

    it('mês do campo vira dia 1', () => {
      expect(monthToDate('2026-03')).toBe('2026-03-01');
      expect(monthToDate('')).toBeNull();
    });
  });
});
