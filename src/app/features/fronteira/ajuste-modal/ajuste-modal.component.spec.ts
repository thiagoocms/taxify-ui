import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { ToastrService } from 'ngx-toastr';
import { environment } from '../../../../environments/environment';
import { FronteiraAjuste } from '../../../core/models/fronteira.model';
import { ConfirmDialogService } from '../../../shared/components/confirm-dialog/confirm-dialog.service';
import { AjusteModalComponent, AjusteTarget } from './ajuste-modal.component';

const base = environment.apiUrl + '/fronteira/ajustes';
const target = (ajuste: FronteiraAjuste | null = null): AjusteTarget =>
  ({ companyId: 'c1', periodo: '2026-12', documentId: 'd1', numeroItem: null, title: 'NF 101', calculado: 550, ajuste });
const existing = { id: 'a1', versao: 1, nivel: 'NOTA', numeroItem: null, modo: 'ZERAR', valorAjustado: 0, valorCalculadoNoAjuste: 550, valorCalculadoAtual: 560,
  calculoMudou: true, selo: 'Zerado manualmente', motivo: 'Benefício fiscal (fictício)', criadoPor: 'A', criadoEm: '', ajustadoPor: 'A', ajustadoEm: '' } as FronteiraAjuste;

describe('AjusteModalComponent', () => {
  let fixture: ComponentFixture<AjusteModalComponent>;
  let controller: HttpTestingController;
  let changed: jasmine.Spy;
  let confirm: jasmine.Spy;
  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => (el().textContent ?? '').replace(/\u00a0/g, ' ');

  function open(t: AjusteTarget | null): void {
    fixture.componentRef.setInput('target', t);
    fixture.detectChanges();
  }
  function fill(motivo: string): void {
    const c = fixture.componentInstance;
    c.motivo.set(motivo);
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AjusteModalComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: ToastrService, useValue: jasmine.createSpyObj('toastr', ['success', 'warning', 'error', 'info']) }],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    confirm = spyOn(TestBed.inject(ConfirmDialogService), 'ask').and.resolveTo(true);
    controller = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AjusteModalComponent);
    changed = jasmine.createSpy('changed');
    fixture.componentInstance.changed.subscribe(changed);
  });

  afterEach(() => controller.verify());

  it('fica fechado sem alvo', () => {
    open(null);
    expect(el().querySelector('.modal')).toBeNull();
  });

  it('mostra o cálculo do Taxify, o placeholder e o contador; motivo curto não envia', () => {
    open(target());
    expect(text()).toContain('Cálculo do Taxify: R$ 550,00');
    expect(el().querySelector<HTMLTextAreaElement>('#ajuste-motivo')!.placeholder).toContain('crédito presumido');
    fill('curto');
    fixture.componentInstance.save();
    fixture.detectChanges();
    expect(text()).toContain('5 / 500');
    expect(text()).toContain('de 10 a 500');
    controller.expectNone(base);
  });

  it('cria zerando: PUT com versao null e valor null', () => {
    open(target());
    fill('Benefício fiscal: crédito presumido');
    fixture.componentInstance.save();
    const req = controller.expectOne(base);
    expect(req.request.body).toEqual(jasmine.objectContaining({ numeroItem: null, modo: 'ZERAR', valor: null, versao: null, motivo: 'Benefício fiscal: crédito presumido' }));
    req.flush({});
    expect(changed).toHaveBeenCalled();
  });

  it('informa valor em pt-BR e manda número', () => {
    open(target());
    fixture.componentInstance.setModo('VALOR');
    fixture.componentInstance.valorText.set('40,5');
    fill('Regime especial do fornecedor');
    fixture.componentInstance.save();
    const req = controller.expectOne(base);
    expect(req.request.body.valor).toBe(40.5);
    req.flush({});
  });

  it('edição manda a versão do ajuste e mostra o aviso de cálculo alterado', () => {
    open(target(existing));
    expect(text()).toContain('Editar ajuste');
    expect(text()).toContain('era R$ 550,00, agora R$ 560,00');
    fixture.componentInstance.save();
    const req = controller.expectOne(base);
    expect(req.request.body.versao).toBe(1);
    req.flush({});
  });

  it('desfazer pede confirmação com o valor do Taxify e manda a versão', async () => {
    open(target(existing));
    await fixture.componentInstance.undo();
    expect(confirm.calls.mostRecent().args[0].replace(/\u00a0/g, ' ')).toBe('Voltar ao cálculo do Taxify (R$ 550,00)?');
    const req = controller.expectOne((r) => r.url === `${base}/a1`);
    expect(req.request.params.get('versao')).toBe('1');
    req.flush(null);
    expect(changed).toHaveBeenCalled();
  });

  it('recusa na confirmação não chama a API', async () => {
    confirm.and.resolveTo(false);
    open(target(existing));
    await fixture.componentInstance.undo();
    controller.expectNone(`${base}/a1`);
  });

  it('409 de versão busca o histórico, mostra o valor atual e reenvia com a versão atual ao confirmar', () => {
    open(target(existing));
    fixture.componentInstance.save();
    controller.expectOne(base).flush({ code: 'error.fronteira.adjustment.version.conflict', versaoAtual: 2 }, { status: 409, statusText: 'Conflict' });
    controller.expectOne((r) => r.url === `${base}/historico`).flush([
      { id: 'e1', ajusteId: 'a1', acao: 'ALTERADO', nivel: 'NOTA', numeroItem: null, modo: 'VALOR', valorCalculado: 550, valorAjustado: 40, valorAjustadoAnterior: 0, motivo: 'Outro motivo', usuarioNome: 'Fiscal Dois', em: '2026-12-30T14:05:00-03:00' },
    ]);
    fixture.detectChanges();
    expect(text()).toContain('Outro usuário alterou');
    expect(text()).toContain('R$ 40,00');
    expect(text()).toContain('Fiscal Dois');
    fixture.componentInstance.confirmConflict();
    const retry = controller.expectOne(base);
    expect(retry.request.body.versao).toBe(2);
    retry.flush({});
  });

  it('409 de nível mostra o texto escolhido por nivelExistente', () => {
    open(target());
    fill('Benefício fiscal: crédito presumido');
    fixture.componentInstance.save();
    controller.expectOne(base).flush({ code: 'error.fronteira.adjustment.level.conflict', message: 'genérica', nivelExistente: 'ITEM' }, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    expect(text()).toContain('já tem ajuste em itens');
    expect(changed).not.toHaveBeenCalled();
  });

  it('histórico trata o DESFEITO com valorAjustado null', () => {
    open(target(existing));
    fixture.componentInstance.toggleHistory();
    controller.expectOne((r) => r.url === `${base}/historico`).flush([
      { id: 'e2', ajusteId: 'a1', acao: 'DESFEITO', nivel: 'NOTA', numeroItem: null, modo: 'ZERAR', valorCalculado: 550, valorAjustado: null, valorAjustadoAnterior: 0, motivo: 'O que estava', usuarioNome: 'Fiscal Um', em: '2026-12-30T15:00:00-03:00' },
    ]);
    fixture.detectChanges();
    expect(text()).toContain('Desfeito');
    expect(text()).toContain('R$ 0,00 removido');
    expect(text()).toContain('O que estava');
  });
});
