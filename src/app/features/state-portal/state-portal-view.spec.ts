import { HttpErrorResponse } from '@angular/common/http';
import { convertToParamMap } from '@angular/router';
import { CollectorPingReply } from '../../core/models/state-portal-contract';
import { StatePortalImportTotalsDTO } from '../../core/models/state-portal.model';
import { clockOf, indicatorView } from '../../shared/layout/efisco-indicator/efisco-indicator-view';
import { extensionStatusView, linkedStatusText } from './collector/collector-view';
import { coverageEmptyText, coverageFilterFromParams, coverageParamsFromFilter, tabFromParams } from './state-portal-url';
import {
  acceptedFile,
  collectorStrip,
  coverageModelText,
  errorText,
  fileSizeText,
  formatDateTimeIso,
  hoursSince,
  portalChannelView,
  rejectionText,
  runImportText,
  runOutcomeText,
  totalPagesOf,
  totalsHeadline,
  totalsLines,
} from './state-portal-view';

const TOTALS: StatePortalImportTotalsDTO = {
  xmlRead: 104, stored: 30, alreadyPresent: 20, events: 0, ignoredCteAuthorized: 25, ignoredPassageRecord: 4, unsupported: 0,
  parseErrors: 0, notNfe: 0, inactive: 0, notInPlan: 0, notInPortfolio: 0, notRegistered: 25, ufMismatch: 0,
};

function httpError(status: number, body: object): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: body });
}

describe('state-portal-view (regras de exibição das saídas PE)', () => {
  it('linha do modelo: importado até, dias sem importar, pendentes e dias acima de 500', () => {
    expect(
      coverageModelText({
        model: '55', status: 'STALE', coveredFrom: '2026-11-01', coveredUntil: '2026-11-24', daysWithoutImport: 10, lastImportAt: null,
        documents: 230, lastOutboundAnySourceAt: null, pendingDays: 3, tooManyResultsDays: 1,
      }),
    ).toBe('importado até 24/11/2026 · 10 dias sem importar · 3 dias pendentes · 1 dia acima de 500 notas no e-Fisco (coberto pelo SIEG)');
    expect(
      coverageModelText({
        model: '65', status: 'NEVER_IMPORTED', coveredFrom: null, coveredUntil: null, daysWithoutImport: null, lastImportAt: null,
        documents: null, lastOutboundAnySourceAt: null,
      }),
    ).toBe('nunca importado');
    expect(
      coverageModelText({
        model: '55', status: 'NOT_APPLICABLE', reason: 'COMPANY_WITHOUT_UF', coveredFrom: null, coveredUntil: null, daysWithoutImport: null,
        lastImportAt: null, documents: null, lastOutboundAnySourceAt: null,
      }),
    ).toBe('Não se aplica: empresa sem UF no cadastro');
  });

  it('resumo da importação: só contagens maiores que zero, com plural certo', () => {
    const lines = totalsLines(TOTALS);
    expect(lines.map((line) => line.key)).toEqual(['stored', 'alreadyPresent', 'notRegistered', 'ignoredCteAuthorized', 'ignoredPassageRecord']);
    expect(lines[0].text).toBe('30 notas novas gravadas');
    expect(totalsLines({ ...TOTALS, stored: 1 })[0].text).toBe('1 nota nova gravada');
    expect(totalsHeadline(3, TOTALS)).toBe('104 XMLs lidos em 3 arquivos: 30 notas novas e 20 já existentes.');
    expect(totalsLines(null)).toEqual([]);
  });

  it('faixa da 1b: sem bloco não mostra; atraso decidido pelo backend; previsão com a ressalva da sessão', () => {
    const now = new Date('2026-12-05T13:00:00-03:00');
    expect(collectorStrip(null, now)).toBeNull();
    const strip = collectorStrip(
      {
        lastImportAt: '2026-12-04T11:00:00-03:00', stale: true, staleHours: 24, mode: 'CATCH_UP',
        catchUp: { pendingDays: 40, estimatedRequests: 2400, estimatedFinishDate: '2026-12-06' },
      },
      now,
    )!;
    expect(strip.lastImport).toBe('Última importação de saídas PE: 04/12/2026 11:00');
    expect(strip.staleBanner).toBe('Saídas de PE sem importar há 26 h. Abra o Chrome e confirme o captcha do e-Fisco.');
    expect(strip.catchUp).toContain('previsão de término em 06/12/2026, se a sessão do e-Fisco continuar válida');
    const fresh = collectorStrip({ lastImportAt: '2026-12-04T14:00:00-03:00', stale: false, staleHours: 24, mode: 'NORMAL', catchUp: null }, now)!;
    expect(fresh.staleBanner).toBeNull();
    expect(fresh.catchUp).toBeNull();
    expect(hoursSince(null)).toBeNull();
  });

  it('erro: message da API; senão reserva por code com o limite do topo do corpo; senão a de reserva', () => {
    expect(errorText(httpError(400, { code: 'error.stateportal.import.too.many.files', message: 'Envie no máximo 50 arquivos.' }), 'x')).toBe('Envie no máximo 50 arquivos.');
    expect(errorText(httpError(400, { code: 'error.stateportal.import.too.many.files', maxFiles: 30 }), 'x')).toBe('Envie no máximo 30 arquivos por vez.');
    expect(errorText(httpError(413, { code: 'error.stateportal.import.too.large', maxMb: 50 }), 'x')).toBe('Os arquivos passam de 50 MB. Envie em partes.');
    expect(errorText(httpError(413, {}), 'x')).toContain('Envie em partes');
    expect(errorText(httpError(500, {}), 'reserva')).toBe('reserva');
    expect(errorText(httpError(400, { code: 'error.stateportal.import.unreadable' }), 'x')).toContain('ZIP corrompido');
    expect(rejectionText('error.stateportal.import.unreadable')).toContain('ZIP corrompido');
  });

  it('arquivos: só ZIP e XML; tamanho legível', () => {
    expect(acceptedFile('downloadNotas_20261203.zip')).toBeTrue();
    expect(acceptedFile('nota.XML')).toBeTrue();
    expect(acceptedFile('planilha.xlsx')).toBeFalse();
    expect(fileSizeText(1536 * 1024)).toBe('1,5 MB');
    expect(fileSizeText(300)).toBe('1 KB');
  });

  it('execuções: motivo com o status HTTP; em andamento e abandonada', () => {
    expect(runOutcomeText({ status: 'FINISHED', stopReason: 'HTTP_ERROR', httpStatus: 503 })).toBe('Erro HTTP do e-Fisco (503)');
    expect(runOutcomeText({ status: 'STARTED', stopReason: null, httpStatus: null })).toBe('Em andamento');
    expect(runOutcomeText({ status: 'ABANDONED', stopReason: null, httpStatus: null })).toContain('Abandonada');
    expect(runOutcomeText({ status: 'FINISHED', stopReason: 'XPTO', httpStatus: null })).toBe('XPTO');
    expect(runImportText({ importTotals: { stored: 1, alreadyPresent: 3 }, skippedTooMany: 0 })).toBe('1 nova · 3 já existentes');
    expect(runImportText({ importTotals: null, skippedTooMany: 2, extensionVersion: '0.1.0' })).toBe('0 novas · 0 já existentes · 2 dias acima de 500 · extensão 0.1.0');
  });

  it('canal do painel e utilitários', () => {
    expect(portalChannelView(null)).toBeNull();
    expect(portalChannelView({ status: 'STALE', coveredUntil: '2026-11-24', daysWithoutImport: 10 })).toEqual({
      label: 'Desatualizada', tone: 'warn', text: 'importado até 24/11/2026 · 10 dias sem importar',
    });
    expect(portalChannelView({ status: 'NOT_LINKED', coveredUntil: null, daysWithoutImport: null })?.text).toBe('vincule ao contador no e-Fisco');
    expect(formatDateTimeIso('2026-11-25T10:02:00-03:00')).toBe('25/11/2026 10:02');
    expect(totalPagesOf({ size: 50, totalElements: 179 })).toBe(4);
    expect(totalPagesOf({ size: 0, totalElements: 3 })).toBe(0);
  });
});

describe('state-portal-url (estado na URL)', () => {
  it('aba desconhecida vira cobertura; filtros desconhecidos viram o padrão; página começa em 0', () => {
    expect(tabFromParams(convertToParamMap({ aba: 'IMPORTAR' }))).toBe('importar');
    expect(tabFromParams(convertToParamMap({ aba: 'xpto' }))).toBe('cobertura');
    expect(coverageFilterFromParams(convertToParamMap({ situacao: 'stale', modelo: '65', empresa: ' c1 ', page: '2' }))).toEqual({
      status: 'STALE', model: '65', companyId: 'c1', page: 2,
    });
    expect(coverageFilterFromParams(convertToParamMap({ situacao: 'X', modelo: '57', page: '-1' }))).toEqual({
      status: null, model: null, companyId: null, page: 0,
    });
    expect(coverageParamsFromFilter({ status: null, model: null, companyId: null, page: 0 })).toEqual({
      situacao: null, modelo: null, empresa: null, page: null,
    });
  });

  it('lista vazia com mensagem verdadeira', () => {
    expect(coverageEmptyText({ status: null, model: null, companyId: null, page: 3 }, 120)).toContain('Esta página não existe mais');
    expect(coverageEmptyText({ status: 'STALE', model: null, companyId: null, page: 0 }, 0)).toContain('Nenhuma empresa com estes filtros');
    expect(coverageEmptyText({ status: null, model: null, companyId: null, page: 0 }, 0)).toContain('Nenhuma empresa de PE');
  });
});

describe('collector-view (extensão do Chrome)', () => {
  it('estado da extensão pelo ping ou pelo motivo de não responder', () => {
    expect(extensionStatusView(null, 'NOT_INSTALLED').title).toBe('Extensão não encontrada neste navegador');
    expect(extensionStatusView(null, 'NO_REPLY').tone).toBe('warn');
    const base: CollectorPingReply = {
      ok: true, version: '0.1.0', connected: true, running: false, progress: null, lastSummary: null,
      session: 'VALID', progressDone: null, progressTotal: null, lastOkAt: null, mode: null,
    };
    expect(extensionStatusView(base, null).title).toBe('Conectada (versão 0.1.0)');
    expect(extensionStatusView({ ...base, running: true, progress: 'Empresa 3 de 12' }, null).detail).toBe('Empresa 3 de 12');
    expect(extensionStatusView({ ...base, connected: false }, null).tone).toBe('warn');
  });

  it('lista de vinculadas: nunca lida, lida e falha mantendo a anterior', () => {
    expect(linkedStatusText(null)).toContain('ainda não foi lida');
    expect(linkedStatusText({ readAt: '2026-12-05T06:40:12-03:00', status: 'OK', matchedCount: 170, unmatchedCount: 13 })).toBe(
      'Lida em 05/12/2026 06:40 · 170 empresas do Taxify vinculadas · 13 vinculadas que não estão no Taxify',
    );
    expect(linkedStatusText({ readAt: '2026-12-05T06:40:12-03:00', status: 'ERROR', matchedCount: 1, unmatchedCount: 0 })).toContain('vale a lista anterior');
  });
});

describe('efisco-indicator-view (indicador do topo)', () => {
  const base: CollectorPingReply = {
    ok: true, version: '0.1.0', connected: true, running: false, progress: null, lastSummary: null,
    session: 'VALID', progressDone: null, progressTotal: null, lastOkAt: '2026-12-05T10:42:00-03:00', mode: 'NORMAL',
  };

  it('os quatro estados da decisão do Tony e a ação de cada um', () => {
    expect(indicatorView({ ...base, running: true, progressDone: 12, progressTotal: 38 }, false)).toEqual(
      jasmine.objectContaining({ label: 'e-Fisco: conectado · importando 12/38', action: 'menu' }),
    );
    expect(indicatorView(base, false)).toEqual(jasmine.objectContaining({ label: 'e-Fisco: em dia · 10:42', tone: 'ok', action: 'menu' }));
    expect(indicatorView({ ...base, session: 'EXPIRED' }, false)).toEqual(
      jasmine.objectContaining({ label: 'e-Fisco: sessão expirada', tone: 'danger', action: 'start' }),
    );
    expect(indicatorView(null, true)).toEqual(jasmine.objectContaining({ label: 'e-Fisco: instalar extensão', action: 'install' }));
  });

  it('desconectado dispara o fluxo; atraso aparece como carga pendente', () => {
    expect(indicatorView({ ...base, connected: false }, false).action).toBe('start');
    expect(indicatorView({ ...base, mode: 'CATCH_UP' }, false).label).toBe('e-Fisco: conectado · carga pendente · 10:42');
    expect(clockOf(null)).toBeNull();
  });
});
