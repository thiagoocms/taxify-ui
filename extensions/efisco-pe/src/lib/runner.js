/*
 * Uma rodada de coleta (PES-RN-26 passo 5 e PES-RN-20/20a/21). Sem chrome.* aqui: as portas `api` (Taxify) e
 * `efisco` (aba do e-Fisco) são injetadas, o que permite testar com páginas simuladas.
 *
 * Toda chamada ao e-Fisco passa por `request()`: cota + ritmo (pacer) + no máximo 1 nova tentativa depois de 30 s em
 * erro de rede. Qualquer outra surpresa para a rodada na hora (sem laço de tentativas).
 */
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const deps = isNode
    ? { plan: require('./plan.js'), pacer: require('./pacer.js'), zip: require('./zip.js'), schedule: require('./schedule.js') }
    : root.TaxifyEfisco;
  const api = factory(deps);
  if (isNode) module.exports = api;
  else (root.TaxifyEfisco = root.TaxifyEfisco || {}).runner = api;
})(typeof self !== 'undefined' ? self : globalThis, function (deps) {
  const { expandRanges, splitQuery, closableRange, normalizePlan } = deps.plan;
  const { createPacer, LimitReached } = deps.pacer;

  class Stop extends Error {
    constructor(reason, extra) {
      super(`stop: ${reason}`);
      this.reason = reason;
      this.httpStatus = (extra && extra.httpStatus) || null;
      this.sessionEnd = (extra && extra.sessionEnd) || null;
    }
  }

  const QUOTA_REFUSALS = [
    { status: 429, code: 'error.stateportal.collector.daily.limit' },
    { status: 409, code: 'error.stateportal.collector.session.limit' },
  ];
  const HEARTBEAT_MS = 120000;

  /** Recusa de cota do Taxify, tratada como "0 concedido". */
  function isQuotaRefusal(error) {
    return !!error && QUOTA_REFUSALS.some((r) => r.status === error.status && r.code === error.code);
  }

  /** Erro de rede vindo da porta do e-Fisco (fetch falhou, sem resposta). */
  function isNetworkError(error) {
    return !!error && error.kind === 'NETWORK';
  }

  /**
   * @param {object} ports
   *  - api: { plan(runType), quota(runId, requested, usedSinceLast), missingKeys(runId, companyId, model, keys),
   *           importZip(runId, bytes, fileName), days(runId, body), finish(runId, body) }
   *  - efisco: { openQueryScreen(model, {interactive, request, withHeartbeat}), inspect(), fill(query), waitCaptcha(),
   *              submitQuery(), gotoNextPage(pagination), download(keys) }
   *  - stats: session-stats; ui: { progress(view) }; now(); sleep(ms); random(); today(); shouldStop()
   *  - networkRetryDelayMs (30 s)
   */
  function createRunner(ports) {
    const now = ports.now || (() => Date.now());
    const sleep = ports.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
    const ui = ports.ui || { progress() {} };
    const shouldStop = ports.shouldStop || (() => false);
    const every = ports.setInterval || ((fn, ms) => setInterval(fn, ms));
    const cancel = ports.clearInterval || ((id) => clearInterval(id));
    const heartbeatMs = ports.heartbeatMs || HEARTBEAT_MS;

    async function run(runType, options) {
      const interactive = !!(options && options.interactive);
      let raw;
      try {
        raw = await ports.api.plan(runType);
      } catch (error) {
        return { started: false, error };
      }
      const plan = normalizePlan(raw);
      const counters = { captchas: 0, requests: 0, queries: 0, pages: 0, downloads: 0, skippedTooMany: 0, stored: 0, alreadyPresent: 0, daysDone: 0 };
      const result = { started: true, plan, counters, stopReason: 'COMPLETED', httpStatus: null, sessionEnd: null };
      const pacer = createPacer({
        limits: plan.limits,
        now,
        sleep,
        random: ports.random,
        reserveQuota: async (requested, usedSinceLast) => {
          let reply;
          try {
            reply = await ports.api.quota(plan.runId, requested, usedSinceLast);
          } catch (error) {
            // Cota do dia (429) ou teto da sessão (409): o backend recusa em vez de mandar granted=0 (CT-PES-15).
            if (isQuotaRefusal(error)) return 0;
            throw error;
          }
          return reply && typeof reply.granted === 'number' ? reply.granted : 0;
        },
      });
      const total = plan.items.length;
      const view = (index, item) => ({ index, total, companyName: item ? item.companyName : '', counters: Object.assign({}, counters), used: pacer.used });

      /**
       * Enquanto espera o Fiscal (captcha até 30 min, login até 5 min): `quota` com requested=0 a cada ~2 min, só
       * para o Taxify saber que a execução está viva (não consome cota). Nenhuma chamada ao e-Fisco.
       */
      async function withHeartbeat(fn) {
        const timer = every(() => {
          Promise.resolve()
            .then(() => ports.api.quota(plan.runId, 0, 0))
            .catch(() => undefined);
        }, heartbeatMs);
        try {
          return await fn();
        } finally {
          cancel(timer);
        }
      }

      async function request(fn) {
        if (shouldStop()) throw new Stop('STOPPED_BY_USER', { sessionEnd: 'USER_STOPPED' });
        const attempt = () =>
          pacer.run(async () => {
            counters.requests += 1;
            return fn();
          });
        let page;
        try {
          page = await attempt();
        } catch (error) {
          if (error instanceof LimitReached) throw new Stop('LIMIT_REACHED', { sessionEnd: error.kind === 'QUOTA' ? 'QUOTA' : null });
          if (!isNetworkError(error)) throw error;
          await sleep(ports.networkRetryDelayMs == null ? 30000 : ports.networkRetryDelayMs);
          if (shouldStop()) throw new Stop('STOPPED_BY_USER', { sessionEnd: 'USER_STOPPED' });
          try {
            page = await attempt();
          } catch (second) {
            if (second instanceof LimitReached) throw new Stop('LIMIT_REACHED', { sessionEnd: 'QUOTA' });
            throw new Stop('HTTP_ERROR', { sessionEnd: 'HTTP_ERROR' });
          }
        }
        return checkPage(page);
      }

      /** Resposta do e-Fisco: login = sessão caiu; HTTP ≠ 200 = erro; senão conta como OK na medição da sessão. */
      function checkPage(page) {
        if (page && page.httpStatus && page.httpStatus !== 200) throw new Stop('HTTP_ERROR', { httpStatus: page.httpStatus, sessionEnd: 'HTTP_ERROR' });
        if (page && page.kind === 'LOGIN') throw new Stop('LOGGED_OUT', { sessionEnd: 'EXPIRED_LOGIN_PAGE' });
        if (page && page.kind === 'TAB_CLOSED') throw new Stop('TAB_CLOSED');
        ports.stats.ok(now());
        return page;
      }

      /** Captcha visível e não marcado: pausa e mostra a página da SEFAZ ao Fiscal (PES-RN-17). */
      async function passCaptcha(state) {
        if (!state || !state.present || state.checked) return;
        counters.captchas += 1;
        if (ports.stats.open && ports.stats.state.requestsOk > 0) {
          result.pendingSessionSummary = ports.stats.end('CAPTCHA_AGAIN', now(), ports.version);
        }
        const outcome = await withHeartbeat(() => ports.efisco.waitCaptcha());
        if (outcome === 'STOPPED') throw new Stop('STOPPED_BY_USER', { sessionEnd: 'USER_STOPPED' });
        if (outcome !== 'CHECKED') throw new Stop('CAPTCHA_ABANDONED');
        ports.stats.start(now());
      }

      async function closeDays(item, q, status, listed) {
        const range = closableRange(q, ports.today());
        if (!range) return;
        await ports.api.days(plan.runId, {
          companyId: item.companyId, model: item.model, from: range.from, to: range.to, status, granularity: q.granularity, listed,
        });
        if (status === 'DONE') counters.daysDone += deps.plan.daysBetween(range.from, range.to) + 1;
      }

      /** Trata todas as páginas de uma consulta com resultados. */
      async function harvest(item, firstPage) {
        let page = firstPage;
        let listed = 0;
        for (;;) {
          const keys = page.keys || [];
          listed += keys.length;
          if (keys.length) {
            const reply = await ports.api.missingKeys(plan.runId, item.companyId, item.model, keys);
            const missing = (reply && reply.missing ? reply.missing : []).filter((k) => keys.includes(k));
            counters.alreadyPresent += reply && typeof reply.alreadyPresent === 'number' ? reply.alreadyPresent : keys.length - missing.length;
            if (missing.length) {
              const download = await request(() => ports.efisco.download(missing));
              counters.downloads += 1;
              if (!download || !download.bytes || !deps.zip.isZip(download.bytes) || !deps.zip.acceptableContentType(download.contentType)) {
                throw new Stop('UNEXPECTED_DOWNLOAD');
              }
              let imported;
              try {
                imported = await ports.api.importZip(plan.runId, download.bytes, download.fileName);
              } catch (error) {
                throw new Stop('IMPORT_FAILED');
              }
              counters.stored += (imported && imported.totals && imported.totals.stored) || 0;
            }
          }
          const pagination = page.pagination || { current: 1, last: 1 };
          if (!(pagination.current < pagination.last) || !pagination.hasNext) return listed;
          page = await request(() => ports.efisco.gotoNextPage(pagination));
          counters.pages += 1;
          if (page.kind !== 'RESULTS') throw new Stop('UNEXPECTED_PAGE');
        }
      }

      async function runQuery(item, q) {
        const before = await ports.efisco.inspect();
        if (before.kind === 'LOGIN') throw new Stop('LOGGED_OUT', { sessionEnd: 'EXPIRED_LOGIN_PAGE' });
        if (before.kind === 'TAB_CLOSED') throw new Stop('TAB_CLOSED');
        if (!before.hasForm) throw new Stop('UNEXPECTED_PAGE');
        const filled = await ports.efisco.fill({ from: q.from, to: q.to, half: q.half, ie: item.stateRegistration, cnpj: item.cnpj });
        if (!filled || !filled.ok) throw new Stop('UNEXPECTED_PAGE');
        await passCaptcha(before.captcha);
        let page = await request(() => ports.efisco.submitQuery());
        counters.queries += 1;
        if (page.captchaRequested) {
          // A tela pediu o captcha de novo: mostra outra vez e reenvia a mesma consulta (uma vez por exibição).
          await passCaptcha({ present: true, checked: false });
          page = await request(() => ports.efisco.submitQuery());
          counters.queries += 1;
          if (page.captchaRequested) throw new Stop('CAPTCHA_ABANDONED');
        }
        return page;
      }

      try {
        if (!total) return await finish();
        for (let index = 0; index < total; index++) {
          const item = plan.items[index];
          ui.progress(view(index, item));
          // Pode não custar nada (janela auxiliar já aberta) ou várias requisições (entrada, login, menu): cada uma
          // passa pelo `request` (ritmo e cota).
          const screen = checkPage(await ports.efisco.openQueryScreen(item.model, { interactive, request, withHeartbeat }));
          if (!screen.hasForm) throw new Stop('UNEXPECTED_PAGE');
          const queue = expandRanges(item.ranges, item.preferredGranularity);
          const halves = new Map(); // dia → metades concluídas
          while (queue.length) {
            const q = queue.shift();
            const page = await runQuery(item, q);
            if (page.kind === 'TOO_MANY') {
              const parts = splitQuery(q, !!page.acceptsHour);
              if (parts) queue.unshift(...parts);
              else {
                counters.skippedTooMany += 1;
                await closeDays(item, { from: q.from, to: q.to, granularity: q.granularity }, 'TOO_MANY_RESULTS', null);
              }
              continue;
            }
            let listed;
            if (page.kind === 'NO_RESULTS') listed = 0;
            else if (page.kind === 'RESULTS') listed = await harvest(item, page);
            else throw new Stop('UNEXPECTED_PAGE');
            if (q.half) {
              const done = (halves.get(q.from) || 0) + 1;
              halves.set(q.from, done);
              if (done < 2) continue;
            }
            await closeDays(item, q, 'DONE', listed);
            ui.progress(view(index, item));
          }
        }
      } catch (error) {
        if (error instanceof Stop) {
          result.stopReason = error.reason;
          result.httpStatus = error.httpStatus;
          result.sessionEnd = error.sessionEnd;
        } else {
          result.stopReason = 'UNEXPECTED_PAGE';
          result.error = error;
        }
      }
      return finish();

      async function finish() {
        const body = Object.assign(
          { stopReason: result.stopReason, httpStatus: result.httpStatus, unusedQuota: pacer.unusedQuota },
          { captchas: counters.captchas, requests: counters.requests, queries: counters.queries, pages: counters.pages, downloads: counters.downloads, skippedTooMany: counters.skippedTooMany },
        );
        try {
          result.summary = await ports.api.finish(plan.runId, body);
        } catch (error) {
          result.finishError = error;
        }
        ui.progress(view(total, null));
        return result;
      }
    }

    return { run };
  }

  return { createRunner, Stop };
});
