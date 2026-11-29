import { HttpErrorResponse } from '@angular/common/http';
import { apiErrorBody, apiErrorCode, apiErrorMessage, httpStatusOf } from '../../core/models/api-error.model';
import {
  FEATURE_ERROR_FALLBACKS,
  FEATURE_ERRORS,
  FEATURE_STAGES,
  FeatureEffectiveSummary,
  FeatureEventDTO,
  FeatureEventType,
  FeatureStage,
  PlatformFeatureDTO,
} from '../../core/models/feature-flag.model';

/** Regras de exibição do console de funcionalidades (funções puras). */

export type BadgeTone = '' | 'info' | 'ok' | 'warn' | 'danger';

export interface FeatureBadge {
  label: string;
  tone: BadgeTone;
  /** Ícone (nunca só cor): nome do ícone FontAwesome sem prefixo. */
  icon: 'circle-check' | 'circle-xmark' | 'flask' | 'users' | 'ban';
}

export const FEATURE_STAGE_LABELS: Record<FeatureStage, string> = {
  DEVELOPMENT: 'Em desenvolvimento',
  INTERNAL: 'Interna',
  PILOT: 'Piloto',
  BETA: 'Beta',
  GENERAL: 'Geral',
  DEPRECATED: 'Descontinuada',
};

export const FEATURE_STAGE_HINTS: Record<FeatureStage, string> = {
  DEVELOPMENT: 'Só os administradores da plataforma, por usuário.',
  INTERNAL: 'Todos os usuários do escritório da plataforma (CS Hub).',
  PILOT: 'O CS Hub e os escritórios da lista.',
  BETA: 'Nesta versão, igual ao piloto: o CS Hub e os escritórios da lista.',
  GENERAL: 'Todos os escritórios.',
  DEPRECATED: 'Ninguém.',
};

export const FEATURE_SUMMARY_BADGES: Record<FeatureEffectiveSummary, FeatureBadge> = {
  OFF_BY_MODULE: { label: 'Controle desligado: vale a configuração do servidor', tone: 'warn', icon: 'circle-xmark' },
  OFF_BY_CEILING: { label: 'Desligada: variável de ambiente', tone: 'danger', icon: 'circle-xmark' },
  OFF_BY_KILL_SWITCH: { label: 'Desligada: kill switch', tone: 'danger', icon: 'ban' },
  OFF_DEPRECATED: { label: 'Desligada: descontinuada', tone: '', icon: 'circle-xmark' },
  PLATFORM_ONLY: { label: 'Ligada só para a plataforma', tone: 'info', icon: 'flask' },
  PILOT: { label: 'Ligada para o piloto', tone: 'info', icon: 'users' },
  ALL: { label: 'Ligada para todos', tone: 'ok', icon: 'circle-check' },
};

export function stageLabel(stage: FeatureStage | null | undefined): string {
  return stage ? FEATURE_STAGE_LABELS[stage] : 'Estágio desconhecido';
}

/** Com o módulo desligado vale o teto do servidor (ou o valor de falha, sem teto): diz se fica visível. */
export function moduleOffBadge(feature: Pick<PlatformFeatureDTO, 'ceiling' | 'failValue'>): FeatureBadge {
  const visible = feature.ceiling ? feature.ceiling.enabled : feature.failValue;
  return {
    label: `Controle desligado: vale a configuração do servidor (teto ${visible ? 'ligado: visível' : 'desligado: oculta'})`,
    tone: visible ? 'info' : 'warn',
    icon: visible ? 'circle-check' : 'circle-xmark',
  };
}

export function summaryBadge(summary: FeatureEffectiveSummary, feature?: Pick<PlatformFeatureDTO, 'ceiling' | 'failValue'>): FeatureBadge {
  if (summary === 'OFF_BY_MODULE' && feature) return moduleOffBadge(feature);
  return FEATURE_SUMMARY_BADGES[summary] ?? { label: String(summary), tone: '', icon: 'circle-xmark' };
}

/** A lista de escritórios só vale em Piloto e Beta (ROM-RN-02). */
export function firmsApply(stage: FeatureStage | null): boolean {
  return stage === 'PILOT' || stage === 'BETA';
}

// ------------------------------------------------------------- Quem pode --

export interface Restriction {
  /** Desabilitado, com o porquê. */
  blocked: boolean;
  reason: string | null;
}

const ALLOWED: Restriction = { blocked: false, reason: null };

/** GENERAL: só o dono entra ou sai (P-ROM-03). */
export function stageChangeRestriction(
  feature: Pick<PlatformFeatureDTO, 'stage'>,
  target: FeatureStage,
  platformOwner: boolean,
): Restriction {
  if (platformOwner) return ALLOWED;
  if (target === 'GENERAL' || feature.stage === 'GENERAL') {
    return {
      blocked: true,
      reason: 'Só o dono da plataforma leva uma funcionalidade para Geral ou a tira de Geral, porque muda o acesso de todos os escritórios.',
    };
  }
  return ALLOWED;
}

/** Acionar o kill switch é de qualquer admin; soltar o de feature "exige dono" é só do dono (P-ROM-02). */
export function killSwitchRestriction(
  feature: Pick<PlatformFeatureDTO, 'killSwitch' | 'requiresOwner'>,
  platformOwner: boolean,
): Restriction {
  if (feature.killSwitch && feature.requiresOwner && !platformOwner) {
    return {
      blocked: true,
      reason: 'Só o dono da plataforma solta o kill switch desta funcionalidade. Qualquer administrador pode acioná-lo.',
    };
  }
  return ALLOWED;
}

export const MODULE_OFF_NOTICE = 'Módulo desligado no servidor: as mudanças não têm efeito até ligar.';

// ------------------------------------------------------------------ Motivo --

/** Motivo válido: entre `min` e `max` caracteres depois de tirar os espaços das pontas. */
export function reasonProblem(reason: string | null | undefined, min: number, max: number): string | null {
  const length = (reason ?? '').trim().length;
  if (length < min) return `Informe o motivo da mudança (mínimo de ${min} caracteres).`;
  if (length > max) return `O motivo aceita no máximo ${max} caracteres.`;
  return null;
}

// ---------------------------------------------------------------- Histórico --

export const FEATURE_EVENT_LABELS: Record<FeatureEventType, string> = {
  SEEDED: 'Cadastrada',
  STAGE_CHANGED: 'Estágio alterado',
  KILL_SWITCH_ON: 'Kill switch acionado',
  KILL_SWITCH_OFF: 'Kill switch solto',
  FIRMS_CHANGED: 'Escritórios alterados',
};

function stageText(value: unknown): string {
  return typeof value === 'string' && value in FEATURE_STAGE_LABELS ? FEATURE_STAGE_LABELS[value as FeatureStage] : String(value ?? '—');
}

function count(value: unknown): number {
  return Array.isArray(value) ? value.length : 0;
}

/** Resumo do antes e depois de um evento (só ids e contagens: o histórico não guarda nome). */
export function eventSummary(event: Pick<FeatureEventDTO, 'type' | 'before' | 'after'>): string {
  switch (event.type) {
    case 'STAGE_CHANGED':
      return `${stageText(event.before?.['stage'])} → ${stageText(event.after?.['stage'])}`;
    case 'KILL_SWITCH_ON':
      return 'Desligada para todos';
    case 'KILL_SWITCH_OFF':
      return 'Voltou a seguir o estágio';
    case 'FIRMS_CHANGED': {
      const added = count(event.after?.['added']);
      const removed = count(event.after?.['removed']);
      const total = event.after?.['firmCount'];
      const base = `${added} ${added === 1 ? 'entrou' : 'entraram'}, ${removed} ${removed === 1 ? 'saiu' : 'saíram'}`;
      return typeof total === 'number' ? `${base}; total ${total}` : base;
    }
    case 'SEEDED':
      return event.after?.['stage'] ? `Estágio inicial: ${stageText(event.after['stage'])}` : 'Criada pela migration';
    default:
      return '';
  }
}

// -------------------------------------------------------- Filtros na URL --

interface ParamReader {
  get(name: string): string | null;
}

export interface FeatureListUrlState {
  application: string;
  stage: FeatureStage | '';
  q: string;
  /** Página da API, a partir de 0. */
  page: number;
}

export const FEATURE_LIST_DEFAULT: FeatureListUrlState = { application: '', stage: '', q: '', page: 0 };

/** Restaura o filtro pela URL; valor desconhecido usa o padrão. */
export function parseFeatureListState(params: ParamReader): FeatureListUrlState {
  const application = params.get('aplicacao');
  const stage = params.get('estagio');
  const page = Number(params.get('pagina'));
  return {
    application: application === 'taxify' ? application : '',
    stage: FEATURE_STAGES.includes(stage as FeatureStage) ? (stage as FeatureStage) : '',
    q: (params.get('q') ?? '').trim().slice(0, 100),
    page: Number.isInteger(page) && page > 0 ? page : 0,
  };
}

/** Só o que difere do padrão vai para a URL. */
export function featureListQueryParams(state: FeatureListUrlState): Record<string, string | number> {
  const params: Record<string, string | number> = {};
  if (state.application) params['aplicacao'] = state.application;
  if (state.stage) params['estagio'] = state.stage;
  if (state.q.trim()) params['q'] = state.q.trim();
  if (state.page > 0) params['pagina'] = state.page;
  return params;
}

// ------------------------------------------------------------------ Erros --

export interface FeatureErrorView {
  code: string | null;
  status: number;
  message: string;
  /** Extras do topo do corpo. */
  currentVersion: number | null;
  invalidFirmIds: string[];
}

/** Mensagem da API quando vier; senão o texto de reserva por code; senão o genérico. */
export function featureErrorView(error: unknown, fallback = 'Não foi possível concluir. Tente de novo.'): FeatureErrorView {
  const code = apiErrorCode(error);
  const body = apiErrorBody(error) as Record<string, unknown> | null;
  const ids = body?.['invalidFirmIds'];
  return {
    code,
    status: httpStatusOf(error),
    message: apiErrorMessage(error) ?? (code ? FEATURE_ERROR_FALLBACKS[code] : undefined) ?? fallback,
    currentVersion: typeof body?.['currentVersion'] === 'number' ? (body['currentVersion'] as number) : null,
    invalidFirmIds: Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [],
  };
}

export function isConcurrentUpdate(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.status === 409 && apiErrorCode(error) === FEATURE_ERRORS.concurrentUpdate;
}
