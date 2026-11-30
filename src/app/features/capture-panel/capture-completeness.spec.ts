import { CaptureCompletenessDTO, CompletenessRowDTO } from '../../core/models/capture-panel.model';
import { completenessBadge, countedText, groupByMonth, nfeCountOf, originsText, rowTitle, rowView, signalView, usesPresent } from './capture-completeness';

// Dados fictícios (CT-02 e CA-CMP-05 da spec).
const NFE_RECEIVED: CompletenessRowDTO = {
  type: 'NFE',
  side: 'RECEIVED',
  month: '2026-11',
  windowFrom: '2026-11-01',
  windowTo: '2026-11-29',
  present: 2500,
  reference: { source: 'SIEG', total: 2502, countedAt: '2026-11-30T08:12:00-03:00' },
  missing: 2,
  status: 'MISSING',
  reason: null,
  bySource: [
    { source: 'SIEG_PERIOD', count: 150 },
    { source: 'SIEG_NSU', count: 2350 },
    { source: 'SEFAZ', count: 40 },
  ],
  siegDelivered: 2490,
  notice: null,
};

describe('completenessBadge', () => {
  it('traduz o estado em rótulo, cor, ícone e frase (a do backend vence)', () => {
    const c: CaptureCompletenessDTO = { status: 'MISSING', text: 'Faltam 2 NF-e recebidas, segundo o SIEG', missingTotal: 2, signals: null, rows: null };
    expect(completenessBadge(c)).toEqual({
      status: 'MISSING',
      label: 'Faltam notas',
      tone: 'danger',
      icon: 'circle-xmark',
      text: 'Faltam 2 NF-e recebidas, segundo o SIEG',
      counted: null,
    });
  });

  it('sem texto do backend usa a explicação do estado; "Não garantido" é âmbar e "Sem referência" é neutro', () => {
    const base = { text: null, missingTotal: null, signals: null, rows: null };
    expect(completenessBadge({ ...base, status: 'COMPLETE' })?.text).toContain('já está no Taxify');
    expect(completenessBadge({ ...base, status: 'NOT_GUARANTEED' })?.tone).toBe('warn');
    expect(completenessBadge({ ...base, status: 'NO_REFERENCE' })?.tone).toBe('');
  });

  it('campo ausente, nulo ou estado desconhecido não gera selo (chave desligada: tela como hoje)', () => {
    expect(completenessBadge(undefined)).toBeNull();
    expect(completenessBadge(null)).toBeNull();
    expect(completenessBadge({ status: 'XYZ' as never, text: null, missingTotal: null, signals: null, rows: null })).toBeNull();
  });
});

describe('countedText (hora da recontagem da lista)', () => {
  const now = new Date(2026, 10, 30, 10, 0);

  it('nulo ou sem hora: nada a mostrar (contado agora)', () => {
    expect(countedText(null, now)).toBeNull();
    expect(countedText(undefined, now)).toBeNull();
    expect(countedText('lixo', now)).toBeNull();
  });

  it('de hoje mostra só a hora; de outro dia mostra dia e hora', () => {
    expect(countedText('2026-11-30T09:55:00-03:00', now)).toBe('Contado às 09:55');
    expect(countedText('2026-11-29T23:40:00-03:00', now)).toBe('Contado em 29/11 às 23:40');
  });

  it('o selo carrega o texto da contagem, nulo quando a API manda nulo', () => {
    const base = { status: 'COMPLETE' as const, text: null, missingTotal: 0, signals: null, rows: null };
    expect(completenessBadge({ ...base, countedAt: '2026-11-30T09:55:00-03:00' }, now)?.counted).toBe('Contado às 09:55');
    expect(completenessBadge({ ...base, countedAt: null }, now)?.counted).toBeNull();
    expect(completenessBadge(base, now)?.counted).toBeNull();
  });
});

describe('contagem de NF-e da lista', () => {
  const side = { imported: 0, totalSieg: 5429, from: null, to: null, checkedAt: null, previousMonth: null };

  it('usa o presente de qualquer origem; sem ele, as vindas do SIEG (chave desligada)', () => {
    expect(nfeCountOf({ ...side, present: 5429 })).toBe(5429);
    expect(nfeCountOf({ ...side, present: 0 })).toBe(0); // zero é número, não "ausente"
    expect(nfeCountOf({ ...side, imported: 7 })).toBe(7);
    expect(nfeCountOf(null)).toBeNull();
  });

  it('o título da coluna só muda quando algum lado traz o presente', () => {
    expect(usesPresent([{ ...side, present: 1 }, null])).toBeTrue();
    expect(usesPresent([side, undefined])).toBeFalse();
  });
});

describe('matriz tipo x origem', () => {
  it('títulos: lado da NF-e, total dos dois lados do CT-e e linha de outros papéis', () => {
    expect(rowTitle(NFE_RECEIVED)).toBe('NF-e recebidas');
    expect(rowTitle({ ...NFE_RECEIVED, side: 'ISSUED' })).toBe('NF-e emitidas');
    expect(rowTitle({ ...NFE_RECEIVED, type: 'CTE', side: 'BOTH' })).toBe('CT-e (emitidas + recebidas)');
    expect(rowTitle({ ...NFE_RECEIVED, side: 'OTHER_ROLES' })).toContain('Outras participações');
  });

  it('linha com falta: quanto está aqui, quanto o SIEG informou (e quando), faltam e origens', () => {
    const view = rowView(NFE_RECEIVED);
    expect(view.present).toBe('2500');
    expect(view.reference).toBe('2502 (30/11 08:12)');
    expect(view.gap).toBe('Faltam 2');
    expect(view.badge?.label).toBe('Faltam notas');
    expect(view.origins).toBe('SIEG (período) 150 · SIEG (NSU) 2350 · SEFAZ 40');
  });

  it('presente acima da referência não é falta: "Nada falta"', () => {
    const view = rowView({ ...NFE_RECEIVED, present: 703, reference: { source: 'SIEG', total: 687, countedAt: null }, missing: 0, status: 'COMPLETE' });
    expect(view.gap).toBe('Nada falta');
    expect(view.reference).toBe('687');
    expect(view.badge?.label).toBe('Completo');
  });

  it('sem referência mostra o motivo do backend e não inventa falta', () => {
    const view = rowView({ ...NFE_RECEIVED, reference: null, missing: null, status: 'NO_REFERENCE', reason: 'contagem do SIEG de outra verificação' });
    expect(view.reference).toBe('contagem do SIEG de outra verificação');
    expect(view.gap).toBe('—');
    expect(view.badge?.label).toBe('Sem referência');
    expect(rowView({ ...NFE_RECEIVED, reference: null, status: 'NO_REFERENCE', reason: null }).reference).toBe('Sem total de referência');
  });

  it('linha informativa de outros papéis não tem selo, referência nem falta', () => {
    const view = rowView({ ...NFE_RECEIVED, side: 'OTHER_ROLES', present: 60, reference: null, missing: null, status: null });
    expect(view.info).toBeTrue();
    expect(view.badge).toBeNull();
    expect(view.gap).toBe('—');
    expect(view.present).toBe('60');
  });

  it('aviso informativo (CMP-RN-09) e referência antiga seguem para a tela', () => {
    const view = rowView({ ...NFE_RECEIVED, status: 'COMPLETE', missing: 0, notice: 'O SIEG informa 10 e entregou 9', referenceStale: true });
    expect(view.notice).toBe('O SIEG informa 10 e entregou 9');
    expect(view.stale).toBeTrue();
    expect(view.badge?.tone).toBe('ok');
  });

  it('presente nulo mostra "—", nunca "null"', () => {
    expect(rowView({ ...NFE_RECEIVED, present: null }).present).toBe('—');
    expect(rowView({ ...NFE_RECEIVED, present: 0 }).present).toBe('0');
  });

  it('origens: só as com contagem; sem nenhuma, "—"', () => {
    expect(originsText({ ...NFE_RECEIVED, bySource: [{ source: 'UPLOAD', count: 0 }] })).toBe('—');
    expect(originsText({ ...NFE_RECEIVED, bySource: null })).toBe('—');
  });

  it('agrupa por mês na ordem da API (mês corrente primeiro)', () => {
    const groups = groupByMonth([NFE_RECEIVED, { ...NFE_RECEIVED, side: 'ISSUED' }, { ...NFE_RECEIVED, month: '2026-10' }]);
    expect(groups.map((g) => [g.label, g.rows.length])).toEqual([['nov/2026', 2], ['out/2026', 1]]);
    expect(groupByMonth(null)).toEqual([]);
  });
});

describe('signalView', () => {
  it('lacuna e erro de leitura são aviso âmbar com o texto do backend', () => {
    const view = signalView({ channel: 'SIEG_NSU', signal: 'GAP', text: 'Lacuna de NSU 1200–1210 sem recuperação: pode faltar nota desta empresa' });
    expect(view).toEqual({ channel: 'NSU do SIEG', text: 'Lacuna de NSU 1200–1210 sem recuperação: pode faltar nota desta empresa', tone: 'warn', icon: 'triangle-exclamation' });
  });

  it('sem texto usa a frase de reserva; SEFAZ atrás é informativo e em dia é verde', () => {
    expect(signalView({ channel: 'SEFAZ', signal: 'BEHIND', text: null })).toEqual({ channel: 'SEFAZ NF-e', text: 'Fila da SEFAZ com NSU a buscar.', tone: 'info', icon: 'clock' });
    expect(signalView({ channel: 'SEFAZ_CTE', signal: 'UP_TO_DATE', text: null }).tone).toBe('ok');
    expect(signalView({ channel: 'SEFAZ_CTE', signal: 'UNKNOWN', text: null }).tone).toBe('');
  });
});
