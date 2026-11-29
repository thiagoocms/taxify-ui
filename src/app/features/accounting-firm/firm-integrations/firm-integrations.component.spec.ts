import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { provideRouter } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { environment } from '../../../../environments/environment';
import { FirmIntegrationStatusDTO } from '../../../core/models/integration.model';
import { ConfirmDialogService } from '../../../shared/components/confirm-dialog/confirm-dialog.service';
import { FirmIntegrationsComponent } from './firm-integrations.component';

const API = environment.apiUrl;

const SIEG: FirmIntegrationStatusDTO = {
  type: 'SIEG', apiKeyBased: true, configured: true, apiKeyHint: '••••1234', validation: 'VALID', validatedAt: '2026-11-28T10:15:00', providerDocuments: 1250000,
};

describe('FirmIntegrationsComponent: cartão da chave do SIEG', () => {
  let fixture: ComponentFixture<FirmIntegrationsComponent>;
  let controller: HttpTestingController;
  let confirm: jasmine.Spy;
  let toastr: jasmine.SpyObj<ToastrService>;

  const text = (): string => fixture.nativeElement.textContent as string;
  const button = (label: string): HTMLButtonElement | undefined =>
    (Array.from(fixture.nativeElement.querySelectorAll('app-button button')) as HTMLButtonElement[]).find((item) => item.textContent?.includes(label));

  /** Responde o que a tela pede ao abrir; só `/integrations` importa nestes testes. */
  function open(statuses: FirmIntegrationStatusDTO[]): void {
    fixture = TestBed.createComponent(FirmIntegrationsComponent);
    fixture.detectChanges();
    for (const request of controller.match(() => true)) {
      respond(request, statuses);
    }
    fixture.detectChanges();
  }

  function respond(request: TestRequest, statuses: FirmIntegrationStatusDTO[]): void {
    if (request.request.url === `${API}/integrations`) {
      request.flush(statuses);
    } else {
      request.flush(null, { status: 404, statusText: 'Not Found' });
    }
  }

  function editKey(draft: string): void {
    button('Trocar chave')!.click();
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('.key-edit input') as HTMLInputElement;
    input.value = draft;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  beforeEach(() => {
    toastr = jasmine.createSpyObj('ToastrService', ['success', 'warning', 'error', 'info']);
    TestBed.configureTestingModule({
      imports: [FirmIntegrationsComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), { provide: ToastrService, useValue: toastr }],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    confirm = spyOn(TestBed.inject(ConfirmDialogService), 'ask').and.resolveTo(true);
    controller = TestBed.inject(HttpTestingController);
  });

  it('mostra a situação da validação, a data e a estimativa de documentos, nunca a chave', () => {
    open([SIEG]);
    expect(text()).toContain('Chave aceita pelo SIEG');
    expect(text()).toContain('Validada em 28/11/2026 10:15');
    expect(text()).toContain('cerca de 1.250.000 documentos');
    expect(text()).toContain('••••1234');
  });

  it('chave recusada e não confirmada aparecem com texto próprio', () => {
    open([{ ...SIEG, validation: 'INVALID', providerDocuments: null }]);
    expect(text()).toContain('Chave recusada pelo SIEG');
    expect(text()).not.toContain('cerca de');
  });

  it('422 do SIEG mostra a mensagem no cartão e mantém o campo aberto', async () => {
    open([{ ...SIEG, validation: null }]);
    editKey('chave-errada');
    button('Salvar')!.click();
    await fixture.whenStable();
    controller.expectOne((r) => r.url === `${API}/capture-panel/nsu-parallel`).flush({ effectiveMode: 'PERIOD' });
    await fixture.whenStable();
    controller
      .expectOne(`${API}/integrations/SIEG/api-key`)
      .flush({ code: 'error.integration.sieg.key.invalid', message: 'O SIEG recusou esta chave. Confira a X-API-Key e tente de novo.' }, { status: 422, statusText: 'Unprocessable' });
    fixture.detectChanges();
    expect(text()).toContain('O SIEG recusou esta chave');
    expect(fixture.nativeElement.querySelector('.key-edit')).not.toBeNull();
    expect(toastr.success).not.toHaveBeenCalled();
  });

  it('409 de chave em uso usa a reserva em pt quando a API não manda message', async () => {
    open([{ ...SIEG, validation: null }]);
    editKey('chave-de-outro');
    button('Salvar')!.click();
    await fixture.whenStable();
    controller.expectOne((r) => r.url === `${API}/capture-panel/nsu-parallel`).flush({ effectiveMode: 'PERIOD' });
    await fixture.whenStable();
    controller.expectOne(`${API}/integrations/SIEG/api-key`).flush({ code: 'error.integration.api.key.in.use' }, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    expect(text()).toContain('já está em uso em outro escritório do Taxify');
  });

  it('trocar a chave com o NSU ligado pede confirmação; recusar não salva', async () => {
    open([SIEG]);
    confirm.and.resolveTo(false);
    editKey('chave-nova');
    button('Salvar')!.click();
    await fixture.whenStable();
    controller.expectOne((r) => r.url === `${API}/capture-panel/nsu-parallel`).flush({ effectiveMode: 'PARALLEL' });
    await fixture.whenStable();
    expect(confirm).toHaveBeenCalledWith(jasmine.stringContaining('recomeça a primeira carga com a conta nova'), jasmine.anything());
    controller.expectNone(`${API}/integrations/SIEG/api-key`);
  });

  it('sem NSU (por período) salva direto, sem confirmação, e avisa quando o SIEG não confirmou', async () => {
    open([SIEG]);
    editKey('chave-nova');
    button('Salvar')!.click();
    await fixture.whenStable();
    controller.expectOne((r) => r.url === `${API}/capture-panel/nsu-parallel`).flush({ effectiveMode: 'PERIOD' });
    await fixture.whenStable();
    expect(confirm).not.toHaveBeenCalled();
    controller.expectOne(`${API}/integrations/SIEG/api-key`).flush({ ...SIEG, validation: 'UNVERIFIED' });
    fixture.detectChanges();
    expect(toastr.warning).toHaveBeenCalledWith(jasmine.stringContaining('não foi conferida'));
  });

  it('primeira chave (ainda não configurada) não consulta o modo nem pede confirmação', async () => {
    open([{ type: 'SIEG', apiKeyBased: true, configured: false }]);
    button('Informar chave')!.click();
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('.key-edit input') as HTMLInputElement;
    input.value = 'primeira';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    button('Salvar')!.click();
    await fixture.whenStable();
    controller.expectNone((r) => r.url === `${API}/capture-panel/nsu-parallel`);
    controller.expectOne(`${API}/integrations/SIEG/api-key`).flush({ ...SIEG, validation: 'VALID' });
    expect(confirm).not.toHaveBeenCalled();
  });
});
