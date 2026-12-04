/*
 * Agendamento (PES-RN-27, com as regras do Tony de 04/12 depois da revisão 4):
 * - rodada principal diária em `mainRunAt` (padrão 08:00, Recife);
 * - rodadas a cada `intradayEveryMinutes` (padrão 120) e, com atraso (`mode=CATCH_UP`), a cada
 *   `catchUpEveryMinutes` (padrão 10), em QUALQUER horário; a janela `intradayFrom`–`intradayTo` só vale com
 *   `intradayWindowEnabled=true` (padrão: sem restrição);
 * - nada de keep-alive: um alarme só abre rodada quando há token e nenhuma outra em curso, e a rodada só chama o
 *   e-Fisco se o plano tiver trabalho.
 * Horários sempre em America/Recife (UTC−3, sem horário de verão), nunca no fuso do computador.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.TaxifyEfisco = root.TaxifyEfisco || {}).schedule = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  const OFFSET_MS = -180 * 60000; // Recife

  const DEFAULTS = Object.freeze({
    mainRunAt: '08:00',
    intradayEveryMinutes: 120,
    catchUpEveryMinutes: 10,
    intradayFrom: '08:00',
    intradayTo: '18:00',
    intradayWindowEnabled: false,
    mode: 'NORMAL',
  });

  function minutesOf(hhmm, fallback) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || '');
    if (!m) return minutesOf(fallback, '08:00');
    return Math.min(23, Number(m[1])) * 60 + Math.min(59, Number(m[2]));
  }

  function normalize(schedule) {
    const s = Object.assign({}, DEFAULTS, schedule || {});
    return {
      mainRunAt: s.mainRunAt,
      intradayEveryMinutes: Math.max(0, Number(s.intradayEveryMinutes) || 0),
      // O backend pode deixar mais espaçado; menos de 10 min nunca.
      catchUpEveryMinutes: Math.max(10, Number(s.catchUpEveryMinutes) || 10),
      intradayFrom: s.intradayFrom,
      intradayTo: s.intradayTo,
      intradayWindowEnabled: s.intradayWindowEnabled === true,
      mode: s.mode === 'CATCH_UP' ? 'CATCH_UP' : 'NORMAL',
    };
  }

  /** Minuto do dia em Recife. */
  function recifeMinute(nowMs) {
    const d = new Date(nowMs + OFFSET_MS);
    return d.getUTCHours() * 60 + d.getUTCMinutes();
  }

  /** "aaaa-mm-dd" de hoje em Recife. */
  function recifeToday(nowMs) {
    return new Date(nowMs + OFFSET_MS).toISOString().slice(0, 10);
  }

  /** Próximo instante (ms UTC) da rodada principal, hoje ou amanhã. */
  function nextMainRunMs(mainRunAt, nowMs) {
    const local = new Date(nowMs + OFFSET_MS);
    const midnightLocalAsUtc = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
    let at = midnightLocalAsUtc + minutesOf(mainRunAt, DEFAULTS.mainRunAt) * 60000 - OFFSET_MS;
    if (at <= nowMs) at += 86400000;
    return at;
  }

  /** Dentro da janela opcional das rodadas menores (sempre verdadeiro sem a janela ligada). */
  function inIntradayWindow(schedule, nowMs) {
    const s = normalize(schedule);
    if (!s.intradayWindowEnabled) return true;
    const minute = recifeMinute(nowMs);
    const from = minutesOf(s.intradayFrom, DEFAULTS.intradayFrom);
    const to = minutesOf(s.intradayTo, DEFAULTS.intradayTo);
    return from <= to ? minute >= from && minute <= to : minute >= from || minute <= to;
  }

  /**
   * Alarmes a criar (chrome.alarms). `catchup` só existe no modo atraso: ao voltar ao normal ele é removido
   * (CA-PES-17a). Alarme perdido (Chrome fechado) dispara uma vez ao voltar; não acumula.
   */
  function alarmPlan(schedule, nowMs) {
    const s = normalize(schedule);
    const alarms = [{ name: 'main', when: nextMainRunMs(s.mainRunAt, nowMs), periodInMinutes: 1440 }];
    if (s.intradayEveryMinutes > 0) {
      alarms.push({ name: 'intraday', when: nowMs + s.intradayEveryMinutes * 60000, periodInMinutes: s.intradayEveryMinutes });
    }
    if (s.mode === 'CATCH_UP') {
      alarms.push({ name: 'catchup', when: nowMs + s.catchUpEveryMinutes * 60000, periodInMinutes: s.catchUpEveryMinutes });
    }
    return alarms;
  }

  const RUN_TYPES = { main: 'MAIN', intraday: 'INTRADAY', catchup: 'CATCH_UP' };

  /** Tipo da rodada de um alarme; nulo se o alarme não deve abrir rodada agora. */
  function runTypeForAlarm(name, schedule, nowMs) {
    const type = RUN_TYPES[name];
    if (!type) return null;
    if (type === 'INTRADAY' && !inIntradayWindow(schedule, nowMs)) return null;
    if (type === 'CATCH_UP' && normalize(schedule).mode !== 'CATCH_UP') return null;
    return type;
  }

  return { normalize, nextMainRunMs, inIntradayWindow, alarmPlan, runTypeForAlarm, recifeToday, recifeMinute, DEFAULTS };
});
