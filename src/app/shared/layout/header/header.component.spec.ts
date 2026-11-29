import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { EMPTY } from 'rxjs';
import { CompanyDTO } from '../../../core/models/company.model';
import { AuthService } from '../../../core/services/auth.service';
import { WorkContextService } from '../../../core/services/work-context.service';
import { HeaderComponent } from './header.component';

const ALFA: CompanyDTO = { id: 'a', name: 'ALFA COMERCIO LTDA', documentNumber: '11222333000181', documentType: 'CNPJ', uf: 'PE' };

describe('HeaderComponent: contexto de trabalho (CTX-RN-20, 23, 24)', () => {
  let fixture: ComponentFixture<HeaderComponent>;
  let context: WorkContextService;

  const root = () => fixture.nativeElement as HTMLElement;
  const group = () => root().querySelector<HTMLElement>('.work-context');

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      imports: [HeaderComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            userId: signal('u1'),
            tenantId: signal('t1'),
            isAuthenticated: signal(true),
            userName: signal('Fiscal Exemplo'),
            sessionReset$: EMPTY,
            logout: () => {},
          },
        },
      ],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    context = TestBed.inject(WorkContextService);
    fixture = TestBed.createComponent(HeaderComponent);
    fixture.detectChanges();
  });

  afterEach(() => sessionStorage.clear());

  it('sem contexto não mostra o indicador', () => {
    expect(group()).toBeNull();
  });

  it('mostra o nome e o período, em grupo com nome acessível e botão "Limpar"', () => {
    context.remember(ALFA);
    context.rememberPeriod({ kind: 'month', month: '2026-10' });
    fixture.detectChanges();
    expect(group()!.getAttribute('role')).toBe('group');
    expect(group()!.getAttribute('aria-label')).toBe('Contexto de trabalho');
    expect(group()!.textContent).toContain('ALFA COMERCIO LTDA');
    expect(group()!.textContent).toContain('Outubro de 2026');
    expect(root().querySelector('.ctx-clear')!.getAttribute('aria-label')).toBe('Limpar contexto de trabalho');
  });

  it('CT-36: nome longo é cortado em 32 caracteres e o inteiro fica no title', () => {
    const name = 'EMPRESA COM NOME MUITO LONGO '.repeat(2).trim();
    context.remember({ ...ALFA, name });
    fixture.detectChanges();
    expect(root().querySelector('.ctx-name')!.textContent!.trim()).toBe(`${name.slice(0, 32)}…`);
    expect(root().querySelector('.ctx-text')!.getAttribute('title')).toBe(name);
  });

  it('só período também aparece (sem empresa)', () => {
    context.rememberPeriod({ kind: 'preset', preset: 'all' });
    fixture.detectChanges();
    expect(group()!.textContent).toContain('Todo o período');
  });

  it('CT-30: "Limpar" apaga o contexto, esconde o indicador e avisa o shell', () => {
    context.remember(ALFA);
    fixture.detectChanges();
    const cleared = jasmine.createSpy('cleared');
    fixture.componentInstance.contextCleared.subscribe(cleared);
    root().querySelector<HTMLButtonElement>('.ctx-clear')!.click();
    fixture.detectChanges();
    expect(context.hasContext()).toBeFalse();
    expect(sessionStorage.getItem('taxify_work_context')).toBeNull();
    expect(group()).toBeNull();
    expect(cleared).toHaveBeenCalledTimes(1);
  });

  it('CT-35: o botão de ícone traz o contexto completo, abre o painel e o Esc fecha devolvendo o foco', () => {
    context.remember(ALFA);
    context.rememberPeriod({ kind: 'month', month: '2026-10' });
    fixture.detectChanges();
    const toggle = root().querySelector<HTMLButtonElement>('.ctx-toggle')!;
    expect(toggle.getAttribute('aria-label')).toBe('Contexto de trabalho: Empresa ALFA COMERCIO LTDA, período outubro de 2026');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const panel = root().querySelector('#work-context-panel')!;
    expect(panel.textContent).toContain('ALFA COMERCIO LTDA');
    expect(panel.textContent).toContain('Outubro de 2026');
    expect(panel.querySelector('.ctx-panel-clear')!.textContent).toContain('Limpar contexto');

    const focus = spyOn(toggle, 'focus');
    toggle.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(root().querySelector('#work-context-panel')).toBeNull();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(focus).toHaveBeenCalled();
  });

  it('o painel mostra o nome inteiro e fecha com o clique fora', () => {
    const name = 'EMPRESA COM NOME MUITO LONGO '.repeat(2).trim();
    context.remember({ ...ALFA, name });
    fixture.detectChanges();
    root().querySelector<HTMLButtonElement>('.ctx-toggle')!.click();
    fixture.detectChanges();
    expect(root().querySelector('#work-context-panel')!.textContent).toContain(name);
    document.body.click();
    fixture.detectChanges();
    expect(root().querySelector('#work-context-panel')).toBeNull();
  });
});
