import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { ToastrService } from 'ngx-toastr';
import { environment } from '../../../../environments/environment';
import { CompanyDTO } from '../../../core/models/company.model';
import { AuthService } from '../../../core/services/auth.service';
import { rejectionLabel, rejectionsTitle, XmlImportModalComponent } from './xml-import-modal.component';

const company = { id: 'c1', name: 'Comércio Teste Ltda', documentNumber: '11222333000181' } as CompanyDTO;

describe('rejeições do upload (pure)', () => {
  it('motivos em pt; code desconhecido aparece como veio', () => {
    expect(rejectionLabel('COMPANY_NOT_IN_DOCUMENT')).toContain('não participa');
    expect(rejectionLabel('UNSUPPORTED_TYPE')).toContain('não suportado');
    expect(rejectionLabel('MISSING_ACCESS_KEY')).toContain('44 dígitos');
    expect(rejectionLabel('NOVO_MOTIVO')).toBe('NOVO_MOTIVO');
  });

  it('título no singular e no plural', () => {
    expect(rejectionsTitle(1)).toBe('1 arquivo recusado');
    expect(rejectionsTitle(3)).toBe('3 arquivos recusados');
  });
});

describe('XmlImportModalComponent (F-NSU-04)', () => {
  let controller: HttpTestingController;

  function create() {
    TestBed.configureTestingModule({
      imports: [XmlImportModalComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToastrService, useValue: jasmine.createSpyObj('ToastrService', ['success', 'warning', 'error']) },
        { provide: AuthService, useValue: { can: () => true, isAuthenticated: () => true } },
      ],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    controller = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(XmlImportModalComponent);
    fixture.componentRef.setInput('company', company);
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    return fixture;
  }

  afterEach(() => controller.verify());

  it('diz "NF-e, NFC-e ou CT-e" e mostra as recusas com o motivo em pt, sem esconder o que foi importado', () => {
    const fixture = create();
    const imported: unknown[] = [];
    fixture.componentInstance.imported.subscribe((e) => imported.push(e));
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('NF-e, NFC-e ou CT-e');

    fixture.componentInstance.file.set(new File(['<x/>'], 'pacote.zip'));
    fixture.componentInstance.importar();
    const req = controller.expectOne(`${environment.apiUrl}/integrations/xmls/importar?companyId=c1`);
    req.flush({
      totalItemsFromSieg: 0,
      totalXmlsCounted: 5,
      totalPersistedNew: 2,
      totalDuplicatedSkipped: 1,
      totalParseErrors: 2,
      rejections: [
        { fileName: 'cte-67.xml', reason: 'UNSUPPORTED_TYPE' },
        { fileName: 'pasta/nfce-sem-chave.xml', reason: 'MISSING_ACCESS_KEY' },
      ],
    });
    fixture.detectChanges();
    expect(el.textContent).toContain('2 arquivos recusados');
    expect(el.textContent).toContain('cte-67.xml');
    expect(el.textContent).toContain('Tipo de documento não suportado');
    expect(el.textContent).toContain('pasta/nfce-sem-chave.xml');
    expect(el.textContent).toContain('NFC-e sem chave de acesso de 44 dígitos');
    expect(el.querySelector('.import-result .ok strong')?.textContent).toBe('2');
    expect(imported.length).toBe(1);
  });

  it('sem `rejections` (backend antigo) não mostra a caixa de recusas', () => {
    const fixture = create();
    fixture.componentInstance.file.set(new File(['<x/>'], 'a.xml'));
    fixture.componentInstance.importar();
    controller.expectOne(`${environment.apiUrl}/integrations/xmls/importar?companyId=c1`).flush({ totalXmlsCounted: 1, totalPersistedNew: 1, totalParseErrors: 0 });
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('.rejections')).toBeNull();
  });
});
