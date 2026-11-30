import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, ParamMap, Router } from '@angular/router';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { BehaviorSubject } from 'rxjs';
import { environment } from '../../../environments/environment';
import { BoardDTO } from '../../core/models/month-closing.model';
import { WorkContextService } from '../../core/services/work-context.service';
import { MonthClosingBoardComponent } from './month-closing-board.component';

// Dados fictícios (CNPJ 11.222.333/0001-81).
function board(content: BoardDTO['content'], extra: Partial<BoardDTO> = {}): BoardDTO {
  return {
    competence: '2026-11',
    holidaysLoaded: true,
    summary: { companies: content.length, overdue: 1, dueSoon: 2, pending: 3, done: 4, notApplicable: 0, noDeadline: 0, paidAtSource: 0 },
    page: 0,
    size: 20,
    totalElements: content.length,
    content,
    ...extra,
  };
}

const ROW: BoardDTO['content'][number] = {
  companyId: 'c1', name: 'Empresa Exemplo Ltda', document: '11222333000181', taxRegime: 'SIMPLES_NACIONAL', alerts: ['RBT12_PROPORTIONAL'],
  closingStatus: 'OPEN', estimatedTotalTaxes: '2966.25',
  obligations: [
    { code: 'PGDAS_D', name: 'PGDAS-D', kind: 'DECLARATION', dueDate: '2026-12-21', status: 'OVERDUE', amount: null, markedBy: null, markedAt: null, version: null },
  ],
};

describe('MonthClosingBoardComponent', () => {
  let fixture: ComponentFixture<MonthClosingBoardComponent>;
  let controller: HttpTestingController;
  let navigate: jasmine.Spy;
  const base = `${environment.apiUrl}/fiscal/month-closing`;

  function setup(params: Record<string, string> = {}): void {
    TestBed.configureTestingModule({
      imports: [MonthClosingBoardComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: WorkContextService, useValue: { initMonth: (month: string | null, fallback: string) => ({ month: month ?? fallback, notice: null }), rememberPeriod: () => undefined } },
        { provide: ActivatedRoute, useValue: { snapshot: { data: {} }, queryParamMap: new BehaviorSubject<ParamMap>(convertToParamMap(params)) } },
      ],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    controller = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(MonthClosingBoardComponent);
    fixture.detectChanges();
    // O catálogo (filtro de obrigação) vem junto; sem ele só some a lista do filtro.
    controller.expectOne(`${environment.apiUrl}/obligation-types`).flush([{ code: 'PGDAS_D', name: 'PGDAS-D' }]);
  }

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  afterEach(() => controller.verify());

  it('restaura mês e filtros da URL (página da API em 0) e mostra os avisos fixos, a linha e a situação com texto', () => {
    setup({ mes: '2026-11', situacao: 'OVERDUE,DUE_SOON', regime: 'SIMPLES_NACIONAL', page: '0' });
    const req = controller.expectOne((r) => r.url === base);
    expect(req.request.params.get('competence')).toBe('2026-11');
    expect(req.request.params.get('status')).toBe('OVERDUE,DUE_SOON');
    expect(req.request.params.get('regime')).toBe('SIMPLES_NACIONAL');
    req.flush(board([ROW]));
    fixture.detectChanges();
    expect(text()).toContain('Os prazos são apoio; confira no portal oficial.');
    expect(text()).toContain('prévia');
    expect(text()).toContain('Empresa Exemplo Ltda');
    expect(text()).toContain('11.222.333/0001-81');
    expect(text()).toContain('21/12/2026');
    expect(text()).toContain('Vencida'); // texto, nunca só a cor
    expect(text()).toMatch(/R\$\s2\.966,25/);
    expect(text()).not.toContain('Feriados não cadastrados');
  });

  it('feriados não carregados: avisa que o prazo considera só fim de semana', () => {
    setup();
    controller.expectOne((r) => r.url === base).flush(board([ROW], { holidaysLoaded: false }));
    fixture.detectChanges();
    expect(text()).toContain('o prazo considera só fim de semana');
  });

  it('funcionalidade desligada (404): explica sem quebrar', () => {
    setup();
    controller.expectOne((r) => r.url === base).flush({ code: 'error.feature.not.available' }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();
    expect(text()).toContain('Fechamento do mês não está disponível');
  });

  it('erro: mensagem da API e "Tentar de novo" que busca de novo', () => {
    setup();
    controller.expectOne((r) => r.url === base).flush({ code: 'x', message: 'Falha de teste' }, { status: 500, statusText: 'erro' });
    fixture.detectChanges();
    expect(text()).toContain('Não foi possível abrir o fechamento');
    expect(text()).toContain('Falha de teste');
    fixture.componentInstance.load();
    controller.expectOne((r) => r.url === base).flush(board([ROW]));
  });

  it('vazio com filtro diz que é o filtro, não que não há empresas', () => {
    setup({ situacao: 'DONE' });
    controller.expectOne((r) => r.url === base).flush(board([]));
    fixture.detectChanges();
    expect(text()).toContain('Nenhuma empresa com esses filtros');
    expect(text()).not.toContain('Nenhuma empresa para este mês');
  });

  it('página da URL além do total volta para a última válida', () => {
    setup({ page: '7' });
    controller.expectOne((r) => r.url === base).flush(board([ROW], { totalElements: 25, size: 20 }));
    expect(navigate).toHaveBeenCalled();
    expect(navigate.calls.mostRecent().args[1].queryParams.page).toBe(1);
  });

  it('cartão do resumo liga o filtro de situação na URL e volta para a página 0', () => {
    setup({ page: '1' });
    controller.expectOne((r) => r.url === base).flush(board([ROW], { totalElements: 45 }));
    fixture.componentInstance.toggleStatus('OVERDUE');
    const args = navigate.calls.mostRecent().args[1];
    expect(args.queryParams.situacao).toBe('OVERDUE');
    expect(args.queryParams.page).toBeNull();
  });
});
