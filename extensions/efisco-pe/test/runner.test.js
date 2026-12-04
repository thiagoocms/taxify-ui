// Rodada completa contra um e-Fisco SIMULADO (sem rede, dados fictícios).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createRunner } = require('../src/lib/runner.js');
const { createSessionStats } = require('../src/lib/session-stats.js');

const ZIP = Uint8Array.from([0x50, 0x4b, 0x03, 0x04, 0, 0]);
const key = (n) => String(n).padStart(44, '2');

function fakeApi(planBody, overrides = {}) {
  const calls = { quota: [], missing: [], imports: [], days: [], finish: [] };
  const api = {
    calls,
    plan: async () => planBody,
    quota: async (runId, requested, used) => {
      calls.quota.push([requested, used]);
      return { granted: overrides.grant ? overrides.grant(calls.quota.length) : requested };
    },
    missingKeys: async (runId, companyId, model, keys) => {
      calls.missing.push(keys);
      const missing = overrides.missing ? overrides.missing(keys) : keys;
      return { missing, alreadyPresent: keys.length - missing.length };
    },
    importZip: async (runId, bytes, name) => {
      calls.imports.push(name);
      if (overrides.importFails) throw new Error('500');
      return { totals: { stored: 1 } };
    },
    days: async (runId, body) => calls.days.push(body),
    finish: async (runId, body) => {
      calls.finish.push(body);
      return { ok: true };
    },
  };
  return api;
}

/** e-Fisco simulado: `answer(query)` decide a página da consulta; páginas extras e downloads configuráveis. */
function fakeEfisco({ answer, captchaFirst = false, captchaOutcome = 'CHECKED', downloadReply }) {
  const log = [];
  let filled = null;
  let captchaPending = captchaFirst;
  let current = null;
  const efisco = {
    log,
    async openQueryScreen(model, { request }) {
      return request(async () => {
        log.push(['open', model]);
        return { kind: 'QUERY_FORM', hasForm: true };
      });
    },
    async inspect() {
      return { kind: 'QUERY_FORM', hasForm: true, captcha: { present: captchaPending, checked: false } };
    },
    async fill(q) {
      filled = q;
      return { ok: true };
    },
    async waitCaptcha() {
      log.push(['captcha']);
      captchaPending = false;
      return captchaOutcome;
    },
    async submitQuery() {
      log.push(['query', filled.from, filled.to, filled.half || null]);
      current = answer(filled);
      return Object.assign({ hasForm: true }, current.pages ? current.pages[0] : current);
    },
    async gotoNextPage(p) {
      log.push(['page', p.current + 1]);
      return Object.assign({ hasForm: true }, current.pages[p.current]);
    },
    async download(keys) {
      log.push(['download', keys.length]);
      return downloadReply ? downloadReply(keys) : { kind: 'DOWNLOAD', httpStatus: 200, bytes: ZIP, contentType: 'application/zip', fileName: 'downloadNotas_20261204.zip' };
    },
  };
  return efisco;
}

function results(keys, current = 1, last = 1) {
  return { kind: 'RESULTS', keys, pagination: { current, last, hasNext: current < last } };
}

function makeRunner(api, efisco, extra = {}) {
  let t = 0;
  const stats = createSessionStats();
  const runner = createRunner({
    api, efisco, stats,
    now: () => t,
    sleep: async (ms) => (t += ms),
    random: () => 0,
    today: () => '2026-12-05',
    networkRetryDelayMs: 30000,
    ...extra,
  });
  return { runner, stats, time: () => t };
}

const PLAN = {
  collectionRunId: 'run-1',
  limits: { pauseMinMs: 2500, pauseMaxMs: 3000, maxRequestsPerSession: 450, quotaBlock: 25 },
  items: [{ companyId: 'alfa', companyName: 'Empresa Alfa Ltda', cnpj: '12345678000195', stateRegistration: '012345678', model: '55', ranges: [{ from: '2026-11-24', to: '2026-11-30' }] }],
};

test('baixa só as chaves que faltam; página sem chave faltando não baixa (CA-PES-17c); dias DONE; finish com contagens', async () => {
  const page1 = Array.from({ length: 25 }, (_, i) => key(i));
  const page2 = Array.from({ length: 5 }, (_, i) => key(100 + i));
  const api = fakeApi(PLAN, { missing: (keys) => (keys.length === 25 ? keys.slice(0, 7) : []) });
  const efisco = fakeEfisco({ answer: () => ({ pages: [results(page1, 1, 2), results(page2, 2, 2)] }) });
  const { runner } = makeRunner(api, efisco);
  const result = await runner.run('MANUAL', { interactive: true });
  assert.equal(result.stopReason, 'COMPLETED');
  assert.deepEqual(efisco.log.filter((e) => e[0] === 'download'), [['download', 7]]);
  assert.equal(api.calls.imports.length, 1);
  assert.deepEqual(api.calls.days, [{ companyId: 'alfa', model: '55', from: '2026-11-24', to: '2026-11-30', status: 'DONE', granularity: 'WEEK', listed: 30 }]);
  const finish = api.calls.finish[0];
  assert.equal(finish.stopReason, 'COMPLETED');
  assert.equal(finish.requests, 4); // abrir tela, consulta, download, página 2
  assert.equal(finish.queries, 1);
  assert.equal(finish.pages, 1);
  assert.equal(finish.downloads, 1);
});

test('"mais de 500": semana → dias; dia sem hora fica TOO_MANY_RESULTS e o plano segue (CA-PES-19)', async () => {
  const api = fakeApi(PLAN);
  const efisco = fakeEfisco({
    answer: (q) => (q.from !== q.to || q.from === '2026-11-26' ? { kind: 'TOO_MANY', acceptsHour: false } : { kind: 'NO_RESULTS' }),
  });
  const { runner } = makeRunner(api, efisco);
  const result = await runner.run('MAIN');
  assert.equal(result.stopReason, 'COMPLETED');
  const queries = efisco.log.filter((e) => e[0] === 'query');
  assert.equal(queries.length, 8); // a semana + 7 dias
  const tooMany = api.calls.days.filter((d) => d.status === 'TOO_MANY_RESULTS');
  assert.deepEqual(tooMany.map((d) => d.from), ['2026-11-26']);
  assert.equal(api.calls.days.filter((d) => d.status === 'DONE').length, 6);
  assert.equal(result.counters.skippedTooMany, 1);
});

test('meio-dia quando o formulário aceita hora: o dia fecha só com as duas metades', async () => {
  const plan = { ...PLAN, items: [{ ...PLAN.items[0], preferredGranularity: 'DAY', ranges: [{ from: '2026-11-26', to: '2026-11-26' }] }] };
  const api = fakeApi(plan);
  const efisco = fakeEfisco({ answer: (q) => (q.half ? { kind: 'NO_RESULTS' } : { kind: 'TOO_MANY', acceptsHour: true }) });
  const { runner } = makeRunner(api, efisco);
  await runner.run('MAIN');
  assert.deepEqual(efisco.log.filter((e) => e[0] === 'query').map((e) => e[3]), [null, 'AM', 'PM']);
  assert.deepEqual(api.calls.days.map((d) => [d.from, d.status, d.granularity]), [['2026-11-26', 'DONE', 'HALF_DAY']]);
});

test('login no meio da rodada: para com LOGGED_OUT, sem nova tentativa (CA-PES-18)', async () => {
  const api = fakeApi(PLAN);
  const efisco = fakeEfisco({ answer: () => ({ kind: 'LOGIN' }) });
  const { runner } = makeRunner(api, efisco);
  const result = await runner.run('INTRADAY');
  assert.equal(result.stopReason, 'LOGGED_OUT');
  assert.equal(result.sessionEnd, 'EXPIRED_LOGIN_PAGE');
  assert.equal(efisco.log.filter((e) => e[0] === 'query').length, 1);
  assert.equal(api.calls.finish[0].stopReason, 'LOGGED_OUT');
});

test('captcha: pausa, o Fiscal marca e segue; se não marcar, CAPTCHA_ABANDONED (CA-PES-15)', async () => {
  const api = fakeApi(PLAN);
  const efisco = fakeEfisco({ captchaFirst: true, answer: () => ({ kind: 'NO_RESULTS' }) });
  const { runner } = makeRunner(api, efisco);
  const ok = await runner.run('MANUAL', { interactive: true });
  assert.equal(ok.stopReason, 'COMPLETED');
  assert.deepEqual(efisco.log.slice(0, 3).map((e) => e[0]), ['open', 'captcha', 'query']);
  assert.equal(ok.counters.captchas, 1);

  const api2 = fakeApi(PLAN);
  const efisco2 = fakeEfisco({ captchaFirst: true, captchaOutcome: 'ABANDONED', answer: () => ({ kind: 'NO_RESULTS' }) });
  const abandoned = await makeRunner(api2, efisco2).runner.run('MANUAL');
  assert.equal(abandoned.stopReason, 'CAPTCHA_ABANDONED');
  assert.equal(efisco2.log.filter((e) => e[0] === 'query').length, 0, 'nunca envia sem o captcha');
});

test('cota do dia acabou: LIMIT_REACHED com a sessão marcada como QUOTA', async () => {
  const api = fakeApi(PLAN, { grant: (n) => (n === 1 ? 1 : 0) });
  const efisco = fakeEfisco({ answer: () => ({ kind: 'NO_RESULTS' }) });
  const result = await makeRunner(api, efisco).runner.run('CATCH_UP');
  assert.equal(result.stopReason, 'LIMIT_REACHED');
  assert.equal(result.sessionEnd, 'QUOTA');
  assert.equal(efisco.log.filter((e) => e[0] === 'query').length, 0);
});

test('erro de rede: 1 nova tentativa depois de 30 s; falhou de novo, para com HTTP_ERROR', async () => {
  const api = fakeApi(PLAN);
  let attempts = 0;
  const efisco = fakeEfisco({ answer: () => ({ pages: [results([key(1)])] }), downloadReply: () => { attempts += 1; throw { kind: 'NETWORK' }; } });
  const { runner, time } = makeRunner(api, efisco);
  const result = await runner.run('MAIN');
  assert.equal(attempts, 2);
  assert.equal(result.stopReason, 'HTTP_ERROR');
  assert.ok(time() >= 30000);
});

test('erro de rede que volta na segunda tentativa: segue normalmente', async () => {
  const api = fakeApi(PLAN);
  let attempts = 0;
  const efisco = fakeEfisco({
    answer: () => ({ pages: [results([key(1)])] }),
    downloadReply: () => {
      attempts += 1;
      if (attempts === 1) throw { kind: 'NETWORK' };
      return { kind: 'DOWNLOAD', httpStatus: 200, bytes: ZIP, contentType: 'application/zip', fileName: 'z.zip' };
    },
  });
  const result = await makeRunner(api, efisco).runner.run('MAIN');
  assert.equal(result.stopReason, 'COMPLETED');
});

test('download que não é ZIP, HTTP 503 e falha na importação param na hora', async () => {
  const html = await makeRunner(fakeApi(PLAN), fakeEfisco({ answer: () => ({ pages: [results([key(1)])] }), downloadReply: () => ({ kind: 'DOWNLOAD', httpStatus: 200, bytes: new TextEncoder().encode('<html>'), contentType: 'text/html' }) })).runner.run('MAIN');
  assert.equal(html.stopReason, 'UNEXPECTED_DOWNLOAD');
  const http = await makeRunner(fakeApi(PLAN), fakeEfisco({ answer: () => ({ kind: 'RESULTS', keys: [key(1)], httpStatus: 503, pagination: { current: 1, last: 1 } }) })).runner.run('MAIN');
  assert.equal(http.stopReason, 'HTTP_ERROR');
  assert.equal(http.httpStatus, 503);
  const failed = await makeRunner(fakeApi(PLAN, { importFails: true }), fakeEfisco({ answer: () => ({ pages: [results([key(1)])] }) })).runner.run('MAIN');
  assert.equal(failed.stopReason, 'IMPORT_FAILED');
});

test('Parar: encerra com STOPPED_BY_USER antes da próxima requisição', async () => {
  let stop = false;
  const api = fakeApi(PLAN);
  const efisco = fakeEfisco({ answer: () => { stop = true; return { pages: [results([key(1)], 1, 2), results([key(2)], 2, 2)] }; } });
  const result = await makeRunner(api, efisco, { shouldStop: () => stop }).runner.run('MANUAL');
  assert.equal(result.stopReason, 'STOPPED_BY_USER');
  assert.equal(efisco.log.filter((e) => e[0] === 'download').length, 0);
});

test('plano vazio não chama o e-Fisco (sem keep-alive) e fecha a execução', async () => {
  const api = fakeApi({ ...PLAN, items: [] });
  const efisco = fakeEfisco({ answer: () => ({ kind: 'NO_RESULTS' }) });
  const result = await makeRunner(api, efisco).runner.run('INTRADAY');
  assert.equal(result.stopReason, 'COMPLETED');
  assert.equal(efisco.log.length, 0);
  assert.equal(api.calls.finish.length, 1);
});

test('intervalo entre requisições ao e-Fisco nunca menor que 2,5 s na rodada (CA-PES-16)', async () => {
  const stamps = [];
  let t = 0;
  const api = fakeApi({ ...PLAN, limits: { pauseMinMs: 100, pauseMaxMs: 100 } });
  const efisco = fakeEfisco({ answer: () => ({ pages: [results([key(1)], 1, 3), results([key(2)], 2, 3), results([key(3)], 3, 3)] }) });
  const wrap = (name) => {
    const original = efisco[name];
    efisco[name] = async (...args) => {
      stamps.push(t);
      return original(...args);
    };
  };
  ['submitQuery', 'gotoNextPage', 'download'].forEach(wrap);
  const runner = createRunner({ api, efisco, stats: createSessionStats(), now: () => t, sleep: async (ms) => (t += ms), random: () => 0, today: () => '2026-12-05' });
  await runner.run('MAIN');
  assert.ok(stamps.length >= 6);
  for (let i = 1; i < stamps.length; i++) assert.ok(stamps[i] - stamps[i - 1] >= 2500);
});

test('cota recusada pelo backend (429 daily.limit ou 409 session.limit) = 0 concedido: LIMIT_REACHED e sessão QUOTA (CT-PES-15)', async () => {
  for (const refusal of [
    { status: 429, code: 'error.stateportal.collector.daily.limit' },
    { status: 409, code: 'error.stateportal.collector.session.limit' },
  ]) {
    const api = fakeApi(PLAN);
    let calls = 0;
    api.quota = async () => {
      calls += 1;
      if (calls === 1) return { granted: 1 };
      throw Object.assign(new Error('limite'), refusal);
    };
    const efisco = fakeEfisco({ answer: () => ({ kind: 'NO_RESULTS' }) });
    const result = await makeRunner(api, efisco).runner.run('CATCH_UP');
    assert.equal(result.stopReason, 'LIMIT_REACHED', refusal.code);
    assert.equal(result.sessionEnd, 'QUOTA');
    assert.equal(api.calls.finish[0].stopReason, 'LIMIT_REACHED');
    assert.equal(efisco.log.filter((e) => e[0] === 'query').length, 0);
  }
});

test('outro erro na cota (500) não vira LIMIT_REACHED', async () => {
  const api = fakeApi(PLAN);
  api.quota = async () => { throw Object.assign(new Error('x'), { status: 500, code: null }); };
  const result = await makeRunner(api, fakeEfisco({ answer: () => ({ kind: 'NO_RESULTS' }) })).runner.run('MAIN');
  assert.notEqual(result.stopReason, 'LIMIT_REACHED');
});

test('heartbeat: quota com requested=0 a cada ~2 min só enquanto espera o captcha; nada ao e-Fisco', async () => {
  const api = fakeApi(PLAN);
  const timers = new Map();
  let nextId = 1;
  const efisco = fakeEfisco({ captchaFirst: true, answer: () => ({ kind: 'NO_RESULTS' }) });
  const originalWait = efisco.waitCaptcha;
  const logBefore = [];
  efisco.waitCaptcha = async () => {
    assert.equal(timers.size, 1);
    const [{ fn, ms }] = timers.values();
    assert.equal(ms, 120000);
    logBefore.push(efisco.log.length);
    fn(); fn(); fn(); // 6 min de espera
    await new Promise((r) => setImmediate(r));
    assert.equal(efisco.log.length, logBefore[0], 'nenhuma chamada ao e-Fisco durante a espera');
    return originalWait();
  };
  const result = await makeRunner(api, efisco, {
    setInterval: (fn, ms) => { const id = nextId++; timers.set(id, { fn, ms }); return id; },
    clearInterval: (id) => timers.delete(id),
  }).runner.run('MANUAL', { interactive: true });
  assert.equal(result.stopReason, 'COMPLETED');
  assert.equal(api.calls.quota.filter(([requested]) => requested === 0).length, 3);
  assert.equal(timers.size, 0, 'heartbeat desligado depois do captcha');
});

test('heartbeat disponível para a espera do login (porta do e-Fisco recebe withHeartbeat)', async () => {
  const api = fakeApi(PLAN);
  const efisco = fakeEfisco({ answer: () => ({ kind: 'NO_RESULTS' }) });
  let received = null;
  const open = efisco.openQueryScreen;
  efisco.openQueryScreen = async (model, ctx) => {
    received = ctx;
    return open(model, ctx);
  };
  await makeRunner(api, efisco).runner.run('MANUAL', { interactive: true });
  assert.equal(typeof received.withHeartbeat, 'function');
});
