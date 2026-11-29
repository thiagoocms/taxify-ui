import { WorkPeriod } from '../../core/models/work-context.model';
import {
  monthBounds,
  monthOf,
  parseWorkPeriod,
  periodFromInterval,
  periodFromParams,
  periodLabel,
  resolveInterval,
  resolveMonth,
  samePeriod,
} from './work-period';

const TODAY = new Date(2026, 10, 28);
const preset = (value: 'current-month' | 'last-month' | 'last-90' | 'all'): WorkPeriod => ({ kind: 'preset', preset: value });
const range = (from: string, to: string): WorkPeriod => ({ kind: 'range', from, to });
const month = (value: string): WorkPeriod => ({ kind: 'month', month: value });

describe('work-period', () => {
  describe('monthOf (CTX-RN-14)', () => {
    it('CT-01: "Mês anterior" vira 2026-10', () => {
      expect(monthOf(preset('last-month'), TODAY)).toBe('2026-10');
    });

    it('"Este mês" vira o mês de hoje e month vale ele mesmo', () => {
      expect(monthOf(preset('current-month'), TODAY)).toBe('2026-11');
      expect(monthOf(month('2026-09'), TODAY)).toBe('2026-09');
    });

    it('CT-05: intervalo dentro de um mês vira esse mês', () => {
      expect(monthOf(range('2026-11-03', '2026-11-20'), TODAY)).toBe('2026-11');
    });

    it('intervalo que cruza meses, 90 dias e todo o período não convertem', () => {
      expect(monthOf(range('2026-10-15', '2026-11-10'), TODAY)).toBeNull();
      expect(monthOf(preset('last-90'), TODAY)).toBeNull();
      expect(monthOf(preset('all'), TODAY)).toBeNull();
    });

    it('CT-10: "Este mês" escolhido em 30/11 vira dezembro em 01/12', () => {
      expect(monthOf(preset('current-month'), new Date(2026, 10, 30))).toBe('2026-11');
      expect(monthOf(preset('current-month'), new Date(2026, 11, 1))).toBe('2026-12');
    });
  });

  describe('resolveMonth (CTX-RN-15)', () => {
    it('sem período no contexto usa o padrão da tela, sem aviso', () => {
      expect(resolveMonth(null, '2026-10', TODAY)).toEqual({ month: '2026-10', notice: null });
    });

    it('CT-06: intervalo que cruza meses usa o padrão e avisa', () => {
      expect(resolveMonth(range('2026-10-15', '2026-11-10'), '2026-10', TODAY)).toEqual({
        month: '2026-10',
        notice: 'O período escolhido (15/10/2026 a 10/11/2026) tem mais de um mês. Mostrando outubro de 2026.',
      });
    });

    it('CT-07: 90 dias avisa e a NFS-e usa o padrão dela (mês atual)', () => {
      expect(resolveMonth(preset('last-90'), '2026-11', TODAY).month).toBe('2026-11');
      expect(resolveMonth(preset('last-90'), '2026-10', TODAY).notice).toContain('Últimos 90 dias');
    });

    it('todo o período tem o texto próprio', () => {
      expect(resolveMonth(preset('all'), '2026-10', TODAY).notice).toBe('Todo o período não se aplica aqui. Mostrando outubro de 2026.');
    });

    it('mês convertido não traz aviso', () => {
      expect(resolveMonth(preset('last-month'), '2026-09', TODAY)).toEqual({ month: '2026-10', notice: null });
    });
  });

  describe('resolveInterval (CTX-RN-16)', () => {
    const options = { allowAll: true };

    it('CT-02: mês qualquer vira "Personalizado" com o mês inteiro', () => {
      expect(resolveInterval(month('2026-09'), options, TODAY)!.period).toEqual({ key: 'custom', from: '2026-09-01', to: '2026-09-30' });
    });

    it('CT-03: o mês de hoje vira "Este mês" e o anterior "Mês anterior"', () => {
      expect(resolveInterval(month('2026-11'), options, TODAY)!.period).toEqual({ key: 'current-month', from: '2026-11-01', to: '2026-11-28' });
      expect(resolveInterval(month('2026-10'), options, TODAY)!.period).toEqual({ key: 'last-month', from: '2026-10-01', to: '2026-10-31' });
    });

    it('CT-04: ano bissexto vai até o dia 29', () => {
      expect(resolveInterval(month('2028-02'), options, new Date(2028, 4, 10))!.period.to).toBe('2028-02-29');
      expect(monthBounds('2027-02').to).toBe('2027-02-28');
    });

    it('CT-08: "Todo o período" no CT-e (sem allowAll) vira este mês, sem aviso', () => {
      const resolved = resolveInterval(preset('all'), { allowAll: false, maxDays: 366 }, TODAY)!;
      expect(resolved.period).toEqual({ key: 'current-month', from: '2026-11-01', to: '2026-11-28' });
      expect(resolved.notice).toBeNull();
    });

    it('na NF-e "Todo o período" vale e vai sem datas', () => {
      expect(resolveInterval(preset('all'), options, TODAY)!.period).toEqual({ key: 'all', from: '', to: '' });
    });

    it('CT-09: intervalo de 698 dias no CT-e volta ao padrão com o aviso de 366 dias', () => {
      const resolved = resolveInterval(range('2025-01-01', '2026-11-28'), { allowAll: false, maxDays: 366 }, TODAY)!;
      expect(resolved.period.key).toBe('current-month');
      expect(resolved.notice).toBe('O período escolhido passa de 366 dias. Mostrando este mês.');
    });

    it('intervalo de exatamente 366 dias vale', () => {
      const resolved = resolveInterval(range('2025-11-28', '2026-11-28'), { allowAll: false, maxDays: 366 }, TODAY)!;
      expect(resolved.period.key).toBe('custom');
      expect(resolved.notice).toBeNull();
    });

    it('sem período no contexto não resolve nada', () => {
      expect(resolveInterval(null, options, TODAY)).toBeNull();
    });

    it('CT-10: "Este mês" escolhido antes da virada vale de 01/12 a 01/12', () => {
      const resolved = resolveInterval(preset('current-month'), options, new Date(2026, 11, 1))!;
      expect(resolved.period).toEqual({ key: 'current-month', from: '2026-12-01', to: '2026-12-01' });
    });
  });

  describe('samePeriod (CTX-RN-12)', () => {
    it('presets pela chave e personalizado pelas datas', () => {
      expect(samePeriod(preset('last-month'), preset('last-month'), TODAY)).toBeTrue();
      expect(samePeriod(preset('last-month'), preset('current-month'), TODAY)).toBeFalse();
      expect(samePeriod(range('2026-11-01', '2026-11-10'), range('2026-11-01', '2026-11-10'), TODAY)).toBeTrue();
      expect(samePeriod(range('2026-11-01', '2026-11-10'), range('2026-11-01', '2026-11-11'), TODAY)).toBeFalse();
    });

    it('CT-26: out guardado não vale para novembro; o mês de hoje é o "Este mês"', () => {
      expect(samePeriod(preset('last-month'), month('2026-11'), TODAY)).toBeFalse();
      expect(samePeriod(preset('current-month'), month('2026-11'), TODAY)).toBeTrue();
      expect(samePeriod(range('2026-10-01', '2026-10-31'), month('2026-10'), TODAY)).toBeTrue();
    });

    it('nulo só combina com nulo', () => {
      expect(samePeriod(null, null)).toBeTrue();
      expect(samePeriod(null, preset('all'))).toBeFalse();
    });
  });

  describe('periodFromInterval / periodFromParams / parseWorkPeriod', () => {
    it('chip vira preset; personalizado só vale completo e em ordem', () => {
      expect(periodFromInterval('last-90', '', '')).toEqual(preset('last-90'));
      expect(periodFromInterval('custom', '2026-11-03', '2026-11-20')).toEqual(range('2026-11-03', '2026-11-20'));
      expect(periodFromInterval('custom', '2026-11-03', '')).toBeNull();
      expect(periodFromInterval('custom', '2026-11-20', '2026-11-03')).toBeNull();
    });

    it('CT-14: mes inválido é ignorado; o mes vence o periodo', () => {
      const params = (values: Record<string, string>) => (name: string) => values[name] ?? null;
      expect(periodFromParams(params({ mes: '2026-13' }))).toBeNull();
      expect(periodFromParams(params({ mes: '2026-08', periodo: 'all' }))).toEqual(month('2026-08'));
      expect(periodFromParams(params({ periodo: 'last-90' }))).toEqual(preset('last-90'));
      expect(periodFromParams(params({ periodo: 'custom', de: '2026-02-30', ate: '2026-03-01' }))).toBeNull();
      expect(periodFromParams(params({ periodo: 'custom', de: '2026-02-01', ate: '2026-03-01' }))).toEqual(range('2026-02-01', '2026-03-01'));
      expect(periodFromParams(params({ periodo: 'xyz' }))).toBeNull();
    });

    it('storage adulterado não passa', () => {
      expect(parseWorkPeriod({ kind: 'preset', preset: 'forever' })).toBeNull();
      expect(parseWorkPeriod({ kind: 'month', month: '2026-1' })).toBeNull();
      expect(parseWorkPeriod('x')).toBeNull();
      expect(parseWorkPeriod({ kind: 'range', from: '2026-11-10', to: '2026-11-01' })).toBeNull();
    });
  });

  it('periodLabel traz o texto do indicador', () => {
    expect(periodLabel(month('2026-10'))).toBe('Outubro de 2026');
    expect(periodLabel(preset('current-month'))).toBe('Este mês');
    expect(periodLabel(range('2026-09-01', '2026-11-15'))).toBe('01/09/2026 a 15/11/2026');
    expect(periodLabel(preset('all'))).toBe('Todo o período');
  });
});
