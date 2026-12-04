import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, ParamMap, Router } from '@angular/router';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { ToastrService } from 'ngx-toastr';
import { BehaviorSubject } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CapturePanelResponseDTO, CapturePanelRowDTO } from '../../core/models/capture-panel.model';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialogService } from '../../shared/components/confirm-dialog/confirm-dialog.service';
import { CapturePanelComponent } from './capture-panel.component';

// Dados fictícios (CT-CP-41: Z na posição 150, pedido às 10:01).
const ROW: CapturePanelRowDTO = {
  companyId: 'z',
  companyName: 'Comércio Teste Ltda',
  establishment: '0001',
  active: true,
  firmId: null,
  firmName: null,
  status: 'ATRASADA',
  statusReason: 'Sem verificação completa há 26 h',
  lastFailure: null,
  channels: {
    SIEG: {
      status: 'ATRASADA',
      lastAttemptAt: '2026-11-26T08:00:00-03:00',
      verifiedAt: '2026-11-26T08:00:00-03:00',
      queuePosition: 149,
      nextAttemptEstimate: '2026-11-27T16:20:00-03:00',
      received: { imported: 60, totalSieg: 60, from: '2026-11-01', to: '2026-11-27', checkedAt: '2026-11-26T08:00:00-03:00', previousMonth: null },
      issued: null,
      eventsCheckedOn: null,
      serviceInvoicesCheckedOn: null,
      priorityRequest: null,
    },
    SEFAZ: { status: 'EM_DIA' },
    ADN: { status: 'FORA_DO_PLANO' },
  },
};

function response(rows: CapturePanelRowDTO[] = [ROW]): CapturePanelResponseDTO {
  return {
    summary: { byStatus: { ATRASADA: 1 }, lastAttemptAt: '2026-11-27T09:58:12-03:00' },
    queue: { health: 'RUNNING', stalledSince: null, observedLapMinutes: null, neverAttempted: null, theoreticalLapMinutes: null, nextTickAt: '2026-11-27T10:05:00-03:00' },
    page: { content: rows, totalElements: rows.length, totalPages: 1, number: 0, size: 50 },
  };
}

describe('CapturePanelComponent', () => {
  let fixture: ComponentFixture<CapturePanelComponent>;
  let component: CapturePanelComponent;
  let controller: HttpTestingController;
  let toastr: jasmine.SpyObj<ToastrService>;
  let navigate: jasmine.Spy;
  let queryParams: BehaviorSubject<ParamMap>;
  const firmBase = `${environment.apiUrl}/capture-panel`;
  const platformBase = `${environment.apiUrl}/platform/capture-panel`;

  function setup(scope: 'firm' | 'platform', admin: boolean, params: Record<string, string | string[]> = {}): void {
    queryParams = new BehaviorSubject(convertToParamMap(params));
    toastr = jasmine.createSpyObj('ToastrService', ['success', 'warning', 'error']);
    TestBed.configureTestingModule({
      imports: [CapturePanelComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToastrService, useValue: toastr },
        { provide: AuthService, useValue: { isAdmin: admin, can: () => true, isAuthenticated: () => true } },
        { provide: ActivatedRoute, useValue: { snapshot: { data: { scope } }, queryParamMap: queryParams } },
      ],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    controller = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CapturePanelComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    if (scope === 'platform') {
      controller.match(`${environment.apiUrl}/platform/firms?page=0&size=100`).forEach((req) => req.flush({ content: [] }));
    }
  }

  afterEach(() => controller.verify());

  it('busca com os filtros da URL (situação repetida, canal) e mostra a posição somando 1', () => {
    setup('firm', true, { situacao: ['COM_ERRO', 'ATRASADA'], canal: 'SIEG' });
    const req = controller.expectOne((r) => r.url === firmBase);
    expect(req.request.params.getAll('situacao')).toEqual(['COM_ERRO', 'ATRASADA']);
    expect(req.request.params.get('canal')).toBe('SIEG');
    expect(req.request.params.get('size')).toBe('50');
    req.flush(response());
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Posição 150'); // API 149 + 1
    expect(text).toContain('Sem verificação completa há 26 h');
    expect(text).toContain('Atrasada');
  });

  it('cartão do resumo coloca a situação na URL e volta para a página 1', () => {
    setup('firm', true, { page: '2' });
    controller.expectOne((r) => r.url === firmBase).flush(response());
    component.toggleStatusFilter('COM_ERRO');
    const [, extras] = navigate.calls.mostRecent().args;
    expect(extras.queryParams.situacao).toEqual(['COM_ERRO']);
    expect(extras.queryParams.page).toBeNull();
  });

  it('FISCAL (sem ADMIN) não vê o "Sincronizar agora"', () => {
    setup('firm', false);
    controller.expectOne((r) => r.url === firmBase).flush(response());
    fixture.detectChanges();
    const buttons = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')];
    expect(buttons.some((b) => (b.getAttribute('aria-label') ?? '').startsWith('Sincronizar agora'))).toBeFalse();
    expect(component.syncView(ROW).show).toBeFalse();
  });

  it('Sincronizar agora: confirma, pede e mostra "Na fila: posição 1" (CA-CP-13)', async () => {
    setup('firm', true);
    controller.expectOne((r) => r.url === firmBase).flush(response());
    const confirm = spyOn(TestBed.inject(ConfirmDialogService), 'ask').and.resolveTo(true);
    await component.syncNow(ROW);
    const message = confirm.calls.mostRecent().args[0];
    expect(message).toContain('a posição e a estimativa aparecem depois do pedido');
    expect(message).toContain('consulta o SIEG agora');
    expect(message).not.toContain('próxima rodada'); // não promete a próxima rodada (QA B-3)
    expect(message).not.toMatch(/10 pedidos|1 hora/);
    const req = controller.expectOne(`${firmBase}/companies/z/sync-now`);
    expect(req.request.method).toBe('POST');
    req.flush({ requestId: 'r1', status: 'PENDING', position: 0, estimatedAt: '2026-11-27T10:05:00-03:00' }, { status: 202, statusText: 'Accepted' });
    expect(toastr.success).toHaveBeenCalledWith('Na fila do SIEG: posição 1; estimativa 27/11 10:05.', 'Comércio Teste Ltda /0001');
    expect(component.rows()[0].channels.SIEG.priorityRequest?.requestId).toBe('r1');
    expect(component.syncView(component.rows()[0]).queued).toContain('Na fila: posição 1');
  });

  it('F-NSU-03: 200 RESOLVED_BY_NSU mostra "Resolvido pelo NSU" com as notas que chegaram, sem fila, e recarrega a lista', async () => {
    setup('firm', true);
    controller.expectOne((r) => r.url === firmBase).flush(response());
    spyOn(TestBed.inject(ConfirmDialogService), 'ask').and.resolveTo(true);
    await component.syncNow(ROW);
    controller.expectOne(`${firmBase}/companies/z/sync-now`).flush({
      outcome: 'RESOLVED_BY_NSU',
      requestId: null,
      status: null,
      position: null,
      estimatedAt: null,
      nsu: { status: 'DONE', fetched: 12, storedNew: 3, eventsStored: 0, cursorFrom: 10, cursorTo: 22, upToDate: true, durationMs: 800 },
      month: '2026-11',
      sides: [{ side: 'RECEIVED', providerTotal: 60, knownGap: 0, delivered: 60, missing: 0, countedAt: '2026-11-28T09:00:00' }],
    });
    const [message, title] = toastr.success.calls.mostRecent().args;
    expect(title).toBe('Comércio Teste Ltda /0001: Resolvido pelo NSU');
    expect(message).toContain('Chegaram 3 notas novas');
    expect(component.rows()[0].channels.SIEG.priorityRequest).toBeNull(); // nada na fila
    controller.expectOne((r) => r.url === firmBase).flush(response()); // recarregou a lista
    expect(component.syncing().size).toBe(0);
  });

  it('F-NSU-03: 202 com `reason` explica o motivo e mostra o pedido na fila', async () => {
    setup('firm', true);
    controller.expectOne((r) => r.url === firmBase).flush(response());
    spyOn(TestBed.inject(ConfirmDialogService), 'ask').and.resolveTo(true);
    await component.syncNow(ROW);
    controller.expectOne(`${firmBase}/companies/z/sync-now`).flush(
      {
        outcome: 'QUEUED',
        reason: 'MISSING',
        requestId: 'r2',
        status: 'PENDING',
        position: 4,
        estimatedAt: null,
        nsu: { status: 'DONE', fetched: 0, storedNew: 0, eventsStored: 0, cursorFrom: 1, cursorTo: 1, upToDate: true, durationMs: 5 },
        month: '2026-11',
        sides: null,
      },
      { status: 202, statusText: 'Accepted' },
    );
    const [message] = toastr.success.calls.mostRecent().args;
    expect(message).toContain('Ainda faltam notas do mês');
    expect(message).toContain('posição 5');
    expect(component.rows()[0].channels.SIEG.priorityRequest?.requestId).toBe('r2');
  });

  it('o detalhe mostra o modo, o atraso do NSU, a lacuna e o paralelo do mês', () => {
    setup('firm', true);
    controller.expectOne((r) => r.url === firmBase).flush(response());
    component.open(ROW);
    const detail = {
      ...ROW,
      stages: [],
      lastDocuments: null,
      recoveringMonths: [],
      channels: {
        ...ROW.channels,
        SIEG: {
          ...ROW.channels.SIEG,
          mode: 'PARALLEL',
          nsu: { lagNsu: 1250, lastSuccessAt: '2026-11-28T09:00:00-03:00', gap: { from: 1200, to: 1250 }, parallel: { onlyPeriod: 2, onlyNsu: 0, providerCount: 100, nsuDelivered: 98 } },
        },
      },
    };
    controller.expectOne(`${firmBase}/companies/z`).flush(detail);
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('NSU em paralelo');
    expect(text).toContain('1.250 NSU atrás');
    expect(text).toContain('Lacuna entre os NSU 1.200 e 1.250');
    expect(text).toContain('98 entregues pelo NSU');
    expect(text).toContain('2 só pelo período');
  });

  it('sem `mode` no canal (backend antigo) o detalhe diz "Por período" e não inventa NSU', () => {
    setup('firm', true);
    controller.expectOne((r) => r.url === firmBase).flush(response());
    component.open(ROW);
    controller.expectOne(`${firmBase}/companies/z`).flush({ ...ROW, stages: [], lastDocuments: null, recoveringMonths: [] });
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Por período');
    expect(text).not.toContain('Atraso do NSU');
  });

  it('cancelar a confirmação não pede nada', async () => {
    setup('firm', true);
    controller.expectOne((r) => r.url === firmBase).flush(response());
    spyOn(TestBed.inject(ConfirmDialogService), 'ask').and.resolveTo(false);
    await component.syncNow(ROW);
    controller.expectNone(`${firmBase}/companies/z/sync-now`);
  });

  describe('todas as fontes (spec SNA)', () => {
    // As datas das respostas são fixas (03/12 e 04/12): o relógio também, para o "mesmo dia" valer em qualquer dia.
    beforeEach(() => {
      jasmine.clock().install();
      jasmine.clock().mockDate(new Date('2026-12-03T10:00:00-03:00'));
    });
    afterEach(() => jasmine.clock().uninstall());

    const SOURCES = [
      { source: 'SIEG', status: 'STARTED', retryAt: null, notApplicableReason: null, code: null },
      { source: 'SEFAZ_NFE', status: 'WAITING', retryAt: '2026-12-03T11:12:00-03:00', notApplicableReason: null, code: null },
      { source: 'SEFAZ_CTE', status: 'STARTED', retryAt: null, notApplicableReason: null, code: null },
      { source: 'ADN', status: 'NOT_APPLICABLE', retryAt: null, notApplicableReason: 'NOT_IN_PLAN', code: null },
    ];

    it('chave ligada: confirmação do SNA-RN-14 e uma linha por fonte depois do 202', async () => {
      setup('firm', true);
      controller.expectOne((r) => r.url === firmBase).flush({ ...response(), syncNowAllSources: true });
      const confirm = spyOn(TestBed.inject(ConfirmDialogService), 'ask').and.resolveTo(true);
      await component.syncNow(ROW);
      expect(confirm.calls.mostRecent().args[0]).toContain('em todas as fontes?');
      expect(confirm.calls.mostRecent().args[0]).not.toContain('Só o SIEG');
      controller.expectOne(`${firmBase}/companies/z/sync-now`).flush(
        { requestId: 'r9', status: 'PENDING', position: 0, estimatedAt: null, outcome: 'QUEUED', sources: SOURCES },
        { status: 202, statusText: 'Accepted' },
      );
      fixture.detectChanges();
      const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
      expect(text).toContain('Na fila: posição 1');
      expect(text).toContain('Aguardando até 11:12');
      expect(text).toContain('Não se aplica: fora do plano');
      expect(component.rows()[0].channels.SIEG.priorityRequest?.requestId).toBe('r9');
      controller.expectNone((r) => r.url === firmBase); // a tela não atualiza sozinha (P-SNA-03)
    });

    it('202 sem pedido do SIEG na fila (SIEG em cooldown) não cria pedido e mostra as linhas', async () => {
      setup('firm', true);
      controller.expectOne((r) => r.url === firmBase).flush({ ...response(), syncNowAllSources: true });
      spyOn(TestBed.inject(ConfirmDialogService), 'ask').and.resolveTo(true);
      await component.syncNow(ROW);
      controller.expectOne(`${firmBase}/companies/z/sync-now`).flush(
        {
          requestId: null, status: null, position: null, estimatedAt: null, outcome: null,
          sources: [{ source: 'SIEG', status: 'WAITING', retryAt: '2026-12-04T00:30:00-03:00', code: 'error.capture.priority.cooldown' }, SOURCES[2]],
        },
        { status: 202, statusText: 'Accepted' },
      );
      expect(component.rows()[0].channels.SIEG.priorityRequest).toBeNull();
      expect(component.syncResult()?.lines[0].text).toBe('Aguardando até 04/12 00:30');
    });

    it('409 nothing.applicable mostra o motivo de cada fonte', async () => {
      setup('firm', true);
      controller.expectOne((r) => r.url === firmBase).flush({ ...response(), syncNowAllSources: true });
      spyOn(TestBed.inject(ConfirmDialogService), 'ask').and.resolveTo(true);
      await component.syncNow(ROW);
      controller.expectOne(`${firmBase}/companies/z/sync-now`).flush(
        { status: 409, code: 'error.capture.syncnow.nothing.applicable', message: 'Nenhuma fonte de captura se aplica.', sources: [SOURCES[3]] },
        { status: 409, statusText: 'Conflict' },
      );
      expect(toastr.warning.calls.mostRecent().args[1]).toBe('Nenhuma fonte se aplica');
      expect(component.syncResult()?.lines.length).toBe(1);
    });

    it('chave desligada: resposta antiga, sem sources, segue o fluxo de antes', async () => {
      setup('firm', true);
      controller.expectOne((r) => r.url === firmBase).flush(response());
      spyOn(TestBed.inject(ConfirmDialogService), 'ask').and.resolveTo(true);
      await component.syncNow(ROW);
      controller.expectOne(`${firmBase}/companies/z/sync-now`).flush({ requestId: 'r1', status: 'PENDING', position: 0, estimatedAt: null }, { status: 202, statusText: 'Accepted' });
      expect(component.allSources()).toBeFalse();
      expect(component.syncResult()).toBeNull();
      expect(toastr.success.calls.mostRecent().args[0]).toBe('Na fila do SIEG: posição 1.');
    });
  });

  it('429 do teto diário vira mensagem clara com o limite', async () => {
    setup('firm', true);
    controller.expectOne((r) => r.url === firmBase).flush(response());
    spyOn(TestBed.inject(ConfirmDialogService), 'ask').and.resolveTo(true);
    await component.syncNow(ROW);
    controller
      .expectOne(`${firmBase}/companies/z/sync-now`)
      .flush(
        { status: 429, code: 'error.capture.priority.firm.daily.limit', limit: 10, retryAt: '2026-11-28T00:00:00-03:00' },
        { status: 429, statusText: 'Too Many Requests' },
      );
    const [message, title] = toastr.warning.calls.mostRecent().args;
    expect(title).toBe('Limite do dia');
    expect(message).toContain('os 10 pedidos');
    expect(component.syncing().size).toBe(0);
  });

  it('detalhe abre e carrega pela rota da empresa', () => {
    setup('firm', true);
    controller.expectOne((r) => r.url === firmBase).flush(response());
    component.open(ROW);
    controller.expectOne(`${firmBase}/companies/z`).flush({ ...ROW, stages: [], lastDocuments: null, recoveringMonths: ['2026-10', '2026-11'] });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Recuperando 2026-10 e 2026-11');
    component.close();
    expect(component.selected()).toBeNull();
  });

  it('plataforma: 404 = visão desligada (explica e esconde o item do menu)', () => {
    setup('platform', true);
    controller
      .expectOne((r) => r.url === platformBase)
      .flush({ status: 404, code: 'error.generic.not.found' }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();
    expect(component.platformDisabled()).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('Visão da plataforma desligada neste ambiente');
  });

  it('ADMIN do escritório: volta observada, teórica e "parada desde" nulas ficam escondidas sem quebrar', () => {
    setup('firm', true);
    const body = response();
    body.queue = { ...body.queue, health: 'STALLED', stalledSince: null, observedLapMinutes: null, theoreticalLapMinutes: null, neverAttempted: 4 };
    controller.expectOne((r) => r.url === firmBase).flush(body);
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Fila SIEG parada');
    expect(text).not.toContain('Volta observada');
    expect(text).not.toContain('Volta teórica');
    expect(text).not.toContain('Volta incompleta');
    expect(text).not.toContain('null');
  });

  it('fila lenta: faixa com a mensagem pronta; frescor do SIEG aparece como informação; COM_ERRO sem failureCode não quebra', () => {
    setup('firm', true);
    const sieg = { ...ROW.channels.SIEG, status: 'COM_ERRO' as const, freshness: { basis: 'NSU' as const, limitHours: null, countedAgoHours: 27, info: 'Total do SIEG conferido há 27 h; as notas entram pelo NSU' } };
    const body = response([{ ...ROW, status: 'COM_ERRO', channels: { ...ROW.channels, SIEG: sieg } }]);
    body.queue = { ...body.queue, slow: true, slowMessage: 'A volta da fila passou do esperado.' };
    controller.expectOne((r) => r.url === firmBase).flush(body);
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Fila do SIEG lenta');
    expect(text).toContain('A volta da fila passou do esperado.');
    expect(text).toContain('Total do SIEG conferido há 27 h; as notas entram pelo NSU');
    expect(text).not.toContain('null');
  });

  it('sem slow nem freshness a tela fica como antes', () => {
    setup('firm', true);
    controller.expectOne((r) => r.url === firmBase).flush(response());
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Fila do SIEG lenta');
    expect(fixture.nativeElement.querySelector('.freshness-info')).toBeNull();
  });

  it('detalhe usa as memórias prontas do backend', () => {
    setup('firm', true);
    controller.expectOne((r) => r.url === firmBase).flush(response());
    component.open(ROW);
    const sieg = ROW.channels.SIEG;
    controller.expectOne(`${firmBase}/companies/z`).flush({
      ...ROW,
      channels: {
        ...ROW.channels,
        SIEG: {
          ...sieg,
          received: { ...sieg.received!, memory: 'MEMÓRIA RECEBIDAS DO BACKEND', missing: 7, previousMonth: { month: '2026-10', imported: 1, totalSieg: 2, memory: 'MEMÓRIA MÊS ANTERIOR' } },
        },
        SEFAZ: { status: 'COM_ERRO', reason: null, failureCode: 'CERT_MISSING', failureMessage: 'MENSAGEM SEFAZ DO BACKEND' },
      },
      stages: [
        { stage: 'SIEG_RECEIVED', lastOutcome: 'FAILURE', lastOutcomeAt: null, lastSuccessAt: null, lastFailureAt: null, failureCode: 'SIEG_TIMEOUT',
          providerStatus: null, failureMessage: null, warningCode: null, warningCount: null, warningMessage: null, consecutiveFailures: 3, memory: 'MEMÓRIA ETAPA' },
      ],
      lastDocuments: null,
      recoveringMonths: ['2026-10'],
      memory: { queue: 'MEMÓRIA FILA', verification: 'MEMÓRIA VERIFICAÇÃO', recovery: 'MEMÓRIA RECUPERAÇÃO' },
    });
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    for (const expected of ['MEMÓRIA RECEBIDAS DO BACKEND', 'MEMÓRIA MÊS ANTERIOR', 'MEMÓRIA ETAPA', 'MEMÓRIA FILA', 'MEMÓRIA VERIFICAÇÃO', 'MEMÓRIA RECUPERAÇÃO', 'MENSAGEM SEFAZ DO BACKEND']) {
      expect(text).toContain(expected);
    }
    // "missing" do backend (7), não a conta local (60 − 60 = 0).
    expect((fixture.nativeElement as HTMLElement).querySelector('.missing .count-value')?.textContent?.trim()).toBe('7');
    expect(text).not.toContain('Recuperando 2026-10');
  });

  it('detalhe mostra os dois números: vindas do SIEG e, quando vier, no Taxify (qualquer origem)', () => {
    setup('firm', true);
    controller.expectOne((r) => r.url === firmBase).flush(response());
    component.open(ROW);
    const sieg = ROW.channels.SIEG;
    controller.expectOne(`${firmBase}/companies/z`).flush({
      ...ROW,
      channels: {
        ...ROW.channels,
        SIEG: { ...sieg, received: { ...sieg.received!, imported: 58, storedAnySource: 61 }, issued: { ...sieg.received!, storedAnySource: null } },
      },
      stages: [], lastDocuments: null, recoveringMonths: [],
    });
    fixture.detectChanges();
    const labels = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.counts .count-label')].map((el) => el.textContent?.trim());
    // Recebidas: vindas do SIEG, total do SIEG, missing e qualquer origem; emitidas: sem storedAnySource, sem o 3º número.
    expect(labels.filter((label) => label === 'vindas do SIEG').length).toBe(2);
    expect(labels.filter((label) => label === 'no Taxify (qualquer origem)').length).toBe(1);
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('61');
  });

  it('página da URL além do total volta para a última página válida (QA B-4)', () => {
    setup('firm', true, { page: '7' });
    const body = response();
    body.page = { ...body.page, totalPages: 3, number: 7 };
    controller.expectOne((r) => r.url === firmBase).flush(body);
    const [, extras] = navigate.calls.mostRecent().args;
    expect(extras.queryParams.page).toBe(2);
    expect(component.loaded()).toBeFalse(); // não mostra "nenhuma empresa" enquanto corrige
  });

  it('captura SIEG desligada: só o estado, sem próxima rodada nem voltas (QA B-5)', () => {
    setup('platform', true);
    const body = response();
    body.queue = { ...body.queue, health: 'DISABLED', observedLapMinutes: 600, theoreticalLapMinutes: 750, neverAttempted: 2 };
    controller.expectOne((r) => r.url === platformBase).flush(body);
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Captura SIEG desligada neste ambiente');
    expect(text).not.toContain('Próxima rodada');
    expect(text).not.toContain('Volta teórica');
    expect(text).not.toContain('Volta observada');
  });

  it('lista: com explainsStatus a mensagem da falha não se repete; sem ele, aparece (detalhe mostra tudo)', () => {
    setup('firm', true);
    const failure = {
      stage: 'SIEG_RECEIVED' as const, at: '2026-11-27T09:40:00-03:00', code: 'SIEG_UNAVAILABLE', providerStatus: '503',
      message: 'MENSAGEM DA FALHA', resolved: false, consecutiveFailures: 3,
    };
    const rows = [
      { ...ROW, companyId: 'a', status: 'COM_ERRO' as const, statusReason: 'MOTIVO A', lastFailure: { ...failure, explainsStatus: true } },
      { ...ROW, companyId: 'b', status: 'COM_ERRO' as const, statusReason: 'MOTIVO B', lastFailure: { ...failure, explainsStatus: false } },
    ];
    controller.expectOne((r) => r.url === firmBase).flush(response(rows));
    fixture.detectChanges();
    expect(component.failureLine(rows[0])).toBe('Falhou 3 vezes seguidas');
    expect(component.failureLine({ ...rows[0], lastFailure: { ...rows[0].lastFailure, consecutiveFailures: 1 } })).toBeNull();
    expect(component.failureLine(rows[1])).toBe('MENSAGEM DA FALHA');
    const text = fixture.nativeElement.textContent as string;
    expect(text.split('MENSAGEM DA FALHA').length - 1).toBe(1); // só a linha sem explainsStatus
  });

  it('plataforma: firmId da URL vai na consulta', () => {
    setup('platform', true, { firmId: 'fA' });
    const req = controller.expectOne((r) => r.url === platformBase);
    expect(req.request.params.get('firmId')).toBe('fA');
    req.flush(response([{ ...ROW, firmId: 'fA', firmName: 'Escritório Fictício' }]));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Escritório Fictício');
  });

  it('F-CTD-01: a linha mostra o canal "SEFAZ CT-e" com a situação em texto e o card traz a contagem de CT-e', () => {
    setup('firm', true);
    const row: CapturePanelRowDTO = {
      ...ROW,
      channels: { ...ROW.channels, SEFAZ_CTE: { status: 'FORA_DO_PLANO', reason: 'Captura de CT-e pela SEFAZ desligada' } },
    };
    controller.expectOne((r) => r.url === firmBase).flush({
      ...response([row]),
      summary: { byStatus: { ATRASADA: 1 }, missingCertificate: { companies: 2, sefaz: 2, adn: 1, sefazCte: 2 }, lastAttemptAt: null },
    });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const channel = [...el.querySelectorAll('.channels-col li')].find((li) => li.textContent?.includes('SEFAZ CT-e'));
    expect(channel?.textContent).toContain('Fora do plano');
    expect(el.textContent).toContain('SEFAZ 2 · ADN 1 · CT-e 2');
  });

  it('F-CTD-01: o detalhe mostra o motivo do canal CT-e, a última consulta e o último CT-e por origem', () => {
    setup('firm', true);
    controller.expectOne((r) => r.url === firmBase).flush(response());
    component.open(ROW);
    controller.expectOne(`${firmBase}/companies/z`).flush({
      ...ROW,
      stages: [{ stage: 'SEFAZ_CTE_DIST', lastOutcome: 'SUCCESS', lastOutcomeAt: '2026-11-29T09:00:00-03:00', lastSuccessAt: '2026-11-29T09:00:00-03:00', lastFailureAt: null, failureCode: null, providerStatus: null, failureMessage: null, warningCode: null, warningCount: null, warningMessage: null, consecutiveFailures: 0 }],
      lastDocuments: {
        nfe: { SIEG: null, SEFAZ_DIST: null, UPLOAD: null },
        nfse: { SIEG: null, ADN: null, UPLOAD: null },
        cte: { SIEG: null, SEFAZ_DFE: '2026-11-28T10:00:00-03:00', UPLOAD: null },
      },
      recoveringMonths: [],
      channels: { ...ROW.channels, SEFAZ_CTE: { status: 'COM_ERRO', reason: 'Falha na consulta de CT-e', lastRunAt: '2026-11-29T09:00:00-03:00', lastStatus: 'ERRO', nextQueryAt: '2026-11-29T10:05:00-03:00' } },
    });
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Falha na consulta de CT-e');
    expect(text).toContain('SEFAZ CT-e: última consulta');
    expect(text).toContain('CT-e pela SEFAZ');
    expect(text).toContain('SEFAZ (distribuição de CT-e)');
  });

  describe('Não configurado e Sem certificado', () => {
    const NC_ROW: CapturePanelRowDTO = {
      ...ROW,
      status: 'EM_DIA',
      statusReason: null,
      channels: {
        ...ROW.channels,
        SEFAZ: { status: 'NOT_CONFIGURED', reason: 'Sem certificado A1 da empresa ou da matriz' },
        ADN: { status: 'NOT_CONFIGURED', reason: 'Sem certificado A1 da empresa ou da matriz' },
      },
    };
    const withSummary = (byStatus: Record<string, number>, missingCertificate?: { companies: number; sefaz: number; adn: number }): CapturePanelResponseDTO => ({
      ...response([NC_ROW]),
      summary: { byStatus, missingCertificate, lastAttemptAt: null },
    });
    const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
    const certButton = () =>
      [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.title).startsWith('Enviar certificado')) as HTMLButtonElement | undefined;

    it('card "Sem certificado" sempre visível, com 0 e cinza; "Não configurado" só com contagem', () => {
      setup('firm', true);
      controller.expectOne((r) => r.url === firmBase).flush(withSummary({ EM_DIA: 3 }));
      fixture.detectChanges();
      expect(text()).toContain('Sem certificado');
      expect(text()).toContain('SEFAZ 0 · ADN 0');
      expect((fixture.nativeElement as HTMLElement).querySelectorAll('.summary-card').length).toBe(8); // 7 situações (sem "Não configurado") + Sem certificado
      expect([...(fixture.nativeElement as HTMLElement).querySelectorAll('.summary-card')].some((c) => c.textContent?.includes('Não configurado'))).toBeFalse();
    });

    it('com contagem, mostra os dois cards e as contagens por canal; clicar filtra e tira a situação', () => {
      setup('firm', true, { situacao: ['COM_ERRO'] });
      controller.expectOne((r) => r.url === firmBase).flush(withSummary({ EM_DIA: 1, NOT_CONFIGURED: 2 }, { companies: 5, sefaz: 5, adn: 4 }));
      fixture.detectChanges();
      expect(text()).toContain('SEFAZ 5 · ADN 4');
      expect([...(fixture.nativeElement as HTMLElement).querySelectorAll('.summary-card')].some((c) => c.textContent?.includes('Não configurado'))).toBeTrue();
      component.toggleCertificateFilter();
      const [, extras] = navigate.calls.mostRecent().args;
      expect(extras.queryParams.semCertificado).toBe('true');
      expect(extras.queryParams.situacao).toBeNull();
    });

    it('com semCertificado na URL: pede missingCertificate=true, tira o SIEG do filtro de canal e escolher situação desliga o filtro', () => {
      setup('firm', true, { semCertificado: 'true', canal: 'SIEG' });
      const req = controller.expectOne((r) => r.url === firmBase);
      expect(req.request.params.get('missingCertificate')).toBe('true');
      expect(req.request.params.has('canal')).toBeFalse();
      req.flush(withSummary({ EM_DIA: 1 }, { companies: 1, sefaz: 1, adn: 1 }));
      fixture.detectChanges();
      expect(component.channelOptions().some((o) => o.value === 'SIEG')).toBeFalse();
      expect(text()).toContain('sem certificado A1');
      component.toggleStatusFilter('COM_ERRO');
      expect(navigate.calls.mostRecent().args[1].queryParams.semCertificado).toBeNull();
    });

    it('ADMIN do escritório: "Enviar certificado" na linha abre a ficha da empresa', () => {
      setup('firm', true);
      controller.expectOne((r) => r.url === firmBase).flush(withSummary({ EM_DIA: 1, NOT_CONFIGURED: 1 }, { companies: 1, sefaz: 1, adn: 1 }));
      fixture.detectChanges();
      expect(text()).toContain('Não configurado');
      const button = certButton();
      expect(button).toBeDefined();
      button!.click();
      expect(navigate).toHaveBeenCalledWith(['/cadastro/empresas'], { queryParams: { empresa: 'z' } });
    });

    it('FISCAL e plataforma não têm o botão; FISCAL vê a orientação no detalhe', () => {
      setup('firm', false);
      controller.expectOne((r) => r.url === firmBase).flush(withSummary({ EM_DIA: 1 }, { companies: 1, sefaz: 1, adn: 1 }));
      fixture.detectChanges();
      expect(certButton()).toBeUndefined();
      expect(component.certificateView(NC_ROW)?.kind).toBe('guidance');
    });

    it('plataforma: sem ação de certificado', () => {
      setup('platform', true);
      controller.expectOne((r) => r.url === platformBase).flush(withSummary({ EM_DIA: 1 }, { companies: 1, sefaz: 1, adn: 1 }));
      fixture.detectChanges();
      expect(certButton()).toBeUndefined();
      expect(component.certificateView(NC_ROW)).toBeNull();
    });
  });

  describe('completude (spec CMP)', () => {
    const COMPLETE_ROW: CapturePanelRowDTO = {
      ...ROW,
      completeness: { status: 'MISSING', text: 'Faltam 2 NF-e recebidas, segundo o SIEG', missingTotal: 2, signals: null, rows: null },
      channels: {
        ...ROW.channels,
        SIEG: { ...ROW.channels.SIEG, received: { ...ROW.channels.SIEG.received!, imported: 0, present: 5429, totalSieg: 5429 } },
      },
    };

    it('sem completude (chave desligada) a tela fica como hoje: sem coluna, sem cartões, título e números de antes', () => {
      setup('firm', true);
      controller.expectOne((r) => r.url === firmBase).flush(response());
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('.completeness-cards')).toBeNull();
      expect(el.textContent).not.toContain('Tudo no Taxify?');
      expect(el.textContent).toContain('NF-e (vindas / total SIEG)');
      expect(component.sideText(ROW.channels.SIEG.received, ROW)).toBe('60 / 60');
    });

    it('com completude: coluna com selo e texto, cartões do resumo e NF-e pelo presente (0/5.429 vira 5429/5429)', () => {
      setup('firm', true);
      const body = response([COMPLETE_ROW]);
      body.summary.completeness = { MISSING: 1, COMPLETE: 4, NOT_GUARANTEED: 0, NO_REFERENCE: 2 };
      controller.expectOne((r) => r.url === firmBase).flush(body);
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;
      const cards = [...el.querySelectorAll('.completeness-cards .summary-card')].map((card) => card.textContent?.replace(/\s+/g, ' ').trim());
      expect(cards).toEqual(['1 Faltam notas', '0 Não garantido', '2 Sem referência', '4 Completo']);
      expect(el.textContent).toContain('Tudo no Taxify?');
      expect(el.textContent).toContain('NF-e (no Taxify / total SIEG)');
      const cell = el.querySelector('.completeness-col') as HTMLElement;
      expect(cell.textContent).toContain('Faltam notas');
      expect(cell.textContent).toContain('Faltam 2 NF-e recebidas, segundo o SIEG');
      expect(component.sideText(COMPLETE_ROW.channels.SIEG.received, COMPLETE_ROW)).toBe('5429 / 5429');
    });

    it('lista: "Contado às" quando a API manda countedAt, nada quando nulo; o selo também vai na célula da situação (celular)', () => {
      setup('firm', true);
      const today = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const day = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
      const counted = { ...COMPLETE_ROW, completeness: { ...COMPLETE_ROW.completeness!, countedAt: `${day}T09:55:00-03:00` } };
      const old = { ...COMPLETE_ROW, companyId: 'y', completeness: { ...COMPLETE_ROW.completeness!, countedAt: '2020-01-05T08:10:00-03:00' } };
      const now = { ...COMPLETE_ROW, companyId: 'x' };
      const body = response([counted, old, now]);
      body.summary.completeness = { MISSING: 3, COMPLETE: 0, NOT_GUARANTEED: 0, NO_REFERENCE: 0 };
      controller.expectOne((r) => r.url === firmBase).flush(body);
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;
      const cols = [...el.querySelectorAll('.completeness-col')].map((c) => c.querySelector('.counted')?.textContent?.trim() ?? null);
      expect(cols).toEqual(['Contado às 09:55', 'Contado em 05/01 às 08:10', null]);
      expect(el.querySelectorAll('.completeness-inline').length).toBe(3);
      expect(el.querySelector('.completeness-inline')?.textContent).toContain('Faltam notas');
      expect(el.querySelector('.cards-note')?.textContent).toContain('o detalhe conta na hora');
    });

    it('detalhe: countedAt nulo diz "Contado agora"', () => {
      setup('firm', true);
      controller.expectOne((r) => r.url === firmBase).flush(response([COMPLETE_ROW]));
      component.open(COMPLETE_ROW);
      controller.expectOne(`${firmBase}/companies/z`).flush({ ...COMPLETE_ROW, stages: [], lastDocuments: null, recoveringMonths: [], completeness: { ...COMPLETE_ROW.completeness!, countedAt: null } });
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.completeness')?.textContent).toContain('Contado agora');
    });

    it('clicar no cartão filtra por `completude` na URL, sem situação nem certificado', () => {
      setup('firm', true, { situacao: ['COM_ERRO'] });
      const body = response([COMPLETE_ROW]);
      body.summary.completeness = { MISSING: 1, COMPLETE: 0, NOT_GUARANTEED: 0, NO_REFERENCE: 0 };
      controller.expectOne((r) => r.url === firmBase).flush(body);
      fixture.detectChanges();
      (fixture.nativeElement.querySelector('.completeness-cards .summary-card') as HTMLButtonElement).click();
      const [, extras] = navigate.calls.mostRecent().args;
      expect(extras.queryParams.completude).toEqual(['MISSING']);
      expect(extras.queryParams.page).toBeNull();
    });

    it('filtro da URL vai para a API e aparece na linha de filtros ativos', () => {
      setup('firm', true, { completude: ['MISSING', 'NOT_GUARANTEED'] });
      const req = controller.expectOne((r) => r.url === firmBase);
      expect(req.request.params.getAll('completude')).toEqual(['MISSING', 'NOT_GUARANTEED']);
      req.flush(response([COMPLETE_ROW]));
      fixture.detectChanges();
      expect((fixture.nativeElement.textContent as string).replace(/\s+/g, ' ')).toContain('Está tudo no Taxify? Faltam notas, Não garantido');
    });

    it('detalhe: veredito em linguagem simples, sinais, matriz por mês, memória a um clique e a frase das origens', () => {
      setup('firm', true);
      controller.expectOne((r) => r.url === firmBase).flush(response([COMPLETE_ROW]));
      component.open(COMPLETE_ROW);
      controller.expectOne(`${firmBase}/companies/z`).flush({
        ...COMPLETE_ROW,
        stages: [],
        lastDocuments: null,
        recoveringMonths: [],
        completeness: {
          status: 'NOT_GUARANTEED',
          text: 'Nada falta pelas contagens, mas o NSU tem uma lacuna',
          missingTotal: 0,
          signals: [{ channel: 'SIEG_NSU', signal: 'GAP', text: 'Lacuna de NSU 1200–1210 sem recuperação: pode faltar nota desta empresa' }],
          rows: [
            {
              type: 'NFE', side: 'ISSUED', month: '2026-11', windowFrom: '2026-11-01', windowTo: '2026-11-29', present: 5429,
              reference: { source: 'SIEG', total: 5429, countedAt: '2026-11-30T08:12:00-03:00' }, missing: 0, status: 'COMPLETE', reason: null,
              bySource: [{ source: 'SIEG_NSU', count: 5429 }], siegDelivered: 5429, notice: 'O SIEG informa 5429 e entregou 5400; 29 vieram de outra origem.',
              memory: '5429 NF-e no Taxify (sem repetição)…',
            },
            {
              type: 'CTE', side: 'BOTH', month: '2026-11', windowFrom: null, windowTo: null, present: 9, reference: null, missing: null,
              status: 'NO_REFERENCE', reason: 'sem contagem do SIEG neste mês', bySource: [{ source: 'SEFAZ', count: 9 }],
            },
          ],
        },
      });
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;
      const section = el.querySelector('.completeness') as HTMLElement;
      const text = section.textContent!.replace(/\s+/g, ' ');
      expect(text).toContain('Tudo desta empresa está no Taxify?');
      expect(text).toContain('Não garantido Nada falta pelas contagens, mas o NSU tem uma lacuna');
      expect(text).toContain('NSU do SIEG Lacuna de NSU 1200–1210 sem recuperação');
      expect(text).toContain('nov/2026');
      expect(text).toContain('NF-e emitidas Completo');
      expect(text).toContain('No Taxify5429');
      expect(text).toContain('Nada falta');
      expect(text).toContain('SIEG (NSU) 5429');
      expect(text).toContain('O SIEG informa 5429 e entregou 5400');
      expect(text).toContain('CT-e (emitidas + recebidas) Sem referência');
      expect(text).toContain('sem contagem do SIEG neste mês');
      expect(text).toContain('Uma nota pode ter vindo de mais de uma origem');
      const memory = section.querySelector('details.matrix-memory') as HTMLDetailsElement;
      expect(memory.open).toBeFalse();
      expect(memory.querySelector('summary')?.textContent).toContain('Como foi contado');
    });

    it('detalhe sem completude (chave desligada) não mostra a seção', () => {
      setup('firm', true);
      controller.expectOne((r) => r.url === firmBase).flush(response());
      component.open(ROW);
      controller.expectOne(`${firmBase}/companies/z`).flush({ ...ROW, stages: [], lastDocuments: null, recoveringMonths: [] });
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.completeness')).toBeNull();
    });

    it('detalhe com `present`: o número "no Taxify" é o presente e as entregues pelo SIEG aparecem à parte', () => {
      setup('firm', true);
      controller.expectOne((r) => r.url === firmBase).flush(response());
      component.open(ROW);
      const sieg = ROW.channels.SIEG;
      controller.expectOne(`${firmBase}/companies/z`).flush({
        ...ROW,
        channels: { ...ROW.channels, SIEG: { ...sieg, received: { ...sieg.received!, imported: 0, present: 60, siegDelivered: 58, storedAnySource: 60 }, issued: null } },
        stages: [], lastDocuments: null, recoveringMonths: [],
      });
      fixture.detectChanges();
      const labels = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.counts .count-label')].map((el) => el.textContent?.trim());
      expect(labels).toContain('vindas do SIEG pelo período');
      expect(labels).toContain('faltam no Taxify');
      expect(labels).toContain('no Taxify (qualquer origem)');
      expect(labels).toContain('entregues pelo SIEG (período + NSU)');
    });
  });
});
