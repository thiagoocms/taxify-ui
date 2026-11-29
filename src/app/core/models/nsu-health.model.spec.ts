import { READ_FAILURE_REASON_HINTS, READ_FAILURE_REASON_LABELS } from './nsu-health.model';

describe('motivos de erro de leitura do NSU', () => {
  it('NOT_DELIVERED tem rótulo e explicação; motivo desconhecido cai no nome técnico', () => {
    expect(READ_FAILURE_REASON_LABELS.NOT_DELIVERED).toBe('Não entregue pelo SIEG (em reconsulta)');
    expect(READ_FAILURE_REASON_HINTS.NOT_DELIVERED).toContain('5, 10, 20 min… até 12 h');
    expect(READ_FAILURE_REASON_HINTS.NOT_DELIVERED).toContain('buraco não recuperado');
    const unknown = 'OUTRO_MOTIVO';
    expect((READ_FAILURE_REASON_LABELS as Record<string, string>)[unknown] ?? unknown).toBe('OUTRO_MOTIVO');
  });
});
