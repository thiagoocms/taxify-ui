/*
 * Contrato da extensão com o Taxify (spec 2026-12-04-captura-saidas-por-uf, seção 6, e as suposições de
 * src/app/core/models/state-portal-contract.ts no front). Um lugar só para as rotas e as mensagens.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.TaxifyEfisco = root.TaxifyEfisco || {}).contract = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  const SP = '/integrations/state-portal';
  return Object.freeze({
    routes: Object.freeze({
      /** 6.5 (SUPOSIÇÃO 11: ?runType=...). */
      plan: (uf, runType) => `${SP}/${uf}/collection-plan?runType=${encodeURIComponent(runType)}`,
      /** 6.6 */
      quota: (runId) => `${SP}/collection-runs/${encodeURIComponent(runId)}/quota`,
      /** 6.10 (SUPOSIÇÃO 9: aceita o token do coletor). */
      missingKeys: (runId) => `${SP}/collection-runs/${encodeURIComponent(runId)}/missing-keys`,
      /** 6.11 (SUPOSIÇÃO 9). */
      days: (runId) => `${SP}/collection-runs/${encodeURIComponent(runId)}/days`,
      /** 6.7 */
      finish: (runId) => `${SP}/collection-runs/${encodeURIComponent(runId)}/finish`,
      /** 6.1 + 6.9 (header X-Taxify-Collection-Run). */
      imports: (uf) => `${SP}/${uf}/imports`,
      /** SUPOSIÇÃO 13: telemetria da duração da sessão do e-Fisco. */
      sessionStats: (uf) => `${SP}/${uf}/session-stats`,
    }),
    headers: Object.freeze({ run: 'X-Taxify-Collection-Run', version: 'X-Taxify-Extension-Version' }),
    messages: Object.freeze({
      ping: 'TAXIFY_COLLECTOR_PING',
      connect: 'TAXIFY_COLLECTOR_CONNECT',
      disconnect: 'TAXIFY_COLLECTOR_DISCONNECT',
      stop: 'TAXIFY_COLLECTOR_STOP',
    }),
    stopReasons: Object.freeze([
      'COMPLETED', 'LIMIT_REACHED', 'LOGGED_OUT', 'HTTP_ERROR', 'UNEXPECTED_PAGE', 'UNEXPECTED_DOWNLOAD',
      'TAB_CLOSED', 'IMPORT_FAILED', 'STOPPED_BY_USER', 'CAPTCHA_ABANDONED',
    ]),
    sessionEndReasons: Object.freeze(['EXPIRED_LOGIN_PAGE', 'CAPTCHA_AGAIN', 'HTTP_ERROR', 'USER_STOPPED', 'BROWSER_CLOSED', 'QUOTA']),
    errors: Object.freeze({
      collectorDisabled: 'error.stateportal.collector.disabled',
      linkedListMissing: 'error.stateportal.collector.linked.list.missing',
      dailyLimit: 'error.stateportal.collector.daily.limit',
      runActive: 'error.stateportal.collector.run.active',
      sessionLimit: 'error.stateportal.collector.session.limit',
    }),
  });
});
