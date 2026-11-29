import { HttpErrorResponse } from '@angular/common/http';
import { ParallelDayDTO } from '../../../core/models/capture-provider.model';
import {
  byTypeText,
  checkCell,
  checkDetailText,
  checkValueText,
  latestDay,
  notReadyReason,
  parallelExitErrorText,
  ratioText,
  REPORT_DAYS_COLLAPSED,
  streakText,
  visibleDays,
} from './parallel-report';

function day(overrides: Partial<ParallelDayDTO> = {}, checks: Partial<ParallelDayDTO['checks']> = {}): ParallelDayDTO {
  return {
    checkDate: '2026-11-28',
    result: 'PASSED',
    failingChecks: [],
    checks: {
      onlyPeriod: 0,
      onlyPeriodByType: { NFE: 0, NFCE: 0, NFSE: 0 },
      countShortfall: 0,
      countShortfallByType: { NFE: 0, NFCE: 0 },
      countsMissing: 0,
      cteCountDiff: 0,
      periodEventsFound: 0,
      streamHealthy: true,
      upToDateRatio: 0.9812,
      pendingReadFailures: 0,
      ...checks,
    },
    ...overrides,
  };
}

describe('parallel-report (regras de exibição)', () => {
  it('sequência: "12 de 30 dias" e singular', () => {
    expect(streakText(12, 30)).toBe('12 de 30 dias');
    expect(streakText(0, 1)).toBe('0 de 1 dia');
  });

  it('percentual com vírgula e "sem dado" quando o dia não teve rodada do fluxo', () => {
    expect(ratioText(0.9812)).toBe('98,12%');
    expect(ratioText(1)).toBe('100,0%');
    expect(ratioText(null)).toBe('sem dado');
  });

  it('por tipo: NFS-e só onde se aplica', () => {
    expect(byTypeText({ NFE: 2, NFCE: 0, NFSE: 1 })).toBe('NF-e 2 · NFC-e 0 · NFS-e 1');
    expect(byTypeText({ NFE: 2, NFCE: 0 })).toBe('NF-e 2 · NFC-e 0');
    expect(byTypeText(null)).toBe('—');
  });

  it('célula da verificação: símbolo e número, nunca só cor; dia sem rodada não marca nada', () => {
    const failed = day({ result: 'FAILED', failingChecks: ['C1'] }, { onlyPeriod: 2 });
    expect(checkCell(failed, 'C1')).toEqual({ id: 'C1', ok: false, text: '✗ 2' });
    expect(checkCell(failed, 'C2').text).toBe('✓ 0');
    expect(checkCell(failed, 'C5').text).toBe('✓ 98,12%');
    expect(checkCell(day({ result: 'SKIPPED' }), 'C1').text).toBe('—');
  });

  it('C4 diz os erros de leitura abertos e C2 detalha empresas sem contagem', () => {
    expect(checkValueText(day({}, { pendingReadFailures: 3 }), 'C4')).toBe('3 não lidos');
    expect(checkValueText(day({}, { streamHealthy: false }), 'C4')).toBe('com problema');
    const withMissing = day({}, { countShortfall: 2, countShortfallByType: { NFE: 2, NFCE: 0 }, countsMissing: 1 });
    expect(checkDetailText(withMissing, 'C2')).toBe('NF-e 2 · NFC-e 0 · 1 empresa sem contagem recente');
    expect(checkDetailText(day(), 'C1')).toBeNull();
  });

  it('por que não pode encerrar: virada de mês sem atravessar é dita; senão, o andamento', () => {
    expect(notReadyReason({ ready: true, streakDays: 30, requiredDays: 30, crossesMonthTurn: true })).toBeNull();
    expect(notReadyReason({ ready: false, streakDays: 30, requiredDays: 30, crossesMonthTurn: false })).toContain('virada de mês');
    expect(notReadyReason({ ready: false, streakDays: 12, requiredDays: 30, crossesMonthTurn: false })).toContain('12 de 30 dias');
  });

  it('mostra só os últimos dias até "Mostrar todos"; o dia mais novo é o primeiro', () => {
    const days = Array.from({ length: 40 }, (_, index) => day({ checkDate: `2026-10-${String(index + 1).padStart(2, '0')}` }));
    expect(visibleDays(days, false).length).toBe(REPORT_DAYS_COLLAPSED);
    expect(visibleDays(days, true).length).toBe(40);
    expect(latestDay({ days })?.checkDate).toBe('2026-10-01');
    expect(latestDay({ days: [] })).toBeNull();
  });
});

describe('parallelExitErrorText', () => {
  const http = (status: number, body: object) => new HttpErrorResponse({ status, error: body });

  it('not.ready: a message da API vence e lista o que reprovou', () => {
    const text = parallelExitErrorText(
      http(409, { code: 'error.capture.nsu.parallel.not.ready', message: 'Ainda não (12 de 30 dias).', streakDays: 12, requiredDays: 30, failingChecks: ['C1', 'C4'] }),
    );
    expect(text).toBe('Ainda não (12 de 30 dias). Reprovaram: C1 (notas só no período), C4 (saúde do fluxo).');
  });

  it('not.ready sem message: texto de reserva com a sequência', () => {
    const text = parallelExitErrorText(http(409, { code: 'error.capture.nsu.parallel.not.ready', streakDays: 12, requiredDays: 30 }));
    expect(text).toContain('12 de 30 dias');
  });

  it('not.active e erro desconhecido têm reserva em pt', () => {
    expect(parallelExitErrorText(http(409, { code: 'error.capture.nsu.parallel.not.active' }))).toBe('Este escritório não está em paralelo.');
    expect(parallelExitErrorText(http(500, {}))).toContain('Não foi possível encerrar o paralelo');
  });
});
