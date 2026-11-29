import { HttpErrorResponse } from '@angular/common/http';
import { FirmPlanDTO, PlanAssignmentDTO, PlanQuoteResponseDTO } from '../../core/models/firm-plan.model';
import { CurrentPlanDTO } from '../../core/models/plan-catalog.model';
import {
  addDaysIso,
  assignmentErrorText,
  assignmentKindText,
  assignmentPeriodText,
  assignsOnRelease,
  buildAssignmentRequest,
  firmFilterFromParams,
  firmFilterToParams,
  firmPlanCell,
  overLimitSentence,
  releaseWithPlanQuery,
  startsOnRange,
  summaryFromCurrentPlan,
  summaryFromFirmPlan,
  summaryFromQuote,
  tierMismatchText,
} from './firm-plan-view';

const NBSP = / /g;
const plain = (text: string | null) => (text ?? '').replace(NBSP, ' ');

function assignment(over: Partial<PlanAssignmentDTO> = {}): PlanAssignmentDTO {
  return {
    id: 'a1', planId: 'p1', planCode: 'FAIXA', planName: 'Faixa Teste', currentPlanName: 'Faixa Teste', versionId: 'v1', versionNumber: 1,
    priceStatus: 'PROVISIONAL', pricingModel: 'TIERED_BY_COMPANIES', cycle: 'ANNUAL', startsOn: '2026-11-01', endsOn: null, recordedAt: '2026-11-29T10:00:00-03:00',
    endedAt: null, endReason: null, kind: 'INITIAL', direction: null, tier: { from: 51, to: 100 }, tierChosen: true, calculatedTier: { from: 1, to: 50 },
    monthlyAmount: 180, annualGross: 2160, annualDiscountPercent: 15, cycleAmount: 1836, limits: { maxCompanies: 100, maxUsers: null },
    modules: [{ code: 'SIEG_INTEGRATION', label: 'Integração SIEG' }], companiesCounted: 37, usersCounted: 3, overLimitAtAssignment: false,
    memory: ['Plano Faixa Teste, versão 1 (preço provisório).'], note: 'Negociado pelo comercial.', reason: null, contactRequestId: null, createdBy: 'plataforma@exemplo.test', ...over,
  };
}

describe('firm-plan-view', () => {
  it('soma dias sem depender do fuso e calcula a janela do início (primeiro vínculo e troca)', () => {
    expect(addDaysIso('2026-11-30', 60)).toBe('2027-01-29');
    expect(addDaysIso('2026-11-30', -365)).toBe('2025-11-30');
    expect(startsOnRange('2026-11-30', null)).toEqual({ min: '2025-11-30', max: '2027-01-29' });
    expect(startsOnRange('2026-11-30', '2026-11-01')).toEqual({ min: '2026-11-30', max: '2027-01-29' });
    expect(startsOnRange('2026-11-30', '2026-12-20').min).toBe('2026-12-20');
  });

  it('resumo do console: valor, equivalente mensal só no anual, limites com uso e módulos', () => {
    const plan: FirmPlanDTO = {
      current: assignment(), usage: { companiesInUse: 37, usersInUse: 3 }, overLimit: { companies: false, users: false },
      tierMismatch: null, assignable: true, notAssignableReason: null, limitsEnforced: false,
    };
    const view = summaryFromFirmPlan(plan)!;
    expect(plain(view.cycleAmountText)).toBe('R$ 1.836,00');
    expect(plain(view.monthlyEquivalentText)).toBe('R$ 153,00');
    expect(view.cycleAmountUnit).toBe('por ano');
    expect(view.tierText).toBe('51 a 100 empresas');
    expect(view.provisional).toBeTrue();
    expect(view.limits.map((l) => l.text)).toEqual(['37 de 100 empresas', '3 usuários (ilimitado)']);
    expect(view.modules).toEqual(['Integração SIEG']);
    expect(summaryFromFirmPlan({ ...plan, current: null })).toBeNull();
  });

  it('"Seu plano" do FISCAL: valor e memória nulos não aparecem', () => {
    const current: CurrentPlanDTO = {
      planName: 'Fixo Teste', versionNumber: 1, priceStatus: 'FINAL', cycle: 'MONTHLY', startsOn: '2026-11-01', tier: null,
      limits: { maxCompanies: 10, maxUsers: 2 }, usage: { companiesInUse: 4, usersInUse: 1 }, overLimit: { companies: false, users: false },
      tierMismatch: { from: 51, to: 100, monthlyAmount: null }, modules: [], cycleAmount: null, monthlyAmount: null, monthlyEquivalent: null, memory: null, limitsEnforced: false,
    };
    const fiscal = summaryFromCurrentPlan(current);
    expect(fiscal.cycleAmountText).toBeNull();
    expect(fiscal.memory).toEqual([]);
    expect(fiscal.tierMismatchText).toBe('Seu uso agora está na faixa 51 a 100. A CS Hub vai ajustar o valor.');
    const admin = summaryFromCurrentPlan({ ...current, cycleAmount: 123.45, monthlyAmount: 123.45, memory: ['Linha 1'], tierMismatch: { from: 51, to: 100, monthlyAmount: 180 } });
    expect(plain(admin.cycleAmountText)).toBe('R$ 123,45');
    expect(admin.memory).toEqual(['Linha 1']);
    expect(plain(admin.tierMismatchText)).toContain('(R$ 180,00 por mês)');
  });

  it('acima do limite: frase muda com a chave dos limites', () => {
    const args = ['Fixo Maior', { companiesInUse: 34, usersInUse: 2 }, { maxCompanies: 30, maxUsers: 5 }, { companies: true, users: false }] as const;
    expect(overLimitSentence(...args, false)).toContain('A partir de quando a CS Hub ativar os limites');
    expect(overLimitSentence(...args, true)).toBe('Seu escritório tem 34 empresas em uso e o plano Fixo Maior permite 30. Novos cadastros ficam bloqueados até ficar abaixo do limite.');
    expect(overLimitSentence('X', { companiesInUse: 1, usersInUse: 1 }, { maxCompanies: null, maxUsers: null }, { companies: true, users: true }, true)).toBeNull();
    expect(tierMismatchText(null, true)).toBeNull();
  });

  it('cotação mostra o aviso de confirmação do acima do limite', () => {
    const response: PlanQuoteResponseDTO = {
      quote: assignment({ kind: 'PLAN_CHANGE', direction: 'DOWN' }),
      warnings: { overLimit: { companiesInUse: 34, maxCompanies: 30, usersInUse: 2, maxUsers: 5 }, versionChanged: false },
    };
    const view = summaryFromQuote(response);
    expect(view.overLimitText).toBe('O escritório tem 34 empresas em uso e o plano permite 30. Nada será apagado; novos cadastros ficam bloqueados até o uso ficar abaixo do limite ou o plano mudar.');
    expect(assignmentKindText(response.quote)).toBe('Troca de plano · valor desce');
  });

  it('histórico: período, "Substituído antes de começar" e coluna da lista', () => {
    expect(assignmentPeriodText(assignment())).toBe('desde 01/11/2026');
    expect(assignmentPeriodText(assignment({ endsOn: '2026-12-14', endedAt: '2026-11-29T10:00:00-03:00' }))).toBe('01/11/2026 a 14/12/2026');
    expect(assignmentPeriodText(assignment({ startsOn: '2026-12-20', endsOn: '2026-12-19', endedAt: '2026-11-29T10:00:00-03:00' }))).toBe('Substituído antes de começar');
    expect(firmPlanCell({ planName: 'Fixo Teste', versionNumber: 1, cycle: 'MONTHLY', overLimit: false }, false)).toEqual({ text: 'Fixo Teste · Mensal', overLimit: false });
    expect(firmPlanCell(null, false).text).toBe('Sem plano');
    expect(firmPlanCell(null, true).text).toBe('Isento');
    expect(firmPlanCell({ planName: 'A', versionNumber: 1, cycle: 'ANNUAL', overLimit: true }, false).overLimit).toBeTrue();
  });

  it('filtro na URL: valor desconhecido usa o padrão e a página começa em 0', () => {
    const get = (map: Record<string, string>) => ({ get: (name: string) => map[name] ?? null });
    expect(firmFilterFromParams(get({ plano: 'NONE', situacao: 'ACTIVE', pagina: '2', busca: ' Contábil ', naoRevisados: '1' }))).toEqual({
      q: 'Contábil', status: 'ACTIVE', unreviewed: true, plan: 'NONE', page: 2,
    });
    expect(firmFilterFromParams(get({ plano: 'a b/c', situacao: 'XYZ', pagina: '-3' }))).toEqual({ q: '', status: '', unreviewed: false, plan: '', page: 0 });
    expect(firmFilterFromParams(get({ pagina: 'abc' })).page).toBe(0);
    expect(firmFilterToParams({ q: '', status: '', unreviewed: false, plan: 'ANY', page: 0 })).toEqual({ busca: null, situacao: null, naoRevisados: null, plano: 'ANY', pagina: null });
  });

  it('liberar e vincular juntos só no teste e no bloqueio que não é manual', () => {
    expect(assignsOnRelease({ status: 'TRIAL', reason: null, exempt: false })).toBeTrue();
    expect(assignsOnRelease({ status: 'BLOCKED', reason: 'ACCESS_EXPIRED', exempt: false })).toBeTrue();
    expect(assignsOnRelease({ status: 'BLOCKED', reason: 'MANUAL', exempt: false })).toBeFalse();
    expect(assignsOnRelease({ status: 'ACTIVE', reason: null, exempt: false })).toBeFalse();
    expect(assignsOnRelease({ status: 'TRIAL', reason: null, exempt: true })).toBeFalse();
  });

  it('"Liberar com este plano" leva o pedido pela URL; sem plano no pedido não manda o parâmetro', () => {
    expect(releaseWithPlanQuery({ id: 'r1', firmId: 'f1', firmName: 'Contábil Exemplo', planId: 'p1', planVersionId: 'v1', planVersionNumber: 1, quotedAmount: 1333.26, planName: 'Fixo Teste', cycle: 'ANNUAL' })).toEqual({
      busca: 'Contábil Exemplo', abrir: 'f1', pedido: 'r1', planoPedido: 'p1', versaoPedidoId: 'v1', versaoPedido: '1', valorPedido: '1333.26', cicloPedido: 'ANNUAL',
    });
    expect(Object.keys(releaseWithPlanQuery({ id: 'r1', firmId: 'f1', firmName: 'X', planName: null, cycle: null }))).toEqual(['busca', 'abrir', 'pedido']);
  });

  it('corpo do pedido: vazio vira ausente e faixa vazia é a calculada', () => {
    const body = buildAssignmentRequest(
      { planId: 'p1', planVersionId: 'v1', cycle: 'MONTHLY', tierFromCompanies: '', startsOn: '2026-11-30', note: ' ', reason: ' Cliente cresceu ' },
      { expectedCurrentAssignmentId: 'a1', acknowledgeOverLimit: false },
    );
    expect(body.tierFromCompanies).toBeNull();
    expect(body.note).toBeNull();
    expect(body.reason).toBe('Cliente cresceu');
    expect(body.expectedCurrentAssignmentId).toBe('a1');
    expect(buildAssignmentRequest({ planId: 'p', planVersionId: 'v', cycle: 'ANNUAL', tierFromCompanies: '51', startsOn: '2026-11-30', note: '', reason: '' }, { expectedCurrentAssignmentId: null, acknowledgeOverLimit: true }).tierFromCompanies).toBe(51);
  });

  it('erro: a mensagem da API vence; sem ela, texto por code com os extras do topo do corpo', () => {
    const err = (body: object) => new HttpErrorResponse({ status: 409, error: body });
    expect(assignmentErrorText(err({ code: 'error.platform.plan.assignment.stale', message: 'Mudou.' }))).toBe('Mudou.');
    expect(assignmentErrorText(err({ code: 'error.platform.plan.assignment.tier.below.usage', companiesInUse: 120, calculatedTierFrom: 101, calculatedTierTo: 200 }))).toBe(
      'O escritório tem 120 empresas em uso: a faixa mínima é 101 a 200 empresas.',
    );
    expect(assignmentErrorText(err({ code: 'error.platform.plan.assignment.start.invalid', minDate: '2025-11-30', maxDate: '2027-01-29' }))).toBe('Informe um início entre 30/11/2025 e 29/01/2027.');
    expect(assignmentErrorText(err({ code: 'error.platform.plan.assignment.unchanged' }))).toContain('já está neste plano');
    expect(assignmentErrorText(err({ code: 'outro' }), 'Reserva.')).toBe('Reserva.');
  });
});
