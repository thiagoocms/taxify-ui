import { HttpErrorResponse } from '@angular/common/http';
import { CaptureSyncSourceDTO } from '../../core/models/capture-panel.model';
import { syncNowErrorView } from './capture-format';
import { noSourceUsable, syncButtonView, SyncContext } from './capture-view';
import { sourcesFromError, syncSourceLines, syncSourcesSummary, waitUntilText } from './capture-sync-sources';

// Dados fictícios. "Hoje" fixo para a hora da espera.
const TODAY = new Date(2026, 11, 3, 10, 20);
const SOURCES: CaptureSyncSourceDTO[] = [
  { source: 'SIEG', status: 'STARTED' },
  { source: 'SEFAZ_NFE', status: 'WAITING', retryAt: '2026-12-03T11:12:00-03:00' },
  { source: 'SEFAZ_CTE', status: 'ALREADY_RUNNING' },
  { source: 'ADN', status: 'NOT_APPLICABLE', notApplicableReason: 'NOT_IN_PLAN' },
];

describe('capture-sync-sources (Sincronizar agora em todas as fontes)', () => {
  it('uma linha por fonte, na ordem recebida, com o texto da spec', () => {
    const lines = syncSourceLines(SOURCES, { position: null, outcome: 'QUEUED' }, TODAY);
    expect(lines.map((l) => l.label)).toEqual(['SIEG', 'SEFAZ NF-e', 'SEFAZ CT-e', 'Ambiente Nacional (NFS-e)']);
    expect(lines.map((l) => l.text)).toEqual(['Disparada', 'Aguardando até 11:12', 'Já em andamento', 'Não se aplica: fora do plano']);
    expect(lines[1].note).toContain('1 hora entre consultas');
  });

  it('SIEG na fila mostra a posição somando 1; resolvido pelo NSU fica "Disparada"', () => {
    expect(syncSourceLines([SOURCES[0]], { position: 0, outcome: 'QUEUED' })[0].text).toBe('Na fila: posição 1');
    expect(syncSourceLines([SOURCES[0]], { position: null, outcome: 'RESOLVED_BY_NSU' })[0].text).toBe('Disparada');
  });

  it('espera do ADN usa o motivo do Ambiente Nacional; em outro dia mostra a data', () => {
    const adn = syncSourceLines([{ source: 'ADN', status: 'WAITING', retryAt: '2026-12-03T10:40:00-03:00' }], null, TODAY)[0];
    expect(adn.note).toBe('o Ambiente Nacional pediu um intervalo entre consultas');
    expect(waitUntilText('2026-12-04T00:30:00-03:00', TODAY)).toBe('04/12 00:30');
    expect(waitUntilText('2026-12-03T00:30:00-03:00', TODAY)).toBe('00:30');
  });

  it('recusa usa o texto do code; code ou status desconhecido não quebra', () => {
    const lines = syncSourceLines(
      [
        { source: 'SEFAZ_NFE', status: 'REFUSED', code: 'error.capture.syncnow.busy' },
        { source: 'SIEG', status: 'REFUSED', code: 'error.novo.qualquer' },
        { source: 'ADN', status: 'NOT_APPLICABLE', notApplicableReason: null },
        { source: 'SEFAZ_CTE', status: 'XPTO' as never },
      ],
      null,
      TODAY,
    );
    expect(lines[0].text).toContain('Muitas sincronizações em andamento');
    expect(lines[1].text).toContain('Recusada');
    expect(lines[2].text).toBe('Não se aplica');
    expect(lines[3].text).toBe('Sem informação');
  });

  it('o status nunca é só cor: toda linha tem ícone e texto', () => {
    syncSourceLines(SOURCES, null, TODAY).forEach((l) => {
      expect(l.icon).toBeTruthy();
      expect(l.text).toBeTruthy();
    });
  });

  it('resumo conta por situação', () => {
    expect(syncSourcesSummary(syncSourceLines(SOURCES, null, TODAY), SOURCES)).toBe('1 fonte disparada; 1 já em andamento; 1 aguardando; 1 não se aplica');
  });

  it('409 nothing.applicable: lê `sources` do topo do corpo (ou de details) e tem texto próprio', () => {
    const error = new HttpErrorResponse({ status: 409, error: { status: 409, code: 'error.capture.syncnow.nothing.applicable', sources: [SOURCES[3]] } });
    expect(sourcesFromError(error)).toEqual([SOURCES[3]]);
    expect(sourcesFromError({ error: { details: { sources: [SOURCES[3]] } } })).toEqual([SOURCES[3]]);
    expect(sourcesFromError({ status: 500 })).toEqual([]);
    const view = syncNowErrorView(error, 'firm');
    expect(view.title).toBe('Nenhuma fonte se aplica');
    expect(view.message).toContain('Nenhuma fonte de captura se aplica');
  });
});

describe('capture-view (botão com a chave de todas as fontes)', () => {
  const channels = (sieg: string, sefaz: string, adn: string) =>
    ({ SIEG: { status: sieg, priorityRequest: null }, SEFAZ: { status: sefaz }, ADN: { status: adn } }) as never;
  const row = (c: unknown, status = 'EM_DIA') => ({ companyId: 'c1', status, channels: c }) as never;
  const ctx: SyncContext = { scope: 'firm', allowed: true, readOnly: false, queueHealth: 'RUNNING', busy: false };

  it('chave desligada: igual a antes (SIEG fora do plano desabilita; texto só do SIEG)', () => {
    const view = syncButtonView(row(channels('FORA_DO_PLANO', 'EM_DIA', 'EM_DIA'), 'EM_DIA'), ctx);
    expect(view.disabled).toBeTrue();
    expect(view.tooltip).toBe('Coloca a empresa no início da fila SIEG');
    expect(view.scopeNote).toContain('Só o SIEG');
  });

  it('chave ligada: SIEG fora do plano ou fila parada não desabilitam se outra fonte serve', () => {
    const view = syncButtonView(row(channels('FORA_DO_PLANO', 'EM_DIA', 'FORA_DO_PLANO')), { ...ctx, allSources: true, queueHealth: 'DISABLED' });
    expect(view.disabled).toBeFalse();
    expect(view.tooltip).toContain('todas as fontes da empresa');
    expect(view.scopeNote).toBeNull();
  });

  it('chave ligada: desabilita só em somente leitura, escritório bloqueado ou nenhuma fonte utilizável', () => {
    const all = { ...ctx, allSources: true };
    expect(syncButtonView(row(channels('FORA_DO_PLANO', 'NOT_CONFIGURED', 'FORA_DO_PLANO')), all).reason).toContain('Nenhuma fonte se aplica');
    expect(syncButtonView(row(channels('EM_DIA', 'EM_DIA', 'EM_DIA'), 'BLOQUEADA'), all).disabled).toBeTrue();
    expect(syncButtonView(row(channels('EM_DIA', 'EM_DIA', 'EM_DIA')), { ...all, readOnly: true }).disabled).toBeTrue();
    expect(noSourceUsable({ channels: {} } as never)).toBeFalse();
  });

  it('fonte do portal estadual: rótulo próprio e motivo de "não se aplica" da importação assistida', () => {
    const lines = syncSourceLines([
      { source: 'STATE_PORTAL', status: 'NOT_APPLICABLE', notApplicableReason: 'ASSISTED_ONLY' },
      { source: 'STATE_PORTAL', status: 'NOT_APPLICABLE', notApplicableReason: 'NOT_LINKED' },
    ]);
    expect(lines[0].label).toBe('Portal estadual – saídas');
    expect(lines[0].text).toBe('Não se aplica: importação pelo ZIP do e-Fisco ou pela extensão do Chrome');
    expect(lines[1].text).toBe('Não se aplica: empresa não vinculada ao contador no e-Fisco');
  });
});
