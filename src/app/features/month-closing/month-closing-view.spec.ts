import { HttpErrorResponse } from '@angular/common/http';
import { BlockDTO, BoardSummaryDTO, SheetObligationDTO } from '../../core/models/month-closing.model';
import {
  amountToInput,
  buildMarkRequest,
  conflictVersion,
  draftFor,
  dueLabel,
  errorText,
  formatMoney,
  formatRateText,
  hasMark,
  holidaysNotice,
  isFeatureOff,
  isPreviewBlock,
  obligationsSummaryText,
  parseAmountInput,
  safeSourceUrl,
  sheetBlocks,
  statusLabel,
  statusTone,
  summaryCards,
  worstStatus,
} from './month-closing-view';

const obligation = (patch: Partial<SheetObligationDTO> = {}): SheetObligationDTO => ({
  code: 'PGDAS_D', name: 'PGDAS-D', kind: 'DECLARATION', dueDate: '2026-12-21', status: 'PENDING', amount: null,
  markedBy: null, markedAt: null, version: null, sourceReference: null, sourceUrl: null, revenueCode: null,
  dueRuleText: null, doneAt: null, notes: null, ...patch,
});

describe('month-closing-view', () => {
  it('situação sempre com texto e tom (nunca só cor)', () => {
    expect(statusLabel('OVERDUE')).toBe('Vencida');
    expect(statusLabel('PAID_AT_SOURCE')).toBe('Paga no extrato');
    expect(statusTone('OVERDUE')).toBe('danger');
    expect(statusTone('DONE')).toBe('success');
    expect(statusLabel('OUTRA')).toBe('OUTRA');
  });

  it('cartões do resumo na ordem canônica, com paidAtSource', () => {
    const summary: BoardSummaryDTO = { companies: 42, overdue: 3, dueSoon: 7, pending: 60, done: 15, notApplicable: 2, noDeadline: 1, paidAtSource: 4 };
    const cards = summaryCards(summary);
    expect(cards.map((c) => c.status)).toEqual(['OVERDUE', 'DUE_SOON', 'PENDING', 'NO_DEADLINE', 'PAID_AT_SOURCE', 'DONE', 'NOT_APPLICABLE']);
    expect(cards.find((c) => c.status === 'PAID_AT_SOURCE')?.count).toBe(4);
  });

  it('formata dinheiro, percentual e prazo no padrão brasileiro', () => {
    expect(formatMoney('1983.75').replace(/\s/g, ' ')).toBe('R$ 1.983,75');
    expect(formatMoney(null)).toBe('—');
    expect(formatRateText('13.2250')).toBe('13,225%');
    expect(dueLabel('2026-12-21')).toBe('21/12/2026');
    expect(dueLabel(null)).toBe('Sem prazo');
  });

  it('situação mais urgente e resumo da linha', () => {
    const row = { obligations: [obligation({ status: 'DONE' }), obligation({ status: 'DUE_SOON' })] };
    expect(worstStatus(row)).toBe('DUE_SOON');
    expect(obligationsSummaryText(row)).toBe('1 de 2 em aberto');
    expect(obligationsSummaryText({ obligations: [] })).toBe('Nenhuma obrigação aplicável neste mês');
    expect(obligationsSummaryText({ obligations: [obligation({ status: 'DONE' })] })).toBe('1 concluída');
  });

  it('só mostra os blocos que se aplicam, na ordem da ficha', () => {
    const block = (origin: string): BlockDTO => ({ origin, label: 'x', lines: [], warnings: [] });
    const views = sheetBlocks({ simples: block('ASSESSMENT'), retentions: block('RETENTIONS'), presumido: null, fronteira: block('EFISCO_EXTRACT') });
    expect(views.map((v) => v.key)).toEqual(['simples', 'retentions', 'fronteira']);
    expect(sheetBlocks(null)).toEqual([]);
  });

  it('prévia: tudo que não é extrato, ou extrato com aviso', () => {
    expect(isPreviewBlock({ origin: 'ASSESSMENT', label: '', lines: [], warnings: [] })).toBeTrue();
    expect(isPreviewBlock({ origin: 'EFISCO_EXTRACT', label: '', lines: [], warnings: [] })).toBeFalse();
    expect(isPreviewBlock({ origin: 'EFISCO_EXTRACT', label: '', lines: [], warnings: ['Extrato não encontrado'] })).toBeTrue();
  });

  it('aviso de feriados: só quando não carregados; o texto da API vence', () => {
    expect(holidaysNotice(true, 'x', 'reserva')).toBeNull();
    expect(holidaysNotice(false, 'Feriados de 2026 não cadastrados', 'reserva')).toBe('Feriados de 2026 não cadastrados');
    expect(holidaysNotice(false, null, 'reserva')).toBe('reserva');
  });

  it('link da fonte só com http(s)', () => {
    expect(safeSourceUrl('https://www.gov.br/x')).toContain('https://www.gov.br');
    expect(safeSourceUrl('javascript:alert(1)')).toBeNull();
    expect(safeSourceUrl(null)).toBeNull();
  });

  describe('valor digitado', () => {
    it('aceita vírgula, ponto e milhar', () => {
      expect(parseAmountInput('1.983,75')).toEqual({ ok: true, value: '1983.75' });
      expect(parseAmountInput('1983,75')).toEqual({ ok: true, value: '1983.75' });
      expect(parseAmountInput('1983.75')).toEqual({ ok: true, value: '1983.75' });
      expect(parseAmountInput('1.983')).toEqual({ ok: true, value: '1983' });
      expect(parseAmountInput('R$ 45')).toEqual({ ok: true, value: '45' });
      expect(parseAmountInput('')).toEqual({ ok: true, value: null });
    });
    it('recusa 3 casas, negativo e texto (sem arredondar)', () => {
      expect(parseAmountInput('1983,755')).toEqual({ ok: false });
      expect(parseAmountInput('-1')).toEqual({ ok: false });
      expect(parseAmountInput('abc')).toEqual({ ok: false });
    });
    it('volta para o campo com vírgula', () => {
      expect(amountToInput('1983.75')).toBe('1983,75');
      expect(amountToInput(null)).toBe('');
    });
  });

  describe('corpo da marcação', () => {
    const today = '2026-12-14';
    it('feita: valor, data e observação, com a versão lida', () => {
      const built = buildMarkRequest({ status: 'DONE', amount: '1.983,75', doneAt: '2026-12-14', notes: ' guia paga ', }, 3, today);
      expect(built).toEqual({ ok: true, body: { status: 'DONE', amount: '1983.75', doneAt: '2026-12-14', notes: 'guia paga', version: 3 } });
    });
    it('não se aplica: sem valor nem data', () => {
      const built = buildMarkRequest({ status: 'NOT_APPLICABLE', amount: '10', doneAt: '2026-12-01', notes: '' }, null, today);
      expect(built).toEqual({ ok: true, body: { status: 'NOT_APPLICABLE', amount: null, doneAt: null, notes: null, version: null } });
    });
    it('desfazer envia só o status e a versão', () => {
      expect(buildMarkRequest({ status: 'PENDING', amount: 'x', doneAt: '', notes: 'y' }, 5, today)).toEqual({
        ok: true,
        body: { status: 'PENDING', amount: null, doneAt: null, notes: null, version: 5 },
      });
    });
    it('recusa valor, data futura e observação longa no campo certo', () => {
      expect(buildMarkRequest({ status: 'DONE', amount: '1,999', doneAt: '', notes: '' }, null, today)).toEqual(jasmine.objectContaining({ ok: false, field: 'amount' }));
      expect(buildMarkRequest({ status: 'DONE', amount: '', doneAt: '2026-12-15', notes: '' }, null, today)).toEqual(jasmine.objectContaining({ ok: false, field: 'doneAt' }));
      expect(buildMarkRequest({ status: 'DONE', amount: '', doneAt: '', notes: 'a'.repeat(501) }, null, today)).toEqual(jasmine.objectContaining({ ok: false, field: 'notes' }));
    });
    it('rascunho: o que já está marcado, ou "feita" hoje', () => {
      expect(draftFor(obligation(), today)).toEqual({ status: 'DONE', amount: '', doneAt: today, notes: '' });
      expect(draftFor(obligation({ status: 'NOT_APPLICABLE', version: 2, notes: 'n' }), today).status).toBe('NOT_APPLICABLE');
      expect(draftFor(obligation({ status: 'DONE', amount: '10.50', doneAt: '2026-12-01' }), today)).toEqual(
        jasmine.objectContaining({ amount: '10,50', doneAt: '2026-12-01' }),
      );
    });
    it('só há o que desfazer com marcação gravada', () => {
      expect(hasMark({ status: 'DONE', version: 1 })).toBeTrue();
      expect(hasMark({ status: 'PAID_AT_SOURCE', version: null })).toBeFalse();
      expect(hasMark({ status: 'OVERDUE', version: null })).toBeFalse();
    });
  });

  describe('erros', () => {
    const http = (status: number, body: object) => new HttpErrorResponse({ status, error: body });
    it('conflito traz a versão atual (ou null)', () => {
      expect(conflictVersion(http(409, { code: 'error.obligation.conflict', currentVersion: 4 }))).toBe(4);
      expect(conflictVersion(http(409, { code: 'error.obligation.conflict', currentVersion: null }))).toBeNull();
      expect(conflictVersion(http(409, { code: 'outro' }))).toBeUndefined();
    });
    it('a message da API vence; sem ela, o texto por code', () => {
      const fallbacks = { 'error.x': 'reserva' };
      expect(errorText(http(400, { code: 'error.x', message: 'da API' }), fallbacks, 'g')).toBe('da API');
      expect(errorText(http(400, { code: 'error.x' }), fallbacks, 'g')).toBe('reserva');
      expect(errorText(http(500, {}), fallbacks, 'g')).toBe('g');
    });
    it('reconhece a funcionalidade desligada', () => {
      expect(isFeatureOff(http(404, { code: 'error.feature.not.available' }))).toBeTrue();
      expect(isFeatureOff(http(404, { code: 'error.Company.not.found' }))).toBeFalse();
    });
  });
});

describe('todayRecife', () => {
  it('usa o dia de Recife (21/12 23:59 em Recife é 22/12 02:59 UTC)', async () => {
    const { todayRecife } = await import('./month-closing-view');
    expect(todayRecife(new Date('2026-12-22T02:59:00Z'))).toBe('2026-12-21');
    expect(todayRecife(new Date('2026-12-22T03:00:00Z'))).toBe('2026-12-22');
  });
});
