import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { ToastrService } from 'ngx-toastr';
import { BehaviorSubject } from 'rxjs';
import { environment } from '../../../environments/environment';
import { SheetDTO } from '../../core/models/month-closing.model';
import { AuthService } from '../../core/services/auth.service';
import { WorkContextService } from '../../core/services/work-context.service';
import { MonthClosingSheetComponent } from './month-closing-sheet.component';

// Dados fictícios (CNPJ 11.222.333/0001-81).
const SHEET: SheetDTO = {
  competence: '2026-11', holidaysLoaded: false, holidaysWarning: 'Feriados de 2026 não cadastrados: o prazo considera só fim de semana.',
  companyId: 'c1', name: 'Empresa Exemplo Ltda', document: '11222333000181', taxRegime: 'SIMPLES_NACIONAL', alerts: [], closingStatus: 'OPEN',
  estimatedTotalTaxes: '2966.25',
  obligations: [
    { code: 'PGDAS_D', name: 'PGDAS-D', kind: 'DECLARATION', dueDate: '2026-12-21', status: 'DONE', amount: '1983.75', markedBy: 'fiscal.exemplo',
      markedAt: '2026-12-14T10:15:00-03:00', version: 3, sourceReference: 'Res. CGSN 140/2018, arts. 38 e 40', sourceUrl: null, revenueCode: null,
      dueRuleText: 'Dia 20 do mês seguinte; dia não útil: próximo dia útil', doneAt: '2026-11-10', notes: 'guia paga' },
  ],
  blocks: {
    simples: {
      origin: 'ASSESSMENT', label: 'Prévia do PGDAS-D/DAS (pelas notas)',
      lines: [{ description: 'DAS - Anexo I', base: '15000.00', rate: '13.2250', amount: '1983.75', memo: 'Revenda de mercadorias, 3ª faixa.', dueDate: null }],
      warnings: ['Prévia pelas notas. Não considera ST/monofásico, fator R, NFS-e na receita e receita sem nota.'],
    },
    retentions: null,
    presumido: null,
    fronteira: {
      origin: 'EFISCO_EXTRACT', label: 'DAE da Fronteira (ICMS antecipado - PE)',
      lines: [{ description: 'ICMS a recolher (extrato do e-Fisco)', amount: '500.00', memo: 'Extrato 0001, vencimento 28/12/2026.', dueDate: '2026-12-28' }],
      warnings: [],
    },
  },
};

describe('MonthClosingSheetComponent', () => {
  let fixture: ComponentFixture<MonthClosingSheetComponent>;
  let controller: HttpTestingController;
  let toastr: jasmine.SpyObj<ToastrService>;
  const url = `${environment.apiUrl}/fiscal/month-closing/c1`;

  function setup(canClose = true): void {
    toastr = jasmine.createSpyObj('ToastrService', ['success', 'warning', 'error']);
    TestBed.configureTestingModule({
      imports: [MonthClosingSheetComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ToastrService, useValue: toastr },
        { provide: AuthService, useValue: { isAdmin: false, isAuthenticated: () => true, can: (p: string) => p !== 'TAX_ASSESSMENT_CLOSE' || canClose } },
        { provide: WorkContextService, useValue: { initMonth: (month: string | null, fallback: string) => ({ month: month ?? fallback, notice: null }), rememberPeriod: () => undefined } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: convertToParamMap({ companyId: 'c1' }), queryParamMap: convertToParamMap({ mes: '2026-11' }) },
            paramMap: new BehaviorSubject(convertToParamMap({ companyId: 'c1' })),
            queryParamMap: new BehaviorSubject(convertToParamMap({ mes: '2026-11' })),
          },
        },
      ],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    controller = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(MonthClosingSheetComponent);
    fixture.detectChanges();
  }

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const request = () => controller.expectOne((r) => r.url === url);

  afterEach(() => controller.verify());

  it('mostra obrigação com prazo, fonte e regra, os blocos com a memória e os avisos fixos', () => {
    setup();
    const req = request();
    expect(req.request.params.get('competence')).toBe('2026-11');
    req.flush(SHEET);
    fixture.detectChanges();
    const content = text();
    expect(content).toContain('Os prazos são apoio; confira no portal oficial.');
    expect(content).toContain('Feriados de 2026 não cadastrados: o prazo considera só fim de semana.');
    expect(content).toContain('Res. CGSN 140/2018, arts. 38 e 40');
    expect(content).toContain('Dia 20 do mês seguinte');
    expect(content).toContain('Feita');
    expect(content).toContain('Prévia');
    expect(content).toContain('Prévia pelas notas. Não considera ST/monofásico');
    expect(content).toContain('Memória de cálculo');
    expect(content).toContain('Revenda de mercadorias, 3ª faixa.');
    expect(content).toMatch(/R\$\s1\.983,75/);
    expect(content).toContain('13,225%');
    expect(content).toContain('Fronteira PE');
    expect(content).not.toContain('Retenções a recolher'); // bloco nulo = não se aplica
    expect(content).not.toContain('IRPJ');
  });

  it('sem permissão de fechar não mostra o botão de marcar', () => {
    setup(false);
    request().flush(SHEET);
    fixture.detectChanges();
    expect(text()).not.toContain('Alterar marcação');
  });

  it('404 de funcionalidade desligada: explica, sem quebrar', () => {
    setup();
    request().flush({ code: 'error.feature.not.available' }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();
    expect(text()).toContain('Fechamento do mês não está disponível');
  });

  it('empresa fora da carteira (404): mostra a mensagem e oferece tentar de novo', () => {
    setup();
    request().flush({ code: 'error.Company.not.found', message: 'Empresa não encontrada.' }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();
    expect(text()).toContain('Empresa não encontrada.');
    expect(text()).toContain('Tentar de novo');
  });

  it('409 ao marcar: avisa, não grava e relê a ficha', () => {
    setup();
    request().flush(SHEET);
    fixture.detectChanges();
    fixture.componentInstance.openMark(SHEET.obligations[0]);
    fixture.detectChanges();
    const button = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find((b) => b.textContent?.includes('Salvar'));
    expect(button).toBeTruthy();
    button!.click();
    const put = controller.expectOne((r) => r.url === `${url}/obligations/PGDAS_D`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body.version).toBe(3);
    expect(put.request.params.get('competence')).toBe('2026-11');
    put.flush({ code: 'error.obligation.conflict', message: 'A obrigação foi alterada por outra pessoa.', currentVersion: 4 }, { status: 409, statusText: 'Conflict' });
    expect(toastr.warning).toHaveBeenCalledWith('A obrigação foi alterada por outra pessoa.', 'Obrigação alterada');
    expect(fixture.componentInstance.marking()).toBeNull();
    request().flush({ ...SHEET, obligations: [{ ...SHEET.obligations[0], version: 4 }] }); // relida
  });
});
