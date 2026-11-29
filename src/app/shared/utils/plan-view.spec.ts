import { HttpErrorResponse } from '@angular/common/http';
import { PlanCardDTO, TaxifyBillingDTO } from '../../core/models/plan-catalog.model';
import {
  cardPrice,
  contractView,
  deriveTierFrom,
  effectiveCycle,
  eventChangeLines,
  limitLabel,
  missingBillingText,
  moneyInputText,
  parseLimitInput,
  parseMoneyInput,
  parsePercentInput,
  parsePlanListState,
  planErrorView,
  planListApiFilter,
  planListQueryParams,
  priceStatusBadge,
  tierRangeLabel,
  tiersProblem,
} from './plan-view';

const params = (values: Record<string, string>) => ({ get: (name: string) => values[name] ?? null });

function card(over: Partial<PlanCardDTO> = {}): PlanCardDTO {
  return {
    id: 'p1', code: 'X', name: 'Plano Teste', description: null, versionNumber: 1, priceStatus: 'FINAL', pricingModel: 'TIERED_BY_COMPANIES',
    limits: { maxCompanies: 50, maxUsers: null }, modules: [], tiers: null, annualEnabled: true, annualDiscountPercent: 10, fitsUsage: true,
    quote: { companiesCounted: 37, tier: { from: 11, to: 50 }, monthlyAmount: 250, annualAmount: 2700, memory: ['a', 'b'] },
    ...over,
  };
}

function billing(over: Partial<TaxifyBillingDTO> = {}): TaxifyBillingDTO {
  return {
    firmStatus: 'TRIAL', readOnly: false, blockedReason: null, isAdmin: true, checkoutEnabled: false, methods: [], subscription: null,
    openContactRequest: null, billingData: null, canSubscribe: true, ...over,
  };
}

describe('plan-view: preço do card', () => {
  it('mensal: valor da cotação, "/ mês" e o anual como alternativa com o desconto', () => {
    const price = cardPrice(card(), 'MONTHLY');
    expect(price.kind).toBe('priced');
    expect(price.main.replace(/\s/g, ' ')).toBe('R$ 250,00');
    expect(price.unit).toBe('/ mês');
    expect(price.note?.replace(/\s/g, ' ')).toBe('ou R$ 2.700,00 por ano (com 10% de desconto)');
  });

  it('anual: valor anual do backend e o equivalente mensal sem desconto', () => {
    const price = cardPrice(card(), 'ANNUAL');
    expect(price.main.replace(/\s/g, ' ')).toBe('R$ 2.700,00');
    expect(price.unit).toBe('/ ano');
    expect(price.note?.replace(/\s/g, ' ')).toBe('Equivale a R$ 225,00 por mês, com 10% de desconto');
  });

  it('plano sem anual continua mensal mesmo com o ciclo anual escolhido', () => {
    const noAnnual = card({ annualEnabled: false, annualDiscountPercent: null, quote: { companiesCounted: 3, tier: null, monthlyAmount: 99.9, annualAmount: null, memory: [] } });
    expect(effectiveCycle(noAnnual, 'ANNUAL')).toBe('MONTHLY');
    const price = cardPrice(noAnnual, 'ANNUAL');
    expect(price.unit).toBe('/ mês');
    expect(price.note).toBeNull();
  });

  it('"Preço a definir" não mostra valor', () => {
    const price = cardPrice(card({ priceStatus: 'TO_DEFINE', quote: null }), 'MONTHLY');
    expect(price.kind).toBe('to-define');
    expect(price.main).toBe('Preço a definir');
  });

  it('uso acima do limite: aviso no lugar do valor', () => {
    const price = cardPrice(card({ fitsUsage: false, quote: null }), 'MONTHLY');
    expect(price.kind).toBe('over-limit');
    expect(price.main).toBe('Seu uso passa do limite deste plano');
  });

  it('selo de status: provisório com texto e tom de atenção; final em verde', () => {
    expect(priceStatusBadge('PROVISIONAL')).toEqual({ label: 'Preço provisório', tone: 'warn' });
    expect(priceStatusBadge('FINAL').tone).toBe('ok');
    expect(priceStatusBadge('TO_DEFINE').label).toBe('Preço a definir');
  });
});

describe('plan-view: rótulos', () => {
  it('faixas', () => {
    expect(tierRangeLabel(1, 10)).toBe('1 a 10 empresas');
    expect(tierRangeLabel(51, null)).toBe('51 ou mais empresas');
    expect(tierRangeLabel(1, 1)).toBe('1 empresa');
  });

  it('limites: nulo = ilimitado, concordando o gênero', () => {
    expect(limitLabel(null, 'empresas')).toBe('Empresas ilimitadas');
    expect(limitLabel(null, 'usuários')).toBe('Usuários ilimitados');
    expect(limitLabel(1, 'usuários')).toBe('Até 1 usuário');
    expect(limitLabel(50, 'empresas')).toBe('Até 50 empresas');
  });

  it('dados de cobrança que faltam', () => {
    expect(missingBillingText(['documentNumber', 'contactPhone'], { documentNumber: 'CNPJ', contactPhone: 'telefone' })).toBe('CNPJ, telefone');
  });
});

describe('plan-view: entrada', () => {
  it('dinheiro: vírgula ou ponto, até 2 casas, maior que zero, nunca arredonda', () => {
    expect(parseMoneyInput('123,45')).toEqual({ value: 123.45, valid: true });
    expect(parseMoneyInput('1.234,50')).toEqual({ value: 1234.5, valid: true });
    expect(parseMoneyInput('99.9')).toEqual({ value: 99.9, valid: true });
    expect(parseMoneyInput('')).toEqual({ value: null, valid: true });
    expect(parseMoneyInput('123,456').valid).toBeFalse();
    expect(parseMoneyInput('0').valid).toBeFalse();
    expect(parseMoneyInput('-5').valid).toBeFalse();
    expect(parseMoneyInput('abc').valid).toBeFalse();
    expect(moneyInputText(123.4)).toBe('123,40');
    expect(moneyInputText(null)).toBe('');
  });

  it('desconto: de 0 a 100 com até 2 casas', () => {
    expect(parsePercentInput('10')).toEqual({ value: 10, valid: true });
    expect(parsePercentInput('33,33')).toEqual({ value: 33.33, valid: true });
    expect(parsePercentInput('100.01').valid).toBeFalse();
    expect(parsePercentInput('12,345').valid).toBeFalse();
    expect(parsePercentInput('')).toEqual({ value: null, valid: true });
  });

  it('limite: inteiro de 1 em diante; vazio = sem limite', () => {
    expect(parseLimitInput('')).toEqual({ value: null, valid: true });
    expect(parseLimitInput(null)).toEqual({ value: null, valid: true });
    expect(parseLimitInput(50)).toEqual({ value: 50, valid: true });
    expect(parseLimitInput(0).valid).toBeFalse();
    expect(parseLimitInput(1.5).valid).toBeFalse();
  });

  it('o "de" da faixa é o "até" da anterior mais 1; a primeira começa em 1', () => {
    expect(deriveTierFrom(null, 0)).toBe(1);
    expect(deriveTierFrom(10, 1)).toBe(11);
  });

  it('faixas: só a última fica sem teto e ela termina no limite de empresas', () => {
    expect(tiersProblem([], null)).toContain('ao menos uma faixa');
    expect(tiersProblem([{ to: 10 }, { to: null }], null)).toBeNull();
    expect(tiersProblem([{ to: 10 }, { to: 50 }], 50)).toBeNull();
    expect(tiersProblem([{ to: null }, { to: null }], null)).toContain('só a última');
    expect(tiersProblem([{ to: 10 }, { to: 40 }], 50)).toContain('terminar em 50');
    expect(tiersProblem([{ to: 10 }, { to: 50 }], null)).toContain('sem teto');
    expect(tiersProblem([{ to: 10 }, { to: 5 }, { to: null }], null)).toContain('termina antes de começar');
  });
});

describe('plan-view: erro da API', () => {
  function http(body: object, status = 400): HttpErrorResponse {
    return new HttpErrorResponse({ status, error: body });
  }

  it('usa a message da API e lê campo e faixa do topo do corpo', () => {
    const view = planErrorView(http({ code: 'error.platform.plan.price.invalid', message: 'Preço ruim', invalidField: 'tiers', tier: 2 }));
    expect(view).toEqual({ code: 'error.platform.plan.price.invalid', message: 'Preço ruim', field: 'tiers', tier: 2 });
  });

  it('sem message cai no texto de reserva do code; sem code, no genérico', () => {
    expect(planErrorView(http({ code: 'error.platform.plan.in.use' }, 409)).message).toContain('Desative-o');
    expect(planErrorView(new HttpErrorResponse({ status: 0 }), 'Falhou.').message).toBe('Falhou.');
  });
});

describe('plan-view: filtro da lista na URL', () => {
  it('restaura situação e visibilidade; valor desconhecido usa o padrão', () => {
    expect(parsePlanListState(params({ situacao: 'ativos', visibilidade: 'PRIVATE' }))).toEqual({ active: 'active', visibility: 'PRIVATE' });
    expect(parsePlanListState(params({ situacao: 'inativos' })).active).toBe('inactive');
    expect(parsePlanListState(params({ situacao: 'xx', visibilidade: 'yy' }))).toEqual({ active: 'all', visibility: '' });
  });

  it('volta para a URL sem parâmetro quando é o padrão e vira o filtro da API', () => {
    expect(planListQueryParams({ active: 'all', visibility: '' })).toEqual({ situacao: null, visibilidade: null });
    expect(planListQueryParams({ active: 'inactive', visibility: 'PUBLIC' })).toEqual({ situacao: 'inativos', visibilidade: 'PUBLIC' });
    expect(planListApiFilter({ active: 'inactive', visibility: '' })).toEqual({ active: false, visibility: undefined });
    expect(planListApiFilter({ active: 'all', visibility: '' })).toEqual({ active: undefined, visibility: undefined });
  });
});

describe('plan-view: quem pode contratar', () => {
  it('ADMIN de escritório que pode contratar: botão liberado', () => {
    expect(contractView(billing()).canRequest).toBeTrue();
  });

  it('outros perfis: sem botão, com o pedido ao administrador', () => {
    const view = contractView(billing({ isAdmin: false, canSubscribe: false }));
    expect(view.canRequest).toBeFalse();
    expect(view.blockedText).toBe('Peça ao administrador do escritório para contratar.');
  });

  it('suspenso pela CS Hub: sem botão e com o WhatsApp', () => {
    const view = contractView(billing({ firmStatus: 'SUSPENDED', blockedReason: 'MANUAL', canSubscribe: false }));
    expect(view.canRequest).toBeFalse();
    expect(view.showWhatsapp).toBeTrue();
    expect(view.blockedText).toContain('suspenso');
  });
});

describe('plan-view: histórico (versão aninhada e normalização)', () => {
  it('traduz chaves e enums aninhados e esconde ids', () => {
    const lines = eventChangeLines({
      before: null,
      after: { version: { id: 'x', number: 1, status: 'DRAFT', priceStatus: 'TO_DEFINE', pricingModel: 'FIXED', annualEnabled: false } },
    });
    expect(lines).toEqual(['Versão: Número da versão: 1; Status: Rascunho; Status do preço: Preço a definir; Modelo de preço: Valor fixo mensal; Ciclo anual: não']);
  });

  it('não mostra linha quando só muda a formatação do número', () => {
    expect(eventChangeLines({ before: { annualDiscountPercent: '10.00' }, after: { annualDiscountPercent: 10 } })).toEqual([]);
    expect(eventChangeLines({ before: { number: 1, status: 'PUBLISHED' }, after: { number: 2, status: 'DRAFT' } })).toEqual([
      'Número da versão: 1 → 2',
      'Status: Publicada → Rascunho',
    ]);
  });
});

describe('plan-view: histórico (rótulos)', () => {
  it('faixas, módulos, limites e enums em pt, sem JSON; desconhecido usa o nome técnico', () => {
    const lines = eventChangeLines(
      { before: null, after: { tiers: [{ fromCompanies: 1, toCompanies: 10, monthlyAmount: 100 }, { fromCompanies: 11, toCompanies: null, monthlyAmount: 250 }], modules: ['SIEG_INTEGRATION'], limits: { maxCompanies: 50, maxUsers: null }, priceStatus: 'PROVISIONAL', zzz: 'x' } },
      { SIEG_INTEGRATION: 'Integração SIEG' },
    ).map((l) => l.replace(/\s/g, ' '));
    expect(lines).toEqual(['Faixas: 1–10: R$ 100,00; 11–sem teto: R$ 250,00', 'Módulos: Integração SIEG', 'Limites: empresas 50, usuários ilimitados', 'Status do preço: Preço provisório', 'zzz: x']);
  });
});

describe('plan-view: histórico', () => {
  it('uma linha por campo que mudou, com antes e depois', () => {
    expect(eventChangeLines({ before: { monthlyAmount: '490.00', name: 'A' }, after: { monthlyAmount: '590.00', name: 'A' } }).map((l) => l.replace(/\s/g, ' '))).toEqual([
      'Valor mensal: R$ 490,00 → R$ 590,00',
    ]);
  });

  it('sem antes, lista o que ficou', () => {
    expect(eventChangeLines({ before: null, after: { code: 'X', name: 'Plano' } })).toEqual(['Código: X', 'Nome: Plano']);
  });
});
