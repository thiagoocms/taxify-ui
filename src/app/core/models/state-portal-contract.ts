import { environment } from '../../../environments/environment';

/**
 * Contrato do front com o backend para a captura das saídas no portal estadual (spec
 * `2026-12-04-captura-saidas-por-uf`, revisão 4). Tudo o que a spec define está em `state-portal.model.ts`; este
 * arquivo isola os detalhes que a spec NÃO define e que o front precisou supor. Cada item marcado com
 * "SUPOSIÇÃO" precisa ser confirmado (ou corrigido aqui, num lugar só) pelo backend.
 *
 * Resumo das suposições (para alinhar com o backend):
 * 1. Token do coletor (PES-RN-23): a spec diz que o Taxify "emite um token e o entrega à extensão", sem rota.
 *    SUPOSIÇÃO: `POST /integrations/state-portal/{uf}/collector-token` → 200 `{token, expiresAt}` (sessão do Taxify,
 *    ADMIN e FISCAL) e `DELETE` na mesma rota → 204 (revoga os tokens do usuário). Erros: os da 6.5.
 * 2. Histórico das execuções do coletor (F-PES-04, PES-RN-25): a spec cita a tela, sem rota.
 *    SUPOSIÇÃO: `GET /integrations/state-portal/collection-runs?page=0&size=20` no mesmo formato de página da 6.2
 *    (`{content, page, size, totalElements}`), ordenado por `startedAt` decrescente; ADMIN vê todas, FISCAL as dele.
 * 3. Página da 6.3: a spec não diz o formato. SUPOSIÇÃO: o mesmo da 6.2 (`{content, page, size, totalElements}`).
 * 4. "Última importação de saídas PE", faixa de 24 h e previsão da carga (PES-RN-28): a spec não diz em qual
 *    resposta vêm. SUPOSIÇÃO: bloco `collector` (ver {@link StatePortalCollectorStatusDTO}) na raiz da 6.2 e em
 *    `summary.statePortalCollector` do painel (6.4); ausente/nulo com a 1b desligada (sem faixa).
 * 5. Dias pendentes por empresa e modelo (PES-RN-28): SUPOSIÇÃO: `models[].pendingDays` e
 *    `models[].tooManyResultsDays` na 6.2.
 * 6. Painel (6.4): `channels.STATE_PORTAL` como na spec; o filtro `statePortalStatus` aceita os mesmos valores da
 *    situação da 6.2. `summary.statePortalStale` = quantidade de empresas `STALE` (SUPOSIÇÃO: é contagem).
 * 7. "Sincronizar agora" (seção 13): SUPOSIÇÃO: a resposta ganha a fonte `STATE_PORTAL`, que na fase 1/1b vem sempre
 *    `NOT_APPLICABLE` com um dos motivos de {@link STATE_PORTAL_SYNC_REASONS} (`ASSISTED_ONLY` = coleta pela
 *    extensão ou importação do ZIP; nunca dispara nada no e-Fisco pelo servidor).
 * 8. Chaves do catálogo de funcionalidades: a spec chama de `state-portal-import` e `state-portal-collector`.
 *    SUPOSIÇÃO: no mapa do `GET /features/me` vêm como {@link STATE_PORTAL_FEATURE_KEYS}. O front não depende delas
 *    para funcionar: sem a chave, a tela usa a resposta da API (404 `error.stateportal.disabled` = desligado).
 * 9. O token do coletor também precisa valer nas rotas 6.10 (`missing-keys`) e 6.11 (`days`), que a extensão usa;
 *    o CA-PES-22 cita só 6.1, 6.5, 6.6 e 6.7.
 * 10. A 6.7 (`finish`) "revoga o token" (PES-RN-23), mas a PES-RN-27 usa o mesmo token nas rodadas do dia (TTL 12 h).
 *    SUPOSIÇÃO do front e da extensão: o `finish` encerra a execução e NÃO revoga o token; ele só cai pelo TTL ou
 *    pelo "Desconectar". Se o backend revogar no `finish`, as rodadas agendadas param até o Fiscal reconectar.
 * 11. A 6.5 recebe o tipo da rodada: SUPOSIÇÃO `?runType=MAIN|INTRADAY|CATCH_UP|MANUAL` e o header
 *    `X-Taxify-Extension-Version` (para `extension_version` da execução).
 * 12. Regras do Tony depois da revisão 4 (a spec ainda não traz): (a) rodadas a cada 2 h e a cada 10 min valem 24 h
 *    por dia; a janela de horário vira opcional: a extensão só a aplica com `schedule.intradayWindowEnabled=true`;
 *    (b) sem teto por sessão por padrão: `limits.maxRequestsPerSession` só vale com
 *    `limits.sessionCapEnabled=true` (o teto diário pela cota da 6.6 continua obrigatório).
 * 13. Telemetria da duração da sessão do e-Fisco (pedido do Tony, só tempos, contagens e motivo).
 *    SUPOSIÇÃO: `POST /integrations/state-portal/{uf}/session-stats` (token do coletor) → 204, corpo
 *    `{sessionStartedAt, firstOkAt, lastOkAt, endedDetectedAt, endReason, requestsOk, maxIdleMs, idleBeforeEndMs,
 *    minDurationMs, maxDurationMs, extensionVersion}`; `endReason` em EXPIRED_LOGIN_PAGE | CAPTCHA_AGAIN |
 *    HTTP_ERROR | USER_STOPPED | BROWSER_CLOSED | QUOTA. Ver `extensions/efisco-pe/src/lib/session-stats.js`.
 */

const BASE = `${environment.apiUrl}/integrations/state-portal`;

export const STATE_PORTAL_ROUTES = {
  /** 6.1: multipart `files`. */
  imports: (uf: string) => `${BASE}/${encodeURIComponent(uf)}/imports`,
  /** 6.3. */
  importHistory: `${BASE}/imports`,
  /** 6.2. */
  coverage: `${BASE}/coverage`,
  /** 6.8. */
  linked: (uf: string) => `${BASE}/${encodeURIComponent(uf)}/linked`,
  linkedRefresh: (uf: string) => `${BASE}/${encodeURIComponent(uf)}/linked/refresh`,
  /** SUPOSIÇÃO 1. */
  collectorToken: (uf: string) => `${BASE}/${encodeURIComponent(uf)}/collector-token`,
  /** SUPOSIÇÃO 2. */
  collectionRuns: `${BASE}/collection-runs`,
  /** SUPOSIÇÃO 13 (usada só pela extensão). */
  sessionStats: (uf: string) => `${BASE}/${encodeURIComponent(uf)}/session-stats`,
} as const;

/**
 * ID fixo da extensão "Taxify Coletor e-Fisco" carregada sem empacotar (a chave pública está no manifest de
 * `extensions/efisco-pe`). Muda se ela for publicada na Chrome Web Store (P-PES-14).
 */
export const COLLECTOR_EXTENSION_ID = 'dfjgkdifdnipnoeanbjibddpjjkeajkd';

/** SUPOSIÇÃO 8. */
export const STATE_PORTAL_FEATURE_KEYS = {
  import: 'taxify.capture.state-portal-import',
  collector: 'taxify.capture.state-portal-collector',
} as const;

/** SUPOSIÇÃO 7: motivos de "não se aplica" da fonte `STATE_PORTAL` no "Sincronizar agora" (seção 13 + PES-RN-02). */
export const STATE_PORTAL_SYNC_REASONS = [
  'UF_WITHOUT_PROVIDER',
  'UF_DISABLED',
  'COMPANY_WITHOUT_UF',
  'ASSISTED_ONLY',
  'NO_STATE_REGISTRATION',
  'NOT_LINKED',
] as const;
export type StatePortalSyncReason = (typeof STATE_PORTAL_SYNC_REASONS)[number];

/** SUPOSIÇÃO 1: resposta da emissão do token do coletor. */
export interface CollectorTokenDTO {
  token: string;
  /** ISO 8601 com `-03:00`. */
  expiresAt: string;
}

/** SUPOSIÇÃO 4: situação da coleta da 1b para a faixa de 24 h e a previsão da carga. */
export interface StatePortalCollectorStatusDTO {
  /** `finished_at` da última execução com dia `DONE` ou ZIP aceito; nulo = nunca importou. */
  lastImportAt: string | null;
  /** Calculado pelo backend: mais de `STALE_HOURS` sem importar. */
  stale: boolean;
  staleHours: number;
  mode: 'CATCH_UP' | 'NORMAL';
  catchUp: { pendingDays: number; estimatedRequests: number; estimatedFinishDate: string | null } | null;
}

/**
 * Mensagens entre a página do Taxify e a extensão (`externally_connectable`, PES-RN-23). A extensão confere a
 * origem do remetente e só aceita estas. O mesmo formato está em `extensions/efisco-pe/src/lib/contract.js`.
 */
export const COLLECTOR_MESSAGES = {
  ping: 'TAXIFY_COLLECTOR_PING',
  connect: 'TAXIFY_COLLECTOR_CONNECT',
  disconnect: 'TAXIFY_COLLECTOR_DISCONNECT',
  stop: 'TAXIFY_COLLECTOR_STOP',
} as const;

/** Sessão do e-Fisco vista pela extensão (só pelo que as rodadas observaram; sem requisição extra). */
export type CollectorSessionState = 'VALID' | 'EXPIRED' | 'UNKNOWN';

export interface CollectorPingReply {
  ok: true;
  version: string;
  connected: boolean;
  running: boolean;
  /** "Empresa 3 de 12", quando roda. */
  progress: string | null;
  /** Último resumo (texto pronto), quando houver. */
  lastSummary: string | null;
  session: CollectorSessionState;
  /** Itens (empresa × modelo) concluídos e total da rodada em curso. */
  progressDone: number | null;
  progressTotal: number | null;
  /** Hora (ISO) da última rodada concluída com sucesso. */
  lastOkAt: string | null;
  /** Modo do último plano: `CATCH_UP` = ainda há dias atrasados. */
  mode: 'CATCH_UP' | 'NORMAL' | null;
}

export interface CollectorConnectMessage {
  type: typeof COLLECTOR_MESSAGES.connect;
  token: string;
  expiresAt: string;
  /** Começa uma rodada manual logo depois de guardar o token. */
  start: boolean;
}
