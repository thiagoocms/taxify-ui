import { CaptureSyncNowResponseDTO } from '../../core/models/capture-panel.model';
import {
  captureMode,
  gapText,
  lagText,
  parallelLines,
  periodFailureText,
  periodOriginLabel,
  periodTaskLabel,
  syncOutcomeView,
} from './capture-nsu';

const queued = (extra: Partial<CaptureSyncNowResponseDTO> = {}): CaptureSyncNowResponseDTO => ({
  outcome: 'QUEUED',
  requestId: 'r1',
  status: 'PENDING',
  position: 0,
  estimatedAt: null,
  ...extra,
});

describe('capture-nsu (modo, atraso, lacuna e paralelo)', () => {
  it('sem o campo `mode`, vale o modo por período', () => {
    expect(captureMode(undefined)).toBe('PERIOD');
    expect(captureMode(null)).toBe('PERIOD');
    expect(captureMode('NSU')).toBe('NSU');
    expect(captureMode('PARALLEL')).toBe('PARALLEL');
  });

  it('atraso do NSU: em dia, N atrás, sem leitura', () => {
    expect(lagText({ lagNsu: 0 })).toContain('Em dia');
    expect(lagText({ lagNsu: 1250 })).toBe('1.250 NSU atrás');
    expect(lagText({ lagNsu: null })).toContain('sem leitura');
    expect(lagText(null)).toContain('sem leitura');
  });

  it('lacuna: faixa, NSU único ou nada', () => {
    expect(gapText(null)).toBeNull();
    expect(gapText({ from: 1200, to: 1250 })).toBe('Lacuna entre os NSU 1.200 e 1.250');
    expect(gapText({ from: 7, to: 7 })).toBe('Lacuna no NSU 7');
    expect(gapText({ from: 5, to: null })).toBe('Lacuna no NSU 5');
    expect(gapText({ from: null, to: null })).toBeNull();
  });

  it('paralelo: mostra o que veio e avisa quando o SIEG não informou a contagem', () => {
    expect(parallelLines(null)).toEqual([]);
    expect(parallelLines({ onlyPeriod: 2, onlyNsu: 0, providerCount: 100, nsuDelivered: 98 })).toEqual([
      '98 entregues pelo NSU',
      '100 informadas pelo SIEG',
      '2 só pelo período',
      '0 só pelo NSU',
    ]);
    expect(parallelLines({ onlyPeriod: 0, onlyNsu: 0, providerCount: null, nsuDelivered: 3 })[1]).toBe('Contagem do SIEG não informada');
  });
});

describe('capture-nsu (pedidos de período)', () => {
  it('rótulos: origem desconhecida volta como veio; tarefa por tipo e lado', () => {
    expect(periodOriginLabel('NSU_GAP')).toBe('Lacuna do NSU');
    expect(periodOriginLabel('NOVA')).toBe('NOVA');
    expect(periodTaskLabel({ documentType: 'NFE', side: 'RECEIVED' })).toBe('NF-e recebidas');
    expect(periodTaskLabel({ documentType: 'NFSE', side: null })).toBe('NFS-e');
  });

  it('desistência: texto do GAVE_UP; sem code, nada', () => {
    expect(periodFailureText('GAVE_UP')).toContain('Desistiu');
    expect(periodFailureText(null)).toBeNull();
  });
});

describe('capture-nsu (Sincronizar agora, NSU-RN-27)', () => {
  it('200 RESOLVED_BY_NSU: diz quantas notas chegaram e que nada ficou na fila', () => {
    const view = syncOutcomeView({
      outcome: 'RESOLVED_BY_NSU',
      requestId: null,
      status: null,
      position: null,
      estimatedAt: null,
      nsu: { status: 'DONE', fetched: 12, storedNew: 3, eventsStored: 1, cursorFrom: 10, cursorTo: 22, upToDate: true, durationMs: 800 },
    });
    expect(view.kind).toBe('resolved');
    expect(view.title).toBe('Resolvido pelo NSU');
    expect(view.message).toContain('Chegaram 3 notas novas e 1 evento.');
    expect(view.message).toContain('Não ficou nada na fila');
  });

  it('resolvido sem nota nova não inventa quantidade', () => {
    const view = syncOutcomeView({
      outcome: 'RESOLVED_BY_NSU',
      requestId: null,
      status: null,
      position: null,
      estimatedAt: null,
      nsu: { status: 'DONE', fetched: 0, storedNew: 0, eventsStored: 0, cursorFrom: 1, cursorTo: 1, upToDate: true, durationMs: 10 },
    });
    expect(view.message).toContain('Chegaram 0 notas novas.');
  });

  it('202 com motivo: o motivo, a posição somando 1 e a estimativa', () => {
    const view = syncOutcomeView(queued({ reason: 'MISSING', position: 2, estimatedAt: '2026-11-28T10:05:00-03:00' }));
    expect(view.kind).toBe('queued');
    expect(view.message).toContain('Ainda faltam notas do mês');
    expect(view.message).toContain('posição 3');
    expect(view.message).toContain('estimativa');
  });

  it('202 com o NSU ocupado ou com falha explica o estado do NSU', () => {
    expect(syncOutcomeView(queued({ reason: 'NSU_UNAVAILABLE', nsu: { status: 'BUSY', fetched: 0, storedNew: 0, eventsStored: 0, cursorFrom: null, cursorTo: null, upToDate: false, durationMs: 0 } })).message).toContain('outra rodada');
    expect(syncOutcomeView(queued({ nsu: { status: 'FAILED', fetched: 0, storedNew: 0, eventsStored: 0, cursorFrom: null, cursorTo: null, upToDate: false, durationMs: 0 } })).message).toContain('falhou');
  });

  it('202 antigo, sem `outcome`, `reason` nem `nsu`: continua funcionando como fila', () => {
    const old = { requestId: 'r1', status: 'PENDING', position: 0, estimatedAt: null } as CaptureSyncNowResponseDTO;
    const view = syncOutcomeView(old);
    expect(view.kind).toBe('queued');
    expect(view.message).toBe('Na fila do SIEG: posição 1.');
  });

  it('NSU_NOT_ENABLED diz que o escritório não usa o NSU', () => {
    expect(syncOutcomeView(queued({ reason: 'NSU_NOT_ENABLED' })).message).toContain('não usa o NSU');
  });
});
