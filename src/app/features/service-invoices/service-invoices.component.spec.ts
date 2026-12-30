import { ServiceInvoiceDetailDTO } from '../../core/models/service-invoice.model';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, ParamMap, Router } from '@angular/router';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { ToastrService } from 'ngx-toastr';
import { BehaviorSubject, EMPTY } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CompanyDTO } from '../../core/models/company.model';
import { ServiceInvoiceSummaryDTO } from '../../core/models/service-invoice.model';
import { AuthService } from '../../core/services/auth.service';
import { WorkContextService } from '../../core/services/work-context.service';
import { ServiceInvoicesComponent } from './service-invoices.component';

const base = `${environment.apiUrl}/notas-servico`;
const ROW: ServiceInvoiceSummaryDTO = {
  id: 's1', numero: '2001', layout: 'NACIONAL', issueDate: '2026-11-20T10:00:00', direction: 'TOMADA', prestadorNome: 'Prestador Fictício Ltda',
  prestadorDocumento: '11444777000161', tomadorNome: 'Comércio Teste', tomadorDocumento: '11222333000181', descricaoServico: 'Consultoria',
  valorServico: 1234.56, valorIss: 37.04, issRetido: false, totalRetido: 0, canceled: false, origem: 'SIEG',
};
const dt = { count: 1, valorServico: 10, valorIss: 1, issRetido: 0, federaisRetidos: 0, totalRetido: 0 };
const TOTALS = { prestadas: dt, tomadas: dt, soSieg: 0, soAdn: 0 };
const page = (content: ServiceInvoiceSummaryDTO[], totalPages = 1, totalElements = content.length) => ({ content, totalPages, totalElements });

describe('ServiceInvoicesComponent (filtros no padrão da NF-e)', () => {
  let fixture: ComponentFixture<ServiceInvoicesComponent>;
  let component: ServiceInvoicesComponent;
  let controller: HttpTestingController;
  let navigate: jasmine.Spy;
  let queryParams: BehaviorSubject<ParamMap>;

  function setup(params: Record<string, string> = {}, remembered: CompanyDTO | null = null, stored: object | null = null): void {
    sessionStorage.clear();
    if (stored) sessionStorage.setItem('taxify_work_context', JSON.stringify(stored));
    queryParams = new BehaviorSubject(convertToParamMap(params));
    TestBed.configureTestingModule({
      imports: [ServiceInvoicesComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToastrService, useValue: jasmine.createSpyObj('ToastrService', ['success', 'warning', 'error', 'info']) },
        { provide: AuthService, useValue: { can: () => true, isAdmin: true, isAuthenticated: () => true, userId: () => 'u1', tenantId: () => 't1', sessionReset$: EMPTY } },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: queryParams.value }, queryParamMap: queryParams } },
      ],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    if (remembered) TestBed.inject(WorkContextService).remember(remembered);
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    controller = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ServiceInvoicesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  const search = () => controller.match(`${base}/buscar`);
  const totals = () => controller.match(`${base}/totais`);
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const flushCompany = () => controller.match(`${environment.apiUrl}/companies/c1`).forEach((r) => r.flush({ id: 'c1', name: 'Comércio Teste' }));

  afterEach(() => {
    controller.match(() => true);
    sessionStorage.clear();
  });

  it('sem empresa: pede para escolher e não consulta a API', () => {
    setup();
    expect(text()).toContain('Selecione uma empresa');
    expect(search().length).toBe(0);
  });

  it('mostra os cinco atalhos de período e não tem mais o seletor de mês', () => {
    setup();
    const chips = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.period-chips .chip')].map((c) => c.textContent?.trim());
    expect(chips).toEqual(['Este mês', 'Mês anterior', 'Últimos 90 dias', 'Todo o período', 'Personalizado']);
    expect((fixture.nativeElement as HTMLElement).querySelector('app-month-nav')).toBeNull();
  });

  it('filtros da URL viram o corpo da consulta (emissão, número, participante, sentido, retenção) e a página 0', () => {
    setup({ empresa: 'c1', periodo: 'custom', de: '2026-10-01', ate: '2026-10-31', numero: '12', participante: 'acme', sentido: 'TOMADA', retencao: '1', fonte: 'SO_ADN' });
    flushCompany();
    const [req] = search();
    expect(req.request.body).toEqual({
      companyId: 'c1', dataEmissaoInicio: '2026-10-01', dataEmissaoFim: '2026-10-31', direction: 'TOMADA', participant: 'acme',
      numero: '12', somenteComRetencao: true, fonte: 'SO_ADN', page: 0, size: 50,
    });
    expect(totals()[0].request.body).toEqual({ companyId: 'c1', dataEmissaoInicio: '2026-10-01', dataEmissaoFim: '2026-10-31' });
    req.flush(page([ROW]));
  });

  it('Todo o período: consulta sem datas', () => {
    setup({ empresa: 'c1', periodo: 'all' });
    flushCompany();
    const body = search()[0].request.body;
    expect(body.dataEmissaoInicio).toBeUndefined();
    expect(body.dataEmissaoFim).toBeUndefined();
  });

  it('mostra a linha em formato brasileiro e o estado em texto', () => {
    setup({ empresa: 'c1' });
    flushCompany();
    totals()[0].flush(TOTALS);
    search()[0].flush(page([ROW, { ...ROW, id: 's2', numero: '2002', canceled: true }]));
    fixture.detectChanges();
    expect(text()).toContain('1.234,56');
    expect(text()).toContain('20/11/2026');
    expect(text()).toContain('Cancelada');
    expect(text()).toContain('Tomada');
  });

  it('período personalizado invertido não gasta chamada e explica', () => {
    setup({ empresa: 'c1', periodo: 'custom', de: '2026-11-10', ate: '2026-11-01' });
    expect(search().length).toBe(0);
    expect(text()).toContain('A data final não pode ser anterior');
  });

  it('vazio com filtro: fala do filtro, e limpar tira os filtros da URL mantendo a empresa', () => {
    setup({ empresa: 'c1', sentido: 'PRESTADA' });
    flushCompany();
    totals()[0].flush(TOTALS);
    search()[0].flush(page([]));
    fixture.detectChanges();
    expect(text()).toContain('Nenhuma NFS-e com estes filtros');
    component.clearRefinement();
    const [, extras] = navigate.calls.mostRecent().args;
    expect(extras.queryParams.sentido).toBeNull();
    expect(extras.queryParams.empresa).toBe('c1');
  });

  it('vazio sem filtro: diz o período, nunca nenhuma empresa', () => {
    setup({ empresa: 'c1' });
    flushCompany();
    search()[0].flush(page([]));
    fixture.detectChanges();
    expect(text()).toContain('Nenhuma NFS-e desta empresa com emissão de');
    expect(text().toLowerCase()).not.toContain('nenhuma empresa');
  });

  it('página fora do intervalo volta para a última válida sem dizer que não há notas', () => {
    setup({ empresa: 'c1', page: '9' });
    flushCompany();
    search()[0].flush(page([], 3, 120));
    expect(navigate.calls.mostRecent().args[1].queryParams.page).toBe(2);
    expect(text()).not.toContain('Nenhuma NFS-e desta empresa');
  });

  it('erro: mostra Tentar de novo e consulta de novo', () => {
    setup({ empresa: 'c1' });
    flushCompany();
    search()[0].flush({ code: 'x', message: 'falhou' }, { status: 500, statusText: 'Error' });
    fixture.detectChanges();
    expect(text()).toContain('Não foi possível carregar');
    const retry = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find((b) => b.textContent?.includes('Tentar de novo')) as HTMLButtonElement;
    retry.click();
    expect(search().length).toBe(1);
  });

  it('sem empresa na URL usa a última escolhida (a URL passa a mandar)', () => {
    setup({}, { id: 'c9', name: 'Última' } as CompanyDTO);
    expect(navigate.calls.mostRecent().args[1].queryParams.empresa).toBe('c9');
    expect(search().length).toBe(0);
  });

  it('filtro e página mudam a URL; a página volta a 0 ao filtrar', () => {
    setup({ empresa: 'c1', page: '2' });
    flushCompany();
    search()[0].flush(page([ROW], 5, 250));
    component.setDirection('PRESTADA');
    expect(navigate.calls.mostRecent().args[1].queryParams).toEqual(jasmine.objectContaining({ sentido: 'PRESTADA', page: null }));
    component.toggleRetained();
    expect(navigate.calls.mostRecent().args[1].queryParams.retencao).toBe('1');
    component.goTo(3);
    expect(navigate.calls.mostRecent().args[1].queryParams.page).toBe(3);
    component.selectPeriod('last-90');
    expect(navigate.calls.mostRecent().args[1].queryParams.periodo).toBe('last-90');
  });

  it('Buscar no SIEG: manda o período escolhido; desabilitado quando falta uma data', () => {
    setup({ empresa: 'c1', periodo: 'custom', de: '2026-10-01', ate: '2026-10-31' });
    flushCompany();
    search()[0].flush(page([ROW]));
    expect(component.siegRange()).toEqual({ inicio: '2026-10-01', fim: '2026-10-31' });
    component.fetchFromSieg();
    const req = controller.expectOne((r) => r.url === `${base}/sincronizar`);
    expect(req.request.params.get('inicio')).toBe('2026-10-01');
    expect(req.request.params.get('fim')).toBe('2026-10-31');
    req.flush({ iniciado: true });
    queryParams.next(convertToParamMap({ empresa: 'c1', periodo: 'all' }));
    expect(component.siegRange()).toBeNull();
    expect(component.pageButtons()[0].isDisabled).toBeTrue();
  });

  it('URL devolvendo o texto aparado não apaga o espaço que o usuário está digitando', () => {
    setup({ empresa: 'c1' });
    flushCompany();
    search()[0].flush(page([ROW]));
    component.participantControl.setValue('Acme ', { emitEvent: false });
    queryParams.next(convertToParamMap({ empresa: 'c1', participante: 'Acme' }));
    expect(component.participantControl.value).toBe('Acme ');
  });

  it('sem empresa não consulta a API ao abrir', () => {
    setup();
    expect(search().length).toBe(0);
    expect(totals().length).toBe(0);
  });

  describe('empresa inacessível: sem consulta, sem toast, contexto inalterado (CTX-RN-11 e 19)', () => {
    const notFound = { status: 404, statusText: 'Not Found' };

    it('CT-13: link com empresa de outro escritório consulta só a empresa e fica no estado vazio', () => {
      setup({ empresa: 'zz' }, { id: 'c9', name: 'Última Empresa' } as CompanyDTO);
      controller.expectOne(`${environment.apiUrl}/companies/zz`).flush({}, notFound);
      fixture.detectChanges();
      expect(search().length).toBe(0);
      expect(totals().length).toBe(0);
      expect(text()).toContain('Selecione uma empresa');
      expect(TestBed.inject(WorkContextService).company()?.id).toBe('c9');
    });

    it('CT-15: empresa do storage fora da carteira é confirmada antes de consultar; 404 apaga só a empresa', () => {
      setup({}, null, { v: 1, userId: 'u1', tenantId: 't1', company: { id: 'c9', name: 'Fora Da Carteira', documentNumber: '11222333000181', uf: 'PE' }, period: null });
      controller.expectOne(`${environment.apiUrl}/companies/c9`).flush({}, notFound);
      fixture.detectChanges();
      expect(search().length).toBe(0);
      expect(totals().length).toBe(0);
      expect(TestBed.inject(WorkContextService).company()).toBeNull();
    });

    it('empresa do storage aceita consulta depois da confirmação', () => {
      setup({}, null, { v: 1, userId: 'u1', tenantId: 't1', company: { id: 'c9', name: 'Fora Da Carteira', documentNumber: '11222333000181', uf: 'PE' }, period: null });
      expect(search().length).toBe(0);
      expect(navigate).not.toHaveBeenCalled();
      controller.expectOne(`${environment.apiUrl}/companies/c9`).flush({ id: 'c9', name: 'Fora Da Carteira' });
      expect(navigate.calls.mostRecent().args[1].queryParams.empresa).toBe('c9');
    });
  });

  describe('PDF da NFS-e e relatório', () => {
    const reportButton = () => component.pageButtons().find((b) => b.id === 'service-invoices-report-pdf')!;

    it('relatório: desabilitado sem período; com período pede GET com empresa e datas e baixa o PDF', () => {
      setup({ empresa: 'c1', periodo: 'custom', de: '2026-10-01', ate: '2026-10-31' });
      flushCompany();
      totals()[0].flush(TOTALS);
      search()[0].flush(page([ROW]));
      expect(reportButton().isDisabled).toBeFalse();
      spyOn(URL, 'createObjectURL').and.returnValue('blob:x');
      spyOn(URL, 'revokeObjectURL');
      spyOn(HTMLAnchorElement.prototype, 'click');
      reportButton().handler!();
      const req = controller.expectOne((r) => r.url === `${base}/relatorio.pdf`);
      expect(req.request.params.get('companyId')).toBe('c1');
      expect(req.request.params.get('dataEmissaoInicio')).toBe('2026-10-01');
      expect(req.request.params.get('dataEmissaoFim')).toBe('2026-10-31');
      req.flush(new Blob(['pdf']), { headers: { 'Content-Disposition': 'attachment; filename="nfse.pdf"' } });
      expect(HTMLAnchorElement.prototype.click).toHaveBeenCalled();
      expect(component.reporting()).toBeFalse();
    });

    it('relatório: erro 422 vem como blob JSON e mostra count e max', async () => {
      setup({ empresa: 'c1', periodo: 'custom', de: '2026-10-01', ate: '2026-10-31' });
      flushCompany();
      totals()[0].flush(TOTALS);
      search()[0].flush(page([ROW]));
      reportButton().handler!();
      const body = new Blob([JSON.stringify({ code: 'error.nfse.report.too.large', count: 9000, max: 5000 })], { type: 'application/json' });
      controller.expectOne((r) => r.url === `${base}/relatorio.pdf`).flush(body, { status: 422, statusText: 'Unprocessable' });
      await fixture.whenStable();
      await new Promise((r) => setTimeout(r, 80));
      expect(TestBed.inject(ToastrService).warning).toHaveBeenCalledWith(
        'São 9.000 notas neste período e o relatório comporta até 5.000. Reduza o período.',
        'Não foi possível gerar o relatório',
      );
    });

    it('Ver PDF: abre o modal com o blob URL e revoga ao fechar; erro avisa', async () => {
      setup({ empresa: 'c1' });
      flushCompany();
      totals()[0].flush(TOTALS);
      search()[0].flush(page([ROW]));
      spyOn(URL, 'createObjectURL').and.returnValue('blob:pdf');
      const revoke = spyOn(URL, 'revokeObjectURL');
      component.viewPdf({ id: 'n1' } as ServiceInvoiceDetailDTO);
      const req = controller.expectOne(`${base}/n1/pdf`);
      expect(req.request.responseType).toBe('blob');
      req.flush(new Blob(['pdf']));
      expect(component.pdfView()?.url).toBe('blob:pdf');
      const tab = { opener: {} as unknown };
      spyOn(window, 'open').and.returnValue(tab as unknown as Window);
      component.openPdfInTab();
      expect(tab.opener).toBeNull();
      component.closePdf();
      expect(revoke).toHaveBeenCalledWith('blob:pdf');
      expect(component.pdfView()).toBeNull();

      component.viewPdf({ id: 'n2' } as ServiceInvoiceDetailDTO);
      controller.expectOne(`${base}/n2/pdf`).flush(new Blob([JSON.stringify({ code: 'error.nfse.pdf.xml.unavailable' })], { type: 'application/json' }), { status: 409, statusText: 'Conflict' });
      await new Promise((r) => setTimeout(r, 80));
      expect(component.pdfView()).toBeNull();
      expect(TestBed.inject(ToastrService).warning).toHaveBeenCalledWith(jasmine.stringContaining('não está guardado'), 'Não foi possível abrir o PDF');
    });
  });

  describe('Exportar XML (F-EXZ-04)', () => {
    const exportButtonOf = () => component.pageButtons().find((b) => b.id === 'export-xml')!;

    it('manda o filtro da URL (o mesmo da lista, sem page e size) e avisa os documentos sem XML', () => {
      setup({ empresa: 'c1', periodo: 'custom', de: '2026-10-01', ate: '2026-10-31', sentido: 'TOMADA', retencao: '1' });
      flushCompany();
      totals()[0].flush(TOTALS);
      search()[0].flush(page([ROW]));
      fixture.detectChanges();
      expect(exportButtonOf().isDisabled).toBeFalse();

      spyOn(URL, 'createObjectURL').and.returnValue('blob:x');
      spyOn(URL, 'revokeObjectURL');
      spyOn(HTMLAnchorElement.prototype, 'click');
      exportButtonOf().handler!();
      const req = controller.expectOne(`${base}/zip`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(jasmine.objectContaining({ companyId: 'c1', dataEmissaoInicio: '2026-10-01', dataEmissaoFim: '2026-10-31', direction: 'TOMADA', somenteComRetencao: true }));
      expect('page' in req.request.body || 'size' in req.request.body).toBeFalse();
      req.flush(new Blob(['zip']), { headers: { 'Content-Disposition': 'attachment; filename="nfse-x.zip"', 'X-Export-Total': '5', 'X-Export-Without-Xml': '2' } });
      expect(TestBed.inject(ToastrService).warning).toHaveBeenCalledWith(
        '3 XML(s) exportado(s). 2 documento(s) sem XML no Taxify: veja o arquivo _sem-xml.csv dentro do ZIP.',
        'Exportação concluída',
      );
    });

    it('acima do limite do backend: desabilitado com total e limite', () => {
      setup({ empresa: 'c1' });
      controller.match(`${environment.apiUrl}/exports/xml/limits`).forEach((r) => r.flush({ maxDocuments: 5000 }));
      flushCompany();
      totals()[0].flush(TOTALS);
      search()[0].flush(page([ROW], 200, 10000));
      fixture.detectChanges();
      expect(exportButtonOf().isDisabled).toBeTrue();
      expect(exportButtonOf().tooltip).toBe('São 10.000 documentos; o limite é 5.000 por arquivo. Reduza o período ou use mais filtros.');
    });

    it('429 usa a message da API', async () => {
      setup({ empresa: 'c1' });
      flushCompany();
      totals()[0].flush(TOTALS);
      search()[0].flush(page([ROW]));
      component.exportXml();
      const body = new Blob([JSON.stringify({ status: 429, code: 'error.export.busy', message: 'Tente em instantes.' })], { type: 'application/json' });
      controller.expectOne(`${base}/zip`).flush(body, { status: 429, statusText: 'Too Many Requests' });
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(TestBed.inject(ToastrService).warning).toHaveBeenCalledWith('Tente em instantes.', 'Não foi possível exportar');
    });
  });
});
