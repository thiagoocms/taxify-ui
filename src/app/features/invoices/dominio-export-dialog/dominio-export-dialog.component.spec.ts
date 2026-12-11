import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { ToastrService } from 'ngx-toastr';
import { DominioExportService } from '../../../core/services/dominio-export.service';
import { DominioPreview, DominioSettings, DominioXmlPreview } from '../../../core/models/dominio-export.model';
import { DominioExportDialogComponent } from './dominio-export-dialog.component';

const preview = (over: Partial<DominioPreview> = {}): DominioPreview => ({
  companyId: 'c1',
  periodStart: '2026-11-01',
  periodEnd: '2026-11-30',
  notesInFilter: 10,
  exportableNotes: 6,
  exportableItems: 14,
  excludedByReason: [{ reason: 'SEM_REGRA', notes: 3 }, { reason: 'CANCELADA', notes: 1 }],
  cfops: [
    { cfop: '1102', notes: 4, items: 9, productsAmount: '1234.50', accumulatorCode: '30', accumulatorScope: 'FIRM' },
    { cfop: '1556', notes: 2, items: 5, productsAmount: '10', accumulatorCode: null, accumulatorScope: null },
  ],
  productsWithoutRule: [{ productCode: 'PARAF-8', description: 'Parafuso', supplierDocument: '11444777000161', supplierCfop: '6102', occurrences: 2 }],
  productsWithoutRuleTotal: 5,
  productsWithInvalidRule: [],
  warnings: [{ code: 'NOTA_DIVIDIDA_EM_CFOPS', notes: 2 }],
  limit: 5000,
  ...over,
});

describe('DominioExportDialogComponent', () => {
  let fixture: ComponentFixture<DominioExportDialogComponent>;
  let http: HttpTestingController;
  let toastr: jasmine.SpyObj<ToastrService>;

  let pendingSettings: DominioSettings | null = null;

  function create(): HttpTestingController {
    toastr = jasmine.createSpyObj('ToastrService', ['success', 'warning', 'error']);
    TestBed.configureTestingModule({
      imports: [DominioExportDialogComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), { provide: ToastrService, useValue: toastr }],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    http = TestBed.inject(HttpTestingController);
    if (pendingSettings) (TestBed.inject(DominioExportService) as unknown as { settingsSignal: { set(v: DominioSettings): void } }).settingsSignal.set(pendingSettings);
    fixture = TestBed.createComponent(DominioExportDialogComponent);
    fixture.componentRef.setInput('filter', { companyId: 'c1', dataEmissaoInicio: '2026-11-01', dataEmissaoFim: '2026-11-30', documentTypes: ['NFE'] });
    fixture.componentRef.setInput('companyName', 'Empresa Exemplo');
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    return http;
  }

  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const exportButton = (): HTMLButtonElement | undefined =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('app-button button')).find((b) =>
      b.textContent?.includes('Exportar'),
    ) as HTMLButtonElement | undefined;

  const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 30));

  afterEach(() => {
    pendingSettings = null;
    http.match(() => true);
  });

  it('abre pedindo a prévia (sem divergentes) e mostra contagens, CFOPs e motivos', () => {
    create();
    const req = http.expectOne((r) => r.url.endsWith('/dominio-exports/preview'));
    expect(req.request.body.includeDivergent).toBeFalse();
    expect('documentTypes' in req.request.body).toBeFalse();
    req.flush(preview());
    fixture.detectChanges();
    const t = text();
    expect(t).toContain('Vão para o arquivo');
    expect(t).toContain('Sem acumulador');
    expect(t).toContain('R$ 1.234,50');
    expect(t).toContain('Produto sem regra fiscal cadastrada');
    expect(t).toContain('PARAF-8');
    expect(t).toContain('Mostrando 1 de 5 produtos');
    expect(t).toContain('em mais de um CFOP');
    expect(t).toContain('01/11/2026 a 30/11/2026');
  });

  it('marcar divergentes refaz a prévia com includeDivergent', () => {
    create();
    http.expectOne((r) => r.url.endsWith('/preview')).flush(preview());
    fixture.detectChanges();
    const box = (fixture.nativeElement as HTMLElement).querySelector('input[type=checkbox]') as HTMLInputElement;
    box.checked = true;
    box.dispatchEvent(new Event('change'));
    const again = http.expectOne((r) => r.url.endsWith('/preview'));
    expect(again.request.body.includeDivergent).toBeTrue();
    again.flush(preview());
  });

  it('com 0 exportáveis o botão Exportar fica desabilitado', () => {
    create();
    http.expectOne((r) => r.url.endsWith('/preview')).flush(preview({ exportableNotes: 0, cfops: [] }));
    fixture.detectChanges();
    expect(exportButton()?.disabled).toBeTrue();
    expect(text()).toContain('Nenhuma nota pode ser exportada');
  });

  it('erro na prévia mostra a mensagem com "Tentar de novo"', async () => {
    create();
    http.expectOne((r) => r.url.endsWith('/preview')).flush({ code: 'error.dominioExport.filter.invalid', message: 'Período maior que 31 dias.' }, { status: 400, statusText: 'Bad Request' });
    await settle();
    fixture.detectChanges();
    expect(text()).toContain('Período maior que 31 dias.');
    expect(text()).toContain('Tentar de novo');
  });

  it('exportar baixa o ZIP, avisa as notas de fora e fecha', () => {
    create();
    spyOn(URL, 'createObjectURL').and.returnValue('blob:x');
    spyOn(URL, 'revokeObjectURL');
    http.expectOne((r) => r.url.endsWith('/preview')).flush(preview());
    fixture.detectChanges();
    let closed = false;
    fixture.componentInstance.closed.subscribe(() => (closed = true));
    exportButton()!.click();
    const exp = http.expectOne((r) => r.method === 'POST' && r.url.endsWith('/dominio-exports'));
    exp.flush(new Blob(['zip']), {
      headers: { 'Content-Disposition': 'attachment; filename="dominio-entradas.zip"', 'X-Export-Notes': '6', 'X-Export-Items': '14', 'X-Export-Excluded': '4' },
    });
    expect(toastr.warning).toHaveBeenCalled();
    expect(closed).toBeTrue();
  });

  it('erro da exportação em blob mostra a mensagem da API e mantém o diálogo', async () => {
    create();
    http.expectOne((r) => r.url.endsWith('/preview')).flush(preview());
    fixture.detectChanges();
    exportButton()!.click();
    http.expectOne((r) => r.method === 'POST' && r.url.endsWith('/dominio-exports')).flush(
      new Blob([JSON.stringify({ code: 'error.export.busy' })], { type: 'application/json' }),
      { status: 429, statusText: 'Too Many Requests' },
    );
    await settle();
    expect(toastr.warning).toHaveBeenCalledWith(jasmine.stringContaining('em andamento'), 'Não foi possível exportar');
    expect(fixture.componentInstance.exporting()).toBeFalse();
  });

  describe('formato XML', () => {
    const xmlPreview = (over: Partial<DominioXmlPreview> = {}): DominioXmlPreview => ({
      companyId: 'c1',
      periodStart: '2026-11-01',
      periodEnd: '2026-11-30',
      notesInFilter: 120,
      exportableNotes: 112,
      byVersion: { ORIGINAL: 90, RETIFICADA: 4, RETIFICADA_COM_ESPELHO: 18 },
      mirroredItems: 41,
      excludedByReason: [{ reason: 'CFOP_RETIFICADO_SAIDA', notes: 3 }],
      warnings: [{ code: 'ESPELHO_DIFERENTE_DO_FORNECEDOR', notes: 7, items: 9 }],
      mirrorSummary: [
        { supplierCfop: '6102', rectifiedCfop: '2556', mirrorCfop: '6556', sameAsSupplier: false, operationChanged: true, notes: 7, items: 9 },
        { supplierCfop: '5102', rectifiedCfop: '2102', mirrorCfop: '6102', sameAsSupplier: false, operationChanged: false, notes: 2, items: 3 },
        { supplierCfop: '6124', rectifiedCfop: '2124', mirrorCfop: '6124', sameAsSupplier: true, notes: 11, items: 32 },
      ],
      items: {
        content: [
          { documentId: 'd1', number: '9101', series: '1', issueDate: '2026-11-03', accessKey: null, supplierDocument: '11444777000161', supplierName: 'FORNECEDOR EXEMPLO LTDA', itemNumber: 1, productCode: 'KIT-01', description: 'KIT', supplierCfop: '6124', rectifiedCfop: '2124', mirrorCfop: '6124', sameAsSupplier: true, operationChanged: false, status: 'ESPELHO' },
          { documentId: 'd3', number: '9107', series: '1', issueDate: '2026-11-05', accessKey: null, supplierDocument: null, supplierName: null, itemNumber: 1, productCode: 'Y', description: null, supplierCfop: '5102', rectifiedCfop: '2102', mirrorCfop: '6102', sameAsSupplier: false, operationChanged: false, status: 'ESPELHO' },
          { documentId: 'd4', number: '9108', series: '1', issueDate: '2026-11-05', accessKey: null, supplierDocument: null, supplierName: null, itemNumber: 1, productCode: 'Z', description: null, supplierCfop: '6102', rectifiedCfop: '2556', mirrorCfop: '6556', sameAsSupplier: false, operationChanged: true, status: 'ESPELHO' },
          { documentId: 'd5', number: '9109', series: '1', issueDate: '2026-11-05', accessKey: null, supplierDocument: null, supplierName: null, itemNumber: 1, productCode: 'W', description: null, supplierCfop: '6102', rectifiedCfop: '2556', mirrorCfop: '6556', sameAsSupplier: false, status: 'ESPELHO' },
          { documentId: 'd2', number: '9106', series: '1', issueDate: '2026-11-04', accessKey: null, supplierDocument: null, supplierName: null, itemNumber: 1, productCode: 'X', description: null, supplierCfop: '6102', rectifiedCfop: '6405', mirrorCfop: null, sameAsSupplier: false, status: 'CFOP_RETIFICADO_SAIDA' },
        ],
        page: 0,
        size: 50,
        totalElements: 120,
      },
      limit: 5000,
      ...over,
    });
    const settings = (formats: ('XML_ESPELHO' | 'TXT')[]): DominioSettings => ({
      enabled: true,
      maxDocuments: 5000,
      accumulatorRequired: true,
      formats,
      defaultFormat: formats[0] ?? null,
      txtAvailable: formats.includes('TXT'),
      xmlMirrorAvailable: formats.includes('XML_ESPELHO'),
    });
    const withSettings = (formats: ('XML_ESPELHO' | 'TXT')[]): void => {
      pendingSettings = settings(formats);
    };
    const formatButtons = (): HTMLButtonElement[] =>
      Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.dom-formats button')) as HTMLButtonElement[];

    it('XML vem selecionado, com aviso fixo, cartões, CFOPs trocados e itens', () => {
      withSettings(['XML_ESPELHO', 'TXT']);
      create();
      const req = http.expectOne((r) => r.url.endsWith('/dominio-exports/xml/preview'));
      expect(req.request.body.page).toBe(0);
      expect(req.request.body.size).toBe(50);
      http.expectNone((r) => r.url.endsWith('/dominio-exports/preview'));
      req.flush(xmlPreview());
      fixture.detectChanges();
      const t = text();
      expect(formatButtons().map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
      expect(t).toContain('alterado para o Domínio');
      expect(t).toContain('90 originais · 4 retificadas · 18 com CFOP espelho');
      expect(t).toContain('diferente do fornecedor');
      expect(t).toContain('Retificada com CFOP de saída');
      expect(t).toContain('KIT-01');
      expect((fixture.nativeElement as HTMLElement).querySelectorAll('tbody .dom-diff').length).toBe(2);
      expect((fixture.nativeElement as HTMLElement).querySelectorAll('tbody .dom-note').length).toBeGreaterThan(0);
      expect(t).toContain('muda só estadual/interestadual');
      expect(t).toContain('11.444.777/0001-61');
      expect(t).toContain('03/11/2026');
      expect(t).toContain('9 item(ns) vão com um CFOP que o fornecedor não usou');
    });

    it('só um formato: sem seletor, mas o aviso fixo continua no XML', () => {
      withSettings(['XML_ESPELHO']);
      create();
      http.expectOne((r) => r.url.endsWith('/xml/preview')).flush(xmlPreview());
      fixture.detectChanges();
      expect(formatButtons().length).toBe(0);
      expect(text()).toContain('alterado para o Domínio');
    });

    it('trocar para TXT refaz a prévia do TXT e tira o aviso', () => {
      withSettings(['XML_ESPELHO', 'TXT']);
      create();
      http.expectOne((r) => r.url.endsWith('/xml/preview')).flush(xmlPreview());
      fixture.detectChanges();
      formatButtons()[1].click();
      http.expectOne((r) => r.url.endsWith('/dominio-exports/preview')).flush(preview());
      fixture.detectChanges();
      expect(text()).not.toContain('alterado para o Domínio');
      expect(text()).toContain('CFOPs que vão sair');
    });

    it('paginação pede a página seguinte a partir do índice 0', () => {
      withSettings(['XML_ESPELHO']);
      create();
      http.expectOne((r) => r.url.endsWith('/xml/preview')).flush(xmlPreview());
      fixture.detectChanges();
      fixture.componentInstance.changeXmlPage(1);
      const next = http.expectOne((r) => r.url.endsWith('/xml/preview'));
      expect(next.request.body.page).toBe(1);
      next.flush(xmlPreview());
    });

    it('exportar em XML usa /xml e o toast com CFOP espelho', () => {
      withSettings(['XML_ESPELHO']);
      create();
      spyOn(URL, 'createObjectURL').and.returnValue('blob:x');
      spyOn(URL, 'revokeObjectURL');
      http.expectOne((r) => r.url.endsWith('/xml/preview')).flush(xmlPreview());
      fixture.detectChanges();
      exportButton()!.click();
      http.expectOne((r) => r.method === 'POST' && r.url.endsWith('/dominio-exports/xml')).flush(new Blob(['zip']), {
        headers: { 'X-Export-Notes': '112', 'X-Export-Mirrored-Notes': '18', 'X-Export-Excluded': '0' },
      });
      expect(toastr.success).toHaveBeenCalledWith('112 XML(s) para o Domínio, 18 com CFOP espelho.');
    });

    it('0 exportáveis desabilita Exportar', () => {
      withSettings(['XML_ESPELHO']);
      create();
      http.expectOne((r) => r.url.endsWith('/xml/preview')).flush(xmlPreview({ exportableNotes: 0 }));
      fixture.detectChanges();
      expect(exportButton()?.disabled).toBeTrue();
    });

    for (const [status, code, message, expected] of [
      [404, 'error.dominioExport.xmlMirror.disabled', undefined, 'XML para o Domínio não disponível'],
      [422, 'error.dominioExport.nothing.exportable', 'Nada a exportar (API).', 'Nada a exportar (API).'],
      [429, 'error.export.busy', undefined, 'em andamento'],
    ] as const) {
      it(`erro ${status} da prévia XML mostra o texto`, async () => {
        withSettings(['XML_ESPELHO']);
        create();
        http.expectOne((r) => r.url.endsWith('/xml/preview')).flush({ code, message }, { status, statusText: 'x' });
        await settle();
        fixture.detectChanges();
        expect(text()).toContain(expected);
        expect(text()).toContain('Tentar de novo');
      });
    }
  });
});
