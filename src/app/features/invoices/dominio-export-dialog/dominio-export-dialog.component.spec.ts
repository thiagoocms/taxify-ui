import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { ToastrService } from 'ngx-toastr';
import { DominioPreview } from '../../../core/models/dominio-export.model';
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

  function create(): HttpTestingController {
    toastr = jasmine.createSpyObj('ToastrService', ['success', 'warning', 'error']);
    TestBed.configureTestingModule({
      imports: [DominioExportDialogComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), { provide: ToastrService, useValue: toastr }],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    http = TestBed.inject(HttpTestingController);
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

  afterEach(() => http.match(() => true));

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
});
