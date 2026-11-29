import { HttpErrorResponse } from '@angular/common/http';
import { convertToParamMap } from '@angular/router';
import {
  eventSummary,
  featureErrorView,
  featureListQueryParams,
  FEATURE_LIST_DEFAULT,
  firmsApply,
  isConcurrentUpdate,
  killSwitchRestriction,
  parseFeatureListState,
  reasonProblem,
  stageChangeRestriction,
  stageLabel,
  summaryBadge,
  moduleOffBadge,
} from './feature-flag-view';

describe('feature-flag-view', () => {
  it('os 6 estágios e os 7 resumos têm texto e ícone (nunca só cor)', () => {
    expect(stageLabel('GENERAL')).toBe('Geral');
    expect(stageLabel(null)).toBe('Estágio desconhecido');
    for (const summary of ['OFF_BY_MODULE', 'OFF_BY_CEILING', 'OFF_BY_KILL_SWITCH', 'OFF_DEPRECATED', 'PLATFORM_ONLY', 'PILOT', 'ALL'] as const) {
      const badge = summaryBadge(summary);
      expect(badge.label).withContext(summary).not.toBe('');
      expect(badge.icon).withContext(summary).toBeTruthy();
    }
  });

  it('a lista de escritórios só vale em Piloto e Beta', () => {
    expect(firmsApply('PILOT')).toBeTrue();
    expect(firmsApply('BETA')).toBeTrue();
    expect(firmsApply('GENERAL')).toBeFalse();
    expect(firmsApply(null)).toBeFalse();
  });

  describe('quem pode o quê', () => {
    it('GENERAL: entrar ou sair só com o dono', () => {
      expect(stageChangeRestriction({ stage: 'PILOT' }, 'GENERAL', false).blocked).toBeTrue();
      expect(stageChangeRestriction({ stage: 'GENERAL' }, 'BETA', false).blocked).toBeTrue();
      expect(stageChangeRestriction({ stage: 'GENERAL' }, 'BETA', false).reason).toContain('dono da plataforma');
      expect(stageChangeRestriction({ stage: 'PILOT' }, 'GENERAL', true).blocked).toBeFalse();
    });

    it('os outros estágios são de qualquer admin', () => {
      expect(stageChangeRestriction({ stage: 'DEVELOPMENT' }, 'BETA', false).blocked).toBeFalse();
      expect(stageChangeRestriction({ stage: 'BETA' }, 'DEPRECATED', false).blocked).toBeFalse();
    });

    it('kill switch: acionar é de qualquer admin; soltar o de "exige dono" é só do dono', () => {
      expect(killSwitchRestriction({ killSwitch: false, requiresOwner: true }, false).blocked).toBeFalse();
      expect(killSwitchRestriction({ killSwitch: true, requiresOwner: true }, false).blocked).toBeTrue();
      expect(killSwitchRestriction({ killSwitch: true, requiresOwner: true }, true).blocked).toBeFalse();
      expect(killSwitchRestriction({ killSwitch: true, requiresOwner: false }, false).blocked).toBeFalse();
    });
  });

  it('motivo: 10 a 500 caracteres depois de aparar os espaços', () => {
    expect(reasonProblem('', 10, 500)).toContain('mínimo de 10');
    expect(reasonProblem('   curto   ', 10, 500)).not.toBeNull();
    expect(reasonProblem('motivo bom o bastante', 10, 500)).toBeNull();
    expect(reasonProblem('x'.repeat(501), 10, 500)).toContain('no máximo 500');
  });

  it('resumo do evento: estágio, kill switch e contagens da lista (sem nomes)', () => {
    expect(eventSummary({ type: 'STAGE_CHANGED', before: { stage: 'DEVELOPMENT' }, after: { stage: 'PILOT' } })).toBe('Em desenvolvimento → Piloto');
    expect(eventSummary({ type: 'KILL_SWITCH_ON', before: null, after: null })).toContain('Desligada');
    expect(eventSummary({ type: 'FIRMS_CHANGED', before: null, after: { added: ['a', 'b'], removed: ['c'], firmCount: 4 } })).toBe(
      '2 entraram, 1 saiu; total 4',
    );
  });

  describe('filtros na URL', () => {
    it('restaura o estado; valor desconhecido usa o padrão e a página começa em 0', () => {
      expect(parseFeatureListState(convertToParamMap({ aplicacao: 'taxify', estagio: 'PILOT', q: ' cte ', pagina: '2' }))).toEqual({
        application: 'taxify', stage: 'PILOT', q: 'cte', page: 2,
      });
      expect(parseFeatureListState(convertToParamMap({ aplicacao: 'x', estagio: 'NOPE', pagina: '-3' }))).toEqual(FEATURE_LIST_DEFAULT);
    });

    it('só o que difere do padrão vai para a URL', () => {
      expect(featureListQueryParams(FEATURE_LIST_DEFAULT)).toEqual({});
      expect(featureListQueryParams({ application: '', stage: 'BETA', q: 'x', page: 1 })).toEqual({ estagio: 'BETA', q: 'x', pagina: 1 });
    });
  });

  describe('erros', () => {
    const http = (status: number, body: object) => new HttpErrorResponse({ status, error: body });

    it('mensagem da API vence; sem ela, o texto de reserva por code', () => {
      expect(featureErrorView(http(400, { code: 'error.feature.flag.reason.required', message: 'Motivo da API' })).message).toBe('Motivo da API');
      expect(featureErrorView(http(403, { code: 'error.feature.flag.owner.required' })).message).toContain('dono da plataforma');
      expect(featureErrorView(http(500, {}), 'Falhou').message).toBe('Falhou');
    });

    it('extras do topo: currentVersion e invalidFirmIds', () => {
      const view = featureErrorView(http(409, { code: 'error.feature.flag.concurrent.update', currentVersion: 7 }));
      expect(view.currentVersion).toBe(7);
      expect(isConcurrentUpdate(http(409, { code: 'error.feature.flag.concurrent.update' }))).toBeTrue();
      expect(isConcurrentUpdate(http(409, { code: 'error.feature.module.disabled' }))).toBeFalse();
      expect(featureErrorView(http(400, { code: 'error.feature.flag.firms.invalid', invalidFirmIds: ['x', 3, 'y'] })).invalidFirmIds).toEqual(['x', 'y']);
    });
  });
});

describe('moduleOffBadge', () => {
  it('usa o teto quando existe, senão o valor de falha', () => {
    expect(moduleOffBadge({ ceiling: { variable: 'V', enabled: true }, failValue: false }).label).toContain('teto ligado: visível');
    expect(moduleOffBadge({ ceiling: { variable: 'V', enabled: false }, failValue: true }).label).toContain('teto desligado: oculta');
    expect(moduleOffBadge({ ceiling: null, failValue: true }).label).toContain('visível');
    expect(summaryBadge('OFF_BY_MODULE').label).toContain('Controle desligado');
  });
});
