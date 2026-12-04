/*
 * Plano de coleta (6.5) e divisão adaptativa (PES-RN-20a): semana → dia → meio-dia. Datas "aaaa-mm-dd" (Recife),
 * tratadas como dia de calendário (UTC só para a aritmética, sem fuso).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.TaxifyEfisco = root.TaxifyEfisco || {}).plan = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  const DAY_MS = 86400000;

  function parseDay(day) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day || '');
    if (!m) throw new Error(`invalid day: ${day}`);
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }

  function formatDay(ms) {
    return new Date(ms).toISOString().slice(0, 10);
  }

  function addDays(day, delta) {
    return formatDay(parseDay(day) + delta * DAY_MS);
  }

  function daysBetween(from, to) {
    return Math.round((parseDay(to) - parseDay(from)) / DAY_MS);
  }

  /** "2026-10-10" → "10/10/2026" (formato dos campos do e-Fisco). */
  function toBrDate(day) {
    const [y, m, d] = day.split('-');
    return `${d}/${m}/${y}`;
  }

  const LEVELS = ['WEEK', 'DAY', 'HALF_DAY'];

  /** Consulta: período fechado [from, to], com metade do dia opcional (AM 00:00–11:59, PM 12:00–23:59). */
  function query(from, to, granularity, half) {
    return half ? { from, to, granularity, half } : { from, to, granularity };
  }

  /** Quebra os intervalos do plano no nível inicial: semana = blocos de até 7 dias; dia = um por dia. */
  function expandRanges(ranges, granularity) {
    const level = LEVELS.includes(granularity) ? granularity : 'WEEK';
    const out = [];
    for (const range of ranges || []) {
      if (daysBetween(range.from, range.to) < 0) continue;
      let start = range.from;
      while (daysBetween(start, range.to) >= 0) {
        if (level === 'WEEK') {
          const end = daysBetween(start, range.to) >= 6 ? addDays(start, 6) : range.to;
          out.push(query(start, end, 'WEEK'));
          start = addDays(end, 1);
        } else if (level === 'DAY') {
          out.push(query(start, start, 'DAY'));
          start = addDays(start, 1);
        } else {
          out.push(query(start, start, 'HALF_DAY', 'AM'), query(start, start, 'HALF_DAY', 'PM'));
          start = addDays(start, 1);
        }
      }
    }
    return out;
  }

  /**
   * "Mais de 500 registros": desce um nível. Semana (ou período de vários dias) → dias; dia → meio-dia, só se o
   * formulário aceitar hora. Sem nível abaixo, devolve null (o dia fica TOO_MANY_RESULTS).
   */
  function splitQuery(q, formAcceptsHour) {
    if (q.from !== q.to) return expandRanges([{ from: q.from, to: q.to }], 'DAY');
    if (!q.half && formAcceptsHour) return [query(q.from, q.to, 'HALF_DAY', 'AM'), query(q.from, q.to, 'HALF_DAY', 'PM')];
    return null;
  }

  /**
   * Dias que podem ser informados à 6.11: nunca o dia corrente (PES-RN-21: hoje nunca vira DONE). Meio-dia só fecha o
   * dia quando as duas metades fecharam (quem chama junta as metades).
   */
  function closableRange(q, today) {
    const lastClosable = addDays(today, -1);
    if (daysBetween(q.from, lastClosable) < 0) return null;
    const to = daysBetween(q.to, lastClosable) < 0 ? lastClosable : q.to;
    return { from: q.from, to };
  }

  /** Normaliza o plano recebido: itens válidos, modelos 55/65, intervalos e granularidade preferida. */
  function normalizePlan(raw) {
    const items = (raw && Array.isArray(raw.items) ? raw.items : [])
      .filter((item) => item && (item.model === '55' || item.model === '65') && item.companyId && Array.isArray(item.ranges))
      .map((item) => ({
        companyId: String(item.companyId),
        companyName: item.companyName ? String(item.companyName) : '',
        cnpj: String(item.cnpj || '').replace(/\D/g, ''),
        stateRegistration: String(item.stateRegistration || '').replace(/\D/g, ''),
        model: item.model,
        preferredGranularity: LEVELS.includes(item.preferredGranularity) ? item.preferredGranularity : 'WEEK',
        ranges: item.ranges.filter((r) => r && r.from && r.to),
      }))
      .filter((item) => item.model === '55' || item.stateRegistration); // NFC-e exige a IE
    return {
      runId: raw && raw.collectionRunId ? String(raw.collectionRunId) : null,
      phase: raw && raw.phase,
      limits: (raw && raw.limits) || {},
      items,
      schedule: (raw && raw.schedule) || null,
      catchUp: (raw && raw.catchUp) || null,
    };
  }

  return { expandRanges, splitQuery, closableRange, normalizePlan, addDays, daysBetween, toBrDate, LEVELS };
});
