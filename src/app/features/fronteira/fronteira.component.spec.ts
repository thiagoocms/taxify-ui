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

  function create(cfopsParam: string | null, ufsParam: string | null = null) {
    TestBed.configureTestingModule({
      imports: [FronteiraComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ ...(cfopsParam === null ? {} : { cfops: cfopsParam }), ...(ufsParam === null ? {} : { ufs: ufsParam }) }) } } },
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
    expect(navigate).toHaveBeenCalledWith([], jasmine.objectContaining({ queryParams: { cfops: '6102,6403', ufs: null }, replaceUrl: true }));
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
    expect(navigate).toHaveBeenCalledWith([], jasmine.objectContaining({ queryParams: { cfops: '6102', ufs: null } }));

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
    c.editRule({ id: 'r1', companyId: 'c1', kind: 'ALIQUOTA_INTERNA', cfops: ['2102', '6102'], ufs: ['MG', 'RN'], enabled: true, reviewed: true });
    expect(c.ruleForm()?.cfops).toEqual(['2102', '6102']);
    expect(c.hasFilters(c.ruleForm()!)).toBeTrue();
    expect(c.filterSummary(c.ruleForm()!)).toBe('CFOP 2102, 6102 · UF MG, RN');
    c.saveRule();
    const put = controller.expectOne((r) => r.method === 'PUT' && r.url.endsWith('/fronteira/regras/r1'));
    expect(put.request.body.cfops).toEqual(['2102', '6102']);
    expect(put.request.body.ufs).toEqual(['MG', 'RN']);
  });
  it('UF: salvar sempre manda ufs (lista vazia sem UF) e a busca de itens leva ufs e mostra ufsDoMes clicáveis', () => {
    const fixture = create(null);
    const c = fixture.componentInstance;
    c.form.controls.company.setValue(company);
    load(fixture, report(null));
    c.newRule();
    c.saveRule();
    const post = controller.expectOne((r) => r.method === 'POST' && r.url.endsWith('/fronteira/regras'));
    expect(post.request.body.ufs).toEqual([]);
    post.flush({});
    controller.match(() => true);
    c.newRule();
    c.updateForm({ ncm: '8504', ufs: ['MG'] });
    c.searchRuleItems();
    const req = controller.expectOne((r) => r.method === 'POST' && r.url.endsWith('/fronteira/regras/itens'));
    expect(req.request.body.ufs).toEqual(['MG']);
    req.flush({ periodo: '2026-11', totalItens: 0, totalNotas: 0, itensSemEfeito: 0, page: 0, size: 50, cfopsDoMes: [], ufsDoMes: [{ uf: 'BA', itens: 2 }], itens: [] });
    c.addUfFromSuggestion('BA');
    c.addUfFromSuggestion('BA');
    expect(c.ruleForm()?.ufs).toEqual(['MG', 'BA']);
    expect(c.ruleItemsStale()).toBeTrue();
  });
  it('UF no topo: lê ?ufs= (descarta inválidos), manda ufs no GET, grava na URL junto com cfops e mostra o recorte combinado', async () => {
    const fixture = create('2102', 'rn,XX,RN');
    const c = fixture.componentInstance;
    expect(c.form.controls.ufs.value).toEqual(['RN']);
    c.form.controls.company.setValue(company);
    const first = controller.expectOne((r) => r.url.endsWith('/fronteira'));
    expect(first.request.params.getAll('ufs')).toEqual(['RN']);
    expect(first.request.params.getAll('cfops')).toEqual(['2102']);
    first.flush(report({ ...cf6102, cfops: ['2102'], ufs: ['RN'] }));
    fixture.detectChanges();
    const band = fixture.nativeElement.querySelector('.cfop-band') as HTMLElement;
    expect(band.querySelector('.cfop-band-title')?.textContent).toBe('Notas de RN com CFOP 2102');
    navigate.calls.reset();
    c.form.controls.ufs.setValue(['RN', 'MG']);
    expect(navigate).toHaveBeenCalledWith([], jasmine.objectContaining({ queryParams: { cfops: '2102', ufs: 'RN,MG' } }));
    const second = controller.expectOne((r) => r.url.endsWith('/fronteira'));
    expect(second.request.params.getAll('ufs')).toEqual(['RN', 'MG']);
    second.flush(report(null));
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

  describe('modal da regra: payload do salvar (DOM)', () => {
    function open(setup: (c: FronteiraComponent) => void) {
      const fixture = create(null);
      const c = fixture.componentInstance;
      c.form.controls.company.setValue(company);
      load(fixture, report(null));
      setup(c);
      fixture.detectChanges();
      return fixture;
    }
    const field = (fixture: ReturnType<typeof create>, label: string): HTMLInputElement | HTMLSelectElement => {
      const labels = Array.from(fixture.nativeElement.querySelectorAll('app-modal label')) as HTMLLabelElement[];
      const l = labels.find((x) => x.textContent!.trim().startsWith(label));
      expect(l).withContext(label).toBeTruthy();
      return fixture.nativeElement.querySelector('#' + l!.getAttribute('for'));
    };
    const type = (fixture: ReturnType<typeof create>, el: HTMLInputElement | HTMLSelectElement, value: string, ev = 'input') => {
      el.value = value;
      el.dispatchEvent(new Event(ev));
      fixture.detectChanges();
    };
    const save = (fixture: ReturnType<typeof create>, method: string) => {
      fixture.componentInstance.saveRule();
      const req = controller.expectOne((r) => r.method === method && /\/fronteira\/regras(\/r1)?$/.test(r.url));
      return req;
    };

    it('FORMULA nova: todos os campos digitados chegam no corpo', async () => {
      const fixture = open((c) => c.newRule('FORMULA'));
      await fixture.whenStable();
      fixture.detectChanges();
      type(fixture, field(fixture, 'NCM'), '8504');
      type(fixture, field(fixture, 'CEST'), '2100100');
      type(fixture, field(fixture, 'Código do produto'), '11351');
      type(fixture, field(fixture, 'CNPJ do fornecedor'), '11444777000161');
      type(fixture, field(fixture, 'Vigência de'), '2026-01-01');
      type(fixture, field(fixture, 'até'), '2026-12-31');
      type(fixture, field(fixture, 'Substitui qual'), 'ST', 'change');
      type(fixture, field(fixture, 'Descrição'), 'Minha regra');
      type(fixture, field(fixture, 'Fundamento'), 'Art. 1');
      type(fixture, field(fixture, 'Link'), 'https://x.gov.br');
      const chips = fixture.nativeElement.querySelector('app-modal app-chips-input input') as HTMLInputElement;
      type(fixture, chips, '6102');
      chips.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
      fixture.detectChanges();
      const body = save(fixture, 'POST').request.body;
      expect(body).toEqual(jasmine.objectContaining({
        ncm: '8504', cest: '2100100', codigoProduto: '11351', cnpjFornecedor: '11444777000161', validFrom: '2026-01-01',
        validUntil: '2026-12-31', descricao: 'Minha regra', fundamento: 'Art. 1', link: 'https://x.gov.br', cfops: ['6102'], companyId: 'c1',
      }));
      expect(body.aplicaEm).toBe('ST');
    });

    it('FORMULA nova: CFOP digitado e nao confirmado entra no corpo ao salvar', async () => {
      const fixture = open((c) => c.newRule('FORMULA'));
      await fixture.whenStable();
      fixture.detectChanges();
      type(fixture, fixture.nativeElement.querySelector('app-modal app-chips-input input'), '6102');
      const body = save(fixture, 'POST').request.body;
      expect(body.cfops).toEqual(['6102']);
    });

    it('CFOP pendente invalido nao e enviado: o campo mostra o erro e nada vai ao servidor', async () => {
      const fixture = open((c) => c.newRule('FORMULA'));
      await fixture.whenStable();
      fixture.detectChanges();
      type(fixture, fixture.nativeElement.querySelector('app-modal app-chips-input input'), '61');
      fixture.componentInstance.saveRule();
      fixture.detectChanges();
      controller.expectNone((r) => r.method === 'POST' && /\/fronteira\/regras$/.test(r.url));
      expect(fixture.nativeElement.querySelector('app-modal .chips-input__error')?.textContent).toContain('4 dígitos');
      expect(fixture.componentInstance.filtersOpen()).toBeTrue();
      expect((fixture.nativeElement.querySelector('app-modal details.rf-collapsible:nth-of-type(1)') as HTMLDetailsElement)?.open).toBeTrue();
    });

    it('CFOP pendente repetido: nao envia, mostra erro e abre "Onde vale"', async () => {
      const fixture = open((c) => { c.newRule('FORMULA'); c.updateForm({ cfops: ['6102'] }); });
      await fixture.whenStable();
      fixture.detectChanges();
      type(fixture, fixture.nativeElement.querySelector('app-modal app-chips-input input'), '6102');
      fixture.componentInstance.saveRule();
      fixture.detectChanges();
      controller.expectNone((r) => r.method === 'POST' && /\/fronteira\/regras$/.test(r.url));
      expect(fixture.nativeElement.querySelector('app-modal .chips-input__error')?.textContent).toContain('já está');
      expect(fixture.componentInstance.filtersOpen()).toBeTrue();
    });

    it('CFOP pendente com 20 ja preenchidos: nao envia, mostra o limite e abre "Onde vale"', async () => {
      const twenty = Array.from({ length: 20 }, (_, n) => String(1000 + n));
      const fixture = open((c) => { c.newRule('FORMULA'); c.updateForm({ cfops: twenty }); });
      await fixture.whenStable();
      fixture.detectChanges();
      type(fixture, fixture.nativeElement.querySelector('app-modal app-chips-input input'), '6102');
      fixture.componentInstance.saveRule();
      fixture.detectChanges();
      controller.expectNone((r) => r.method === 'POST' && /\/fronteira\/regras$/.test(r.url));
      expect(fixture.nativeElement.querySelector('app-modal .chips-input__error')?.textContent).toContain('Limite de 20');
      expect(fixture.componentInstance.filtersOpen()).toBeTrue();
    });

    it('Ver itens tambem confirma o CFOP pendente antes de buscar', async () => {
      const fixture = open((c) => c.newRule('FORMULA'));
      await fixture.whenStable();
      fixture.detectChanges();
      type(fixture, fixture.nativeElement.querySelector('app-modal app-chips-input input'), '2102');
      fixture.componentInstance.searchRuleItems();
      const req = controller.expectOne((r) => r.method === 'POST' && r.url.endsWith('/fronteira/regras/itens'));
      expect(req.request.body.cfops).toEqual(['2102']);
    });

    it('editar sem mexer reenvia todos os valores originais', async () => {
      const rule = {
        id: 'r1', companyId: 'c1', kind: 'FORMULA', enabled: true, reviewed: true, descricao: 'D', ncm: '8504', cest: '2100100',
        codigoProduto: '11351', cnpjFornecedor: '11444777000161', cfops: ['2102', '6102'], formula: 'partida * interna', aplicaEm: 'ST_MVA',
        fundamento: 'F', link: 'L', validFrom: '2026-01-01', validUntil: '2026-12-31',
      } as any;
      const fixture = open((c) => c.editRule(rule));
      await fixture.whenStable();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      const body = save(fixture, 'PUT').request.body;
      const { id, enabled, reviewed, ...expected } = rule;
      expect(body).toEqual(jasmine.objectContaining(expected));
    });

    it('usar formula propria do item: produto e aplicaEm chegam no corpo', async () => {
      const fixture = open((c) => c.formulaFromItem({ numeroItem: 1, codigo: '11351', descricao: 'Produto X', tratamento: 'ST' } as any));
      await fixture.whenStable();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      const body = save(fixture, 'POST').request.body;
      expect(body.codigoProduto).toBe('11351');
      expect(body.descricao).toBe('Fórmula para Produto X');
      expect(body.aplicaEm).toBe('ST');
    });
  });
  it('ajuste manual: selo na linha, card "Ajustes manuais" e sem botão Ajustar para quem não edita regra', () => {
    const fixture = create(null);
    fixture.componentInstance.form.controls.company.setValue(company);
    const adjusted = line(1, 'COBROU_A_MAIS', 1000, ['6102']);
    adjusted.calculo = { valor: 0, minimo: 0, maximo: 0, conferido: true, semRegra: false, itens: [{ numeroItem: 1 } as never],
      valorCalculado: 550, ajustado: true, itensAjustados: 0, selo: 'Zerado manualmente', calculoMudou: true,
      ajuste: { id: 'a1', versao: 0, nivel: 'NOTA', numeroItem: null, modo: 'ZERAR', valorAjustado: 0, valorCalculadoNoAjuste: 550, valorCalculadoAtual: 560,
        calculoMudou: true, selo: 'Zerado manualmente', motivo: 'Benefício fiscal (fictício)', criadoPor: 'A', criadoEm: '', ajustadoPor: 'A', ajustadoEm: '' } };
    const zero = { notas: 0, itens: 0, icmsCalculadoOriginal: 0, icmsAjustado: 0, diferenca: 0, calculoMudou: 0 };
    const base = report(null);
    load(fixture, { ...base, lines: [adjusted], ajustes: { linhas: { notas: 1, itens: 0, icmsCalculadoOriginal: 560, icmsAjustado: 0, diferenca: -560, calculoMudou: 1 }, semCobranca: zero } });
    const el: HTMLElement = fixture.nativeElement;
    const text = (el.textContent ?? '').replace(/\u00a0/g, ' ');
    expect(el.querySelector('.state-badge.adj')?.textContent).toContain('Zerado manualmente');
    expect(text).toContain('Ajustes manuais');
    expect(text).toContain('1 nota(s) · cálculo R$ 560,00 → ajustado R$ 0,00 (−R$ 560,00)');
    expect(text).toContain('1 ajuste(s) com cálculo alterado');
    expect(el.querySelector('app-button[tooltip="Ajustar ICMS"], app-button[tooltip="Editar ajuste de ICMS"]')).toBeNull();
  });
});
