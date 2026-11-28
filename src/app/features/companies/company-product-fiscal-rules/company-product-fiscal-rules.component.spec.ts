import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { ProductRuleSuggestionDTO } from '../../../core/models/product-fiscal-rule.model';
import { CompanyProductFiscalRulesComponent } from './company-product-fiscal-rules.component';

const base = {
  descricaoProduto: 'Parafuso sextavado 8mm',
  ocorrencias: 6,
  possuiRegra: false,
  campos: { cfopCorreto: { valor: '1102', ocorrencias: 6, percentual: 100 } },
  documentoFornecedor: '11222333000181',
  nomeFornecedor: 'Fornecedor Exemplo Ltda',
};

const suggestions: ProductRuleSuggestionDTO[] = [
  {
    ...base,
    codigoProduto: 'PRD-001',
    unitPrice: { average: 14.7, min: 12, max: 15.5, unit: 'UN', itemsConsidered: 3, totalQuantity: 100, otherUnits: [{ unit: 'CX', itemsConsidered: 1 }] },
  },
  {
    ...base,
    codigoProduto: 'PRD-002',
    unitPrice: { average: 20, min: 20, max: 20, unit: 'UN', itemsConsidered: 1, totalQuantity: 4, otherUnits: [] },
  },
  { ...base, codigoProduto: 'PRD-003', unitPrice: null },
  { ...base, codigoProduto: 'PRD-004' },
];

describe('CompanyProductFiscalRulesComponent: coluna "Preço unitário" das sugestões', () => {
  let controller: HttpTestingController;

  function openSuggestions() {
    TestBed.configureTestingModule({
      imports: [CompanyProductFiscalRulesComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    controller = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(CompanyProductFiscalRulesComponent);
    fixture.componentInstance.companyId = '';
    fixture.detectChanges();
    fixture.componentInstance.companyId = 'c1';
    fixture.componentInstance.openSuggestions();
    fixture.detectChanges();
    controller.match((r) => r.url.endsWith('/sugestoes')).forEach((r) => r.flush(suggestions));
    fixture.detectChanges();
    return fixture;
  }

  afterEach(() => controller.match(() => true));

  it('mostra o cabeçalho e uma linha por sugestão com o preço, a faixa e o aviso de unidade', () => {
    const el: HTMLElement = openSuggestions().nativeElement;
    const headers = Array.from(el.querySelectorAll('.suggestions-list th')).map((th) => th.textContent?.trim());
    expect(headers.slice(0, 2)).toEqual(['Produto', 'Preço unitário']);

    const rows = el.querySelectorAll('.suggestions-list tbody tr');
    expect(rows.length).toBe(4);

    const first = rows[0].querySelector('.unit-price') as HTMLElement;
    expect(first.querySelector('.unit-price-main')?.textContent?.replace(/\s/g, ' ')).toBe('R$ 14,70 / UN');
    expect(first.textContent).toContain('mín');
    expect(first.querySelector('.low-agreement')?.textContent?.trim()).toBe('também em CX (1 item)');
    expect(first.querySelector('.unit-price-main')?.getAttribute('title')).toContain('Média ponderada pela quantidade: 100 UN em 3 itens.');
  });

  it('preço único não mostra aviso; sem preço (nulo ou ausente) mostra "—"', () => {
    const rows = openSuggestions().nativeElement.querySelectorAll('.suggestions-list tbody tr');
    const single = rows[1].querySelector('.unit-price') as HTMLElement;
    expect(single.textContent).toContain('preço único');
    expect(single.querySelector('.low-agreement')).toBeNull();
    for (const i of [2, 3]) {
      const cell = rows[i].querySelector('.unit-price') as HTMLElement;
      expect(cell.textContent?.trim()).toBe('—');
      expect(cell.querySelector('.cell-sub')).toBeNull();
    }
  });

  it('CA-12: "Criar regra" não passa nenhum campo de preço para o formulário', () => {
    const fixture = openSuggestions();
    fixture.componentInstance.createFromSuggestion(suggestions[0]);
    const rule = fixture.componentInstance.editingRule() as unknown as Record<string, unknown>;
    expect(Object.keys(rule).some((key) => /price|preco/i.test(key))).toBeFalse();
    expect(rule['cfopCorreto']).toBe('1102');
  });
});
