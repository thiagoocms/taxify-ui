import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { BehaviorSubject } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { PlatformFeatureDTO, PlatformFeaturePageDTO } from '../../../core/models/feature-flag.model';
import { PlatformFeatureListComponent } from './platform-feature-list.component';

const BASE = `${environment.apiUrl}/platform/features`;

const ITEM: PlatformFeatureDTO = {
  key: 'taxify.menu.cte',
  application: 'taxify',
  name: 'Menu CT-e',
  description: null,
  specRef: null,
  stage: 'GENERAL',
  killSwitch: false,
  requiresOwner: false,
  ceiling: null,
  failValue: true,
  inCode: true,
  firmCount: 0,
  effectiveSummary: 'ALL',
  version: 1,
  updatedAt: '2026-12-01T09:00:00-03:00',
  updatedBy: 'system',
};

function page(content: PlatformFeatureDTO[], extra: Partial<PlatformFeaturePageDTO> = {}): Partial<PlatformFeaturePageDTO> {
  return {
    content,
    totalElements: content.length,
    totalPages: content.length ? 1 : 0,
    number: 0,
    size: 50,
    viewer: { platformOwner: false },
    moduleEnabled: true,
    ...extra,
  };
}

describe('PlatformFeatureListComponent', () => {
  let fixture: ComponentFixture<PlatformFeatureListComponent>;
  let controller: HttpTestingController;
  let router: Router;
  let queryParams: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  function create(params: Record<string, string> = {}): void {
    queryParams = new BehaviorSubject(convertToParamMap(params));
    TestBed.configureTestingModule({
      imports: [PlatformFeatureListComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: queryParams.value }, queryParamMap: queryParams } },
      ],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    controller = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PlatformFeatureListComponent);
    fixture.detectChanges();
  }

  afterEach(() => controller.verify());

  it('restaura os filtros pela URL (página da API a partir de 0) e mostra estágio e situação com texto', () => {
    create({ aplicacao: 'taxify', estagio: 'GENERAL', q: 'cte', pagina: '1' });
    const request = controller.expectOne((r) => r.url === BASE);
    expect(request.request.params.get('application')).toBe('taxify');
    expect(request.request.params.get('stage')).toBe('GENERAL');
    expect(request.request.params.get('q')).toBe('cte');
    expect(request.request.params.get('page')).toBe('1');
    request.flush(page([ITEM], { number: 1, totalPages: 2 }));
    fixture.detectChanges();
    expect(text()).toContain('Menu CT-e');
    expect(text()).toContain('taxify.menu.cte');
    expect(text()).toContain('Geral');
    expect(text()).toContain('Ligada para todos');
    expect(text()).not.toContain('Módulo desligado no servidor');
  });

  it('módulo desligado: mostra a faixa de aviso', () => {
    create();
    controller.expectOne((r) => r.url === BASE).flush(page([{ ...ITEM, effectiveSummary: 'OFF_BY_MODULE' }], { moduleEnabled: false }));
    fixture.detectChanges();
    expect(text()).toContain('Módulo desligado no servidor: as mudanças não têm efeito até ligar');
    expect(text()).toContain('Controle desligado: vale a configuração do servidor');
  });

  it('módulo desligado: diz se o teto deixa a funcionalidade visível', () => {
    create();
    controller.expectOne((r) => r.url === BASE).flush(page([
      { ...ITEM, effectiveSummary: 'OFF_BY_MODULE', ceiling: { variable: 'X_ON', enabled: true } },
      { ...ITEM, key: 'taxify.menu.b', effectiveSummary: 'OFF_BY_MODULE', ceiling: { variable: 'X_OFF', enabled: false } },
    ], { moduleEnabled: false }));
    fixture.detectChanges();
    expect(text()).toContain('teto ligado: visível');
    expect(text()).toContain('teto desligado: oculta');
  });

  it('mudar o estágio no filtro escreve na URL e volta à primeira página', () => {
    create({ pagina: '2' });
    controller.expectOne((r) => r.url === BASE).flush(page([ITEM]));
    fixture.detectChanges();
    const select = (fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>('#feature-stage')!;
    select.value = 'PILOT';
    select.dispatchEvent(new Event('change'));
    expect(router.navigate).toHaveBeenCalledWith([], jasmine.objectContaining({ queryParams: { estagio: 'PILOT' } }));
  });

  it('vazio com filtro: não diz que o catálogo está vazio e oferece limpar', () => {
    create({ estagio: 'BETA' });
    controller.expectOne((r) => r.url === BASE).flush(page([]));
    fixture.detectChanges();
    expect(text()).toContain('Nenhuma funcionalidade com esses filtros');
    expect(text()).not.toContain('O catálogo está vazio');
    const clear = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find((b) => b.textContent?.includes('Limpar filtros'))!;
    clear.click();
    expect(router.navigate).toHaveBeenCalledWith([], jasmine.objectContaining({ queryParams: {} }));
  });

  it('página fora do intervalo volta para a primeira, sem dizer que não há funcionalidade', () => {
    create({ pagina: '9' });
    controller.expectOne((r) => r.url === BASE).flush(page([], { number: 9, totalPages: 1, totalElements: 3 }));
    fixture.detectChanges();
    expect(router.navigate).toHaveBeenCalledWith([], jasmine.objectContaining({ queryParams: {} }));
    expect(text()).not.toContain('O catálogo está vazio');
  });

  it('erro: mensagem e "tentar de novo" que repete a consulta', () => {
    create();
    controller.expectOne((r) => r.url === BASE).flush({}, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();
    expect(text()).toContain('Não foi possível abrir as funcionalidades');
    const retry = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find((b) => b.textContent?.includes('Tentar de novo'))!;
    retry.click();
    controller.expectOne((r) => r.url === BASE).flush(page([ITEM]));
    fixture.detectChanges();
    expect(text()).toContain('Menu CT-e');
  });
});
