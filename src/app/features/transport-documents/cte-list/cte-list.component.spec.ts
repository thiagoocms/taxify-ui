import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, ParamMap, Router } from '@angular/router';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { ToastrService } from 'ngx-toastr';
import { BehaviorSubject, EMPTY } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { CompanyDTO } from '../../../core/models/company.model';
import { TransportDocumentSummaryDTO } from '../../../core/models/transport-document.model';
import { AuthService } from '../../../core/services/auth.service';
import { WorkPeriod } from '../../../core/models/work-context.model';
import { WorkContextService } from '../../../core/services/work-context.service';
import { CteListComponent } from './cte-list.component';

const base = `${environment.apiUrl}/transport-documents`;

const ROW: TransportDocumentSummaryDTO = {
  id: 't1',
  accessKey: '3'.repeat(44),
  number: '1234',
  series: '1',
  issueDate: '2026-11-20T14:05:00',
  status: 'AUTHORIZED',
  roles: ['ISSUER', 'TAKER'],
  primaryRole: 'TAKER',
  issuerName: 'Transportes Alfa Ltda',
  takerRole: 'RECIPIENT',
  takerRoleLabel: 'Destinatário',
  takerName: 'Comércio Teste Ltda',
  originUf: 'PE',
  destinationUf: 'SP',
  serviceTotal: 1234.56,
  icmsAmount: 148.15,
  nfeRefCount: 3,
  linkedNfeCount: 2,
  parsed: true,
};

const page = (content: TransportDocumentSummaryDTO[], totalPages = 1, totalElements = content.length) => ({ content, totalPages, totalElements });

describe('CteListComponent (F-NSU-05)', () => {
  let fixture: ComponentFixture<CteListComponent>;
  let component: CteListComponent;
  let controller: HttpTestingController;
  let navigate: jasmine.Spy;
  let queryParams: BehaviorSubject<ParamMap>;

  function setup(params: Record<string, string | string[]> = {}, remembered: CompanyDTO | null = null, period: WorkPeriod | null = null): void {
    sessionStorage.clear();
    queryParams = new BehaviorSubject(convertToParamMap(params));
    TestBed.configureTestingModule({
      imports: [CteListComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToastrService, useValue: jasmine.createSpyObj('ToastrService', ['success', 'warning', 'error']) },
        { provide: AuthService, useValue: { can: () => true, isAdmin: true, isAuthenticated: () => true, userId: () => 'u1', tenantId: () => 't1', sessionReset$: EMPTY } },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: queryParams.value }, queryParamMap: queryParams } },
      ],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    if (remembered) TestBed.inject(WorkContextService).remember(remembered);
    TestBed.inject(WorkContextService).rememberPeriod(period);
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    controller = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CteListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  const listRequests = () => controller.match((r) => r.url === base);
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  afterEach(() => {
    controller.match(() => true);
    sessionStorage.clear();
  });

  it('sem empresa: pede para escolher e não consulta a API', () => {
    setup();
    expect(text()).toContain('Selecione uma empresa');
    expect(listRequests().length).toBe(0);
  });

  it('com a empresa e o filtro da URL: consulta com as datas do período, papéis repetidos e a página 0', () => {
    setup({ empresa: 'c1', periodo: 'custom', de: '2026-10-01', ate: '2026-10-31', papel: ['TAKER', 'ISSUER'], situacao: 'CANCELED', busca: 'alfa', ordem: 'number,asc' });
    controller.match(`${environment.apiUrl}/companies/c1`).forEach((r) => r.flush({ id: 'c1', name: 'Comércio Teste Ltda' }));
    const [req] = listRequests();
    expect(req.request.params.get('companyId')).toBe('c1');
    expect(req.request.params.get('issuedFrom')).toBe('2026-10-01');
    expect(req.request.params.get('issuedTo')).toBe('2026-10-31');
    expect(req.request.params.getAll('roles')).toEqual(['ISSUER', 'TAKER']);
    expect(req.request.params.get('status')).toBe('CANCELED');
    expect(req.request.params.get('search')).toBe('alfa');
    expect(req.request.params.get('sort')).toBe('number,asc');
    expect(req.request.params.get('page')).toBe('0');
    expect(req.request.params.get('size')).toBe('20');
    req.flush(page([ROW]));
    fixture.detectChanges();
  });

  it('mostra a linha com valores em formato brasileiro, papéis, status em texto e NF-e transportadas', () => {
    setup({ empresa: 'c1' });
    controller.match(`${environment.apiUrl}/companies/c1`).forEach((r) => r.flush({ id: 'c1', name: 'Comércio Teste Ltda' }));
    listRequests()[0].flush(page([ROW, { ...ROW, id: 't2', number: '9', status: 'CANCELED', parsed: false }]));
    fixture.detectChanges();
    const t = text();
    expect(t).toContain('R$');
    expect(t).toContain('1.234,56');
    expect(t).toContain('20/11/2026');
    expect(t).toContain('PE → SP');
    expect(t).toContain('Tomador (Destinatário): Comércio Teste Ltda');
    expect(t).toContain('3 NF-e transportadas · 2 no Taxify');
    expect(t).toContain('Cancelado'); // texto, não só cor
    expect(t).toContain('Dados resumidos'); // parsed = false
    expect(t).toContain('2 CT-e');
  });

  it('período personalizado inválido (mais de 366 dias) não gasta uma chamada e explica', () => {
    setup({ empresa: 'c1', periodo: 'custom', de: '2025-01-01', ate: '2026-11-01' });
    expect(listRequests().length).toBe(0);
    expect(text()).toContain('no máximo 366 dias');
  });

  it('chave de NF-e com menos de 44 dígitos não consulta e avisa', () => {
    setup({ empresa: 'c1', chave: '123' });
    expect(listRequests().length).toBe(0);
    expect(text()).toContain('A chave tem 44 dígitos');
  });

  it('vazio com filtro: a mensagem fala do filtro, e limpar tira papel, situação, chave e busca da URL', () => {
    setup({ empresa: 'c1', papel: 'TAKER' });
    controller.match(`${environment.apiUrl}/companies/c1`).forEach((r) => r.flush({ id: 'c1', name: 'X' }));
    listRequests()[0].flush(page([]));
    fixture.detectChanges();
    expect(text()).toContain('Nenhum CT-e com estes filtros');
    expect(text()).not.toContain('Nenhuma empresa');
    component.clearRefinement();
    const [, extras] = navigate.calls.mostRecent().args;
    expect(extras.queryParams.papel).toBeNull();
    expect(extras.queryParams.empresa).toBe('c1');
  });

  it('vazio sem filtro: diz o período, não "nenhuma empresa"', () => {
    setup({ empresa: 'c1' });
    controller.match(`${environment.apiUrl}/companies/c1`).forEach((r) => r.flush({ id: 'c1', name: 'X' }));
    listRequests()[0].flush(page([]));
    fixture.detectChanges();
    expect(text()).toContain('Nenhum CT-e desta empresa com emissão de');
  });

  it('página fora do intervalo volta para a última válida, sem dizer que não há CT-e', () => {
    setup({ empresa: 'c1', page: '9' });
    controller.match(`${environment.apiUrl}/companies/c1`).forEach((r) => r.flush({ id: 'c1', name: 'X' }));
    listRequests()[0].flush(page([], 3, 41));
    const [, extras] = navigate.calls.mostRecent().args;
    expect(extras.queryParams.page).toBe(2);
    expect(text()).not.toContain('Nenhum CT-e desta empresa');
  });

  it('erro: mostra a mensagem da API com "Tentar de novo" e consulta de novo', () => {
    setup({ empresa: 'c1' });
    controller.match(`${environment.apiUrl}/companies/c1`).forEach((r) => r.flush({ id: 'c1', name: 'X' }));
    listRequests()[0].flush({ status: 400, code: 'error.transport.filter.invalid', message: 'Período inválido.' }, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();
    expect(text()).toContain('Período inválido.');
    const retry = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find((b) => b.textContent?.includes('Tentar de novo')) as HTMLButtonElement;
    retry.click();
    expect(listRequests().length).toBe(1);
  });

  it('sem empresa na URL, usa a última empresa escolhida (a URL passa a mandar)', () => {
    setup({}, { id: 'c9', name: 'Última Empresa' } as CompanyDTO);
    const [, extras] = navigate.calls.mostRecent().args;
    expect(extras.queryParams.empresa).toBe('c9');
    expect(listRequests().length).toBe(0);
  });

  it('trocar o papel e a página muda a URL (página volta a 0 ao filtrar)', () => {
    setup({ empresa: 'c1', page: '2' });
    controller.match(`${environment.apiUrl}/companies/c1`).forEach((r) => r.flush({ id: 'c1', name: 'X' }));
    listRequests()[0].flush(page([ROW], 5, 100));
    component.toggleRole('TAKER');
    expect(navigate.calls.mostRecent().args[1].queryParams).toEqual(jasmine.objectContaining({ papel: ['TAKER'], page: null }));
    component.onPageIndexChange(3);
    expect(navigate.calls.mostRecent().args[1].queryParams.page).toBe(3);
  });

  describe('contexto de trabalho (período)', () => {
    const periodOfUrl = () => navigate.calls.mostRecent().args[1].queryParams;

    it('CT-01: "Mês anterior" do contexto vai para a URL (a URL passa a mandar)', () => {
      setup({}, { id: 'c9', name: 'Última Empresa' } as CompanyDTO, { kind: 'preset', preset: 'last-month' });
      expect(periodOfUrl()).toEqual(jasmine.objectContaining({ empresa: 'c9', periodo: 'last-month' }));
    });

    it('CT-08: "Todo o período" não existe no CT-e: fica "Este mês", sem aviso, e o contexto continua', () => {
      setup({}, { id: 'c9', name: 'Última Empresa' } as CompanyDTO, { kind: 'preset', preset: 'all' });
      expect(periodOfUrl().periodo).toBeNull();
      expect(component.periodNotice()).toBeNull();
      expect(TestBed.inject(WorkContextService).period()).toEqual({ kind: 'preset', preset: 'all' });
    });

    it('CT-09: mais de 366 dias volta a "Este mês" com o aviso e não muda o contexto', () => {
      setup({}, { id: 'c9', name: 'Última Empresa' } as CompanyDTO, { kind: 'range', from: '2025-01-01', to: '2026-11-28' });
      expect(component.periodNotice()).toBe('O período escolhido passa de 366 dias. Mostrando este mês.');
      expect(periodOfUrl().periodo).toBeNull();
      expect(TestBed.inject(WorkContextService).period()).toEqual({ kind: 'range', from: '2025-01-01', to: '2026-11-28' });
    });

    it('a URL vence e vira o contexto (CTX-RN-10)', () => {
      setup({ empresa: 'c1', periodo: 'last-90' }, null, { kind: 'preset', preset: 'last-month' });
      controller.match(`${environment.apiUrl}/companies/c1`).forEach((r) => r.flush({ id: 'c1', name: 'X' }));
      expect(TestBed.inject(WorkContextService).period()).toEqual({ kind: 'preset', preset: 'last-90' });
    });

    it('?empresa= da URL (aceita pelo servidor) vira a empresa do contexto; 404 não muda o contexto', () => {
      setup({ empresa: 'c1' }, { id: 'c9', name: 'Última Empresa' } as CompanyDTO);
      controller.expectOne(`${environment.apiUrl}/companies/c1`).flush({ id: 'c1', name: 'X', documentNumber: '1' });
      expect(TestBed.inject(WorkContextService).company()?.id).toBe('c1');
    });

    it('link com empresa inacessível não grava empresa nem período', () => {
      setup({ empresa: 'zz', periodo: 'last-90' }, { id: 'c9', name: 'Última Empresa' } as CompanyDTO, { kind: 'preset', preset: 'last-month' });
      controller.expectOne(`${environment.apiUrl}/companies/zz`).flush({}, { status: 404, statusText: 'Not Found' });
      expect(TestBed.inject(WorkContextService).company()?.id).toBe('c9');
      expect(TestBed.inject(WorkContextService).period()).toEqual({ kind: 'preset', preset: 'last-month' });
    });

    it('escolher um chip escreve o contexto; o período padrão da tela ao abrir não escreve', () => {
      setup({ empresa: 'c1' });
      controller.match(`${environment.apiUrl}/companies/c1`).forEach((r) => r.flush({ id: 'c1', name: 'X' }));
      expect(TestBed.inject(WorkContextService).period()).toBeNull();
      component.selectPeriod('last-month');
      expect(TestBed.inject(WorkContextService).period()).toEqual({ kind: 'preset', preset: 'last-month' });
    });
  });

  describe('Exportar XML (F-EXZ-04)', () => {
    const zipUrl = `${base}/zip`;
    const exportButtonOf = () => component.pageButtons().find((b) => b.id === 'export-xml')!;

    it('só com a lista carregada e com itens; leva o filtro da URL sem page, size e sort, e baixa com o nome do servidor', () => {
      setup({ empresa: 'c1', periodo: 'custom', de: '2026-10-01', ate: '2026-10-31', papel: ['TAKER'], situacao: 'CANCELED', busca: 'alfa' });
      controller.match(`${environment.apiUrl}/companies/c1`).forEach((r) => r.flush({ id: 'c1', name: 'Comércio Teste Ltda', documentNumber: '11222333000181' }));
      expect(exportButtonOf().isDisabled).toBeTrue();
      expect(exportButtonOf().tooltip).toBe('Busque antes de exportar.');
      listRequests()[0].flush(page([ROW]));
      fixture.detectChanges();
      expect(exportButtonOf().isDisabled).toBeFalse();
      expect(exportButtonOf().label).toBe('Exportar XML');

      const downloads: string[] = [];
      spyOn(URL, 'createObjectURL').and.returnValue('blob:x');
      spyOn(URL, 'revokeObjectURL');
      spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function (this: HTMLAnchorElement) {
        downloads.push(this.download);
      });
      exportButtonOf().handler!();
      expect(exportButtonOf().label).toBe('Exportando...');
      const req = controller.expectOne((r) => r.url === zipUrl);
      expect(req.request.params.keys().sort()).toEqual(['companyId', 'issuedFrom', 'issuedTo', 'roles', 'search', 'status']);
      expect(req.request.params.get('status')).toBe('CANCELED');
      expect(req.request.params.get('issuedFrom')).toBe('2026-10-01');
      req.flush(new Blob(['zip']), {
        headers: { 'Content-Disposition': 'attachment; filename="cte-11222333000181-20261001-a-20261031.zip"', 'X-Export-Total': '1', 'X-Export-Without-Xml': '0' },
      });
      expect(downloads).toEqual(['cte-11222333000181-20261001-a-20261031.zip']);
      expect(TestBed.inject(ToastrService).success).toHaveBeenCalledWith('1 XML(s) exportado(s).');
      expect(exportButtonOf().isDisabled).toBeFalse();
    });

    it('lista vazia: desabilitado com o motivo e sem chamada', () => {
      setup({ empresa: 'c1' });
      controller.match(`${environment.apiUrl}/companies/c1`).forEach((r) => r.flush({ id: 'c1', name: 'Comércio Teste Ltda' }));
      listRequests()[0].flush(page([]));
      fixture.detectChanges();
      expect(exportButtonOf().isDisabled).toBeTrue();
      expect(exportButtonOf().tooltip).toBe('Nada para exportar com estes filtros.');
      controller.expectNone((r) => r.url === zipUrl);
    });

    it('422 sem texto na API: mostra o texto de reserva do code, lido do corpo em blob', async () => {
      setup({ empresa: 'c1' });
      controller.match(`${environment.apiUrl}/companies/c1`).forEach((r) => r.flush({ id: 'c1', name: 'Comércio Teste Ltda' }));
      listRequests()[0].flush(page([ROW]));
      component.exportXml();
      const body = new Blob([JSON.stringify({ status: 422, code: 'error.export.too.many', total: 7000, limit: 5000 })], { type: 'application/json' });
      controller.expectOne((r) => r.url === zipUrl).flush(body, { status: 422, statusText: 'Unprocessable Entity' });
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(TestBed.inject(ToastrService).warning).toHaveBeenCalledWith(jasmine.stringContaining('7.000 documentos'), 'Não foi possível exportar');
      expect(exportButtonOf().isDisabled).toBeFalse();
    });
  });
});

describe('CteListComponent: origem (F-CTD-03)', () => {
  let controller: HttpTestingController;
  let navigate: jasmine.Spy;

  function create(params: Record<string, string>): ComponentFixture<CteListComponent> {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      imports: [CteListComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToastrService, useValue: jasmine.createSpyObj('ToastrService', ['success', 'warning', 'error']) },
        { provide: AuthService, useValue: { can: () => true, isAdmin: true, isAuthenticated: () => true, userId: () => 'u1', tenantId: () => 't1', sessionReset$: EMPTY } },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(params) }, queryParamMap: new BehaviorSubject(convertToParamMap(params)) } },
      ],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    controller = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(CteListComponent);
    fixture.detectChanges();
    controller.match(`${environment.apiUrl}/companies/c1`).forEach((r) => r.flush({ id: 'c1', name: 'Comércio Teste Ltda' }));
    return fixture;
  }

  afterEach(() => {
    controller.match(() => true);
    sessionStorage.clear();
  });

  it('escolher "SEFAZ" no seletor Origem manda origem=SEFAZ_DFE para a URL, na página 0', () => {
    const fixture = create({ empresa: 'c1' });
    controller.match((r) => r.url === base).forEach((r) => r.flush(page([ROW])));
    fixture.detectChanges();
    const select = (fixture.nativeElement as HTMLElement).querySelector('select[aria-label="Origem"], select#cte-source, .status-field + .status-field select') as HTMLSelectElement;
    expect(select).not.toBeNull();
    expect([...select.options].map((o) => o.textContent?.trim())).toEqual(['Toda origem', 'SIEG', 'SEFAZ', 'Upload']);
    select.value = 'SEFAZ_DFE';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    const [, extras] = navigate.calls.mostRecent().args;
    expect(extras.queryParams.origem).toBe('SEFAZ_DFE');
    expect(extras.queryParams.page).toBeNull();
  });

  it('origem da URL vai na consulta como source e a linha mostra os selos', () => {
    const fixture = create({ empresa: 'c1', origem: 'SEFAZ_DFE' });
    const [req] = controller.match((r) => r.url === base);
    expect(req.request.params.get('source')).toBe('SEFAZ_DFE');
    req.flush(page([{ ...ROW, sources: [{ source: 'SIEG', mode: 'NSU', firstSeenAt: null }, { source: 'SEFAZ_DFE', mode: 'CURSOR', firstSeenAt: null }] }]));
    fixture.detectChanges();
    const badges = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.source-badge')].map((b) => b.textContent?.trim());
    expect(badges).toEqual(['SIEG', 'SEFAZ']);
  });
});
