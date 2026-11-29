import { DestroyRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { of, Subject, throwError } from 'rxjs';
import { CompanyDTO } from '../models/company.model';
import { LEGACY_COMPANY_KEY, WORK_CONTEXT_KEY } from '../models/work-context.model';
import { AuthService } from './auth.service';
import { CompanyService } from './company.service';
import { WorkContextService } from './work-context.service';

const ALFA: CompanyDTO = { id: 'a', name: 'ALFA COMERCIO LTDA', documentNumber: '11222333000181', documentType: 'CNPJ', uf: 'PE', email: 'x@exemplo.test' };
const BETA: CompanyDTO = { id: 'b', name: 'BETA SERVICOS LTDA', documentNumber: '12345678000195', documentType: 'CNPJ', uf: 'PE' };
const GAMA: CompanyDTO = { id: 'c', name: 'GAMA INDUSTRIA LTDA', documentNumber: '45723174000110', documentType: 'CNPJ', uf: 'SP' };
const TODAY = new Date(2026, 10, 28);

describe('WorkContextService', () => {
  let userId: ReturnType<typeof signal<string | null>>;
  let tenantId: ReturnType<typeof signal<string | null>>;
  let reset$: Subject<void>;
  let getById: jasmine.Spy;

  function create(): WorkContextService {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthService,
          useValue: { userId, tenantId, isAuthenticated: signal(true), sessionReset$: reset$.asObservable() },
        },
        { provide: CompanyService, useValue: { getById } },
      ],
    });
    return TestBed.inject(WorkContextService);
  }

  /** Recarregar a página: serviço novo lendo o storage (a revalidação volta a valer). */
  function reload(): WorkContextService {
    TestBed.resetTestingModule();
    return create();
  }

  function stored(): Record<string, unknown> | null {
    const raw = sessionStorage.getItem(WORK_CONTEXT_KEY);
    return raw ? JSON.parse(raw) : null;
  }

  beforeEach(() => {
    sessionStorage.clear();
    userId = signal<string | null>('u1');
    tenantId = signal<string | null>('t1');
    reset$ = new Subject<void>();
    getById = jasmine.createSpy('getById').and.returnValue(of(ALFA));
  });

  afterEach(() => sessionStorage.clear());

  it('só guarda o mínimo da empresa, preso ao usuário e ao escritório (CTX-RN-02 e 03)', () => {
    const service = create();
    service.remember(ALFA);
    expect(stored()).toEqual({
      v: 1,
      userId: 'u1',
      tenantId: 't1',
      company: { id: 'a', name: 'ALFA COMERCIO LTDA', documentNumber: '11222333000181', uf: 'PE' },
      period: null,
    });
    expect(service.company()?.id).toBe('a');
  });

  it('CT-01: guarda o período e a próxima tela mensal o recebe', () => {
    const service = create();
    service.remember(ALFA);
    service.rememberPeriod({ kind: 'preset', preset: 'last-month' });
    expect(stored()!['period']).toEqual({ kind: 'preset', preset: 'last-month' });
    expect(service.monthFor('2026-09', TODAY)).toEqual({ month: '2026-10', notice: null });
  });

  it('rangeFor devolve o período da tela de intervalo e null sem contexto', () => {
    const service = create();
    expect(service.rangeFor({ allowAll: true }, TODAY)).toBeNull();
    service.rememberPeriod({ kind: 'month', month: '2026-09' });
    expect(service.rangeFor({ allowAll: true }, TODAY)!.period).toEqual({ key: 'custom', from: '2026-09-01', to: '2026-09-30' });
  });

  it('restaura o contexto da mesma sessão após recarregar', () => {
    create().remember(BETA);
    TestBed.resetTestingModule();
    expect(create().company()?.id).toBe('b');
  });

  it('CT-21: contexto de outro usuário ou de outro escritório é descartado e apagado', () => {
    create().remember(ALFA);
    TestBed.resetTestingModule();
    userId.set('u2');
    const service = create();
    expect(service.company()).toBeNull();
    expect(sessionStorage.getItem(WORK_CONTEXT_KEY)).toBeNull();

    sessionStorage.setItem(WORK_CONTEXT_KEY, JSON.stringify({ v: 1, userId: 'u2', tenantId: 'outro', company: ALFA, period: null }));
    TestBed.resetTestingModule();
    expect(create().company()).toBeNull();
  });

  it('CT-33: migra a chave antiga (DTO inteiro) reduzida e apaga a antiga', () => {
    sessionStorage.setItem(LEGACY_COMPANY_KEY, JSON.stringify(ALFA));
    const service = create();
    expect(service.workCompany()).toEqual({ id: 'a', name: 'ALFA COMERCIO LTDA', documentNumber: '11222333000181', uf: 'PE' });
    expect(service.period()).toBeNull();
    expect(sessionStorage.getItem(LEGACY_COMPANY_KEY)).toBeNull();
    expect((stored()!['company'] as { email?: string }).email).toBeUndefined();
  });

  it('storage adulterado (JSON ruim) começa vazio sem erro', () => {
    sessionStorage.setItem(WORK_CONTEXT_KEY, '{nao e json');
    expect(create().company()).toBeNull();
  });

  it('CT-20: o aviso de sessão (logout ou novo login) apaga tudo', () => {
    const service = create();
    service.remember(ALFA);
    service.rememberPeriod({ kind: 'preset', preset: 'all' });
    reset$.next();
    expect(service.company()).toBeNull();
    expect(service.period()).toBeNull();
    expect(stored()).toBeNull();
  });

  it('CT-30: "Limpar" apaga o storage e o contexto', () => {
    const service = create();
    service.remember(ALFA);
    service.clear();
    expect(service.hasContext()).toBeFalse();
    expect(stored()).toBeNull();
  });

  it('CT-32: sem storage o contexto vale na memória, sem exceção', () => {
    const service = create();
    spyOn(Storage.prototype, 'setItem').and.throwError('bloqueado');
    expect(() => service.remember(ALFA)).not.toThrow();
    expect(service.company()?.id).toBe('a');
  });

  it('sem o par usuário/escritório no token o contexto fica só na memória', () => {
    tenantId.set(null);
    const service = create();
    service.remember(ALFA);
    expect(service.company()?.id).toBe('a');
    expect(stored()).toBeNull();
  });

  it('período inválido não escreve', () => {
    const service = create();
    service.rememberPeriod({ kind: 'month', month: '2026-13' });
    service.rememberPeriod(null);
    expect(service.period()).toBeNull();
  });

  describe('revalidação (CTX-RN-19)', () => {
    it('CT-15: 404 apaga só a empresa e deixa o período', () => {
      const first = create();
      first.remember(BETA);
      first.rememberPeriod({ kind: 'month', month: '2026-10' });
      const service = reload();
      getById.and.returnValue(throwError(() => ({ status: 404 })));
      service.revalidate();
      expect(service.company()).toBeNull();
      expect(service.period()).toEqual({ kind: 'month', month: '2026-10' });
    });

    it('403 também apaga a empresa', () => {
      create().remember(BETA);
      const service = reload();
      getById.and.returnValue(throwError(() => ({ status: 403 })));
      service.revalidate();
      expect(service.company()).toBeNull();
    });

    it('CT-17: 503 não apaga nada', () => {
      create().remember(BETA);
      const service = reload();
      getById.and.returnValue(throwError(() => ({ status: 503 })));
      service.revalidate();
      expect(service.company()?.id).toBe('b');
    });

    it('chama a API em silêncio e uma vez por carga', () => {
      create().remember(BETA);
      const service = reload();
      service.revalidate();
      service.revalidate();
      expect(getById).toHaveBeenCalledOnceWith('b', true);
    });

    it('sem empresa não chama a API', () => {
      create().revalidate();
      expect(getById).not.toHaveBeenCalled();
    });
  });

  describe('bind (CTX-RN-07 a 09, 17)', () => {
    function bindControl(service: WorkContextService, control: FormControl<CompanyDTO | null>, accept?: (c: CompanyDTO) => boolean): void {
      service.bind(control, TestBed.inject(DestroyRef), accept);
    }

    it('campo vazio ao abrir é preenchido com a empresa do contexto', () => {
      const service = create();
      service.remember(ALFA);
      const control = new FormControl<CompanyDTO | null>(null);
      bindControl(service, control);
      expect(control.value?.id).toBe('a');
    });

    it('escolher uma empresa no campo escreve; limpar o campo não apaga o contexto', () => {
      const service = create();
      const control = new FormControl<CompanyDTO | null>(null);
      bindControl(service, control);
      control.setValue(BETA);
      expect(service.company()?.id).toBe('b');
      control.setValue(null);
      expect(service.company()?.id).toBe('b');
    });

    it('CT-23: empresa de outra UF não preenche o campo e o contexto continua', () => {
      const service = create();
      service.remember(GAMA);
      const control = new FormControl<CompanyDTO | null>(null);
      bindControl(service, control, (company) => !company.uf || company.uf === 'PE');
      expect(control.value).toBeNull();
      expect(service.company()?.id).toBe('c');
    });

    it('CT-16: empresa do storage recusada pelo servidor não preenche o campo e sai do contexto, sem consultar nada antes', () => {
      create().remember(BETA);
      getById.and.returnValue(throwError(() => ({ status: 404 })));
      const service = reload();
      const control = new FormControl<CompanyDTO | null>(null);
      bindControl(service, control);
      expect(control.value).toBeNull();
      expect(service.company()).toBeNull();
    });

    it('empresa do storage aceita preenche o campo só depois da confirmação', () => {
      create().remember(BETA);
      const gate = new Subject<CompanyDTO>();
      getById.and.returnValue(gate);
      const service = reload();
      const control = new FormControl<CompanyDTO | null>(null);
      bindControl(service, control);
      expect(control.value).toBeNull();
      gate.next(BETA);
      gate.complete();
      expect(control.value?.id).toBe('b');
    });
  });

  describe('URL (CTX-RN-10 e 11)', () => {
    it('CT-14: mes válido vence e vira o contexto; inválido usa o contexto', () => {
      const service = create();
      service.rememberPeriod({ kind: 'preset', preset: 'last-month' });
      expect(service.initMonth('2026-13', '2026-09', false, TODAY)).toEqual({ month: '2026-10', notice: null });
      expect(service.initMonth('2026-08', '2026-09', false, TODAY)).toEqual({ month: '2026-08', notice: null });
      expect(service.period()).toEqual({ kind: 'month', month: '2026-08' });
    });

    it('CT-06: período que cruza meses não vira mês e traz o aviso', () => {
      const service = create();
      service.rememberPeriod({ kind: 'range', from: '2026-10-15', to: '2026-11-10' });
      const resolved = service.initMonth(null, '2026-10', false, TODAY);
      expect(resolved.month).toBe('2026-10');
      expect(resolved.notice).toContain('mais de um mês');
      expect(service.period()).toEqual({ kind: 'range', from: '2026-10-15', to: '2026-11-10' });
    });

    it('CT-11: empresa do link preenche o campo e vira o contexto', () => {
      const service = create();
      service.remember(ALFA);
      getById.and.returnValue(of(BETA));
      const control = new FormControl<CompanyDTO | null>(null);
      service.applyLinkedCompany(control, 'b');
      expect(control.value?.id).toBe('b');
      expect(service.company()?.id).toBe('b');
    });

    it('link com empresa: o mês do link só vira contexto depois que a empresa for aceita', () => {
      const service = create();
      service.rememberPeriod({ kind: 'month', month: '2026-10' });
      expect(service.initMonth('2026-08', '2026-09', true, TODAY).month).toBe('2026-08');
      expect(service.period()).toEqual({ kind: 'month', month: '2026-10' });
      getById.and.returnValue(of(BETA));
      service.applyLinkedCompany(new FormControl<CompanyDTO | null>(null), 'b', { kind: 'month', month: '2026-08' });
      expect(service.period()).toEqual({ kind: 'month', month: '2026-08' });
    });

    it('CT-13: empresa fora da carteira (404) não muda nem o campo nem o contexto', () => {
      const service = create();
      service.remember(ALFA);
      getById.and.returnValue(throwError(() => ({ status: 404 })));
      const control = new FormControl<CompanyDTO | null>(null);
      service.applyLinkedCompany(control, 'x');
      expect(control.value).toBeNull();
      expect(service.company()?.id).toBe('a');
      expect(getById).toHaveBeenCalledWith('x', true);
    });

    it('CTX-RN-11: 404 também não grava o período do link', () => {
      const service = create();
      service.rememberPeriod({ kind: 'month', month: '2026-10' });
      getById.and.returnValue(throwError(() => ({ status: 404 })));
      service.applyLinkedCompany(new FormControl<CompanyDTO | null>(null), 'x', { kind: 'month', month: '2026-08' });
      expect(service.period()).toEqual({ kind: 'month', month: '2026-10' });
    });
  });
});
