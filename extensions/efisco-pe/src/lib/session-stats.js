/*
 * Duração da sessão do e-Fisco (pedido do Tony, 04/12), medida SEM nenhuma requisição extra: as próprias rodadas
 * servem de sonda. Guarda só tempos, contagens e o motivo; nada de id_sessao, cookie, CNPJ ou nome.
 * O fim só é visto na rodada seguinte, por isso a duração tem dois limites:
 *   mínima = lastOkAt − sessionStartedAt;  máxima = endedDetectedAt − sessionStartedAt.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.TaxifyEfisco = root.TaxifyEfisco || {}).sessionStats = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  const END_REASONS = ['EXPIRED_LOGIN_PAGE', 'CAPTCHA_AGAIN', 'HTTP_ERROR', 'USER_STOPPED', 'BROWSER_CLOSED', 'QUOTA'];

  function empty() {
    return { sessionStartedAt: null, firstOkAt: null, lastOkAt: null, requestsOk: 0, maxIdleMs: 0 };
  }

  /** Estado serializável (fica no chrome.storage.local entre rodadas e reinícios do service worker). */
  function createSessionStats(state) {
    let s = Object.assign(empty(), state || {});

    return {
      get state() {
        return Object.assign({}, s);
      },
      get open() {
        return s.sessionStartedAt != null;
      },
      /** A sessão ficou válida (captcha resolvido ou primeira resposta OK). Não reinicia uma sessão aberta. */
      start(at) {
        if (s.sessionStartedAt == null) s = Object.assign(empty(), { sessionStartedAt: at });
      },
      /** Requisição bem-sucedida (só contagem e tempos). */
      ok(at) {
        if (s.sessionStartedAt == null) s = Object.assign(empty(), { sessionStartedAt: at });
        if (s.lastOkAt != null) s.maxIdleMs = Math.max(s.maxIdleMs, at - s.lastOkAt);
        if (s.firstOkAt == null) s.firstOkAt = at;
        s.lastOkAt = at;
        s.requestsOk += 1;
      },
      /** Fim detectado: devolve o resumo para enviar ao Taxify (ou null sem sessão aberta) e zera. */
      end(reason, at, extensionVersion) {
        if (s.sessionStartedAt == null) return null;
        const endReason = END_REASONS.includes(reason) ? reason : 'HTTP_ERROR';
        const summary = {
          sessionStartedAt: new Date(s.sessionStartedAt).toISOString(),
          firstOkAt: s.firstOkAt != null ? new Date(s.firstOkAt).toISOString() : null,
          lastOkAt: s.lastOkAt != null ? new Date(s.lastOkAt).toISOString() : null,
          endedDetectedAt: new Date(at).toISOString(),
          endReason,
          requestsOk: s.requestsOk,
          maxIdleMs: s.maxIdleMs,
          idleBeforeEndMs: s.lastOkAt != null ? Math.max(0, at - s.lastOkAt) : null,
          minDurationMs: s.lastOkAt != null ? Math.max(0, s.lastOkAt - s.sessionStartedAt) : 0,
          maxDurationMs: Math.max(0, at - s.sessionStartedAt),
          extensionVersion: extensionVersion || null,
        };
        s = empty();
        return summary;
      },
    };
  }

  return { createSessionStats, END_REASONS };
});
