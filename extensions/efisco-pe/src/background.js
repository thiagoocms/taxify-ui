/*
 * Service worker da extensão "Taxify Coletor e-Fisco" (Manifest V3). Liga as peças:
 * - token do coletor, recebido da página do Taxify por externally_connectable (origem conferida) e guardado só no
 *   chrome.storage.session (memória; some ao fechar o Chrome);
 * - agendamento por chrome.alarms (principal às 8h, a cada 2 h e, com atraso, a cada 10 min, a qualquer hora);
 * - rodadas (lib/runner.js) usando a aba do e-Fisco do próprio Fiscal, por mensagens ao content script;
 * - selo, popup, notificação de sessão expirada e telemetria de tempos da sessão.
 * Nunca: keep-alive, leitura de cookie, envio de id_sessao/URL/HTML do e-Fisco ao Taxify, resolução de captcha.
 */
importScripts(
  'lib/config.js',
  'lib/contract.js',
  'lib/pacer.js',
  'lib/plan.js',
  'lib/schedule.js',
  'lib/zip.js',
  'lib/session-stats.js',
  'lib/api.js',
  'lib/runner.js',
);

const T = self.TaxifyEfisco;
const C = T.config;
const VERSION = chrome.runtime.getManifest().version;

// ------------------------------------------------------------------ Estado --
const state = {
  running: false,
  stopRequested: false,
  progress: null, // { index, total, companyName, counters, used }
  lastSummary: null,
  lastOkAt: null,
  session: 'UNKNOWN', // VALID | EXPIRED | UNKNOWN
  mode: null,
  auxTabs: {}, // modelo → tabId (só o id; a URL nunca é guardada)
  efiscoTabId: null,
  captchaResolve: null,
};

/** Guarda na memória da sessão do Chrome o que precisa sobreviver ao service worker dormir (sem URL nem segredo). */
const PERSISTED = ['lastSummary', 'lastOkAt', 'session', 'mode', 'auxTabs', 'efiscoTabId'];
function persist() {
  const snapshot = {};
  for (const key of PERSISTED) snapshot[key] = state[key];
  return chrome.storage.session.set({ uiState: snapshot });
}
const restored = chrome.storage.session.get('uiState').then(({ uiState }) => Object.assign(state, uiState || {}));

function recifeNowIso() {
  return new Date(Date.now() - 3 * 3600000).toISOString().replace(/\.\d+Z$/, '-03:00');
}

async function getToken() {
  const { collector } = await chrome.storage.session.get('collector');
  if (!collector || !collector.token) return null;
  if (collector.expiresAt && Date.parse(collector.expiresAt) <= Date.now()) {
    await chrome.storage.session.remove('collector');
    return null;
  }
  return collector.token;
}

const taxify = T.api.createTaxifyApi({
  base: C.TAXIFY_API_BASE,
  uf: C.UF,
  version: VERSION,
  getToken,
  onUnauthorized: () => chrome.storage.session.remove('collector'),
});

// ------------------------------------------------------------------- Selo --
function setBadge(kind) {
  const map = { ok: ['✓', '#2f7d4f'], running: ['…', '#b58105'], warn: ['!', '#b58105'], error: ['!', '#b42318'], none: ['', '#6b7280'] };
  const [text, color] = map[kind] || map.none;
  chrome.action.setBadgeText({ text });
  chrome.action.setBadgeBackgroundColor({ color });
}

function progressText() {
  const p = state.progress;
  if (!p || !p.total) return null;
  const at = Math.min(p.index + 1, p.total);
  return `Empresa ${at} de ${p.total} · ${p.counters.stored} notas novas · ${p.used} requisições`;
}

async function pingReply() {
  await restored;
  const token = await getToken();
  return {
    ok: true,
    version: VERSION,
    connected: !!token,
    running: state.running,
    progress: state.running ? progressText() : null,
    lastSummary: state.lastSummary,
    session: state.session,
    progressDone: state.running && state.progress ? state.progress.index : null,
    progressTotal: state.running && state.progress ? state.progress.total : null,
    lastOkAt: state.lastOkAt,
    mode: state.mode,
  };
}

// --------------------------------------------------------- Telemetria (sessão) --
async function loadStats() {
  const { sessionStats } = await chrome.storage.local.get('sessionStats');
  return T.sessionStats.createSessionStats(sessionStats);
}

async function saveStats(stats) {
  await chrome.storage.local.set({ sessionStats: stats.state });
}

/** Fila local dos resumos de sessão (só tempos/contagens); enviada quando houver token. */
async function queueSessionSummary(summary) {
  if (!summary) return;
  const { pendingStats = [] } = await chrome.storage.local.get('pendingStats');
  pendingStats.push(summary);
  await chrome.storage.local.set({ pendingStats: pendingStats.slice(-20) });
  await flushSessionSummaries();
}

async function flushSessionSummaries() {
  if (!(await getToken())) return;
  const { pendingStats = [] } = await chrome.storage.local.get('pendingStats');
  const left = [];
  for (const summary of pendingStats) {
    try {
      await taxify.sessionStats(summary);
    } catch (e) {
      if (!e || e.status !== 404) left.push(summary); // 404 = rota ainda não existe: descarta
    }
  }
  await chrome.storage.local.set({ pendingStats: left });
}

// ---------------------------------------------------------- Abas do e-Fisco --
function tabExists(tabId) {
  return tabId == null ? Promise.resolve(false) : chrome.tabs.get(tabId).then(() => true, () => false);
}

function hostOf(url) {
  try {
    return new URL(url).hostname;
  } catch (e) {
    return '';
  }
}

/** Espera a aba terminar de carregar; resolve 'TAB_CLOSED' se ela fechar e 'TIMEOUT' se demorar demais. */
function waitForLoad(tabId, timeoutMs) {
  return new Promise((resolve) => {
    const done = (value) => {
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(onUpdated);
      chrome.tabs.onRemoved.removeListener(onRemoved);
      resolve(value);
    };
    const onUpdated = (id, info) => id === tabId && info.status === 'complete' && done('LOADED');
    const onRemoved = (id) => id === tabId && done('TAB_CLOSED');
    const timer = setTimeout(() => done('TIMEOUT'), timeoutMs || C.NAVIGATION_TIMEOUT_MS);
    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.tabs.onRemoved.addListener(onRemoved);
  });
}

/** Espera uma aba nova do host pedido (a janela auxiliar aberta pelo menu). Só o id é guardado. */
function waitForTabOnHost(host, timeoutMs) {
  return new Promise((resolve) => {
    const done = (value) => {
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(onUpdated);
      resolve(value);
    };
    const onUpdated = (id, info, tab) => {
      if (tab && tab.url && hostOf(tab.url) === host && info.status === 'complete') done(id);
    };
    const timer = setTimeout(() => done(null), timeoutMs);
    chrome.tabs.onUpdated.addListener(onUpdated);
  });
}

/** Comando ao content script; tenta de novo por alguns instantes enquanto o script da página nova carrega. */
async function sendCmd(tabId, message, tries) {
  for (let attempt = 0; attempt < (tries || 15); attempt++) {
    if (!(await tabExists(tabId))) return { kind: 'TAB_CLOSED' };
    try {
      const reply = await chrome.tabs.sendMessage(tabId, message);
      if (reply !== undefined) return reply;
    } catch (e) {
      // content script ainda não pronto
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  return { kind: 'UNEXPECTED', hasForm: false };
}

let currentModel = null;

async function navigateAndInspect(tabId, command) {
  const loaded = waitForLoad(tabId);
  const reply = await sendCmd(tabId, command);
  if (!reply || reply.kind === 'TAB_CLOSED') return { kind: 'TAB_CLOSED' };
  if (!reply.ok) return { kind: 'UNEXPECTED', hasForm: false };
  const outcome = await loaded;
  if (outcome === 'TAB_CLOSED') return { kind: 'TAB_CLOSED' };
  if (outcome === 'TIMEOUT') return { kind: 'UNEXPECTED', hasForm: false };
  return sendCmd(tabId, { cmd: 'inspect' });
}

async function ensureEfiscoMenu({ interactive, request, withHeartbeat }) {
  let tabId = (await tabExists(state.efiscoTabId)) ? state.efiscoTabId : null;
  let page;
  if (tabId == null) {
    page = await request(async () => {
      const tab = await chrome.tabs.create({ url: C.EFISCO_ENTRY_URL, active: interactive });
      state.efiscoTabId = tab.id;
      const outcome = await waitForLoad(tab.id);
      if (outcome !== 'LOADED') return { kind: outcome === 'TAB_CLOSED' ? 'TAB_CLOSED' : 'UNEXPECTED', hasForm: false };
      return sendCmd(tab.id, { cmd: 'inspect' });
    });
    tabId = state.efiscoTabId;
  } else {
    page = await sendCmd(tabId, { cmd: 'inspect' });
  }
  if (page.kind === 'LOGIN' && interactive) {
    // Login com certificado: o seletor é do Chrome (ou a política AutoSelectCertificateForUrls). Nada é digitado.
    await chrome.tabs.update(tabId, { active: true });
    await request(async () => {
      await sendCmd(tabId, { cmd: 'clickLogin' });
      return { kind: 'EFISCO_MENU' }; // a resposta real vem no laço abaixo
    });
    // Espera o Fiscal entrar (até 5 min), com o heartbeat só para o Taxify.
    const closed = await withHeartbeat(async () => {
      const deadline = Date.now() + C.LOGIN_TIMEOUT_MS;
      while (Date.now() < deadline) {
        const outcome = await waitForLoad(tabId, Math.max(1000, deadline - Date.now()));
        if (outcome === 'TAB_CLOSED') return true;
        page = await sendCmd(tabId, { cmd: 'inspect' });
        if (page.kind === 'EFISCO_MENU') break;
      }
      return false;
    });
    if (closed) return { kind: 'TAB_CLOSED' };
  }
  return { tabId, page };
}

/** Porta do e-Fisco usada pelo runner. */
const efiscoPort = {
  async openQueryScreen(model, { interactive, request, withHeartbeat }) {
    currentModel = model;
    const existing = state.auxTabs[model];
    if (await tabExists(existing)) {
      const page = await sendCmd(existing, { cmd: 'inspect' });
      if (page.hasForm || page.kind === 'LOGIN') return page;
    }
    const { tabId, page } = await ensureEfiscoMenu({ interactive, request, withHeartbeat });
    if (page.kind !== 'EFISCO_MENU') return page.kind === 'LOGIN' || page.kind === 'TAB_CLOSED' ? page : { kind: 'UNEXPECTED', hasForm: false };
    return request(async () => {
      const host = C.QUERY_HOSTS[model];
      const appeared = waitForTabOnHost(host, 8000);
      const reply = await sendCmd(tabId, { cmd: 'openMenu', model });
      if (!reply || !reply.ok) return { kind: 'UNEXPECTED', hasForm: false };
      let auxId = await appeared;
      if (auxId == null && reply.url && hostOf(reply.url) === host) {
        // O clique sintético pode ser barrado pelo bloqueador de pop-up: abre a mesma URL numa aba normal.
        const tab = await chrome.tabs.create({ url: reply.url, active: false });
        auxId = (await waitForLoad(tab.id)) === 'LOADED' ? tab.id : null;
      }
      if (auxId == null) return { kind: 'UNEXPECTED', hasForm: false };
      state.auxTabs[model] = auxId;
      persist();
      return sendCmd(auxId, { cmd: 'inspect' });
    });
  },
  inspect: () => sendCmd(state.auxTabs[currentModel], { cmd: 'inspect' }),
  fill: (query) => sendCmd(state.auxTabs[currentModel], { cmd: 'fill', query }),
  submitQuery: () => navigateAndInspect(state.auxTabs[currentModel], { cmd: 'submitQuery' }),
  gotoNextPage: () => navigateAndInspect(state.auxTabs[currentModel], { cmd: 'gotoNextPage' }),
  async download(keys) {
    const reply = await sendCmd(state.auxTabs[currentModel], { cmd: 'download', keys });
    if (reply.networkError) throw { kind: 'NETWORK' };
    if (reply.kind) return { kind: reply.kind, httpStatus: reply.status || null };
    if (!reply.ok) return { kind: 'DOWNLOAD', httpStatus: reply.status || 0 };
    const today = T.schedule.recifeToday(Date.now()).replace(/-/g, '');
    return {
      kind: 'DOWNLOAD',
      httpStatus: 200,
      contentType: reply.contentType,
      bytes: T.zip.fromBase64(reply.base64),
      fileName: T.zip.fileNameFrom(reply.disposition, today),
    };
  },
  /** Traz a aba da SEFAZ para a frente numa janela pequena, com a faixa, e espera o Fiscal marcar o captcha. */
  async waitCaptcha() {
    const tabId = state.auxTabs[currentModel];
    try {
      await chrome.windows.create({ tabId, type: 'popup', focused: true, width: 540, height: 780 });
    } catch (e) {
      await chrome.tabs.update(tabId, { active: true });
    }
    await sendCmd(tabId, { cmd: 'showCaptcha' });
    setBadge('warn');
    const outcome = await new Promise((resolve) => {
      const timer = setTimeout(() => finish('ABANDONED'), C.CAPTCHA_TIMEOUT_MS);
      const poll = setInterval(() => state.stopRequested && finish('STOPPED'), 500);
      function finish(value) {
        clearTimeout(timer);
        clearInterval(poll);
        state.captchaResolve = null;
        resolve(value);
      }
      state.captchaResolve = () => finish('CHECKED');
    });
    sendCmd(tabId, { cmd: 'hideBanner' }, 1);
    setBadge('running');
    return outcome;
  },
};

// ---------------------------------------------------------------- Rodada --
function summaryText(result) {
  const c = result.counters;
  const reasons = {
    COMPLETED: 'concluída', LIMIT_REACHED: 'limite de consultas atingido (cota do dia ou da sessão)', LOGGED_OUT: 'sessão do e-Fisco expirou', HTTP_ERROR: 'erro do e-Fisco',
    UNEXPECTED_PAGE: 'página inesperada do e-Fisco', UNEXPECTED_DOWNLOAD: 'download inesperado', TAB_CLOSED: 'aba do e-Fisco fechada',
    IMPORT_FAILED: 'falha ao enviar ao Taxify', STOPPED_BY_USER: 'parada por você', CAPTCHA_ABANDONED: 'captcha não confirmado',
  };
  return `Última rodada: ${reasons[result.stopReason] || result.stopReason}. ${c.stored} notas novas, ${c.alreadyPresent} já existentes, ${c.daysDone} dias concluídos${c.skippedTooMany ? `, ${c.skippedTooMany} períodos acima de 500` : ''}.`;
}

function planErrorText(error) {
  const E = T.contract.errors;
  if (!error) return 'Não foi possível falar com o Taxify.';
  if (error.status === 401) return 'Extensão desconectada. Abra o Taxify e clique em "Importar saídas de PE".';
  if (error.code === E.collectorDisabled) return 'Coleta indisponível.';
  if (error.code === E.runActive) return `Já existe uma coleta em andamento${error.body && error.body.startedBy ? ` (${error.body.startedBy})` : ''}.`;
  if (error.code === E.dailyLimit) return 'O limite diário de consultas ao e-Fisco foi atingido. Tente amanhã.';
  return (error.body && error.body.message) || 'Não foi possível falar com o Taxify.';
}

async function runRound(runType, interactive) {
  await restored;
  if (state.running) return;
  if (!(await getToken())) {
    if (interactive) chrome.tabs.create({ url: C.TAXIFY_CONNECT_URL });
    else notify('connect', 'Conecte a extensão no Taxify', 'Abra o Taxify e clique em "Importar saídas de PE" para retomar a coleta das saídas de PE.');
    setBadge('warn');
    return;
  }
  state.running = true;
  state.stopRequested = false;
  state.progress = null;
  setBadge('running');
  const stats = await loadStats();
  const runner = T.runner.createRunner({
    api: taxify,
    efisco: efiscoPort,
    stats,
    version: VERSION,
    today: () => T.schedule.recifeToday(Date.now()),
    shouldStop: () => state.stopRequested,
    networkRetryDelayMs: C.NETWORK_RETRY_DELAY_MS,
    ui: { progress: (view) => (state.progress = view) },
  });
  let result;
  try {
    result = await runner.run(runType, { interactive });
  } finally {
    state.running = false;
  }
  if (!result.started) {
    state.lastSummary = planErrorText(result.error);
    setBadge(result.error && result.error.status === 401 ? 'warn' : 'error');
    await saveStats(stats);
    return;
  }
  if (result.pendingSessionSummary) await queueSessionSummary(result.pendingSessionSummary);
  if (result.sessionEnd) await queueSessionSummary(stats.end(result.sessionEnd, Date.now(), VERSION));
  await saveStats(stats);

  state.lastSummary = summaryText(result);
  if (result.plan.schedule) await applySchedule(result.plan.schedule);
  if (result.stopReason === 'LOGGED_OUT') {
    state.session = 'EXPIRED';
    setBadge('error');
    notify('expired', 'Sessão do e-Fisco expirou', 'A sessão do e-Fisco expirou. Clique para entrar e confirmar o captcha.');
  } else if (['COMPLETED', 'LIMIT_REACHED'].includes(result.stopReason)) {
    state.session = result.counters.requests > 0 ? 'VALID' : state.session;
    state.lastOkAt = recifeNowIso();
    setBadge(state.mode === 'CATCH_UP' ? 'warn' : 'ok');
  } else if (result.stopReason === 'STOPPED_BY_USER') {
    setBadge('ok');
  } else {
    setBadge('error');
  }
  await persist();
  await flushSessionSummaries();
}

// ------------------------------------------------------------ Agendamento --
async function applySchedule(schedule) {
  const normalized = T.schedule.normalize(schedule);
  state.mode = normalized.mode;
  await chrome.storage.local.set({ schedule: normalized });
  const existing = await chrome.alarms.getAll();
  const wanted = T.schedule.alarmPlan(normalized, Date.now());
  for (const alarm of existing) {
    const keep = wanted.find((w) => w.name === alarm.name && w.periodInMinutes === alarm.periodInMinutes);
    if (!keep) await chrome.alarms.clear(alarm.name);
  }
  for (const alarm of wanted) {
    if (!existing.find((e) => e.name === alarm.name && e.periodInMinutes === alarm.periodInMinutes)) {
      chrome.alarms.create(alarm.name, { when: alarm.when, periodInMinutes: alarm.periodInMinutes });
    }
  }
}

chrome.alarms.onAlarm.addListener(async (alarm) => {
  const { schedule } = await chrome.storage.local.get('schedule');
  const runType = T.schedule.runTypeForAlarm(alarm.name, schedule, Date.now());
  // Uma rodada em curso: o alarme não abre outra (a próxima espera). Sessão expirada: só a notificação já mostrada.
  if (!runType || state.running || state.session === 'EXPIRED') return;
  runRound(runType, false);
});

// ------------------------------------------------------------- Notificações --
function notify(id, title, message) {
  chrome.notifications.create(id, { type: 'basic', iconUrl: 'icons/icon128.png', title, message, priority: 2 });
}

chrome.notifications.onClicked.addListener((id) => {
  chrome.notifications.clear(id);
  if (id === 'connect') chrome.tabs.create({ url: C.TAXIFY_CONNECT_URL });
  else if (id === 'expired') startManual();
});

function startManual() {
  state.session = 'UNKNOWN';
  runRound('MANUAL', true);
}

// --------------------------------------------------------------- Mensagens --
function trustedOrigin(sender) {
  const origin = sender.origin || (sender.url ? new URL(sender.url).origin : '');
  return C.TAXIFY_ORIGINS.includes(origin);
}

chrome.runtime.onMessageExternal.addListener((message, sender, sendResponse) => {
  if (!trustedOrigin(sender) || !message || typeof message.type !== 'string') {
    sendResponse({ ok: false, error: 'Origem não autorizada.' });
    return false;
  }
  const M = T.contract.messages;
  (async () => {
    if (message.type === M.ping) return pingReply();
    if (message.type === M.connect) {
      if (typeof message.token !== 'string' || !message.token) return { ok: false, error: 'Token inválido.' };
      await chrome.storage.session.set({ collector: { token: message.token, expiresAt: message.expiresAt || null } });
      flushSessionSummaries();
      if (message.start) startManual();
      return pingReply();
    }
    if (message.type === M.disconnect) {
      state.stopRequested = true;
      await chrome.storage.session.remove('collector');
      await chrome.alarms.clearAll();
      setBadge('none');
      return pingReply();
    }
    if (message.type === M.stop) {
      state.stopRequested = true;
      return pingReply();
    }
    return { ok: false, error: 'Mensagem desconhecida.' };
  })().then(sendResponse, () => sendResponse({ ok: false, error: 'Erro na extensão.' }));
  return true;
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || !message) return false;
  if (message.type === 'captchaChecked') {
    if (state.captchaResolve) state.captchaResolve();
    return false;
  }
  if (message.type === 'captchaWaiting') return false; // só mantém o service worker acordado enquanto o Fiscal decide
  if (message.type === 'status') {
    pingReply().then((reply) => sendResponse(Object.assign(reply, { progressView: state.progress })));
    return true;
  }
  if (message.type === 'start') {
    startManual();
    sendResponse({ ok: true });
    return false;
  }
  if (message.type === 'stop') {
    state.stopRequested = true;
    sendResponse({ ok: true });
    return false;
  }
  if (message.type === 'openTaxify') {
    chrome.tabs.create({ url: C.TAXIFY_CONNECT_URL });
    sendResponse({ ok: true });
    return false;
  }
  return false;
});

// Chrome reaberto: a sessão do e-Fisco medida antes acabou com o navegador (limite máximo = agora).
chrome.runtime.onStartup.addListener(async () => {
  const stats = await loadStats();
  if (stats.open) {
    await queueSessionSummary(stats.end('BROWSER_CLOSED', Date.now(), VERSION));
    await saveStats(stats);
  }
  const { schedule } = await chrome.storage.local.get('schedule');
  if (schedule) await applySchedule(schedule);
  setBadge('none');
});

chrome.tabs.onRemoved.addListener((tabId) => {
  for (const model of Object.keys(state.auxTabs)) if (state.auxTabs[model] === tabId) delete state.auxTabs[model];
  if (state.efiscoTabId === tabId) state.efiscoTabId = null;
});
