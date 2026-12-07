import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { ToastrService } from 'ngx-toastr';
import { DominioAccumulator } from '../../../core/models/dominio-export.model';
import { AuthService } from '../../../core/services/auth.service';
import { CompanyDominioAccumulatorsComponent } from './company-dominio-accumulators.component';

const rows: DominioAccumulator[] = [
  { id: 'a1', companyId: null, scope: 'FIRM', entryCfop: '1556', accumulatorCode: '12', effective: false },
  { id: 'a2', companyId: 'c1', scope: 'COMPANY', entryCfop: '1556', accumulatorCode: '15', effective: true },
];

describe('CompanyDominioAccumulatorsComponent', () => {
  let fixture: ComponentFixture<CompanyDominioAccumulatorsComponent>;
  let http: HttpTestingController;
  let toastr: jasmine.SpyObj<ToastrService>;

  function create(canManage = true, isAdmin = false): void {
    toastr = jasmine.createSpyObj('ToastrService', ['success', 'warning', 'error']);
    TestBed.configureTestingModule({
      imports: [CompanyDominioAccumulatorsComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToastrService, useValue: toastr },
        { provide: AuthService, useValue: { isAdmin, can: () => canManage, isAuthenticated: () => true } },
      ],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CompanyDominioAccumulatorsComponent);
    fixture.componentInstance.companyId = 'c1';
    fixture.detectChanges();
    fixture.componentInstance.toggle();
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/accumulators') && r.params.get('companyId') === 'c1').flush(rows);
    fixture.detectChanges();
  }

  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  afterEach(() => http.match(() => true));

  it('lista com escopo e quem está em uso', () => {
    create();
    expect(text()).toContain('Escritório');
    expect(text()).toContain('Empresa');
    expect(text()).toContain('Em uso');
    expect(text()).toContain('Substituído pela empresa');
  });

  it('só o admin vê "Todo o escritório" e edita as linhas do escritório', () => {
    create(true, false);
    expect(fixture.componentInstance.scopeOptions().map((o) => o.value)).toEqual(['COMPANY']);
    expect(fixture.componentInstance.canEditRow(rows[0])).toBeFalse();
    expect(fixture.componentInstance.canEditRow(rows[1])).toBeTrue();
    http.match(() => true);
    TestBed.resetTestingModule();
    create(true, true);
    expect(fixture.componentInstance.scopeOptions().map((o) => o.value)).toEqual(['COMPANY', 'FIRM']);
    expect(fixture.componentInstance.canEditRow(rows[0])).toBeTrue();
  });

  it('sem permissão de gerenciar não mostra o formulário nem as ações', () => {
    create(false);
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    expect(text()).not.toContain('Adicionar');
  });

  it('CFOP de saída não envia e marca o campo', () => {
    create();
    fixture.componentInstance.form.patchValue({ entryCfop: '5102', accumulatorCode: '30' });
    fixture.componentInstance.add();
    http.expectNone((r) => r.method === 'POST');
    expect(fixture.componentInstance.form.controls.entryCfop.errors?.['server']).toContain('começando com 1, 2 ou 3');
  });

  it('cria na empresa por padrão e no escritório com companyId nulo, recarregando a lista', () => {
    create();
    fixture.componentInstance.form.patchValue({ entryCfop: '1102', accumulatorCode: '30' });
    fixture.componentInstance.add();
    const post = http.expectOne((r) => r.method === 'POST');
    expect(post.request.body).toEqual({ companyId: 'c1', entryCfop: '1102', accumulatorCode: '30' });
    post.flush({});
    http.expectOne((r) => r.method === 'GET').flush(rows);

    fixture.componentInstance.form.patchValue({ entryCfop: '2102', accumulatorCode: '31', scope: 'FIRM' });
    fixture.componentInstance.add();
    expect(http.expectOne((r) => r.method === 'POST').request.body.companyId).toBeNull();
  });

  it('409 de duplicado mostra o texto e recarrega a lista', () => {
    create();
    fixture.componentInstance.form.patchValue({ entryCfop: '1556', accumulatorCode: '12' });
    fixture.componentInstance.add();
    http.expectOne((r) => r.method === 'POST').flush({ code: 'error.dominioExport.accumulator.duplicate' }, { status: 409, statusText: 'Conflict' });
    expect(toastr.warning).toHaveBeenCalledWith(jasmine.stringContaining('Já existe'), 'Não foi possível salvar');
    http.expectOne((r) => r.method === 'GET').flush(rows);
  });

  it('edita só o código', () => {
    create();
    fixture.componentInstance.startEdit(rows[1]);
    fixture.componentInstance.editCode.setValue('20');
    fixture.componentInstance.saveEdit(rows[1]);
    const put = http.expectOne((r) => r.method === 'PUT');
    expect(put.request.url).toContain('/accumulators/a2');
    expect(put.request.body).toEqual({ accumulatorCode: '20' });
    put.flush({});
    http.expectOne((r) => r.method === 'GET').flush(rows);
  });
});
