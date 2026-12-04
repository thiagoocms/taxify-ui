/*
 * Ritmo e cota das requisições ao e-Fisco (PES-RN-19). "Requisição" é qualquer chamada ao e-Fisco: consulta, página,
 * download, login ou abertura da tela pelo menu.
 * - Nunca duas em paralelo (fila única).
 * - Entre o início de uma e o da próxima, no mínimo MIN_PAUSE_MS (2,5 s), sorteado entre pauseMin e pauseMax.
 *   O mínimo é embutido: um plano com 500 ms vira 2.500 ms.
 * - Cada requisição consome 1 da cota concedida pelo Taxify (6.6), pedida em blocos. Sem cota: LIMIT_REACHED.
 * - Teto por sessão: opcional e DESLIGADO por padrão (regra do Tony); só vale com sessionCapEnabled.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.TaxifyEfisco = root.TaxifyEfisco || {}).pacer = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  const MIN_PAUSE_MS = 2500;

  /** Limites efetivos: o plano pode deixar mais lento, nunca mais rápido. */
  function effectiveLimits(limits) {
    const raw = limits || {};
    const pauseMinMs = Math.max(MIN_PAUSE_MS, Number(raw.pauseMinMs) || MIN_PAUSE_MS);
    const pauseMaxMs = Math.max(pauseMinMs, Number(raw.pauseMaxMs) || 3000);
    const cap = Number(raw.maxRequestsPerSession);
    const sessionCap = raw.sessionCapEnabled === true && cap > 0 ? cap : null;
    const quotaBlock = Math.max(1, Math.min(100, Number(raw.quotaBlock) || 25));
    return { pauseMinMs, pauseMaxMs, sessionCap, quotaBlock };
  }

  class LimitReached extends Error {
    constructor(kind) {
      super(`limit reached: ${kind}`);
      this.kind = kind; // 'QUOTA' | 'SESSION'
    }
  }

  /**
   * @param {{limits: object, reserveQuota: (requested:number, usedSinceLast:number) => Promise<number>,
   *          now?: () => number, sleep?: (ms:number) => Promise<void>, random?: () => number}} deps
   */
  function createPacer(deps) {
    const limits = effectiveLimits(deps.limits);
    const now = deps.now || (() => Date.now());
    const sleep = deps.sleep || ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    const random = deps.random || Math.random;
    let lastStart = null;
    let chain = Promise.resolve();
    let granted = 0; // concedido e ainda não usado
    let usedSinceLast = 0;
    let used = 0;
    let quotaExhausted = false;

    async function takeOne() {
      if (limits.sessionCap != null && used >= limits.sessionCap) throw new LimitReached('SESSION');
      if (granted <= 0) {
        if (quotaExhausted) throw new LimitReached('QUOTA');
        const got = Math.max(0, Math.floor(await deps.reserveQuota(limits.quotaBlock, usedSinceLast)));
        usedSinceLast = 0;
        granted += got;
        if (granted <= 0) {
          quotaExhausted = true;
          throw new LimitReached('QUOTA');
        }
      }
      granted -= 1;
      usedSinceLast += 1;
      used += 1;
    }

    function nextPause() {
      return Math.round(limits.pauseMinMs + random() * (limits.pauseMaxMs - limits.pauseMinMs));
    }

    /** Roda `fn` como uma requisição ao e-Fisco, respeitando a fila, o ritmo e a cota. */
    function run(fn) {
      const task = chain.then(async () => {
        await takeOne();
        if (lastStart != null) {
          const wait = lastStart + nextPause() - now();
          if (wait > 0) await sleep(wait);
        }
        lastStart = now();
        return fn();
      });
      chain = task.catch(() => undefined);
      return task;
    }

    return {
      run,
      limits,
      /** Requisições feitas nesta rodada. */
      get used() {
        return used;
      },
      /** Sobra do último bloco (devolvida no finish). */
      get unusedQuota() {
        return granted;
      },
    };
  }

  return { createPacer, effectiveLimits, LimitReached, MIN_PAUSE_MS };
});
