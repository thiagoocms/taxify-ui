import { HttpErrorResponse } from '@angular/common/http';
import { convertToParamMap } from '@angular/router';
import {
  consoleLoadErrorText,
  failuresEmptyText,
  failuresFilterFromParams,
  failuresParamsFromFilter,
  failurePosition,
  firmsEmptyText,
  firmsFilterFromParams,
  firmsParamsFromFilter,
  firstLoadText,
  hasFirmsRefinement,
  lagLabel,
  parallelLabel,
  reprocessConfirmationText,
  reprocessResultText,
  tabFromParam,
  todayView,
} from './nsu-console';

describe('nsu-console: filtros na URL', () => {
  it('saúde: valor desconhecido usa o padrão, a página começa em 0 e o padrão sai da URL', () => {
    const empty = firmsFilterFromParams(convertToParamMap({}));
    expect(empty).toEqual({ health: null, mode: null, sort: 'health,desc', page: 0 });
    const odd = firmsFilterFromParams(convertToParamMap({ saude: 'x', modo: 'y', ordem: 'z', page: '-3' }));
    expect(odd).toEqual(empty);
    const filter = firmsFilterFromParams(convertToParamMap({ saude: 'critical', modo: 'parallel', ordem: 'atraso', page: '2' }));
    expect(filter).toEqual({ health: 'CRITICAL', mode: 'PARALLEL', sort: 'lagNsu,desc', page: 2 });
    expect(firmsParamsFromFilter(filter)).toEqual({ saude: 'CRITICAL', modo: 'PARALLEL', ordem: 'atraso', page: 2 });
    expect(firmsParamsFromFilter(empty)).toEqual({ saude: null, modo: null, ordem: null, page: null });
  });

  it('erros de leitura: situação, motivo e escritório', () => {
    const filter = failuresFilterFromParams(convertToParamMap({ escritorio: 'f1', situacao: 'still_failing', motivo: 'NOT_XML', page: '1' }));
    expect(filter).toEqual({ firmId: 'f1', status: 'STILL_FAILING', reason: 'NOT_XML', page: 1 });
    expect(failuresParamsFromFilter(filter)).toEqual({ escritorio: 'f1', situacao: 'STILL_FAILING', motivo: 'NOT_XML', page: 1 });
    expect(failuresFilterFromParams(convertToParamMap({ situacao: 'foo', motivo: 'bar' }))).toEqual({ firmId: null, status: null, reason: null, page: 0 });
  });

  it('aba desconhecida volta para a saúde', () => {
    expect(tabFromParam('leitura')).toBe('leitura');
    expect(tabFromParam('x')).toBe('saude');
    expect(tabFromParam(null)).toBe('saude');
  });

  it('vazio: mensagem diferente com e sem filtro', () => {
    expect(firmsEmptyText({ health: 'CRITICAL', mode: null, sort: 'health,desc', page: 0 })).toContain('estes filtros');
    expect(firmsEmptyText({ health: null, mode: null, sort: 'health,desc', page: 0 })).toContain('Nenhum escritório com a captura por NSU');
    expect(failuresEmptyText({ firmId: null, status: null, reason: null, page: 0 })).toContain('Nenhum documento deixou de ser lido');
    expect(hasFirmsRefinement({ health: null, mode: null, sort: 'lagNsu,asc', page: 0 })).toBeTrue();
  });
});

describe('nsu-console: exibição', () => {
  it('atraso e primeira carga', () => {
    expect(lagLabel(null)).toBe('Sem leitura ainda');
    expect(lagLabel(0)).toBe('Em dia');
    expect(lagLabel(1250)).toBe('1.250 NSU atrás');
    expect(firstLoadText(null)).toBeNull();
    expect(firstLoadText({ remainingNsu: 12500, estimatedEndAt: null })).toBe('Faltam 12.500 NSU; sem previsão ainda');
    expect(firstLoadText({ remainingNsu: 12500, estimatedEndAt: '2026-11-30T17:30:00Z' })).toBe('Faltam 12.500 NSU; fim previsto 30/11/2026 14:30');
  });

  it('hoje: zeros não aparecem nos extras', () => {
    const view = todayView({ requests: 1, fetched: 600, storedNew: 580, unmatched: 20, parseErrors: 0, skippedNsu: 2, discardedTooOld: 0 });
    expect(view?.main).toBe('1 consulta · 600 baixados · 580 novos');
    expect(view?.extras).toEqual(['20 sem empresa no Taxify', '2 NSU pulados']);
    expect(todayView(null)).toBeNull();
  });

  it('paralelo: atrasado vence, depois pronto', () => {
    expect(parallelLabel(null)).toBeNull();
    expect(parallelLabel({ streakDays: 31, requiredDays: 30, ready: true, overdue: true })).toEqual({ text: '31 de 30 dias', state: 'Atrasado' });
    expect(parallelLabel({ streakDays: 30, requiredDays: 30, ready: true, overdue: false })?.state).toBe('Pronto para encerrar');
    expect(parallelLabel({ streakDays: 3, requiredDays: 30, ready: false, overdue: false })?.state).toBeNull();
  });

  it('posição do erro: NSU conhecido com o lote, ou só o lote', () => {
    expect(failurePosition({ nsu: 1230, lotFrom: 1201, lotTo: 1250 })).toBe('NSU 1.230 (lote 1.201 a 1.250)');
    expect(failurePosition({ nsu: null, lotFrom: 1201, lotTo: 1250 })).toBe('lote 1.201 a 1.250');
  });

  it('reprocessar: a confirmação não promete resultado', () => {
    const text = reprocessConfirmationText('Escritório Fictício', false);
    expect(text).toContain('Escritório Fictício');
    expect(text).toContain('pode continuar falhando');
    expect(reprocessResultText(3)).toBe('3 erros marcados para o próximo ciclo do NSU.');
    expect(reprocessResultText(0)).toContain('Nada para reprocessar');
  });

  it('erro de carga: message da API, campo do 400 e sem rede', () => {
    const http = (status: number, error: object | null) => new HttpErrorResponse({ status, error });
    expect(consoleLoadErrorText(http(0, null), 'a lista')).toContain('conectar ao servidor');
    expect(consoleLoadErrorText(http(400, { code: 'error.capture.filter.invalid', message: 'Filtro inválido.', invalidField: 'sort' }), 'a lista')).toBe(
      'Filtro inválido. Confira a ordem.',
    );
    expect(consoleLoadErrorText(http(500, {}), 'a saúde do NSU')).toBe('Não foi possível carregar a saúde do NSU. Tente de novo.');
  });
});
