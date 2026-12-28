import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { ToastrService } from 'ngx-toastr';
import { CompanyDTO } from '../../core/models/company.model';
import { FronteiraCfopFilterDTO, FronteiraLineDTO, FronteiraReportDTO, FronteiraSummaryDTO } from '../../core/models/fronteira.model';
import { FronteiraComponent } from './fronteira.component';

const company = { id: 'c1', name: 'Comércio Exemplo Ltda', documentNumber: '11222333000181', uf: 'PE' } as CompanyDTO;

const line = (linha: number, resultado: FronteiraLineDTO['resultado'], valor: number, cfops: string[]): FronteiraLineDTO =>
  ({
    linha,
    numeroNota: String(100 + linha),
    uf: 'SP',
    cnpjEmitente: '11444777000161',
    valorNota: valor,
    icmsDevido: valor / 10,
    flags: [],
    resultado,
    conferido: true,
    nota: cfops.length ? { documentId: `d${linha}`, cfops, cancelada: false } : null,
  }) as FronteiraLineDTO;

const summary = { notas: 4, icmsDevido: 310, icmsCalculado: 250, cobradoAMais: 30, cobradoAMenos: 10, valorGuia: 280, confere: 1, semRegra: 0, pendentes: 1, aMais: 1, aMenos: 1, naoCalculou: 0, aConferir: 0 } as FronteiraSummaryDTO;

const lines = [
  line(1, 'CONFERE', 1000, ['6102']),
  line(2, 'COBROU_A_MAIS', 800, ['6403']),
  line(3, 'PENDENTE', 400, []),
  line(4, 'COBROU_A_MENOS', 900, ['6102', '6403']),
];

function report(cfopFilter: FronteiraCfopFilterDTO | null): FronteiraReportDTO {
  return {
    companyId: 'c1',
    companyName: company.name,
    periodo: '2026-11',
    extract: { numeroExtrato: '1', importedBy: 'x', importedAt: '2026-11-20T10:00:00', temPdf: false } as FronteiraReportDTO['extract'],
    summary,
    lines,
    semCobranca: [],
    previaIcms: 0,
    periodos: [],
    cfopFilter,
  };
}

const cf6102: FronteiraCfopFilterDTO = {
  cfops: ['6102'],
  matchingLines: [1, 4],
  matchingUncharged: [],
  linesWithoutXml: 1,
  totals: { notes: 2, invoicesAmount: 1900, icmsCharged: 190, icmsCalculated: 200, chargedAbove: 0, chargedBelow: 10, unchargedCount: 0, unchargedPreview: 0 },
};

describe('FronteiraComponent: filtro de CFOP', () => {
  let controller: HttpTestingController;
  let navigate: jasmine.Spy;

  function create(cfopsParam: string | null) {
    TestBed.configureTestingModule({
      imports: [FronteiraComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(cfopsParam === null ? {} : { cfops: cfopsParam }) } } },
        { provide: ToastrService, useValue: jasmine.createSpyObj('ToastrService', ['success', 'warning', 'error']) },
      ],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    controller = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(FronteiraComponent);
    fixture.detectChanges();
    controller.match((r) => r.url.includes('/efisco')).forEach((r) => r.flush(null));
    return fixture;
  }

  function load(fixture: ReturnType<typeof create>, body: FronteiraReportDTO) {
    const req = controller.expectOne((r) => r.url.endsWith('/fronteira'));
    req.flush(body);
    fixture.detectChanges();
    return req;
  }

  afterEach(() => controller.match(() => true));

  it('abre com ?cfops= inválido: descarta em silêncio, reescreve a URL e manda só os válidos no GET', async () => {
    const fixture = create('6102,61,6.102,6403');
    expect(fixture.componentInstance.form.controls.cfops.value).toEqual(['6102', '6403']);
    await new Promise((resolve) => setTimeout(resolve, 700));
    expect(navigate).toHaveBeenCalledWith([], jasmine.objectContaining({ queryParams: { cfops: '6102,6403' }, replaceUrl: true }));
    fixture.componentInstance.form.controls.company.setValue(company);
    const req = controller.expectOne((r) => r.url.endsWith('/fronteira'));
    expect(req.request.params.getAll('cfops')).toEqual(['6102', '6403']);
    req.flush(report(null));
  });

  it('CA-40/41/42/43: tabela só do recorte, faixa "Notas com CFOP", aviso sem XML e contadores do recorte; o resumo do mês não muda', () => {
    const fixture = create('6102');
    fixture.componentInstance.form.controls.company.setValue(company);
    load(fixture, report(cf6102));
    const el: HTMLElement = fixture.nativeElement;

    const band = el.querySelector('.cfop-band') as HTMLElement;
    expect(band.querySelector('.cfop-band-title')?.textContent).toBe('Notas com CFOP 6102');
    const items = Array.from(band.querySelectorAll('.cfop-band-item')).map((i) => i.textContent!.replace(/[\s ]+/g, ' ').trim());
    expect(items.some((i) => i.startsWith('Valor das notas') && i.includes('R$ 1.900,00'))).toBeTrue();
    expect(items.some((i) => i.startsWith('ICMS cobrado') && i.includes('R$ 190,00'))).toBeTrue();
    expect(items.some((i) => i.startsWith('Cobrado a menos') && i.includes('R$ 10,00'))).toBeTrue();
    expect(band.querySelector('.cfop-band-warning')?.textContent).toContain('1 linha do extrato sem XML não entra no filtro de CFOP.');

    // Resumo do extrato inteiro intacto.
    expect(el.querySelector('.results-summary')?.textContent?.replace(/ /g, ' ')).toContain('R$ 310,00');

    const c = fixture.componentInstance;
    expect(c.filtered().map((l) => l.linha)).toEqual([1, 4]);
    expect(c.resultCount('COBROU_A_MENOS')).toBe(1);
    expect(c.resultCount('COBROU_A_MAIS')).toBe(0);
    c.toggleFilter('COBROU_A_MENOS');
    expect(c.filtered().map((l) => l.linha)).toEqual([4]);
  });

  it('CA-40: sem filtro de CFOP não há faixa e todas as linhas aparecem', () => {
    const fixture = create(null);
    fixture.componentInstance.form.controls.company.setValue(company);
    load(fixture, report(null));
    expect(fixture.nativeElement.querySelector('.cfop-band')).toBeNull();
    expect(fixture.componentInstance.filtered().length).toBe(4);
  });

  it('nenhuma linha casa: mensagem verdadeira do recorte, sem dizer que não há notas no extrato', () => {
    const fixture = create('6949');
    fixture.componentInstance.form.controls.company.setValue(company);
    load(fixture, report({ ...cf6102, cfops: ['6949'], matchingLines: [], totals: { ...cf6102.totals, notes: 0 } }));
    expect((fixture.nativeElement.querySelector('.cfop-empty') as HTMLElement).textContent).toContain('Nenhuma nota do extrato tem item com CFOP 6949.');
  });

  it('adicionar chip recarrega na hora com o CFOP no GET e atualiza a URL; a resposta antiga é descartada', () => {
    const fixture = create(null);
    fixture.componentInstance.form.controls.company.setValue(company);
    load(fixture, report(null));
    navigate.calls.reset();

    fixture.componentInstance.form.controls.cfops.setValue(['6102']);
    const first = controller.expectOne((r) => r.url.endsWith('/fronteira'));
    expect(first.request.params.getAll('cfops')).toEqual(['6102']);
    expect(navigate).toHaveBeenCalledWith([], jasmine.objectContaining({ queryParams: { cfops: '6102' } }));

    fixture.componentInstance.form.controls.cfops.setValue(['6102', '6403']);
    expect(first.cancelled).toBeTrue();
    const second = controller.expectOne((r) => r.url.endsWith('/fronteira'));
    expect(second.request.params.getAll('cfops')).toEqual(['6102', '6403']);
    second.flush(report(null));
  });

  it('relatórios continuam do mês inteiro: o download não leva `cfops`', () => {
    const fixture = create('6102');
    fixture.componentInstance.form.controls.company.setValue(company);
    load(fixture, report(cf6102));
    fixture.componentInstance.downloadReport('csv');
    const req = controller.expectOne((r) => r.url.endsWith('/fronteira/relatorio.csv'));
    expect(req.request.params.has('cfops')).toBeFalse();
    req.flush(new Blob(['x']));
  });

  it('sincronizar com o e-Fisco com CFOP ativo refaz o GET recortado', () => {
    const fixture = create('6102');
    fixture.componentInstance.form.controls.company.setValue(company);
    load(fixture, report(cf6102));
    fixture.componentInstance.syncWithEfisco();
    const sync = controller.expectOne((r) => r.url.endsWith('/fronteira/sincronizar'));
    sync.flush({ sync: { status: 'OK', companies: [] }, report: report(null) });
    const again = controller.expectOne((r) => r.url.endsWith('/fronteira') && r.method === 'GET');
    expect(again.request.params.getAll('cfops')).toEqual(['6102']);
    again.flush(report(cf6102));
  });
  it('regra: salvar sempre manda cfops (lista vazia sem CFOP) e a edição copia os da regra', () => {
    const fixture = create(null);
    const c = fixture.componentInstance;
    c.form.controls.company.setValue(company);
    load(fixture, report(null));
    c.newRule();
    c.saveRule();
    const first = controller.expectOne((r) => r.method === 'POST' && r.url.endsWith('/fronteira/regras'));
    expect(first.request.body.cfops).toEqual([]);
    first.flush({});
    controller.match(() => true);
    c.editRule({ id: 'r1', companyId: 'c1', kind: 'ALIQUOTA_INTERNA', cfops: ['2102', '6102'], enabled: true, reviewed: true });
    expect(c.ruleForm()?.cfops).toEqual(['2102', '6102']);
    expect(c.hasFilters(c.ruleForm()!)).toBeTrue();
    expect(c.filterSummary(c.ruleForm()!)).toBe('CFOP 2102, 6102');
    c.saveRule();
    const put = controller.expectOne((r) => r.method === 'PUT' && r.url.endsWith('/fronteira/regras/r1'));
    expect(put.request.body.cfops).toEqual(['2102', '6102']);
  });
  it('F-03: busca de itens só no clique, com companyId/periodo/page na query e cfops no corpo; mudar critério marca desatualizado', () => {
    const fixture = create(null);
    const c = fixture.componentInstance;
    c.form.controls.company.setValue(company);
    load(fixture, report(null));
    c.newRule();
    c.updateForm({ ncm: '8504', cfops: ['2910'] });
    controller.expectNone((r) => r.url.endsWith('/regras/itens'));
    c.searchRuleItems();
    const req = controller.expectOne((r) => r.method === 'POST' && r.url.endsWith('/fronteira/regras/itens'));
    expect(req.request.params.get('companyId')).toBe('c1');
    expect(req.request.params.get('periodo')).toBe('2026-11');
    expect(req.request.params.get('page')).toBe('0');
    expect(req.request.body.cfops).toEqual(['2910']);
    req.flush({ periodo: '2026-11', totalItens: 0, totalNotas: 0, itensSemEfeito: 0, page: 0, size: 50, cfopsDoMes: [{ cfop: '2102', tipo: 'ENTRADA', itens: 1 }], itens: [] });
    expect(c.ruleItems()?.totalItens).toBe(0);
    expect(c.ruleItemsStale()).toBeFalse();
    c.addCfopFromSuggestion('2102');
    c.addCfopFromSuggestion('2102');
    expect(c.ruleForm()?.cfops).toEqual(['2910', '2102']);
    expect(c.ruleItemsStale()).toBeTrue();
    controller.expectNone((r) => r.url.endsWith('/regras/itens'));
  });
});
