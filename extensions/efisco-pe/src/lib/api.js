/*
 * Cliente do Taxify na extensão: só o token do coletor (PES-RN-23), nunca a senha nem o token de login. Para o
 * Taxify vão só os ZIPs, chaves (6.10), contagens, códigos de parada e a telemetria de tempos. Nunca o identificador de sessão,
 * cookie, URL ou HTML do e-Fisco.
 */
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const deps = isNode ? { contract: require('./contract.js') } : root.TaxifyEfisco;
  const api = factory(deps);
  if (isNode) module.exports = api;
  else (root.TaxifyEfisco = root.TaxifyEfisco || {}).api = api;
})(typeof self !== 'undefined' ? self : globalThis, function (deps) {
  const { routes, headers } = deps.contract;

  class TaxifyError extends Error {
    constructor(status, body) {
      super((body && body.message) || `Taxify HTTP ${status}`);
      this.status = status;
      this.code = body && body.code ? body.code : null;
      this.body = body || null;
    }
  }

  /**
   * @param {{base: string, uf: string, version: string, getToken: () => Promise<string|null>, fetch?: Function,
   *          onUnauthorized?: () => void}} options
   */
  function createTaxifyApi(options) {
    const doFetch = options.fetch || ((...args) => fetch(...args));

    async function call(method, path, body, extraHeaders) {
      const token = await options.getToken();
      if (!token) throw new TaxifyError(401, { code: 'collector.token.missing', message: 'Extensão desconectada.' });
      const init = { method, headers: Object.assign({ Authorization: `Bearer ${token}`, [headers.version]: options.version }, extraHeaders || {}) };
      if (body instanceof FormData) init.body = body;
      else if (body !== undefined) {
        init.headers['Content-Type'] = 'application/json';
        init.body = JSON.stringify(body);
      }
      const response = await doFetch(`${options.base}${path}`, init);
      const text = await response.text();
      let json = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch (e) {
        json = null;
      }
      if (response.status === 401 && options.onUnauthorized) options.onUnauthorized();
      if (!response.ok) throw new TaxifyError(response.status, json);
      return json;
    }

    return {
      plan: (runType) => call('GET', routes.plan(options.uf, runType)),
      quota: (runId, requested, usedSinceLast) => call('POST', routes.quota(runId), { requested, usedSinceLast }),
      missingKeys: (runId, companyId, model, keys) => call('POST', routes.missingKeys(runId), { companyId, model, keys }),
      days: (runId, body) => call('POST', routes.days(runId), body),
      finish: (runId, body) => call('POST', routes.finish(runId), body),
      importZip(runId, bytes, fileName) {
        const form = new FormData();
        form.append('files', new Blob([bytes], { type: 'application/zip' }), fileName);
        return call('POST', routes.imports(options.uf), form, { [headers.run]: runId });
      },
      sessionStats: (body) => call('POST', routes.sessionStats(options.uf), body),
    };
  }

  return { createTaxifyApi, TaxifyError };
});
