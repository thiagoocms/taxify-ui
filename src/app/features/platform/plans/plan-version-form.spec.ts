import { PlanVersionDTO } from '../../../core/models/plan-catalog.model';
import { buildVersionBody, VersionFormValue, versionToFormValue } from './plan-version-form';

function value(over: Partial<VersionFormValue> = {}): VersionFormValue {
  return {
    priceStatus: 'PROVISIONAL', pricingModel: 'FIXED', monthlyAmount: '123,45', tiers: [], annualEnabled: true, annualDiscount: '10',
    maxCompanies: null, maxUsers: 5, ...over,
  };
}

describe('buildVersionBody', () => {
  it('valor fixo: mensal em número, sem faixas, anual com desconto e limites', () => {
    const { body, errors } = buildVersionBody(value(), ['SIEG_INTEGRATION']);
    expect(errors).toEqual({});
    expect(body).toEqual({
      priceStatus: 'PROVISIONAL', pricingModel: 'FIXED', monthlyAmount: 123.45, tiers: [], annualEnabled: true, annualDiscountPercent: 10,
      limits: { maxCompanies: null, maxUsers: 5 }, modules: ['SIEG_INTEGRATION'],
    });
  });

  it('"a definir" vai sem valores, mesmo com texto digitado antes', () => {
    const { body } = buildVersionBody(value({ priceStatus: 'TO_DEFINE', monthlyAmount: '99' }), []);
    expect(body?.monthlyAmount).toBeNull();
    expect(body?.tiers).toEqual([]);
  });

  it('mais de 2 casas é erro no campo, nunca arredondado', () => {
    const { body, errors } = buildVersionBody(value({ monthlyAmount: '123,456' }), []);
    expect(body).toBeNull();
    expect(errors['monthlyAmount']).toContain('2 casas');
  });

  it('faixas: o "de" vem da anterior, a última termina no limite de empresas e não há valor mensal', () => {
    const { body, errors } = buildVersionBody(
      value({
        pricingModel: 'TIERED_BY_COMPANIES',
        monthlyAmount: '999',
        maxCompanies: 50,
        tiers: [{ to: 10, amount: '100' }, { to: 999, amount: '250,00' }],
      }),
      [],
    );
    expect(errors).toEqual({});
    expect(body?.monthlyAmount).toBeNull();
    expect(body?.tiers).toEqual([
      { fromCompanies: 1, toCompanies: 10, monthlyAmount: 100 },
      { fromCompanies: 11, toCompanies: 50, monthlyAmount: 250 },
    ]);
  });

  it('faixa com valor ruim marca a faixa; sem limite a última fica sem teto', () => {
    const { body, errors } = buildVersionBody(
      value({ pricingModel: 'TIERED_BY_COMPANIES', tiers: [{ to: 10, amount: '100' }, { to: null, amount: '0' }] }),
      [],
    );
    expect(body).toBeNull();
    expect(errors['tier.2.amount']).toBeDefined();
    const ok = buildVersionBody(value({ pricingModel: 'TIERED_BY_COMPANIES', tiers: [{ to: 10, amount: '100' }, { to: null, amount: '250' }] }), []);
    expect(ok.body?.tiers[1]).toEqual({ fromCompanies: 11, toCompanies: null, monthlyAmount: 250 });
  });

  it('sem ciclo anual o desconto não vai; desconto e limite inválidos são recusados', () => {
    expect(buildVersionBody(value({ annualEnabled: false, annualDiscount: '10' }), []).body?.annualDiscountPercent).toBeNull();
    const bad = buildVersionBody(value({ annualDiscount: '101', maxUsers: 0 }), []);
    expect(bad.errors['annualDiscount']).toBeDefined();
    expect(bad.errors['maxUsers']).toBeDefined();
  });
});

describe('versionToFormValue', () => {
  it('a versão gravada vira texto do formulário, faixas em ordem', () => {
    const version = {
      priceStatus: 'FINAL', pricingModel: 'TIERED_BY_COMPANIES', monthlyAmount: null, annualEnabled: true, annualDiscountPercent: 12.5,
      limits: { maxCompanies: 50, maxUsers: null },
      tiers: [{ fromCompanies: 11, toCompanies: 50, monthlyAmount: 250 }, { fromCompanies: 1, toCompanies: 10, monthlyAmount: 100.5 }],
    } as PlanVersionDTO;
    const form = versionToFormValue(version);
    expect(form.tiers).toEqual([{ to: 10, amount: '100,50' }, { to: 50, amount: '250,00' }]);
    expect(form.annualDiscount).toBe('12,5');
    expect(form.maxCompanies).toBe(50);
  });
});
