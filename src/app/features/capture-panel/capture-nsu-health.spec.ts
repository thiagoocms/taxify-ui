import { CaptureNsuDTO } from '../../core/models/capture-panel.model';
import { firstLoadLine, nsuHealthView } from './capture-nsu';

const nsu = (overrides: Partial<CaptureNsuDTO> = {}): CaptureNsuDTO => ({
  lagNsu: 0, lastSuccessAt: null, gap: null, parallel: null, health: 'OK', reasons: [], readFailuresPending: 0, healthMessage: null, firstLoad: null,
  ...overrides,
});

describe('capture-nsu: saúde do canal SIEG', () => {
  it('sem o campo health (backend sem a fase 2 ou modo por período), nada é mostrado', () => {
    expect(nsuHealthView(null)).toBeNull();
    expect(nsuHealthView({ lagNsu: 0, lastSuccessAt: null, gap: null, parallel: null })).toBeNull();
  });

  it('em ordem: texto, tom e ícone', () => {
    const view = nsuHealthView(nsu())!;
    expect(view.label).toBe('Em ordem');
    expect(view.tone).toBe('ok');
    expect(view.reasons).toEqual([]);
    expect(view.readFailures).toBeNull();
  });

  it('atenção com motivos em pt e documentos não lidos', () => {
    const view = nsuHealthView(nsu({ health: 'ATTENTION', reasons: ['FAILING', 'READ_FAILURES_PENDING'], readFailuresPending: 2 }))!;
    expect(view.label).toBe('Atenção');
    expect(view.reasons).toEqual(['Falhas seguidas', 'Erros de leitura pendentes']);
    expect(view.readFailures).toBe('2 documentos que o NSU não conseguiu ler.');
  });

  it('chave ausente: a mensagem do backend vence e o motivo da chave não se repete', () => {
    const view = nsuHealthView(nsu({ health: 'CRITICAL', reasons: ['CREDENTIAL_MISSING', 'STALE_CRITICAL'], healthMessage: 'Sem chave do SIEG: informe em Integrações.' }))!;
    expect(view.message).toBe('Sem chave do SIEG: informe em Integrações.');
    expect(view.reasons).toEqual(['Sem ficar em dia há muito tempo']);
    expect(view.tone).toBe('danger');
  });

  it('primeira carga: o que falta e a previsão (ou a falta dela)', () => {
    expect(firstLoadLine(null)).toBeNull();
    expect(firstLoadLine({ remainingNsu: 5000, estimatedEndAt: null })).toBe('Primeira carga em andamento: faltam 5.000 NSU; ainda sem previsão.');
    const view = nsuHealthView(nsu({ health: 'FIRST_LOAD', reasons: ['FIRST_LOAD'], firstLoad: { remainingNsu: 5000, estimatedEndAt: '2026-11-30T17:30:00-03:00' } }))!;
    expect(view.firstLoad).toContain('fim previsto 30/11/2026 17:30');
    expect(view.reasons).toEqual([]);
  });
});
