const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createPacer, effectiveLimits, LimitReached } = require('../src/lib/pacer.js');
const plan = require('../src/lib/plan.js');
const schedule = require('../src/lib/schedule.js');
const { createSessionStats } = require('../src/lib/session-stats.js');
const zip = require('../src/lib/zip.js');

function fakeClock(start = 0) {
  let t = start;
  return { now: () => t, sleep: async (ms) => (t += ms), advance: (ms) => (t += ms) };
}

test('ritmo: mínimo embutido de 2,5 s mesmo com plano adulterado (500 ms); nunca em paralelo (CA-PES-16)', async () => {
  const clock = fakeClock();
  const starts = [];
  let inFlight = 0;
  let maxInFlight = 0;
  const pacer = createPacer({
    limits: { pauseMinMs: 500, pauseMaxMs: 600, quotaBlock: 25 },
    now: clock.now, sleep: clock.sleep, random: () => 0,
    reserveQuota: async (requested) => requested,
  });
  assert.equal(pacer.limits.pauseMinMs, 2500);
  await Promise.all(
    Array.from({ length: 10 }, () =>
      pacer.run(async () => {
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        starts.push(clock.now());
        clock.advance(100);
        inFlight -= 1;
      }),
    ),
  );
  assert.equal(maxInFlight, 1);
  for (let i = 1; i < starts.length; i++) assert.ok(starts[i] - starts[i - 1] >= 2500, `intervalo ${starts[i] - starts[i - 1]}`);
  const perMinute = starts.filter((t) => t < 60000).length;
  assert.ok(perMinute <= 24);
});

test('cota em blocos: usa só o concedido; sem cota, LIMIT_REACHED (QUOTA); devolve a sobra', async () => {
  const clock = fakeClock();
  const calls = [];
  const grants = [10, 0];
  const pacer = createPacer({
    limits: { quotaBlock: 25 }, now: clock.now, sleep: clock.sleep, random: () => 0,
    reserveQuota: async (requested, used) => {
      calls.push([requested, used]);
      return grants.shift();
    },
  });
  for (let i = 0; i < 10; i++) await pacer.run(async () => undefined);
  await assert.rejects(pacer.run(async () => undefined), (e) => e instanceof LimitReached && e.kind === 'QUOTA');
  assert.deepEqual(calls, [[25, 0], [25, 10]]);
  assert.equal(pacer.used, 10);
  assert.equal(pacer.unusedQuota, 0);
});

test('teto por sessão desligado por padrão; só vale com sessionCapEnabled', () => {
  assert.equal(effectiveLimits({ maxRequestsPerSession: 450 }).sessionCap, null);
  assert.equal(effectiveLimits({ maxRequestsPerSession: 450, sessionCapEnabled: true }).sessionCap, 450);
  assert.equal(effectiveLimits({ pauseMinMs: 4000, pauseMaxMs: 1000 }).pauseMaxMs, 4000);
});

test('plano: semana em blocos de 7 dias, dia a dia, meio-dia; divisão semana → dia → meio-dia (CA-PES-19)', () => {
  assert.deepEqual(plan.expandRanges([{ from: '2026-10-10', to: '2026-10-23' }], 'WEEK').map((q) => [q.from, q.to]), [
    ['2026-10-10', '2026-10-16'],
    ['2026-10-17', '2026-10-23'],
  ]);
  assert.equal(plan.expandRanges([{ from: '2026-11-24', to: '2026-11-30' }], 'DAY').length, 7);
  const week = { from: '2026-11-24', to: '2026-11-30', granularity: 'WEEK' };
  assert.equal(plan.splitQuery(week, false).length, 7);
  const day = { from: '2026-11-26', to: '2026-11-26', granularity: 'DAY' };
  assert.equal(plan.splitQuery(day, false), null);
  assert.deepEqual(plan.splitQuery(day, true).map((q) => q.half), ['AM', 'PM']);
  assert.equal(plan.splitQuery({ ...day, half: 'AM', granularity: 'HALF_DAY' }, true), null);
});

test('hoje nunca vira DONE; virada de ano; NFC-e sem IE sai do plano', () => {
  assert.deepEqual(plan.closableRange({ from: '2026-12-02', to: '2026-12-05' }, '2026-12-05'), { from: '2026-12-02', to: '2026-12-04' });
  assert.equal(plan.closableRange({ from: '2026-12-05', to: '2026-12-05' }, '2026-12-05'), null);
  assert.deepEqual(plan.expandRanges([{ from: '2026-12-28', to: '2027-01-03' }], 'WEEK').map((q) => q.to), ['2027-01-03']);
  const normalized = plan.normalizePlan({
    collectionRunId: 'r1',
    items: [
      { companyId: 'a', cnpj: '12.345.678/0001-95', stateRegistration: '', model: '65', ranges: [{ from: '2026-12-01', to: '2026-12-01' }] },
      { companyId: 'b', cnpj: '98765432000198', stateRegistration: '0123456-78', model: '65', preferredGranularity: 'DAY', ranges: [] },
      { companyId: 'c', model: '57', ranges: [] },
    ],
  });
  assert.deepEqual(normalized.items.map((i) => i.companyId), ['b']);
  assert.equal(normalized.items[0].stateRegistration, '012345678');
});

test('agendamento em Recife: principal às 08:00 (não o fuso local); 24 h por padrão; 10 min só no atraso (CA-PES-17a)', () => {
  const now = Date.parse('2026-12-05T10:30:00Z'); // 07:30 em Recife
  assert.equal(new Date(schedule.nextMainRunMs('08:00', now)).toISOString(), '2026-12-05T11:00:00.000Z');
  const after = Date.parse('2026-12-05T12:00:00Z'); // 09:00 em Recife
  assert.equal(new Date(schedule.nextMainRunMs('08:00', after)).toISOString(), '2026-12-06T11:00:00.000Z');
  const night = Date.parse('2026-12-06T02:00:00Z'); // 23:00 em Recife
  assert.equal(schedule.runTypeForAlarm('intraday', {}, night), 'INTRADAY', 'sem janela: qualquer horário');
  assert.equal(schedule.runTypeForAlarm('intraday', { intradayWindowEnabled: true }, night), null, 'janela opcional ligada');
  assert.equal(schedule.runTypeForAlarm('catchup', { mode: 'NORMAL' }, night), null);
  assert.equal(schedule.runTypeForAlarm('catchup', { mode: 'CATCH_UP' }, night), 'CATCH_UP');
  assert.deepEqual(schedule.alarmPlan({ mode: 'NORMAL' }, now).map((a) => a.name), ['main', 'intraday']);
  const catchUp = schedule.alarmPlan({ mode: 'CATCH_UP', catchUpEveryMinutes: 2 }, now);
  assert.deepEqual(catchUp.map((a) => [a.name, a.periodInMinutes]), [['main', 1440], ['intraday', 120], ['catchup', 10]]);
  assert.equal(schedule.recifeToday(Date.parse('2026-12-06T02:30:00Z')), '2026-12-05');
});

test('duração da sessão: mínima e máxima, maior ocioso e ocioso antes do fim; só tempos e contagens', () => {
  const stats = createSessionStats();
  stats.start(1000);
  stats.ok(2000);
  stats.ok(5000);
  stats.ok(20000);
  const summary = stats.end('EXPIRED_LOGIN_PAGE', 80000, '0.1.0');
  assert.equal(summary.requestsOk, 3);
  assert.equal(summary.maxIdleMs, 15000);
  assert.equal(summary.idleBeforeEndMs, 60000);
  assert.equal(summary.minDurationMs, 19000);
  assert.equal(summary.maxDurationMs, 79000);
  assert.deepEqual(Object.keys(summary).sort(), [
    'endReason', 'endedDetectedAt', 'extensionVersion', 'firstOkAt', 'idleBeforeEndMs', 'lastOkAt', 'maxDurationMs', 'maxIdleMs',
    'minDurationMs', 'requestsOk', 'sessionStartedAt',
  ]);
  assert.equal(stats.open, false);
  assert.equal(stats.end('QUOTA', 90000), null);
  const restored = createSessionStats({ sessionStartedAt: 0, firstOkAt: 0, lastOkAt: 0, requestsOk: 1, maxIdleMs: 0 });
  assert.equal(restored.end('XPTO', 10).endReason, 'HTTP_ERROR');
});

test('ZIP pela assinatura e nome do arquivo', () => {
  assert.equal(zip.isZip(Uint8Array.from([0x50, 0x4b, 0x03, 0x04, 1])), true);
  assert.equal(zip.isZip(new TextEncoder().encode('<html>')), false);
  assert.equal(zip.acceptableContentType('text/html'), false);
  assert.equal(zip.fileNameFrom('attachment; filename="downloadNotas_20261203.zip"', '20261204'), 'downloadNotas_20261203.zip');
  assert.equal(zip.fileNameFrom('', '20261204'), 'downloadNotas_20261204.zip');
  const bytes = Uint8Array.from([0, 1, 2, 250, 255]);
  assert.deepEqual(zip.fromBase64(zip.toBase64(bytes)), bytes);
});
