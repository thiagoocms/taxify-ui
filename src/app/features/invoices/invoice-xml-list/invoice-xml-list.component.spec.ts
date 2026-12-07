import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { ToastrService } from 'ngx-toastr';
import { CompanyDTO } from '../../../core/models/company.model';
import { FiscalXmlTotalsDTO } from '../../../core/models/fiscal-xml.model';
import { WorkContextService } from '../../../core/services/work-context.service';
import { InvoiceSearchState, InvoiceStateService } from '../invoice-state.service';
import { InvoiceXmlListComponent } from './invoice-xml-list.component';

const company = { id: 'c1', name: 'Comércio Exemplo Ltda', documentNumber: '11222333000181' } as CompanyDTO;
const emptyPage = { content: [], totalPages: 0, totalElements: 0 };
const zero = { count: 0, total: 0, icms: 0, icmsSt: 0, ipi: 0, pis: 0, cofins: 0, canceledCount: 0 };
const totals = (extra: Partial<FiscalXmlTotalsDTO> = {}): FiscalXmlTotalsDTO => ({
  inbound: { ...zero, count: 3, total: 2550, icms: 300, canceledCount: 1 },
  outbound: zero,
  ...extra,
});

describe('InvoiceXmlListComponent: filtro de CFOP e totais que seguem os filtros', () => {
  let controller: HttpTestingController;
  let navigate: jasmine.Spy;
  let queryParams$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  function create(cfopsParam: string | null, saved?: InvoiceSearchState, tipoParam: string | null = null, extra: Record<string, string> = {}, seed?: (ctx: WorkContextService) => void) {
    sessionStorage.clear();
    const params: Record<string, string> = { ...extra };
    if (cfopsParam !== null) params['cfops'] = cfopsParam;
    if (tipoParam !== null) params['tipo'] = tipoParam;
    queryParams$ = new BehaviorSubject(convertToParamMap(params));
    TestBed.configureTestingModule({
      imports: [InvoiceXmlListComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: queryParams$.value }, queryParamMap: queryParams$ } },
        { provide: ToastrService, useValue: jasmine.createSpyObj('ToastrService', ['success', 'warning', 'error']) },
      ],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    controller = TestBed.inject(HttpTestingController);
    if (saved) TestBed.inject(InvoiceStateService).search.set(saved);
    seed?.(TestBed.inject(WorkContextService));
    const fixture = TestBed.createComponent(InvoiceXmlListComponent);
    fixture.detectChanges();
    return fixture;
  }

  /** Escolhe a empresa: a busca sai sozinha (lista e cards). */
  function pickCompany(fixture: ReturnType<typeof create>) {
    fixture.componentInstance.form.controls.company.setValue(company);
    return flushBoth(fixture);
  }

  function flushBoth(fixture: ReturnType<typeof create>, totalsBody: FiscalXmlTotalsDTO = totals()) {
    const totalsReq = controller.expectOne((r) => r.url.endsWith('/integrations/xmls/totais'));
    const listReq = controller.expectOne((r) => r.url.endsWith('/integrations/xmls'));
    totalsReq.flush(totalsBody);
    listReq.flush(emptyPage);
    fixture.detectChanges();
    return { totalsReq, listReq };
  }

  afterEach(() => {
    controller.match(() => true);
    TestBed.inject(InvoiceStateService).search.set(null);
  });

  const savedWith = (extra: Record<string, unknown> = {}) =>
    ({
      company, dataEmissaoInicio: '2026-12-01', dataEmissaoFim: '2026-12-31', numero: '', participant: '', direction: null,
      totals: totals(), period: 'MONTH', pageIndex: 2, totalPages: 5, totalElements: 50, xmls: [], invoiceType: 'NFE',
      appliedFilter: { companyId: 'c1', reviewStatus: 'PENDING', origem: 'SIEG' }, ...extra,
    }) as unknown as InvoiceSearchState;
  const listReqs = () => controller.match((r) => r.url.endsWith('/integrations/xmls') && !r.url.endsWith('/totais'));

  it('restaura Conferência e Origem do filtro aplicado e a paginação mantém reviewStatus/origem', () => {
    const fixture = create(null, savedWith());
    expect(fixture.componentInstance.reviewFilter()).toBe('PENDING');
    expect(fixture.componentInstance.sourceFilter()).toBe('SIEG');
    controller.match(() => true);
    fixture.componentInstance.onPageIndexChange(3);
    const list = controller.expectOne((r) => r.url.endsWith('/integrations/xmls'));
    expect(list.request.body.reviewStatus).toBe('PENDING');
    expect(list.request.body.origem).toBe('SIEG');
    expect(list.request.body.pagination.page).toBe(3);
  });

  it('a busca do usuário cancela o recarregamento em segundo plano', () => {
    const fixture = create(null, savedWith());
    const bg = controller.expectOne((r) => r.url.endsWith('/integrations/xmls'));
    fixture.componentInstance.onPageIndexChange(1);
    expect(bg.cancelled).toBeTrue();
    controller.expectOne((r) => r.url.endsWith('/integrations/xmls'));
  });

  it('restaurar com outro tipo (NFC-e) só faz a busca nova, sem recarregamento junto', () => {
    create(null, savedWith(), 'NFCE');
    const reqs = listReqs();
    expect(reqs.length).toBe(1);
    expect(reqs[0].request.body.documentTypes).not.toEqual(['NFE']);
  });

  it('recarregamento vazio numa página > 0 vai para a última página válida', () => {
    const fixture = create(null, savedWith());
    controller.expectOne((r) => r.url.endsWith('/integrations/xmls/totais'));
    controller.expectOne((r) => r.url.endsWith('/integrations/xmls')).flush({ content: [], totalPages: 2, totalElements: 12 });
    const retry = controller.expectOne((r) => r.url.endsWith('/integrations/xmls'));
    expect(retry.request.body.pagination.page).toBe(1);
    retry.flush({ content: [{ id: 'x', quantidadeItens: 1, retificada: false, ownIssue: false }], totalPages: 2, totalElements: 12 });
    expect(fixture.componentInstance.pageIndex()).toBe(1);
    expect(fixture.componentInstance.xmls().length).toBe(1);
  });

  it('voltando do detalhe: recarrega em segundo plano a mesma página com o mesmo filtro, sem loading', () => {
    const filter = { companyId: 'c1', reviewStatus: 'PENDING', direction: 'INBOUND' } as any;
    const row = (reviewStatus: string) => ({ id: 'x1', quantidadeItens: 1, retificada: false, ownIssue: false, reviewStatus }) as any;
    const saved = {
      company, dataEmissaoInicio: '2026-12-01', dataEmissaoFim: '2026-12-31', numero: '', participant: '', direction: null,
      totals: totals(), period: 'MONTH', pageIndex: 2, totalPages: 5, totalElements: 50, xmls: [row('PENDING')], appliedFilter: filter,
    } as unknown as InvoiceSearchState;
    const fixture = create(null, saved);
    const list = controller.expectOne((r) => r.url.endsWith('/integrations/xmls'));
    expect(list.request.body.pagination).toEqual({ page: 2, size: 10 });
    expect(list.request.body.reviewStatus).toBe('PENDING');
    expect(list.request.body.direction).toBe('INBOUND');
    const tot = controller.expectOne((r) => r.url.endsWith('/integrations/xmls/totais'));
    expect('direction' in tot.request.body).toBeFalse();
    expect(fixture.componentInstance.loading()).toBeFalse();
    expect(fixture.componentInstance.xmls()[0].reviewStatus).toBe('PENDING');
    list.flush({ content: [row('REVIEWED')], totalPages: 5, totalElements: 50 });
    tot.flush(totals());
    expect(fixture.componentInstance.xmls()[0].reviewStatus).toBe('REVIEWED');
    expect(fixture.componentInstance.pageIndex()).toBe(2);
    expect(TestBed.inject(InvoiceStateService).search()!.xmls[0].reviewStatus).toBe('REVIEWED');
  });

  it('CT-29 / CA-27: abre com ?cfops= inválido, descarta em silêncio e reescreve a URL sem histórico (depois da transição da abertura)', async () => {
    const fixture = create('1102,11,1.102,2102');
    expect(fixture.componentInstance.form.controls.cfops.value).toEqual(['1102', '2102']);
    expect(navigate).not.toHaveBeenCalled();
    await new Promise((resolve) => setTimeout(resolve, 700));
    expect(navigate).toHaveBeenCalledWith([], jasmine.objectContaining({ queryParams: { cfops: '1102,2102' }, queryParamsHandling: 'merge', replaceUrl: true }));
    expect(TestBed.inject(ToastrService).error).not.toHaveBeenCalled();
  });

  it('sem ?cfops= na URL e sem estado salvo, nada é escrito na URL', async () => {
    create(null);
    await new Promise((resolve) => setTimeout(resolve, 700));
    expect(navigate).not.toHaveBeenCalled();
  });

  it('CA-20: a lista e os totais saem com `cfops`, e adicionar ou remover chip busca na hora e atualiza a URL', () => {
    const fixture = create('5102');
    const { totalsReq, listReq } = pickCompany(fixture);
    expect(totalsReq.request.body.cfops).toEqual(['5102']);
    expect(listReq.request.body.cfops).toEqual(['5102']);
    expect(listReq.request.body.pagination).toEqual({ page: 0, size: 10 });
    expect('cfop' in listReq.request.body).toBeFalse();
    navigate.calls.reset();

    fixture.componentInstance.form.controls.cfops.setValue(['5102', '6102']);
    const next = flushBoth(fixture);
    expect(next.listReq.request.body.cfops).toEqual(['5102', '6102']);
    expect(next.totalsReq.request.body.cfops).toEqual(['5102', '6102']);
    expect(navigate).toHaveBeenCalledWith([], jasmine.objectContaining({ queryParams: { cfops: '5102,6102' } }));

    fixture.componentInstance.form.controls.cfops.setValue([]);
    const cleared = flushBoth(fixture);
    expect(cleared.listReq.request.body.cfops).toBeUndefined();
    expect(navigate).toHaveBeenCalledWith([], jasmine.objectContaining({ queryParams: { cfops: null } }));
  });

  it('CF-RN-10: os totais levam todos os filtros, menos a aba e a página', () => {
    const fixture = create(null);
    pickCompany(fixture);
    const c = fixture.componentInstance;
    c.form.patchValue({ numero: ' 123 ', participant: 'alfa' }, { emitEvent: false });
    c.selectReviewFilter('REVIEWED');
    const { totalsReq, listReq } = flushBoth(fixture);
    expect(totalsReq.request.body).toEqual(jasmine.objectContaining({ companyId: 'c1', numero: '123', participant: 'alfa', reviewStatus: 'REVIEWED' }));
    expect('direction' in totalsReq.request.body).toBeFalse();
    expect('pagination' in totalsReq.request.body).toBeFalse();
    expect(listReq.request.body.pagination).toBeDefined();
  });

  it('recarrega os totais ao mudar a origem e o "só divergentes" (era o bug do loadXmls(false))', () => {
    const fixture = create(null);
    pickCompany(fixture);
    fixture.componentInstance.selectSourceFilter('SIEG');
    expect(flushBoth(fixture).totalsReq.request.body.origem).toBe('SIEG');

    fixture.componentInstance.selectSourceFilter('SO_SEFAZ');
    expect(flushBoth(fixture).totalsReq.request.body.fonte).toBe('SO_SEFAZ');

    fixture.componentInstance.toggleOnlyDivergent();
    expect(flushBoth(fixture).totalsReq.request.body.divergencia).toBeTrue();
  });

  it('trocar a aba (e a página) não pede os totais de novo e a lista leva a direção', () => {
    const fixture = create(null);
    pickCompany(fixture);
    fixture.componentInstance.selectDirection('INBOUND');
    expect(controller.match((r) => r.url.endsWith('/totais')).length).toBe(0);
    const list = controller.expectOne((r) => r.url.endsWith('/integrations/xmls'));
    expect(list.request.body.direction).toBe('INBOUND');
    list.flush(emptyPage);
    fixture.componentInstance.onPageIndexChange(2);
    expect(controller.match((r) => r.url.endsWith('/totais')).length).toBe(0);
    controller.expectOne((r) => r.url.endsWith('/integrations/xmls')).flush(emptyPage);
  });

  it('CA-25: selo "Totais do filtro" só com `filtered`, com o tooltip dos filtros; sem filtro não aparece', () => {
    const fixture = create('1102,2102');
    pickCompany(fixture);
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.totals-badge')).toBeNull();

    fixture.componentInstance.selectReviewFilter('REVIEWED');
    flushBoth(fixture, totals({ filtered: true }));
    const badge = el.querySelector('.totals-badge') as HTMLElement;
    expect(badge.textContent?.trim()).toBe('Totais do filtro');
    expect(badge.getAttribute('title')).toBe('CFOP 1102, 2102 · Conferidas');

    fixture.componentInstance.selectReviewFilter('');
    flushBoth(fixture, totals({ filtered: false }));
    expect(el.querySelector('.totals-badge')).toBeNull();
  });

  it('CT-10: a linha "valor dos produtos com esses CFOPs" aparece em cada card quando vem `cfopItems`, e some sem ele', () => {
    const fixture = create('5102');
    pickCompany(fixture);
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.direction-cfop-items')).toBeNull();

    const items = { itemCount: 3, itemsAmount: 2100, icms: 252, icmsSt: 0, ipi: 0, pis: 0, cofins: 0 };
    const none = { itemCount: 0, itemsAmount: 0, icms: 0, icmsSt: 0, ipi: 0, pis: 0, cofins: 0 };
    fixture.componentInstance.buscarXmls();
    flushBoth(fixture, totals({ filtered: true, cfopItems: { inbound: items, outbound: none } }));
    const lines = Array.from(el.querySelectorAll('.direction-cfop-items')).map((l) => l.textContent?.replace(/\s+/g, ' ').trim());
    expect(lines.length).toBe(2);
    expect(lines[0]).toContain('Valor dos produtos com esses CFOPs');
    expect(lines[0]).toContain('R$ 2.100,00 · ICMS R$ 252,00 · 3 itens');
    expect(lines[0]).not.toContain('em produtos');
    expect(lines[0]).toContain('ICMS R$ 252,00');
    expect(lines[0]).toContain('3 itens');
    expect(lines[0]).toContain('sem frete, seguro e desconto');
  });

  it('o campo de CFOP é o chips-input habilitado (filtrar é leitura) e mostra o texto de ajuda', () => {
    const fixture = create(null);
    const el: HTMLElement = fixture.nativeElement;
    const chips = el.querySelector('app-chips-input') as HTMLElement;
    expect(chips).not.toBeNull();
    expect(chips.classList.contains('is-disabled')).toBeFalse();
    expect(chips.textContent).toContain('CFOP da nota (retificado, quando houver)');
  });

  it('uma resposta atrasada de uma busca anterior é descartada', () => {
    const fixture = create(null);
    pickCompany(fixture);
    fixture.componentInstance.form.controls.cfops.setValue(['5102']);
    const first = controller.match((r) => r.url.endsWith('/integrations/xmls') && !r.url.endsWith('/totais'));
    expect(first.length).toBe(1);
    fixture.componentInstance.form.controls.cfops.setValue(['5102', '6102']);
    expect(first[0].cancelled).toBeTrue();
    const second: TestRequest[] = controller.match(() => true);
    second.filter((r) => !r.cancelled).forEach((r) => r.flush(r.request.url.endsWith('/totais') ? totals() : emptyPage));
  });

  it('estado salvo com outros CFOPs e ?cfops= diferente na URL: recarrega lista e totais com os CFOPs da URL', () => {
    const saved: InvoiceSearchState = {
      company, dataEmissaoInicio: '2026-11-01', dataEmissaoFim: '2026-11-28', numero: '', participant: '', cfops: ['1102'],
      direction: null, totals: totals(), period: 'current-month', pageIndex: 0, totalPages: 0, totalElements: 0, xmls: [],
    };
    const fixture = create('5102', saved);
    expect(fixture.componentInstance.form.controls.cfops.value).toEqual(['5102']);
    const { totalsReq, listReq } = flushBoth(fixture);
    expect(totalsReq.request.body.cfops).toEqual(['5102']);
    expect(listReq.request.body.cfops).toEqual(['5102']);
  });

  it('estado salvo com os mesmos CFOPs da URL: não busca de novo', () => {
    create('5102', {
      company, dataEmissaoInicio: '2026-11-01', dataEmissaoFim: '2026-11-28', numero: '', participant: '', cfops: ['5102'],
      direction: null, totals: totals(), period: 'current-month', pageIndex: 0, totalPages: 0, totalElements: 0, xmls: [],
    });
    expect(controller.match((r) => r.url.includes('/integrations/xmls')).length).toBe(0);
  });

  it('card de totais avisa que inclui só NF-e e NFC-e', () => {
    const fixture = create(null);
    pickCompany(fixture);
    const cards = fixture.nativeElement.querySelectorAll('.direction-card');
    expect(cards[0].getAttribute('title')).toBe('Inclui só NF-e e NFC-e');
  });

  // ---------------------------------------------------------------- Tipo (NSU-RN-33, MENU-RN-08) --

  it('F-NSU-04: sem ?tipo= a lista e os totais saem com documentTypes ["NFE"] (nunca os três: o CT-e tem a própria tela)', () => {
    const fixture = create(null);
    const { totalsReq, listReq } = pickCompany(fixture);
    expect(listReq.request.body.documentTypes).toEqual(['NFE']);
    expect(totalsReq.request.body.documentTypes).toEqual(['NFE']);
    expect(fixture.componentInstance.pageTitle()).toBe('NF-e');
  });

  it('?tipo= NFCE e NFE_NFCE viram documentTypes; valor desconhecido usa NF-e', () => {
    let fixture = create(null, undefined, 'NFCE');
    expect(pickCompany(fixture).listReq.request.body.documentTypes).toEqual(['NFCE']);
    expect(fixture.componentInstance.pageTitle()).toBe('NFC-e');
    TestBed.resetTestingModule();
    fixture = create(null, undefined, 'NFE_NFCE');
    expect(pickCompany(fixture).totalsReq.request.body.documentTypes).toEqual(['NFE', 'NFCE']);
    TestBed.resetTestingModule();
    fixture = create(null, undefined, 'CTE');
    expect(pickCompany(fixture).listReq.request.body.documentTypes).toEqual(['NFE']);
  });

  it('MENU-RN-08: a lista reage à mudança do queryParamMap (clicar em NFC-e estando em NF-e) e volta à primeira página', () => {
    const fixture = create(null);
    pickCompany(fixture);
    fixture.componentInstance.onPageIndexChange(3);
    controller.expectOne((r) => r.url.endsWith('/integrations/xmls')).flush(emptyPage);

    queryParams$.next(convertToParamMap({ tipo: 'NFCE' }));
    const { totalsReq, listReq } = flushBoth(fixture);
    expect(listReq.request.body.documentTypes).toEqual(['NFCE']);
    expect(totalsReq.request.body.documentTypes).toEqual(['NFCE']);
    expect(listReq.request.body.pagination.page).toBe(0);

    queryParams$.next(convertToParamMap({}));
    expect(flushBoth(fixture).listReq.request.body.documentTypes).toEqual(['NFE']);
  });

  it('o mesmo tipo da URL não busca de novo', () => {
    const fixture = create(null, undefined, 'NFCE');
    pickCompany(fixture);
    queryParams$.next(convertToParamMap({ tipo: 'NFCE', cfops: '5102' }));
    expect(controller.match((r) => r.url.includes('/integrations/xmls')).length).toBe(0);
    expect(fixture.componentInstance.invoiceType()).toBe('NFCE');
  });

  it('trocar o tipo no filtro escreve ?tipo= na URL, sem histórico, preservando os outros parâmetros; NF-e tira o parâmetro', () => {
    const fixture = create(null);
    fixture.componentInstance.selectInvoiceType('NFE_NFCE');
    expect(navigate).toHaveBeenCalledWith([], jasmine.objectContaining({ queryParams: { tipo: 'NFE_NFCE' }, queryParamsHandling: 'merge', replaceUrl: true }));
    fixture.componentInstance.selectInvoiceType('NFE');
    expect(navigate).toHaveBeenCalledWith([], jasmine.objectContaining({ queryParams: { tipo: null } }));
  });

  it('estado salvo de outro tipo: a URL manda e a busca é refeita', () => {
    const saved: InvoiceSearchState = {
      company, dataEmissaoInicio: '2026-11-01', dataEmissaoFim: '2026-11-28', numero: '', participant: '', cfops: [],
      invoiceType: 'NFE', direction: null, totals: totals(), period: 'current-month', pageIndex: 0, totalPages: 0, totalElements: 0, xmls: [],
    };
    const fixture = create(null, saved, 'NFCE');
    const { listReq } = flushBoth(fixture);
    expect(listReq.request.body.documentTypes).toEqual(['NFCE']);
  });

  it('selo "Totais do filtro" não aparece só porque o tipo restringe (a API manda filtered=true, mas o usuário não filtrou)', () => {
    const fixture = create(null);
    pickCompany(fixture);
    const el: HTMLElement = fixture.nativeElement;
    fixture.componentInstance.buscarXmls();
    flushBoth(fixture, totals({ filtered: true }));
    expect(el.querySelector('.totals-badge')).toBeNull();

    fixture.componentInstance.form.controls.cfops.setValue(['5102']);
    flushBoth(fixture, totals({ filtered: true }));
    expect(el.querySelector('.totals-badge')).not.toBeNull();
  });

  describe('Exportar XML (F-EXZ-03)', () => {
    const exportButtonOf = (fixture: ReturnType<typeof create>) => fixture.componentInstance.pageButtons().find((b) => b.id === 'export-xml')!;

    it('sem empresa: desabilitado, "Escolha a empresa para exportar."', () => {
      const fixture = create(null);
      expect(exportButtonOf(fixture).isDisabled).toBeTrue();
      expect(exportButtonOf(fixture).tooltip).toBe('Escolha a empresa para exportar.');
      expect(exportButtonOf(fixture).write).toBeUndefined();
    });

    it('CT-EXZ-22 / CA-EXZ-19: manda o corpo da última busca (aba, tipo, CFOP) e não o campo digitado e não buscado', () => {
      const fixture = create('5102,6102', undefined, 'NFCE');
      const c = fixture.componentInstance;
      c.form.controls.company.setValue(company);
      c.selectDirection('OUTBOUND');
      controller.match((r) => r.url.endsWith('/integrations/xmls/totais')).forEach((r) => r.flush(totals()));
      const lists = controller.match((r) => r.url.endsWith('/integrations/xmls'));
      lists[lists.length - 1].flush({ content: [], totalPages: 1, totalElements: 3 });
      fixture.detectChanges();
      expect(exportButtonOf(fixture).isDisabled).toBeFalse();

      // Digita sem buscar (a busca por debounce ainda não disparou).
      c.form.controls.numero.setValue('123', { emitEvent: false });
      spyOn(URL, 'createObjectURL').and.returnValue('blob:x');
      spyOn(URL, 'revokeObjectURL');
      spyOn(HTMLAnchorElement.prototype, 'click');
      exportButtonOf(fixture).handler!();
      const req = controller.expectOne((r) => r.url.endsWith('/integrations/xmls/zip'));
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(jasmine.objectContaining({ companyId: 'c1', documentTypes: ['NFCE'], direction: 'OUTBOUND', cfops: ['5102', '6102'] }));
      expect(req.request.body.numero).toBeUndefined();
      expect('pagination' in req.request.body).toBeFalse();
      req.flush(new Blob(['zip']), { headers: { 'Content-Disposition': 'attachment; filename="nfce-11222333000181-todo-periodo.zip"', 'X-Export-Total': '3', 'X-Export-Without-Xml': '0' } });
      expect(TestBed.inject(ToastrService).success).toHaveBeenCalledWith('3 XML(s) exportado(s).');
    });

    it('lista com 0 documentos: desabilitado com o motivo', () => {
      const fixture = create(null);
      fixture.componentInstance.form.controls.company.setValue(company);
      flushBoth(fixture);
      expect(exportButtonOf(fixture).isDisabled).toBeTrue();
      expect(exportButtonOf(fixture).tooltip).toBe('Nada para exportar com estes filtros.');
    });

    it('exportando: rótulo "Exportando..." e botão desabilitado até a resposta', () => {
      const fixture = create(null);
      fixture.componentInstance.form.controls.company.setValue(company);
      controller.expectOne((r) => r.url.endsWith('/integrations/xmls/totais')).flush(totals());
      controller.expectOne((r) => r.url.endsWith('/integrations/xmls')).flush({ content: [], totalPages: 1, totalElements: 3 });
      fixture.detectChanges();
      fixture.componentInstance.exportXml();
      expect(exportButtonOf(fixture).label).toBe('Exportando...');
      expect(exportButtonOf(fixture).isDisabled).toBeTrue();
      controller.expectOne((r) => r.url.endsWith('/integrations/xmls/zip')).flush(new Blob([]), { status: 429, statusText: 'x' });
    });
  });

  describe('contexto de trabalho: link com empresa (CTX-RN-10 e 11)', () => {
    // Sessão ativa: sem token o contexto é limpo pelo AuthService real.
    beforeEach(() => localStorage.setItem('taxify_token', 'x'));
    afterEach(() => localStorage.removeItem('taxify_token'));

    const seedOct = (ctx: WorkContextService) => {
      ctx.remember(company);
      ctx.rememberPeriod({ kind: 'preset', preset: 'last-month' });
    };

    it('CT-13: empresa do link inacessível (404) não muda a empresa nem o período do contexto', () => {
      const ctx = { current: null as WorkContextService | null };
      create(null, undefined, null, { empresa: 'x', mes: '2026-08' }, (c) => { ctx.current = c; seedOct(c); });
      controller.expectOne((r) => r.url.endsWith('/companies/x')).flush({ code: 'error.company.not.found' }, { status: 404, statusText: 'Not Found' });
      expect(ctx.current!.company()?.id).toBe('c1');
      expect(ctx.current!.period()).toEqual({ kind: 'preset', preset: 'last-month' });
      expect(TestBed.inject(ToastrService).warning).not.toHaveBeenCalled();
    });

    it('CT-11: empresa do link aceita vira o contexto com o período do link', () => {
      const ctx = { current: null as WorkContextService | null };
      create(null, undefined, null, { empresa: 'c2', mes: '2026-08' }, (c) => { ctx.current = c; seedOct(c); });
      controller.expectOne((r) => r.url.endsWith('/companies/c2')).flush({ id: 'c2', name: 'Beta', documentNumber: '12345678000195' });
      controller.match(() => true);
      expect(ctx.current!.company()?.id).toBe('c2');
      expect(ctx.current!.period()).toEqual({ kind: 'month', month: '2026-08' });
    });

    it('CT-15: empresa do storage fora da carteira: confirma antes de buscar; 404 não busca e apaga só a empresa', () => {
      const jwt = (claims: object) => `x.${btoa(JSON.stringify(claims))}.y`;
      localStorage.setItem('taxify_token', jwt({ userId: 'u1', tenantId: 't1' }));
      localStorage.setItem('taxify_user_id', 'u1');
      const ctx = { current: null as WorkContextService | null };
      // `create` limpa o storage no começo: o contexto guardado entra pelo `clear` já neutralizado (como um reload).
      spyOn(Storage.prototype, 'clear').and.callFake(() => undefined);
      sessionStorage.setItem('taxify_work_context', JSON.stringify({ v: 1, userId: 'u1', tenantId: 't1', company: { id: 'c9', name: 'Fora Da Carteira', documentNumber: '11222333000181', uf: 'PE' }, period: null }));
      const f2 = create(null, undefined, null, {}, (c) => { ctx.current = c; });
      controller.expectOne((r) => r.url.endsWith('/companies/c9')).flush({}, { status: 404, statusText: 'Not Found' });
      f2.detectChanges();
      expect(controller.match((r) => r.url.endsWith('/integrations/xmls')).length).toBe(0);
      expect(ctx.current!.company()).toBeNull();
      localStorage.removeItem('taxify_user_id');
    });

    it('link só com período grava o período normalmente', () => {
      const ctx = { current: null as WorkContextService | null };
      create(null, undefined, null, { mes: '2026-08' }, (c) => { ctx.current = c; });
      expect(ctx.current!.period()).toEqual({ kind: 'month', month: '2026-08' });
    });
  });
});
