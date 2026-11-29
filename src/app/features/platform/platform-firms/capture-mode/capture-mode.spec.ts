import { CaptureProviderDTO } from '../../../../core/models/capture-provider.model';
import {
  addDaysIso,
  availableChoices,
  buildRequest,
  confirmationText,
  effectiveModeText,
  nsuOffInEnvironment,
  storedModeText,
  parallelDateError,
} from './capture-mode';

const base: CaptureProviderDTO = {
  firmId: 'f1',
  providerKey: 'SIEG',
  mode: 'PERIOD',
  enabled: false,
  validFrom: null,
  parallelUntil: null,
  effectiveMode: 'PERIOD',
  nsuEnabledInEnvironment: true,
  parallelDays: 30,
  parallelExit: null,
  overdue: false,
  ready: false,
  streakDays: 0,
  requiredDays: 30,
  credential: null,
  preconditions: [],
};
const parallel: CaptureProviderDTO = { ...base, mode: 'NSU', enabled: true, validFrom: '2026-11-28', parallelUntil: '2026-12-28', effectiveMode: 'PARALLEL' };
const nsu: CaptureProviderDTO = { ...parallel, parallelUntil: '2026-11-27', effectiveMode: 'NSU' };

describe('capture-mode', () => {
  it('soma dias sem depender do fuso e cruza mês e ano', () => {
    expect(addDaysIso('2026-11-28', 30)).toBe('2026-12-28');
    expect(addDaysIso('2026-12-20', 30)).toBe('2027-01-19');
    expect(addDaysIso('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('texto do modo em vigor', () => {
    expect(effectiveModeText(base)).toBe('Por período');
    expect(effectiveModeText(parallel)).toBe('Paralelo até 28/12/2026');
    expect(effectiveModeText(nsu)).toBe('NSU');
  });

  it('avisa do ambiente só quando o backend diz que o NSU está desligado', () => {
    expect(nsuOffInEnvironment({ ...parallel, nsuEnabledInEnvironment: false, effectiveMode: 'PERIOD' })).toBeTrue();
    expect(nsuOffInEnvironment(base)).toBeFalse();
    expect(nsuOffInEnvironment(parallel)).toBeFalse();
  });

  it('mostra o que está gravado quando o ambiente está desligado', () => {
    const off = { ...parallel, nsuEnabledInEnvironment: false, effectiveMode: 'PERIOD' as const };
    expect(storedModeText(off, '2026-11-28')).toBe('Gravado: paralelo até 28/12/2026');
    expect(storedModeText({ ...off, parallelUntil: null }, '2026-11-28')).toBe('Gravado: NSU');
    expect(storedModeText({ ...off, parallelUntil: '2026-11-27' }, '2026-11-28')).toBe('Gravado: NSU');
    expect(storedModeText({ ...base, nsuEnabledInEnvironment: false }, '2026-11-28')).toBeNull();
    expect(storedModeText(parallel, '2026-11-28')).toBeNull();
  });

  it('oferece só as trocas que mudam algo', () => {
    expect(availableChoices(base)).toEqual(['PARALLEL', 'NSU']);
    expect(availableChoices(parallel)).toEqual(['PERIOD', 'PARALLEL', 'NSU']);
    expect(availableChoices(nsu)).toEqual(['PERIOD', 'PARALLEL']);
  });

  it('valida a data do paralelo', () => {
    expect(parallelDateError('', '2026-11-28')).toBeTruthy();
    expect(parallelDateError('2026-11-27', '2026-11-28')).toBeTruthy();
    expect(parallelDateError('2026-11-28', '2026-11-28')).toBeNull();
  });

  it('monta o corpo do PUT; NSU direto é parallel:false sem data final', () => {
    expect(buildRequest('PERIOD', '2026-12-28')).toEqual({ providerKey: 'SIEG', mode: 'PERIOD' });
    expect(buildRequest('PARALLEL', '2026-12-28')).toEqual({ providerKey: 'SIEG', mode: 'NSU', parallelUntil: '2026-12-28' });
    expect(buildRequest('NSU', '2026-12-28')).toEqual({ providerKey: 'SIEG', mode: 'NSU', parallel: false });
  });

  it('a confirmação explica o efeito e só avisa do ambiente quando ele está desligado', () => {
    const parallelText = confirmationText('PARALLEL', 'Escritório X', '2026-12-28');
    expect(parallelText).toContain('28/12/2026');
    expect(parallelText).toContain('painel de captura compara');
    expect(parallelText).not.toContain('desligada no ambiente');
    expect(confirmationText('PARALLEL', 'Escritório X', '2026-12-28', true)).toContain('desligada no ambiente');
    expect(confirmationText('NSU', 'Escritório X', '')).toContain('Só a captura por NSU roda');
    expect(confirmationText('NSU', 'Escritório X', '', true)).not.toContain('TAXIFY_');
  });
});
