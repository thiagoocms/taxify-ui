import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { environment } from '../../../../environments/environment';
import { IbsCbsSimulationDTO } from '../../../core/models/ibs-cbs-simulation.model';
import { ReformFeaturesService } from '../../../core/services/reform-features.service';
import { IbsCbsCalculatorComponent } from './ibs-cbs-calculator.component';

// Dados fictícios (tabela de teste da seção 10 da spec).
const RATES = {
  years: [
    { year: 2026, status: 'LAW', cbsRate: 0.9, ibsStateRate: 0.1, ibsMunicipalRate: 0, generatesFindings: true, legalBasis: 'x', sourceUrl: null },
    { year: 2027, status: 'ESTIMATE', cbsRate: 8.8, ibsStateRate: 0.1, ibsMunicipalRate: 0, generatesFindings: false, legalBasis: null, sourceUrl: null },
  ],
  warnings: [],
};

const CALCULATED: IbsCbsSimulationDTO = {
  year: 2026,
  amount: 1000,
  classCode: '200010',
  ncm: null,
  operationDate: '2026-03-10',
  outcome: 'CALCULATED',
  reasons: [],
  resultType: 'OFFICIAL',
  rate: { year: 2026, status: 'LAW', cbsRate: 0.9, ibsStateRate: 0.1, ibsMunicipalRate: 0, legalBasis: 'LC 214/2025', sourceUrl: 'https://exemplo.test/ato' },
  classification: {
    situation: 'IN_FORCE', classCode: '200010', cst: '200', cstDescription: 'Teste: CST 200', description: 'Teste: redução A',
    validFrom: '2026-01-01', validTo: '2026-06-30', ibsReduction: 40, cbsReduction: 60, tableVersionLabel: 'TESTE v1',
    tablePublishedOn: '2026-01-01', tableSourceUrl: 'https://exemplo.test/tabela', tableSituation: 'OK',
  },
  ncmInfo: { situation: 'NOT_INFORMED', code: null, description: null, tableVersionLabel: null },
  taxes: [
    { tax: 'CBS', base: 1000, nominalRate: 0.9, reduction: 60, effectiveRate: 0.36, amount: 3.6 },
    { tax: 'IBS_STATE', base: 1000, nominalRate: 0.1, reduction: 40, effectiveRate: 0.06, amount: 0.6 },
    { tax: 'IBS_MUNICIPAL', base: 1000, nominalRate: 0, reduction: 40, effectiveRate: 0, amount: 0 },
  ],
  totals: { cbsAmount: 3.6, ibsStateAmount: 0.6, ibsMunicipalAmount: 0, ibsAmount: 0.6, totalAmount: 4.2 },
  calculationSteps: [
    { order: 1, label: 'Base de cálculo', formula: 'Valor informado', value: 'R$ 1.000,00' },
    { order: 2, label: 'CBS', formula: '1.000,00 × 0,9000% × (1 − 60,0000%) = 1.000,00 × 0,3600%', value: 'R$ 3,60' },
  ],
  warnings: [
    { code: 'TEST_YEAR', text: '2026 é ano de teste.' },
    { code: 'SIMULATION_ONLY', text: 'Simulação: não considera Imposto Seletivo.' },
  ],
  calculatedAt: '2026-11-28T10:15:00-03:00',
};

const ratesUrl = `${environment.apiUrl}/reform/ibs-cbs-rates`;
const simUrl = `${environment.apiUrl}/reform/ibs-cbs-simulations`;

describe('IbsCbsCalculatorComponent', () => {
  let fixture: ComponentFixture<IbsCbsCalculatorComponent>;
  let controller: HttpTestingController;
  let reload: jasmine.Spy;
  const root = () => fixture.nativeElement as HTMLElement;

  function type(id: string, text: string): void {
    const input = root().querySelector<HTMLInputElement>(`#${id}`)!;
    input.value = text;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function submit(): void {
    root().querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  function setup(): void {
    reload = jasmine.createSpy('reload');
    TestBed.configureTestingModule({
      imports: [IbsCbsCalculatorComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ReformFeaturesService, useValue: { reload } },
      ],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    controller = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(IbsCbsCalculatorComponent);
    fixture.detectChanges();
    controller.expectOne(ratesUrl).flush(RATES);
    fixture.detectChanges();
  }

  afterEach(() => controller.verify());

  it('anos vêm do cadastro, com o status', () => {
    setup();
    const labels = Array.from(root().querySelectorAll('#calc-year option')).map((o) => o.textContent?.trim());
    expect(labels).toEqual(['2026 (Lei)', '2027 (Estimativa)']);
  });

  it('sem código nenhum, não envia e marca os dois campos', () => {
    setup();
    type('calc-amount', '100000');
    submit();
    expect(root().textContent).toContain('Informe o cClassTrib ou o NCM.');
  });

  it('envia o valor como número, com a máscara de moeda e o código só em dígitos', () => {
    setup();
    type('calc-amount', '100000');
    expect((root().querySelector('#calc-amount') as HTMLInputElement).value).toBe('1.000,00');
    type('calc-ncm', '1006.30.21');
    submit();
    const req = controller.expectOne(simUrl);
    expect(req.request.method).toBe('POST');
    expect(req.request.body.amount).toBe(1000);
    expect(req.request.body.ncm).toBe('10063021');
    expect(req.request.body.classCode).toBeNull();
    expect(root().querySelector('app-loader')).not.toBeNull();
    req.flush(CALCULATED);
    fixture.detectChanges();
  });

  it('mostra selo, totais, tabela por tributo, memória e avisos como vieram', () => {
    setup();
    type('calc-amount', '100000');
    type('calc-class-code', '200010');
    submit();
    controller.expectOne(simUrl).flush(CALCULATED);
    fixture.detectChanges();
    const text = (root().textContent ?? '').replace(/ /g, ' ');
    expect(text).toContain('Oficial');
    expect(text).toContain('R$ 4,20');
    expect(text).toContain('0,3600%');
    expect(text).toContain('60,0000%');
    expect(text).toContain('IBS estadual (UF)');
    expect(text).toContain('TESTE v1');
    expect(text).toContain('1.000,00 × 0,9000% × (1 − 60,0000%) = 1.000,00 × 0,3600%');
    expect(text).toContain('2026 é ano de teste.');
    expect(text).toContain('Copiar memória');
  });

  it('referência: o selo diz Referência', () => {
    setup();
    type('calc-amount', '100000');
    type('calc-class-code', '200010');
    submit();
    controller.expectOne(simUrl).flush({ ...CALCULATED, resultType: 'REFERENCE' });
    fixture.detectChanges();
    expect(root().querySelector('.state-badge')?.textContent).toContain('Referência');
  });

  it('NOT_CALCULATED: o motivo em destaque e nenhuma tabela de valores', () => {
    setup();
    type('calc-amount', '100000');
    type('calc-class-code', '200010');
    submit();
    controller.expectOne(simUrl).flush({
      ...CALCULATED,
      outcome: 'NOT_CALCULATED',
      resultType: null,
      reasons: [{ code: 'CLASS_TABLE_MISSING', text: 'A tabela oficial de cClassTrib ainda não foi carregada no Taxify.' }],
      taxes: [],
      totals: null,
    });
    fixture.detectChanges();
    const alert = root().querySelector('.not-calculated')!;
    expect(alert.getAttribute('role')).toBe('alert');
    expect(alert.textContent).toContain('A tabela oficial de cClassTrib ainda não foi carregada no Taxify.');
    expect(root().querySelector('.totals')).toBeNull();
    expect(root().textContent).toContain('Não calculada');
  });

  it('400 date.required: mostra as linhas do ano, a data fica obrigatória e escolher uma linha calcula de novo', () => {
    setup();
    type('calc-amount', '100000');
    type('calc-class-code', '200010');
    submit();
    controller.expectOne(simUrl).flush(
      {
        status: 400,
        code: 'error.reform.simulation.date.required',
        message: 'Este cClassTrib muda dentro do ano. Informe a data da operação.',
        periods: [{ validFrom: '2026-01-01', validTo: '2026-06-30', cst: '200', ibsReduction: 40, cbsReduction: 60 }],
      },
      { status: 400, statusText: 'Bad Request' },
    );
    fixture.detectChanges();
    expect(root().textContent).toContain('01/01/2026 a 30/06/2026 · CST 200');
    expect(root().textContent).toContain('Data (obrigatória)');
    const useButton = Array.from(root().querySelectorAll('.periods button')).find((b) => b.textContent?.includes('Usar o início'))!;
    (useButton as HTMLButtonElement).click();
    fixture.detectChanges();
    const req = controller.expectOne(simUrl);
    expect(req.request.body.operationDate).toBe('2026-01-01');
    req.flush(CALCULATED);
  });

  it('400 de campo marca o campo apontado com a message da API', () => {
    setup();
    type('calc-amount', '100000');
    type('calc-class-code', '200010');
    submit();
    controller.expectOne(simUrl).flush(
      { status: 400, code: 'error.reform.simulation.class.code.invalid', message: 'cClassTrib inválido do servidor.', invalidField: 'classCode' },
      { status: 400, statusText: 'Bad Request' },
    );
    fixture.detectChanges();
    expect(root().querySelector('#calc-class-code-error')?.textContent).toContain('cClassTrib inválido do servidor.');
  });

  it('404 de recurso desligado: recarrega os recursos e volta para o início', () => {
    setup();
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    type('calc-amount', '100000');
    type('calc-class-code', '200010');
    submit();
    controller.expectOne(simUrl).flush(
      { status: 404, code: 'error.reform.simulation.disabled', message: 'Recurso não encontrado.' },
      { status: 404, statusText: 'Not Found' },
    );
    expect(reload).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/home']);
  });

  it('erro de servidor: mensagem com "Tentar de novo", que envia outra vez', () => {
    setup();
    type('calc-amount', '100000');
    type('calc-class-code', '200010');
    submit();
    controller.expectOne(simUrl).flush({ status: 500, message: 'Erro inesperado.' }, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();
    expect(root().querySelector('.failure')?.textContent).toContain('Erro inesperado.');
    const retry = Array.from(root().querySelectorAll('.failure button')).find((b) => b.textContent?.includes('Tentar de novo'))!;
    (retry as HTMLButtonElement).click();
    controller.expectOne(simUrl).flush(CALCULATED);
  });

  it('códigos vazios: o erro dos dois some quando se digita só um', () => {
    setup();
    type('calc-amount', '100000');
    submit();
    expect(root().querySelector('#calc-class-code-error')).not.toBeNull();
    expect(root().querySelector('#calc-ncm-error')).not.toBeNull();
    type('calc-ncm', '10063021');
    expect(root().querySelector('#calc-class-code-error')).toBeNull();
    expect(root().querySelector('#calc-ncm-error')).toBeNull();
    submit();
    controller.expectOne(simUrl).flush(CALCULATED);
  });

  it('date.required: trocar o cClassTrib limpa as linhas e o erro da data (o formulário destrava)', () => {
    setup();
    type('calc-amount', '100000');
    type('calc-class-code', '200010');
    submit();
    controller.expectOne(simUrl).flush(
      { status: 400, code: 'error.reform.simulation.date.required', periods: [{ validFrom: '2026-01-01', validTo: '2026-06-30', cst: '200', ibsReduction: 40, cbsReduction: 60 }] },
      { status: 400, statusText: 'Bad Request' },
    );
    fixture.detectChanges();
    expect(root().querySelector('#calc-date-error')).not.toBeNull();
    type('calc-class-code', '000001');
    expect(root().querySelector('.periods')).toBeNull();
    expect(root().querySelector('#calc-date-error')).toBeNull();
    submit();
    controller.expectOne(simUrl).flush(CALCULATED);
  });

  it('colar "1.000,5" no valor vira 1.000,50; colar mais de 2 casas mostra o erro e não envia', () => {
    setup();
    const field = root().querySelector('.field-amount')!;
    const paste = (text: string) => {
      const data = new DataTransfer();
      data.setData('text', text);
      field.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
      fixture.detectChanges();
    };
    paste('1.000,5');
    expect((root().querySelector('#calc-amount') as HTMLInputElement).value).toBe('1.000,50');
    paste('10,005');
    expect((root().querySelector('#calc-amount') as HTMLInputElement).value).toBe('10,005');
    expect(root().querySelector('#calc-amount-error')?.textContent).toContain('2 casas');
    type('calc-ncm', '10063021');
    submit();
    controller.expectNone(simUrl);
  });

  it('selo de referência com a explicação visível e o aviso fixo perto dos totais', () => {
    setup();
    type('calc-amount', '100000');
    type('calc-class-code', '200010');
    submit();
    controller.expectOne(simUrl).flush({ ...CALCULATED, resultType: 'REFERENCE' });
    fixture.detectChanges();
    expect(root().querySelector('.badge-hint')?.textContent).toContain('não oficial');
    const footnote = root().querySelector('.footnote')!;
    const totals = root().querySelector('.totals')!;
    expect(footnote.compareDocumentPosition(totals) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
