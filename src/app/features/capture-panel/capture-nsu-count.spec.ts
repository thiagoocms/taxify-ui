import { CaptureSideDTO } from '../../core/models/capture-panel.model';
import { nsuReachHint } from '../service-invoices/service-invoice-filter';
import { noCountInNsu } from './capture-nsu';

const side = (checkedAt: string | null, imported: number | null = 10): CaptureSideDTO => ({
  imported, totalSieg: 12, from: null, to: null, checkedAt, previousMonth: null,
});
const NOW = new Date('2026-11-29T15:00:00Z');

describe('Sem contagem (captura pelo NSU), N2-RN-10c', () => {
  it('só no modo NSU: contagem de mais de 48 h (ou sem data) vira "sem contagem"', () => {
    expect(noCountInNsu('NSU', side('2026-11-26T10:00:00'), NOW)).toBeTrue();
    expect(noCountInNsu('NSU', side(null), NOW)).toBeTrue();
    expect(noCountInNsu('NSU', side('2026-11-28T10:00:00'), NOW)).toBeFalse();
    expect(noCountInNsu('NSU', side('2026-11-26T10:00:00-03:00'), NOW)).toBeTrue();
  });

  it('em paralelo, por período, sem verificação ou sem o lado, a contagem continua valendo', () => {
    expect(noCountInNsu('PARALLEL', side('2026-11-20T10:00:00'), NOW)).toBeFalse();
    expect(noCountInNsu('PERIOD', side('2026-11-20T10:00:00'), NOW)).toBeFalse();
    expect(noCountInNsu('NSU', side('2026-11-20T10:00:00', null), NOW)).toBeFalse();
    expect(noCountInNsu('NSU', null, NOW)).toBeFalse();
    expect(noCountInNsu(undefined, side(null), NOW)).toBeFalse();
  });
});

describe('dica do "Buscar no SIEG" no modo NSU', () => {
  it('só nos atalhos de mês e só com o NSU', () => {
    expect(nsuReachHint('current-month', true)).toBe('Este mês chega sozinho pelo NSU; o pedido só baixa o que faltar.');
    expect(nsuReachHint('last-month', true)).not.toBeNull();
    expect(nsuReachHint('current-month', false)).toBeNull();
    expect(nsuReachHint('custom', true)).toBeNull();
  });
});
