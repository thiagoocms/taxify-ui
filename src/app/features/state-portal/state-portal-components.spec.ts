import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, ParamMap, Router } from '@angular/router';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { ToastrService } from 'ngx-toastr';
import { BehaviorSubject } from 'rxjs';
import { environment } from '../../../environments/environment';
import { StatePortalCoverageResponseDTO, StatePortalImportResultDTO } from '../../core/models/state-portal.model';
import { AuthService } from '../../core/services/auth.service';
import { CoverageListComponent } from './coverage/coverage-list.component';
import { ImportUploadComponent } from './import/import-upload.component';

// Dados fictícios (seção 11 da spec).
const COVERAGE: StatePortalCoverageResponseDTO = {
  summary: { STALE: 1, NOT_LINKED: 1 },
  content: [
    {
      companyId: 'alfa', companyName: 'Empresa Alfa Ltda', companyDocument: '12345678000195', stateRegistration: '0123456-78', status: 'STALE',
      models: [
        {
          model: '55', status: 'STALE', coveredFrom: '2026-11-01', coveredUntil: '2026-11-24', daysWithoutImport: 10,
          lastImportAt: '2026-11-25T10:02:00-03:00', documents: 230, lastOutboundAnySourceAt: null, pendingDays: 2,
        },
      ],
    },
    { companyId: 'delta', companyName: 'Delta Comércio Ltda', companyDocument: '11444777000161', stateRegistration: null, status: 'NOT_LINKED', models: [] },
  ],
  page: 0, size: 50, totalElements: 2,
  collector: { lastImportAt: '2026-12-01T08:00:00-03:00', stale: true, staleHours: 24, mode: 'NORMAL', catchUp: null },
};

const base = `${environment.apiUrl}/integrations/state-portal`;

function setup(params: Record<string, string> = {}) {
  const queryParams = new BehaviorSubject<ParamMap>(convertToParamMap(params));
  const toastr = jasmine.createSpyObj('ToastrService', ['success', 'warning', 'info']);
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: ToastrService, useValue: toastr },
      { provide: AuthService, useValue: { isAdmin: true, can: () => true, isAuthenticated: () => true } },
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: queryParams.value }, queryParamMap: queryParams } },
    ],
  });
  TestBed.inject(FaIconLibrary).addIconPacks(fas);
  const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
  return { controller: TestBed.inject(HttpTestingController), navigate, toastr };
}

describe('CoverageListComponent (cobertura das saídas PE)', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('lista com IE, importado até, dias pendentes, "Não vinculada" e a faixa de 24 h', () => {
    const { controller } = setup({ situacao: 'STALE' });
    const fixture = TestBed.createComponent(CoverageListComponent);
    fixture.detectChanges();
    const req = controller.expectOne((r) => r.url === `${base}/coverage`);
    expect(req.request.params.get('status')).toBe('STALE');
    req.flush(COVERAGE);
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('0123456-78');
    expect(text).toContain('importado até 24/11/2026 · 10 dias sem importar · 2 dias pendentes');
    expect(text).toContain('Não vinculada');
    expect(text).toContain('Vincule a empresa ao contador no e-Fisco.');
    expect(text).toContain('Saídas de PE sem importar há');
    expect(text).toContain('12.345.678/0001-95');
  });

  it('chip da situação vai para a URL e volta à primeira página', () => {
    const { controller, navigate } = setup({ page: '2' });
    const fixture = TestBed.createComponent(CoverageListComponent);
    fixture.detectChanges();
    controller.expectOne((r) => r.url === `${base}/coverage`).flush(COVERAGE);
    fixture.componentInstance.toggleStatus('NEVER_IMPORTED');
    const [, extras] = navigate.calls.mostRecent().args as unknown as [unknown, { queryParams: Record<string, unknown> }];
    expect(extras.queryParams['situacao']).toBe('NEVER_IMPORTED');
    expect(extras.queryParams['page']).toBeNull();
  });

  it('página fora do intervalo diz a verdade (não "nenhuma empresa")', () => {
    const { controller } = setup({ page: '5' });
    const fixture = TestBed.createComponent(CoverageListComponent);
    fixture.detectChanges();
    controller.expectOne((r) => r.url === `${base}/coverage`).flush({ ...COVERAGE, content: [], page: 5 });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Esta página não existe mais');
  });

  it('erro com "Tentar de novo" e funcionalidade desligada (404) com texto próprio', () => {
    const { controller } = setup();
    const fixture = TestBed.createComponent(CoverageListComponent);
    fixture.detectChanges();
    controller.expectOne((r) => r.url === `${base}/coverage`).flush({ message: 'Falha ao montar a cobertura.' }, { status: 500, statusText: 'x' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Falha ao montar a cobertura.');
    fixture.componentInstance.load();
    controller
      .expectOne((r) => r.url === `${base}/coverage`)
      .flush({ code: 'error.stateportal.disabled' }, { status: 404, statusText: 'x' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Importação do portal estadual desligada');
  });
});

describe('ImportUploadComponent (importar ZIP do e-Fisco)', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  const RESULT: StatePortalImportResultDTO = {
    importId: 'i1', files: 2,
    totals: {
      xmlRead: 79, stored: 25, alreadyPresent: 0, events: 0, ignoredCteAuthorized: 25, ignoredPassageRecord: 4, unsupported: 0,
      parseErrors: 0, notNfe: 0, inactive: 0, notInPlan: 0, notInPortfolio: 0, notRegistered: 25, ufMismatch: 0,
    },
    companies: [{ companyId: 'alfa', companyName: 'Empresa Alfa Ltda', model: '55', stored: 25, alreadyPresent: 0, coveredUntil: '2026-12-01' }],
    rejections: [{ fileName: 'downloadNotas_20261203.zip/abc.xml', code: 'error.fiscalXml.import.parse' }],
  };

  it('aceita só ZIP/XML, sem repetir, e mostra o resumo por empresa e as rejeições', () => {
    const { controller } = setup();
    const fixture = TestBed.createComponent(ImportUploadComponent);
    const component = fixture.componentInstance;
    const zip = new File(['PK'], 'downloadNotas_20261201.zip');
    component.add([zip, new File(['x'], 'planilha.xlsx'), zip, new File(['<x/>'], 'nota.xml')]);
    expect(component.files().length).toBe(2);
    expect(component.refused()).toEqual(['planilha.xlsx']);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Importar 2 arquivos');

    const emitted: StatePortalImportResultDTO[] = [];
    component.imported.subscribe((result) => emitted.push(result));
    component.upload();
    const req = controller.expectOne(`${base}/PE/imports`);
    expect((req.request.body as FormData).getAll('files').length).toBe(2);
    req.flush(RESULT);
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('79 XMLs lidos em 2 arquivos');
    expect(text).toContain('Empresa Alfa Ltda');
    expect(text).toContain('01/12/2026');
    expect(text).toContain('1 arquivo recusado');
    expect(emitted.length).toBe(1);
    expect(component.files().length).toBe(0);
  });

  it('erro de limite mostra o limite do corpo, sem fixar valor na tela', () => {
    const { controller } = setup();
    const fixture = TestBed.createComponent(ImportUploadComponent);
    const component = fixture.componentInstance;
    component.add([new File(['PK'], 'a.zip')]);
    component.upload();
    controller
      .expectOne(`${base}/PE/imports`)
      .flush({ code: 'error.stateportal.import.too.many.files', maxFiles: 50 }, { status: 400, statusText: 'x' });
    fixture.detectChanges();
    expect(component.error()).toBe('Envie no máximo 50 arquivos por vez.');
    expect(component.files().length).toBe(1); // a lista continua para o Fiscal dividir
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain('50 arquivos');
  });
});
