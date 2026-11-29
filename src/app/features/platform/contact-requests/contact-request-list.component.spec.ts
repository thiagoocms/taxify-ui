import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { faCircleQuestion } from '@fortawesome/free-solid-svg-icons';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { Page } from '../../../core/models/page.model';
import { PlatformContactRequestDTO } from '../../../core/models/plan-catalog.model';
import { PlatformContactRequestService } from '../../../core/services/platform-plan.service';
import { ContactRequestListComponent } from './contact-request-list.component';

function row(over: Partial<PlatformContactRequestDTO> = {}): PlatformContactRequestDTO {
  return {
    id: 'r1', firmId: 'f1', firmName: 'Contabilidade Exemplo', planId: 'p1', planVersionId: 'v1', planVersionNumber: 1, quotedAmount: 1080, planName: 'Essencial', cycle: 'ANNUAL', firmStatus: 'BLOCKED', requestedBy: 'Maria',
    createdAt: '2026-11-28T14:20:00-03:00', status: 'OPEN', handledBy: null, handledAt: null, note: null, ...over,
  };
}

function page(content: PlatformContactRequestDTO[], over: Partial<Page<PlatformContactRequestDTO>> = {}): Page<PlatformContactRequestDTO> {
  return { content, totalElements: content.length, totalPages: content.length ? 1 : 0, number: 0, size: 20, ...over } as Page<PlatformContactRequestDTO>;
}

describe('ContactRequestListComponent', () => {
  let service: jasmine.SpyObj<PlatformContactRequestService>;
  let params$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  function render() {
    const fixture = TestBed.createComponent(ContactRequestListComponent);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  const text = (el: HTMLElement) => (el.textContent ?? '').replace(/\s+/g, ' ');
  const buttonByText = (el: HTMLElement, label: string) =>
    [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === label) as HTMLButtonElement | undefined;

  beforeEach(() => {
    service = jasmine.createSpyObj<PlatformContactRequestService>('PlatformContactRequestService', ['list', 'handle']);
    params$ = new BehaviorSubject(convertToParamMap({}));
    TestBed.configureTestingModule({
      imports: [ContactRequestListComponent],
      providers: [
        provideRouter([]),
        { provide: PlatformContactRequestService, useValue: service },
        { provide: ToastrService, useValue: jasmine.createSpyObj('ToastrService', ['success', 'warning', 'error']) },
        { provide: ActivatedRoute, useValue: { queryParamMap: params$.asObservable(), snapshot: { queryParamMap: params$.value } } },
      ],
    });
    TestBed.inject(FaIconLibrary).addIcons(faCircleQuestion);
  });

  it('abre só com os pedidos abertos e mostra escritório, plano, ciclo e situação em texto', () => {
    service.list.and.returnValue(of(page([row()])));
    const { el } = render();
    expect(service.list).toHaveBeenCalledWith('OPEN', 0);
    const out = text(el);
    expect(out).toContain('Contabilidade Exemplo');
    expect(out).toContain('Essencial');
    expect(out).toContain('Anual');
    expect(out).toContain('Aberto');
  });

  it('"Liberar com este plano" leva o pedido para o Gerenciar do escritório; pedido sem plano não tem o botão', () => {
    service.list.and.returnValue(of(page([row(), row({ id: 'r2', planId: null, planVersionId: null, planVersionNumber: null, quotedAmount: null, planName: null, cycle: null })])));
    const { el } = render();
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const buttons = [...el.querySelectorAll('button')].filter((b) => b.textContent?.trim() === 'Liberar com este plano');
    expect(buttons.length).toBe(1);
    buttons[0].click();
    expect(navigate).toHaveBeenCalledWith(['/plataforma/escritorios'], {
      queryParams: { busca: 'Contabilidade Exemplo', abrir: 'f1', pedido: 'r1', planoPedido: 'p1', versaoPedidoId: 'v1', versaoPedido: '1', valorPedido: '1080', cicloPedido: 'ANNUAL' },
    });
  });

  it('restaura filtro e página pela URL', () => {
    params$.next(convertToParamMap({ situacao: 'tratados', page: '2' }));
    service.list.and.returnValue(of(page([])));
    render();
    expect(service.list).toHaveBeenCalledWith('HANDLED', 2);
  });

  it('página fora do intervalo não diz "nenhum pedido"', () => {
    params$.next(convertToParamMap({ page: '5' }));
    service.list.and.returnValue(of(page([], { totalElements: 3, totalPages: 1 })));
    const { el } = render();
    expect(text(el)).toContain('Esta página não existe mais');
    expect(text(el)).not.toContain('Nenhum pedido aberto');
  });

  it('erro de carga: mensagem e tentar de novo', () => {
    service.list.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500, error: { message: 'Falha interna.' } })));
    const { el } = render();
    expect(text(el)).toContain('Falha interna.');
    expect(buttonByText(el, 'Tentar de novo')).toBeDefined();
  });

  it('marcar como tratado envia a nota e recarrega a lista', () => {
    service.list.and.returnValue(of(page([row()])));
    service.handle.and.returnValue(of(row({ status: 'HANDLED' })));
    const { fixture, el } = render();
    buttonByText(el, 'Marcar como tratado')?.click();
    fixture.detectChanges();
    fixture.componentInstance.noteControl.setValue(' Proposta enviada ');
    service.list.calls.reset();
    fixture.componentInstance.confirmHandle();
    expect(service.handle).toHaveBeenCalledWith('r1', 'Proposta enviada');
    expect(service.list).toHaveBeenCalled();
  });

  it('nota recusada pela API marca o campo e mantém a janela aberta', () => {
    service.list.and.returnValue(of(page([row()])));
    service.handle.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 400, error: { code: 'error.platform.contact.request.note.invalid', message: 'Nota longa demais.' } })),
    );
    const { fixture, el } = render();
    buttonByText(el, 'Marcar como tratado')?.click();
    fixture.detectChanges();
    fixture.componentInstance.confirmHandle();
    fixture.detectChanges();
    expect(fixture.componentInstance.handling()).not.toBeNull();
    expect(fixture.componentInstance.noteControl.errors?.['server']).toBe('Nota longa demais.');
  });
});
