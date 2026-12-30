import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { ToastrService } from 'ngx-toastr';
import { RectificationState } from '../../../core/models/manual-rectification.model';
import { FeatureFlagsService } from '../../../core/services/feature-flags.service';
import { ConfirmDialogService } from '../../../shared/components/confirm-dialog/confirm-dialog.service';
import { ManualRectificationComponent } from './manual-rectification.component';

const URL = (id: string) => `/integrations/xmls/${id}/retificacao-manual`;

function baseState(over: Partial<RectificationState> = {}): RectificationState {
  return {
    documentId: 'd1', versao: 1, podeEditar: true, motivoNaoEditavel: null, podeAplicarNaRegra: true, lookbackDays: 30,
    retificada: true, retificadaManualmente: true, conflitos: 0, ultimaAlteracao: { usuarioNome: 'Fiscal Um', em: '2026-12-30T14:05:00-03:00', motivo: 'Compra para industrialização' },
    itens: [{ numeroItem: 1, codigo: 'TEC-001', descricao: 'Tecido', regraId: null, regraEscopo: null, campos: [
      { campo: 'CFOP', rotulo: 'CFOP', emitido: '6101', regra: '2102', manual: '2101', efetivo: '2101', origem: 'MANUAL', sobrepoeRegra: true, conflito: null, editavel: true, opcoes: [] },
      { campo: 'CST_ICMS', rotulo: 'CST do ICMS', emitido: '00', regra: null, manual: null, efetivo: '00', origem: 'EMITIDO', sobrepoeRegra: false, conflito: null, editavel: false, motivoNaoEditavel: 'O grupo ICMS00 do XML só aceita o CST 00.', opcoes: ['00'] },
    ] }],
    ...over,
  };
}

describe('ManualRectificationComponent', () => {
  let fixture: ComponentFixture<ManualRectificationComponent>;
  let controller: HttpTestingController;
  let ask: jasmine.Spy;
  let enabled = true;

  function open(state: RectificationState | { status: number; body?: unknown }): HTMLElement {
    fixture = TestBed.createComponent(ManualRectificationComponent);
    fixture.componentRef.setInput('documentId', 'd1');
    fixture.detectChanges();
    const req = controller.expectOne((r) => r.url.endsWith(URL('d1')));
    if ('status' in state) {
      req.flush(state.body ?? {}, { status: state.status, statusText: 'err' });
    } else {
      req.flush(state);
    }
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    enabled = true;
    ask = jasmine.createSpy('ask').and.resolveTo(true);
    TestBed.configureTestingModule({
      imports: [ManualRectificationComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToastrService, useValue: jasmine.createSpyObj('ToastrService', ['success', 'warning', 'error']) },
        { provide: ConfirmDialogService, useValue: { ask } },
        { provide: FeatureFlagsService, useValue: { isEnabled: () => enabled } },
      ],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.match(() => true));

  it('feature desligada para o usuário: nenhuma chamada e nada na tela', () => {
    enabled = false;
    fixture = TestBed.createComponent(ManualRectificationComponent);
    fixture.componentRef.setInput('documentId', 'd1');
    fixture.detectChanges();
    controller.expectNone((r) => r.url.endsWith(URL('d1')));
    expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="manual-rect"]')).toBeNull();
  });

  it('flag desligada: nada na tela, nem botão', () => {
    const el = open(baseState({ podeEditar: false, motivoNaoEditavel: 'DESLIGADA', retificadaManualmente: false, retificada: false }));
    expect(el.querySelector('[data-testid="manual-rect"]')).toBeNull();
    expect(el.textContent).not.toContain('Corrigir itens');
  });

  it('somente leitura (sem permissão): mostra o motivo e o selo, sem botões', () => {
    const el = open(baseState({ podeEditar: false, motivoNaoEditavel: 'SEM_PERMISSAO' }));
    expect(el.querySelector('[data-testid="manual-notice"]')?.textContent).toContain('Retificada manualmente');
    expect(el.querySelector('[data-testid="block-notice"]')).not.toBeNull();
    expect(el.textContent).not.toContain('Corrigir itens');
  });

  it('conflito: aviso no topo e botão Decidir', () => {
    const el = open(baseState({ conflitos: 1 }));
    expect(el.querySelector('[data-testid="conflict-notice"]')?.textContent).toContain('1 campo(s)');
    expect(el.textContent).toContain('Decidir');
  });

  it('salvar envia a versão, o motivo e só o campo alterado', async () => {
    open(baseState({ retificadaManualmente: false, itens: [{ ...baseState().itens[0], campos: [{ ...baseState().itens[0].campos[0], origem: 'EMITIDO', efetivo: '6101', manual: null }] }] }));
    const c = fixture.componentInstance;
    const item = c.state()!.itens[0];
    c.openEdit();
    c.setDraft(item, item.campos[0], '2101');
    c.reason.set('Compra para industrialização (fictício)');
    await c.save();
    const put = controller.expectOne((r) => r.method === 'PUT' && r.url.endsWith(URL('d1')));
    expect(put.request.body).toEqual({ versao: 1, motivo: 'Compra para industrialização (fictício)', alteracoes: [{ numeroItem: 1, campo: 'CFOP', valor: '2101' }] });
    put.flush(baseState({ versao: 2 }));
    expect(c.state()!.versao).toBe(2);
    expect(c.mode()).toBeNull();
  });

  it('409 de versão: mostra a mensagem, trava o salvar e recarrega sob pedido', async () => {
    open(baseState());
    const c = fixture.componentInstance;
    const item = c.state()!.itens[0];
    c.openEdit();
    c.setDraft(item, item.campos[0], '2551');
    c.reason.set('Motivo com mais de dez caracteres');
    await c.save();
    controller.expectOne((r) => r.method === 'PUT').flush(
      { status: 409, code: 'error.fiscalXml.manualRectification.version.conflict', message: 'Outro usuário alterou esta nota.', versaoAtual: 3 },
      { status: 409, statusText: 'Conflict' },
    );
    fixture.detectChanges();
    expect(c.staleVersion()).toBe(3);
    expect(c.canSave()).toBeFalse();
    expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="stale-notice"]')?.textContent).toContain('Outro usuário');
    c.reload();
    controller.expectOne((r) => r.method === 'GET' && r.url.endsWith(URL('d1'))).flush(baseState({ versao: 3 }));
    expect(c.staleVersion()).toBeNull();
  });

  it('400 de campo marca o campo e mostra a mensagem da API', async () => {
    open(baseState());
    const c = fixture.componentInstance;
    const item = c.state()!.itens[0];
    c.openEdit();
    c.setDraft(item, item.campos[0], '1101');
    c.reason.set('Motivo com mais de dez caracteres');
    await c.save();
    controller.expectOne((r) => r.method === 'PUT').flush(
      { status: 400, code: 'error.fiscalXml.manualRectification.value.invalid', message: 'Valor inválido para CFOP no item 1.', numeroItem: 1, campo: 'CFOP' },
      { status: 400, statusText: 'Bad Request' },
    );
    expect(c.fieldErrors()['1|CFOP']).toBe('Valor inválido para CFOP no item 1.');
  });

  it('aplicar na regra pede confirmação e envia aplicarNaRegra; cancelar não envia', async () => {
    open(baseState());
    const c = fixture.componentInstance;
    const item = c.state()!.itens[0];
    c.openEdit();
    c.setDraft(item, item.campos[0], '2551');
    c.toggleRule(1);
    c.reason.set('Motivo com mais de dez caracteres');
    ask.and.resolveTo(false);
    await c.save();
    controller.expectNone((r) => r.method === 'PUT');
    ask.and.resolveTo(true);
    await c.save();
    expect(ask.calls.mostRecent().args[0]).toContain('30 dias');
    const put = controller.expectOne((r) => r.method === 'PUT');
    expect(put.request.body.aplicarNaRegra).toEqual([1]);
    put.flush(baseState());
  });

  it('conflitos: exige decisão em todos e motivo; envia as decisões', () => {
    const conflicted = baseState({ conflitos: 1 });
    conflicted.itens[0].campos[0].conflito = { valorRegra: '2556', regraAtualizadaEm: '2026-12-30T15:00:00-03:00' };
    open(conflicted);
    const c = fixture.componentInstance;
    const item = c.state()!.itens[0];
    c.openConflicts();
    c.reason.set('Regra nova é a correta');
    expect(c.allDecided()).toBeFalse();
    c.decide(item, item.campos[0], 'USAR_REGRA');
    expect(c.allDecided()).toBeTrue();
    c.resolveConflicts();
    const post = controller.expectOne((r) => r.method === 'POST' && r.url.endsWith('/conflitos'));
    expect(post.request.body.decisoes).toEqual([{ numeroItem: 1, campo: 'CFOP', decisao: 'USAR_REGRA' }]);
    post.flush(baseState());
  });
});
