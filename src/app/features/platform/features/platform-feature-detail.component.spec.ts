import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { ToastrService } from 'ngx-toastr';
import { of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { PlatformFeatureDetailDTO } from '../../../core/models/feature-flag.model';
import { PlatformFeatureDetailComponent } from './platform-feature-detail.component';

const KEY = 'taxify.reform.ibs-cbs-calculator';
const BASE = `${environment.apiUrl}/platform/features`;

const DETAIL: PlatformFeatureDetailDTO = {
  key: KEY,
  application: 'taxify',
  name: 'Calculadora de IBS/CBS',
  description: 'Simulação de IBS e CBS.',
  specRef: 'calculadora-ibs-cbs',
  stage: 'PILOT',
  killSwitch: false,
  requiresOwner: true,
  ceiling: { variable: 'TAXIFY_IBSCBS_SIMULATION_ENABLED', enabled: true },
  failValue: false,
  inCode: true,
  firmCount: 1,
  effectiveSummary: 'PILOT',
  version: 3,
  updatedAt: '2026-12-01T09:00:00-03:00',
  updatedBy: 'admin.ficticio',
  viewer: { platformOwner: false },
  moduleEnabled: true,
  firms: [{ firmId: 'f-1', name: 'Escritório Fictício A', status: 'ACTIVE', addedAt: '2026-12-01T09:00:00-03:00', addedBy: 'admin.ficticio' }],
};

const EVENTS = { content: [], totalElements: 0, totalPages: 0, number: 0, size: 20, last: true };

describe('PlatformFeatureDetailComponent', () => {
  let fixture: ComponentFixture<PlatformFeatureDetailComponent>;
  let controller: HttpTestingController;
  let toastr: jasmine.SpyObj<ToastrService>;
  const el = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (): string => el().textContent ?? '';

  function buttons(label: string): HTMLButtonElement[] {
    return Array.from(el().querySelectorAll('button')).filter((b) => (b.textContent ?? '').trim().startsWith(label));
  }
  function button(label: string): HTMLButtonElement {
    const found = buttons(label);
    expect(found.length).withContext(`botão "${label}"`).toBeGreaterThan(0);
    return found[0];
  }

  function flushHistory(): void {
    controller.expectOne((r) => r.url === `${BASE}/${KEY}/events`).flush(EVENTS);
  }

  /** Abre a tela e responde detalhe + contexto (quem olha e o módulo) + histórico. */
  function open(owner: boolean, detail: PlatformFeatureDetailDTO = DETAIL, moduleEnabled = true): void {
    TestBed.configureTestingModule({
      imports: [PlatformFeatureDetailComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToastrService, useValue: toastr },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap({ key: KEY })), snapshot: { paramMap: convertToParamMap({ key: KEY }) } },
        },
      ],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    controller = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PlatformFeatureDetailComponent);
    fixture.detectChanges();
    controller.expectOne(`${BASE}/${KEY}`).flush({ ...detail, viewer: { platformOwner: owner }, moduleEnabled });
    fixture.detectChanges();
    flushHistory();
    fixture.detectChanges();
  }

  function chooseStage(value: string): void {
    const select = el().querySelector<HTMLSelectElement>('#feature-stage-select')!;
    select.value = value;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  function typeReason(value: string): void {
    const area = el().querySelector<HTMLTextAreaElement>('textarea#feature-reason')!;
    area.value = value;
    area.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  /** Clica no botão de confirmar do painel (o último "Gravar"/"Acionar"/"Soltar"). */
  function confirmDialog(label: string): void {
    const panel = el().querySelector('aside')!;
    const found = Array.from(panel.querySelectorAll('button')).filter((b) => (b.textContent ?? '').trim().startsWith(label));
    found[found.length - 1].click();
    fixture.detectChanges();
  }

  beforeEach(() => {
    toastr = jasmine.createSpyObj<ToastrService>('ToastrService', ['success', 'warning', 'error', 'info']);
  });

  afterEach(() => controller.verify());

  it('mostra a situação com texto, o teto, o estágio e os escritórios do piloto', () => {
    open(true);
    expect(text()).toContain('Calculadora de IBS/CBS');
    expect(text()).toContain('Ligada para o piloto');
    expect(text()).toContain('TAXIFY_IBSCBS_SIMULATION_ENABLED');
    expect(text()).toContain('Escritório Fictício A');
    expect(text()).toContain('Exige dono');
  });

  it('não dono: GENERAL fica desabilitado com a explicação, sem chamar a API', () => {
    open(false);
    chooseStage('GENERAL');
    expect(button('Alterar estágio').disabled).toBeTrue();
    expect(text()).toContain('Só o dono da plataforma leva uma funcionalidade para Geral');
    button('Alterar estágio').click();
    fixture.detectChanges();
    expect(el().querySelector('aside')).toBeNull();
  });

  it('dono: muda o estágio com o motivo (aparado) e a versão lida; mostra o resultado e recarrega o histórico', () => {
    open(true);
    chooseStage('BETA');
    button('Alterar estágio').click();
    fixture.detectChanges();
    expect(text()).toContain('De Piloto para Beta');

    typeReason('  liberar o beta para a equipe  ');
    confirmDialog('Gravar');
    const put: TestRequest = controller.expectOne(`${BASE}/${KEY}/stage`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ stage: 'BETA', reason: 'liberar o beta para a equipe', version: 3 });
    put.flush({ ...DETAIL, stage: 'BETA', version: 4 });
    fixture.detectChanges();
    flushHistory();
    fixture.detectChanges();

    expect(el().querySelector('aside')).toBeNull();
    expect(toastr.success).toHaveBeenCalled();
    expect(text()).toContain('Beta');
  });

  it('motivo curto: marca o erro e não chama a API', () => {
    open(true);
    chooseStage('BETA');
    button('Alterar estágio').click();
    fixture.detectChanges();
    typeReason('curto');
    confirmDialog('Gravar');
    controller.expectNone(`${BASE}/${KEY}/stage`);
    expect(text()).toContain('Informe o motivo da mudança (mínimo de 10 caracteres).');
  });

  it('kill switch: qualquer admin aciona (confirmação com o efeito); solto de feature "exige dono" fica bloqueado para não dono', () => {
    open(false);
    button('Acionar kill switch').click();
    fixture.detectChanges();
    expect(text()).toContain('Desliga a funcionalidade para todos');
    typeReason('incidente: cálculo divergente');
    confirmDialog('Acionar kill switch');
    const put = controller.expectOne(`${BASE}/${KEY}/kill-switch`);
    expect(put.request.body).toEqual({ active: true, reason: 'incidente: cálculo divergente', version: 3 });
    put.flush({ ...DETAIL, killSwitch: true, effectiveSummary: 'OFF_BY_KILL_SWITCH', version: 4 });
    fixture.detectChanges();
    flushHistory();
    fixture.detectChanges();

    expect(text()).toContain('Desligada: kill switch');
    expect(button('Soltar kill switch').disabled).toBeTrue();
    expect(text()).toContain('Só o dono da plataforma solta o kill switch');
  });

  it('dono solta o kill switch', () => {
    open(true, { ...DETAIL, killSwitch: true, effectiveSummary: 'OFF_BY_KILL_SWITCH' });
    expect(button('Soltar kill switch').disabled).toBeFalse();
    button('Soltar kill switch').click();
    fixture.detectChanges();
    typeReason('problema corrigido e validado');
    confirmDialog('Gravar');
    const put = controller.expectOne(`${BASE}/${KEY}/kill-switch`);
    expect(put.request.body.active).toBeFalse();
    put.flush({ ...DETAIL, version: 4 });
    fixture.detectChanges();
    flushHistory();
  });

  it('escritórios: tirar um da lista e gravar pede o motivo e manda a lista inteira', () => {
    open(true);
    (el().querySelector('button[aria-label="Tirar Escritório Fictício A da lista"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(text()).toContain('Nenhum escritório na lista');
    button('Salvar escritórios').click();
    fixture.detectChanges();
    typeReason('piloto encerrado, voltando só ao CS Hub');
    confirmDialog('Gravar');
    const put = controller.expectOne(`${BASE}/${KEY}/firms`);
    expect(put.request.body).toEqual({ firmIds: [], reason: 'piloto encerrado, voltando só ao CS Hub', version: 3 });
    put.flush({ ...DETAIL, firms: [], firmCount: 0, version: 4 });
    fixture.detectChanges();
    flushHistory();
  });

  it('409 de versão: fecha o painel, recarrega a funcionalidade e avisa', () => {
    open(true);
    chooseStage('BETA');
    button('Alterar estágio').click();
    fixture.detectChanges();
    typeReason('liberar o beta para a equipe');
    confirmDialog('Gravar');
    controller.expectOne(`${BASE}/${KEY}/stage`).flush(
      { status: 409, code: 'error.feature.flag.concurrent.update', message: 'Outra pessoa alterou esta funcionalidade.', currentVersion: 5 },
      { status: 409, statusText: 'Conflict' },
    );
    fixture.detectChanges();
    expect(el().querySelector('aside')).toBeNull();
    // Recarregou a funcionalidade (nova versão) e o contexto.
    controller.expectOne(`${BASE}/${KEY}`).flush({ ...DETAIL, stage: 'INTERNAL', version: 5, viewer: { platformOwner: true }, moduleEnabled: true });
    fixture.detectChanges();
    flushHistory();
    fixture.detectChanges();
    expect(text()).toContain('Outra pessoa alterou esta funcionalidade.');
    expect(text()).toContain('Interna');
  });

  it('403 de dono (corrida de papel): a mensagem da API aparece no painel, que continua aberto', () => {
    open(true);
    chooseStage('GENERAL');
    button('Alterar estágio').click();
    fixture.detectChanges();
    typeReason('abrir para todos os escritórios');
    confirmDialog('Gravar');
    controller.expectOne(`${BASE}/${KEY}/stage`).flush(
      { status: 403, code: 'error.feature.flag.owner.required', action: 'STAGE_GENERAL' },
      { status: 403, statusText: 'Forbidden' },
    );
    fixture.detectChanges();
    expect(el().querySelector('aside')).not.toBeNull();
    expect(text()).toContain('Só o dono da plataforma pode fazer esta mudança.');
  });

  it('escritório recusado (400): fecha o painel e mostra a mensagem da API com a lista no editor', () => {
    open(true);
    (el().querySelector('button[aria-label="Tirar Escritório Fictício A da lista"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    button('Salvar escritórios').click();
    fixture.detectChanges();
    typeReason('ajuste da lista do piloto agora');
    confirmDialog('Gravar');
    controller.expectOne(`${BASE}/${KEY}/firms`).flush(
      { status: 400, code: 'error.feature.flag.firms.invalid', message: 'Há escritórios inexistentes ou excluídos na lista.', invalidFirmIds: ['x-1'] },
      { status: 400, statusText: 'Bad Request' },
    );
    fixture.detectChanges();
    expect(el().querySelector('aside')).toBeNull();
    expect(text()).toContain('Há escritórios inexistentes ou excluídos na lista.');
  });

  it('módulo desligado: faixa, ações desabilitadas e a explicação', () => {
    open(true, DETAIL, false);
    expect(text()).toContain('Módulo desligado no servidor: as mudanças não têm efeito até ligar');
    expect(button('Acionar kill switch').disabled).toBeTrue();
    chooseStage('BETA');
    expect(button('Alterar estágio').disabled).toBeTrue();
  });

  it('linha sem uso no código mostra o aviso', () => {
    open(true, { ...DETAIL, inCode: false });
    expect(text()).toContain('Sem uso no código');
  });

  it('erro ao abrir: mensagem e "tentar de novo"', () => {
    TestBed.configureTestingModule({
      imports: [PlatformFeatureDetailComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToastrService, useValue: toastr },
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ key: KEY })), snapshot: { paramMap: convertToParamMap({ key: KEY }) } } },
      ],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    controller = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PlatformFeatureDetailComponent);
    fixture.detectChanges();
    controller.expectOne(`${BASE}/${KEY}`).flush({ status: 404, code: 'error.feature.flag.not.found' }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();
    expect(text()).toContain('Funcionalidade não encontrada.');
    expect(buttons('Tentar de novo').length).toBe(1);
  });
});
