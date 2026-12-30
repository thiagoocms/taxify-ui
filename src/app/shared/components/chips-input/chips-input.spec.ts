import {Component} from '@angular/core';
import {ComponentFixture, fakeAsync, TestBed, tick} from '@angular/core/testing';
import {FormControl, FormsModule, ReactiveFormsModule} from '@angular/forms';
import {By} from '@angular/platform-browser';
import {NEVER, Observable, of, Subject, throwError} from 'rxjs';
import {ChipRejection, ChipsInput, ChipSuggestion} from './chips-input';

@Component({
  standalone: true,
  imports: [ChipsInput, ReactiveFormsModule],
  template: `
    <form (submit)="onSubmit($event)">
      <app-chips-input
        label="CFOPs"
        listLabel="CFOPs no filtro"
        hint="Informe 4 dígitos."
        [formControl]="control"
        [normalize]="normalize"
        [validate]="validate"
        [maxItems]="maxItems"
        [readonly]="readonly"
        [suggestions]="suggestions"
        [suggestionsMinChars]="minChars"
        [duplicateMessage]="duplicateMessage"
        [limitMessage]="limitMessage"
        (added)="addedLog.push($event)"
        (removed)="removedLog.push($event)"
        (rejected)="rejectedLog.push($event)"/>
    </form>`,
})
class HostComponent {
  control = new FormControl<string[]>([], {nonNullable: true});
  maxItems: number | null = 20;
  readonly = false;
  minChars = 2;
  suggestions: readonly ChipSuggestion[] | ((term: string) => Observable<ChipSuggestion[]>) | null = null;
  submitted = false;
  addedLog: string[] = [];
  removedLog: string[] = [];
  rejectedLog: ChipRejection[] = [];

  normalize = (raw: string) => raw.replace(/\D/g, '');
  validate = (v: string) => (/^\d{4}$/.test(v) ? null : 'CFOP inválido: informe 4 dígitos.');
  duplicateMessage = (v: string) => `CFOP ${v} já está no filtro.`;
  limitMessage = (max: number) => `Limite de ${max} CFOPs no filtro.`;

  onSubmit(event: Event): void {
    event.preventDefault();
    this.submitted = true;
  }
}

@Component({
  standalone: true,
  imports: [ChipsInput, FormsModule],
  template: '<app-chips-input label="CFOPs" [(ngModel)]="model"/>',
})
class NgModelHostComponent {
  model: string[] = ['1102'];
}

describe('ChipsInput', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;
  let root: HTMLElement;

  const input = () => root.querySelector<HTMLInputElement>('input')!;
  const addButton = () => root.querySelector<HTMLButtonElement>('.chips-input__add');
  const chips = () => Array.from(root.querySelectorAll<HTMLElement>('.chip__text')).map((c) => c.textContent!.trim());
  const removeButtons = () => Array.from(root.querySelectorAll<HTMLButtonElement>('.chip-remove'));
  const errorText = () => root.querySelector('.chips-input__error')?.textContent?.trim() ?? null;
  const hintText = () => root.querySelector('.chips-input__hint')?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const live = () => root.querySelector('[aria-live]')!.textContent!.trim();
  const options = () => Array.from(root.querySelectorAll<HTMLElement>('[role="option"]'));

  function type(text: string): void {
    input().value = text;
    input().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function key(k: string, target: HTMLElement = input()): KeyboardEvent {
    const ev = new KeyboardEvent('keydown', {key: k, bubbles: true, cancelable: true});
    target.dispatchEvent(ev);
    fixture.detectChanges();
    return ev;
  }

  function paste(text: string): void {
    const data = new DataTransfer();
    data.setData('text', text);
    input().dispatchEvent(new ClipboardEvent('paste', {clipboardData: data, bubbles: true, cancelable: true}));
    fixture.detectChanges();
  }

  function add(text: string): void {
    type(text);
    key('Enter');
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({imports: [HostComponent]}).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    root = fixture.nativeElement;
    fixture.detectChanges();
  });

  describe('adicionar (CA-01 a 05)', () => {
    it('CA-01: "1.102" + ícone Adicionar (dentro do campo) vira o chip 1102, limpa o input e atualiza o controle', () => {
      type('1.102');
      addButton()!.click();
      fixture.detectChanges();
      expect(chips()).toEqual(['1102']);
      expect(input().value).toBe('');
      expect(host.control.value).toEqual(['1102']);
      expect(host.addedLog).toEqual(['1102']);
      expect(document.activeElement).toBe(input());
    });

    it('CA-02: Enter adiciona ao lado e não submete o formulário', () => {
      add('1102');
      type('5102');
      const ev = key('Enter');
      expect(chips()).toEqual(['1102', '5102']);
      expect(ev.defaultPrevented).toBeTrue();
      expect(host.submitted).toBeFalse();
    });

    it('CA-03: valor inválido fica no input, mostra o erro e marca aria-invalid até o próximo caractere', () => {
      add('11');
      expect(chips()).toEqual([]);
      expect(input().value).toBe('11');
      expect(errorText()).toBe('CFOP inválido: informe 4 dígitos.');
      expect(input().getAttribute('aria-invalid')).toBe('true');
      expect(input().getAttribute('aria-describedby')).toContain(root.querySelector('.chips-input__error')!.id);
      expect(host.rejectedLog[0].reason).toBe('invalid');
      type('110');
      expect(input().getAttribute('aria-invalid')).toBeNull();
      expect(errorText()).toBeNull();
    });

    it('CA-04: duplicado é recusado com a mensagem da tela', () => {
      host.control.setValue(['1102']);
      fixture.detectChanges();
      add('1.102');
      expect(chips()).toEqual(['1102']);
      expect(errorText()).toBe('CFOP 1102 já está no filtro.');
      expect(host.rejectedLog[0].reason).toBe('duplicate');
    });

    it('CA-05: o 21º é recusado pelo limite e o contador mostra 20 de 20', () => {
      host.control.setValue(Array.from({length: 20}, (_, i) => String(1000 + i)));
      fixture.detectChanges();
      expect(hintText()).toContain('20 de 20');
      add('5102');
      expect(chips().length).toBe(20);
      expect(errorText()).toBe('Limite de 20 CFOPs no filtro.');
      expect(host.rejectedLog[0].reason).toBe('limit');
      expect(input().disabled).toBeFalse();
    });

    it('input vazio ou só com espaço não faz nada nem mostra erro', () => {
      type('   ');
      key('Enter');
      addButton()!.click();
      fixture.detectChanges();
      expect(errorText()).toBeNull();
      expect(host.rejectedLog.length).toBe(0);
    });

    it('o hint de ajuda aparece sem contador quando não há chips', () => {
      expect(hintText()).toBe('Informe 4 dígitos.');
    });

    it('writeValue(null) vira [] e o valor nunca sai como null', () => {
      host.control.setValue(['1102']);
      fixture.detectChanges();
      host.control.setValue(null as unknown as string[]);
      fixture.detectChanges();
      expect(chips()).toEqual([]);
      expect(root.querySelector('[role="list"]')).toBeNull();
      add('1102');
      expect(host.control.value).toEqual(['1102']);
    });
  });

  describe('remover (CA-06)', () => {
    beforeEach(() => {
      host.control.setValue(['1102', '5102']);
      fixture.detectChanges();
    });

    it('Backspace com o input vazio remove o último chip', () => {
      key('Backspace');
      expect(host.control.value).toEqual(['1102']);
      expect(host.removedLog).toEqual(['5102']);
    });

    it('Backspace com texto no input não remove chip', () => {
      type('1');
      key('Backspace');
      expect(host.control.value).toEqual(['1102', '5102']);
    });

    it('o "x" remove o chip e devolve o foco ao input', () => {
      expect(removeButtons()[0].getAttribute('aria-label')).toBe('Remover 1102');
      removeButtons()[0].click();
      fixture.detectChanges();
      expect(host.control.value).toEqual(['5102']);
      removeButtons()[0].click();
      fixture.detectChanges();
      expect(host.control.value).toEqual([]);
      expect(document.activeElement).toBe(input());
    });

    it('Delete no "x" remove o chip e o foco vai para o chip anterior', () => {
      key('Delete', removeButtons()[1]);
      fixture.detectChanges();
      expect(host.control.value).toEqual(['1102']);
      expect(document.activeElement).toBe(removeButtons()[0]);
    });

    it('Backspace no "x" do primeiro chip remove e o foco vai para o input', () => {
      key('Backspace', removeButtons()[0]);
      fixture.detectChanges();
      expect(host.control.value).toEqual(['5102']);
      expect(document.activeElement).toBe(input());
    });
  });

  describe('colar (CA-07)', () => {
    it('quebra por separadores, adiciona as válidas e resume as recusadas', () => {
      paste('1102, 5102;11 1102');
      expect(host.control.value).toEqual(['1102', '5102']);
      expect(errorText()).toBe('2 valores não entraram: 11 (inválido), 1102 (já adicionado)');
      expect(input().value).toBe('');
      expect(host.rejectedLog.length).toBe(2);
    });

    it('colar tudo válido não mostra erro', () => {
      paste('1102 5102');
      expect(host.control.value).toEqual(['1102', '5102']);
      expect(errorText()).toBeNull();
    });

    it('texto colado sem separador cai no input normal (não é interceptado)', () => {
      const data = new DataTransfer();
      data.setData('text', '1102');
      const ev = new ClipboardEvent('paste', {clipboardData: data, bubbles: true, cancelable: true});
      input().dispatchEvent(ev);
      expect(ev.defaultPrevented).toBeFalse();
      expect(chips()).toEqual([]);
    });

    it('respeita o limite ao colar', () => {
      host.maxItems = 2;
      fixture.detectChanges();
      paste('1102 2102 3102');
      expect(host.control.value).toEqual(['1102', '2102']);
      expect(errorText()).toBe('1 valor não entrou: 3102 (limite atingido)');
    });
  });

  describe('desabilitado e somente leitura (CA-08, CA-09)', () => {
    it('CA-08: desabilitado trava input e botão, tira o "x" e marca o host e o grupo', () => {
      host.control.setValue(['1102']);
      host.control.disable();
      fixture.detectChanges();
      expect(input().disabled).toBeTrue();
      expect(addButton()!.disabled).toBeTrue();
      expect(removeButtons().length).toBe(0);
      expect(root.querySelector('app-chips-input')!.classList).toContain('is-disabled');
      expect(root.querySelector('[role="group"]')!.getAttribute('aria-disabled')).toBe('true');
      expect(chips()).toEqual(['1102']);
      host.control.enable();
      fixture.detectChanges();
      expect(input().disabled).toBeFalse();
      expect(root.querySelector('[role="group"]')!.getAttribute('aria-disabled')).toBeNull();
    });

    it('CA-09: somente leitura tem readonly, sem botão, sem "x" e Backspace não remove', () => {
      host.control.setValue(['1102']);
      host.readonly = true;
      fixture.detectChanges();
      expect(input().readOnly).toBeTrue();
      expect(addButton()).toBeNull();
      expect(removeButtons().length).toBe(0);
      expect(root.querySelector('app-chips-input')!.classList).toContain('is-readonly');
      expect(root.querySelector('.chip')!.getAttribute('tabindex')).toBe('0');
      key('Backspace');
      expect(host.control.value).toEqual(['1102']);
    });
  });

  describe('semântica e anúncios (CA-10)', () => {
    it('grupo ligado ao label, lista role=list com itens role=listitem', () => {
      add('1102');
      const group = root.querySelector('[role="group"]')!;
      const label = root.querySelector('label')!;
      expect(group.getAttribute('aria-labelledby')).toBe(label.id);
      expect(label.getAttribute('for')).toBe(input().id);
      const list = root.querySelector('[role="list"]')!;
      expect(list.getAttribute('aria-label')).toBe('CFOPs no filtro');
      expect(list.querySelectorAll('[role="listitem"]').length).toBe(1);
    });

    it('a região aria-live anuncia adicionado, removido e recusas', () => {
      add('1102');
      expect(live()).toBe('1102 adicionado. 1 no total.');
      removeButtons()[0].click();
      fixture.detectChanges();
      expect(live()).toBe('1102 removido. 0 no total.');
      add('11');
      expect(live()).toBe('CFOP inválido: informe 4 dígitos.');
    });

    it('sem suggestions, nenhum atributo de combobox é renderizado', () => {
      for (const attr of ['role', 'aria-autocomplete', 'aria-expanded', 'aria-controls', 'aria-activedescendant']) {
        expect(input().hasAttribute(attr)).withContext(attr).toBeFalse();
      }
    });
  });

  describe('layout (CA-11)', () => {
    it('12 chips quebram linha sem rolagem horizontal em 390 px e o "x" tem pelo menos 24 x 24', () => {
      const wrap = document.createElement('div');
      wrap.style.width = '390px';
      wrap.style.overflow = 'auto';
      root.parentElement!.appendChild(wrap);
      wrap.appendChild(root);
      host.control.setValue(Array.from({length: 12}, (_, i) => String(1100 + i)));
      fixture.detectChanges();
      expect(wrap.scrollWidth).toBeLessThanOrEqual(wrap.clientWidth);
      const rect = removeButtons()[0].getBoundingClientRect();
      expect(rect.width).toBeGreaterThanOrEqual(24);
      expect(rect.height).toBeGreaterThanOrEqual(24);
      const tops = new Set(Array.from(root.querySelectorAll('.chip')).map((c) => Math.round(c.getBoundingClientRect().top)));
      expect(tops.size).toBeGreaterThan(1);
    });
  });

  describe('autocomplete', () => {
    const list: ChipSuggestion[] = [
      {value: '1102', label: 'Compra para comercialização'},
      {value: '1101', label: 'Compra para industrialização'},
      {value: '1111', label: 'Compra industrialização com retorno'},
    ];

    it('CA-12: função só é chamada com o mínimo de caracteres, após o debounce, e abre o listbox', fakeAsync(() => {
      const fn = jasmine.createSpy('suggest').and.returnValue(of(list));
      host.suggestions = fn;
      fixture.detectChanges();
      type('1');
      tick(300);
      fixture.detectChanges();
      expect(fn).not.toHaveBeenCalled();
      expect(input().getAttribute('aria-expanded')).toBe('false');
      type('11');
      tick(299);
      expect(fn).not.toHaveBeenCalled();
      tick(1);
      fixture.detectChanges();
      expect(fn).toHaveBeenCalledOnceWith('11');
      expect(root.querySelector('[role="listbox"]')).not.toBeNull();
      expect(input().getAttribute('aria-expanded')).toBe('true');
      expect(input().getAttribute('role')).toBe('combobox');
      expect(input().getAttribute('aria-autocomplete')).toBe('list');
      expect(input().getAttribute('aria-controls')).toBe(root.querySelector('[role="listbox"]')!.id);
    }));

    it('digitação rápida dispara uma busca só e cancela a anterior', fakeAsync(() => {
      const fn = jasmine.createSpy('suggest').and.returnValue(of(list));
      host.suggestions = fn;
      fixture.detectChanges();
      type('11');
      tick(100);
      type('110');
      tick(300);
      expect(fn).toHaveBeenCalledOnceWith('110');
    }));

    it('CA-13: seta para baixo duas vezes + Enter adiciona a 2ª opção; aria-activedescendant aponta para ela', fakeAsync(() => {
      host.suggestions = () => of(list);
      fixture.detectChanges();
      type('11');
      tick(300);
      fixture.detectChanges();
      expect(options().length).toBe(3);
      key('ArrowDown');
      key('ArrowDown');
      expect(input().getAttribute('aria-activedescendant')).toBe(options()[1].id);
      expect(options()[1].getAttribute('aria-selected')).toBe('true');
      expect(options()[0].getAttribute('aria-selected')).toBe('false');
      key('Enter');
      expect(host.control.value).toEqual(['1101']);
      expect(input().value).toBe('');
      expect(root.querySelector('[role="listbox"]')).toBeNull();
    }));

    it('as setas param nas pontas sem dar a volta', fakeAsync(() => {
      host.suggestions = () => of(list);
      fixture.detectChanges();
      type('11');
      tick(300);
      fixture.detectChanges();
      for (let i = 0; i < 5; i++) key('ArrowDown');
      expect(input().getAttribute('aria-activedescendant')).toBe(options()[2].id);
      for (let i = 0; i < 5; i++) key('ArrowUp');
      expect(input().getAttribute('aria-activedescendant')).toBe(options()[0].id);
    }));

    it('Esc fecha a lista e mantém o texto', fakeAsync(() => {
      host.suggestions = () => of(list);
      fixture.detectChanges();
      type('11');
      tick(300);
      fixture.detectChanges();
      key('Escape');
      expect(root.querySelector('[role="listbox"]')).toBeNull();
      expect(input().getAttribute('aria-expanded')).toBe('false');
      expect(input().value).toBe('11');
    }));

    it('seta para baixo reabre a lista fechada se houver termo válido', fakeAsync(() => {
      host.suggestions = () => of(list);
      fixture.detectChanges();
      type('11');
      tick(300);
      fixture.detectChanges();
      key('Escape');
      key('ArrowDown');
      expect(root.querySelector('[role="listbox"]')).not.toBeNull();
    }));

    it('Tab fecha a lista', fakeAsync(() => {
      host.suggestions = () => of(list);
      fixture.detectChanges();
      type('11');
      tick(300);
      fixture.detectChanges();
      key('Tab');
      expect(root.querySelector('[role="listbox"]')).toBeNull();
    }));

    it('Enter sem opção ativa adiciona o texto digitado, mesmo com a lista aberta', fakeAsync(() => {
      host.suggestions = () => of(list);
      fixture.detectChanges();
      type('1102');
      tick(300);
      fixture.detectChanges();
      key('Enter');
      expect(host.control.value).toEqual(['1102']);
    }));

    it('clique na opção adiciona o valor; mousedown não tira o foco do input', fakeAsync(() => {
      host.suggestions = () => of(list);
      fixture.detectChanges();
      type('11');
      tick(300);
      fixture.detectChanges();
      const down = new MouseEvent('mousedown', {bubbles: true, cancelable: true});
      options()[2].dispatchEvent(down);
      expect(down.defaultPrevented).toBeTrue();
      options()[2].click();
      fixture.detectChanges();
      expect(host.control.value).toEqual(['1111']);
      expect(document.activeElement).toBe(input());
    }));

    it('clicar fora fecha a lista', fakeAsync(() => {
      host.suggestions = () => of(list);
      fixture.detectChanges();
      type('11');
      tick(300);
      fixture.detectChanges();
      document.body.click();
      fixture.detectChanges();
      expect(root.querySelector('[role="listbox"]')).toBeNull();
    }));

    it('CA-14: sugestão já adicionada não aparece', fakeAsync(() => {
      host.control.setValue(['1102']);
      host.suggestions = () => of(list);
      fixture.detectChanges();
      type('11');
      tick(300);
      fixture.detectChanges();
      expect(options().map((o) => o.querySelector('strong')!.textContent)).toEqual(['1101', '1111']);
    }));

    it('CA-14: se tudo já foi adicionado, mostra "Nenhuma sugestão"', fakeAsync(() => {
      host.control.setValue(['1102']);
      host.suggestions = () => of([{value: '1.102'}]);
      fixture.detectChanges();
      type('11');
      tick(300);
      fixture.detectChanges();
      expect(root.querySelector('.chips-input__status')!.textContent).toContain('Nenhuma sugestão');
    }));

    it('CA-15: "Buscando..." enquanto a função não respondeu, e anuncia na região aria-live', fakeAsync(() => {
      const subject = new Subject<ChipSuggestion[]>();
      host.suggestions = () => subject;
      fixture.detectChanges();
      type('11');
      tick(300);
      fixture.detectChanges();
      expect(root.querySelector('.chips-input__status')!.textContent).toContain('Buscando...');
      expect(live()).toBe('Buscando...');
      subject.next(list);
      subject.complete();
      fixture.detectChanges();
      expect(options().length).toBe(3);
    }));

    it('CA-15: resposta vazia mostra "Nenhuma sugestão" e anuncia', fakeAsync(() => {
      host.suggestions = () => of([]);
      fixture.detectChanges();
      type('11');
      tick(300);
      fixture.detectChanges();
      expect(root.querySelector('.chips-input__status')!.textContent).toContain('Nenhuma sugestão');
      expect(live()).toBe('Nenhuma sugestão');
    }));

    it('CA-15: erro mostra o aviso e a digitação livre continua adicionando', fakeAsync(() => {
      host.suggestions = () => throwError(() => new Error('falhou'));
      fixture.detectChanges();
      type('1102');
      tick(300);
      fixture.detectChanges();
      expect(root.querySelector('.chips-input__status')!.textContent).toContain('Não foi possível buscar sugestões');
      key('Enter');
      expect(host.control.value).toEqual(['1102']);
    }));

    it('função que lança na hora também cai no estado de erro', fakeAsync(() => {
      host.suggestions = () => {
        throw new Error('boom');
      };
      fixture.detectChanges();
      type('11');
      tick(300);
      fixture.detectChanges();
      expect(root.querySelector('.chips-input__status')!.textContent).toContain('Não foi possível buscar sugestões');
    }));

    it('CA-16: lista estática filtra por label sem acento e mostra value e label', fakeAsync(() => {
      host.suggestions = [{value: '1102', label: 'Compra para comercialização'}];
      host.minChars = 1;
      fixture.detectChanges();
      type('comercializacao');
      tick(300);
      fixture.detectChanges();
      expect(options().length).toBe(1);
      expect(options()[0].textContent).toContain('1102');
      expect(options()[0].textContent).toContain('Compra para comercialização');
    }));

    it('lista estática limita a maxSuggestions (10) e some se nada combina', fakeAsync(() => {
      host.suggestions = Array.from({length: 15}, (_, i) => ({value: String(1100 + i)}));
      host.minChars = 1;
      fixture.detectChanges();
      type('11');
      tick(300);
      fixture.detectChanges();
      expect(options().length).toBe(10);
      type('zzz');
      tick(300);
      fixture.detectChanges();
      expect(root.querySelector('.chips-input__status')!.textContent).toContain('Nenhuma sugestão');
    }));

    it('desabilitado ou somente leitura: o autocomplete não abre e a função não é chamada', fakeAsync(() => {
      const fn = jasmine.createSpy('suggest').and.returnValue(of(list));
      host.suggestions = fn;
      host.readonly = true;
      fixture.detectChanges();
      type('11');
      tick(300);
      fixture.detectChanges();
      expect(root.querySelector('[role="listbox"]')).toBeNull();
      key('ArrowDown');
      expect(root.querySelector('[role="listbox"]')).toBeNull();
    }));

    it('sem resposta (NEVER) a lista fica em "Buscando..." e fechar descarta o estado', fakeAsync(() => {
      host.suggestions = () => NEVER;
      fixture.detectChanges();
      type('11');
      tick(300);
      fixture.detectChanges();
      expect(root.querySelector('.chips-input__status')).not.toBeNull();
      key('Escape');
      expect(root.querySelector('.chips-input__status')).toBeNull();
    }));
  });

  describe('revisão: autocomplete e anúncios', () => {
    const list: ChipSuggestion[] = [{value: '1102'}, {value: '1101'}, {value: '1111'}];

    it('digitar tira a opção ativa: Enter adiciona o texto digitado, não a opção', fakeAsync(() => {
      host.suggestions = () => of(list);
      fixture.detectChanges();
      type('11');
      tick(300);
      fixture.detectChanges();
      key('ArrowDown');
      expect(input().getAttribute('aria-activedescendant')).not.toBeNull();
      type('1103');
      tick(100);
      fixture.detectChanges();
      expect(input().getAttribute('aria-activedescendant')).toBeNull();
      key('Enter');
      expect(host.control.value).toEqual(['1103']);
    }));

    it('aria-expanded só é true com opções e aria-controls só existe com o listbox', fakeAsync(() => {
      const subject = new Subject<ChipSuggestion[]>();
      host.suggestions = () => subject;
      fixture.detectChanges();
      type('11');
      tick(300);
      fixture.detectChanges();
      expect(input().getAttribute('aria-expanded')).toBe('false');
      expect(input().hasAttribute('aria-controls')).toBeFalse();
      subject.next(list);
      fixture.detectChanges();
      expect(input().getAttribute('aria-expanded')).toBe('true');
      expect(input().getAttribute('aria-controls')).toBe(root.querySelector('[role="listbox"]')!.id);
    }));

    it('desabilitado: digitar não chama a função nem abre o painel', fakeAsync(() => {
      const fn = jasmine.createSpy('suggest').and.returnValue(of(list));
      host.suggestions = fn;
      host.control.disable();
      fixture.detectChanges();
      type('11');
      tick(300);
      fixture.detectChanges();
      expect(fn).not.toHaveBeenCalled();
      expect(root.querySelector('[role="listbox"]')).toBeNull();
    }));

    it('a mesma mensagem repetida muda o texto da região aria-live para ser anunciada de novo', () => {
      add('11');
      const first = root.querySelector('[aria-live]')!.textContent;
      key('Enter');
      const second = root.querySelector('[aria-live]')!.textContent;
      expect(second!.trim()).toBe(first!.trim());
      expect(second).not.toBe(first);
    });

    it('colar vários válidos anuncia um resumo só', () => {
      paste('1102 5102');
      expect(live()).toBe('2 adicionados. 2 no total.');
    });

    it('Enter durante composição (IME) é ignorado', () => {
      type('1102');
      const ev = new KeyboardEvent('keydown', {key: 'Enter', isComposing: true, bubbles: true, cancelable: true});
      input().dispatchEvent(ev);
      fixture.detectChanges();
      expect(chips()).toEqual([]);
      expect(ev.defaultPrevented).toBeFalse();
    });

    it('o input ganha is-invalid com erro', () => {
      add('11');
      expect(input().classList).toContain('is-invalid');
      type('110');
      expect(input().classList).not.toContain('is-invalid');
    });

    it('o "x" remove aquele chip mesmo com valores repetidos', () => {
      host.control.setValue(['1102', '5102', '1102']);
      fixture.detectChanges();
      removeButtons()[0].click();
      fixture.detectChanges();
      expect(host.control.value).toEqual(['5102', '1102']);
    });

    it('writeValue não chama onChange (o controle continua pristine)', () => {
      const cmp = fixture.debugElement.query(By.directive(ChipsInput)).componentInstance as ChipsInput;
      const spy = jasmine.createSpy('onChange');
      cmp.registerOnChange(spy);
      cmp.writeValue(['1102']);
      host.control.setValue(['5102']);
      expect(spy).not.toHaveBeenCalled();
      expect(host.control.pristine).toBeTrue();
    });

    it('destruir no meio da busca cancela a assinatura sem erro', fakeAsync(() => {
      const subject = new Subject<ChipSuggestion[]>();
      host.suggestions = () => subject;
      fixture.detectChanges();
      type('11');
      tick(300);
      expect(subject.observed).toBeTrue();
      fixture.destroy();
      expect(subject.observed).toBeFalse();
      expect(() => subject.next(list)).not.toThrow();
    }));

    it('nova busca cancela a requisição em voo e ignora a resposta antiga', fakeAsync(() => {
      const first = new Subject<ChipSuggestion[]>();
      const second = new Subject<ChipSuggestion[]>();
      const fn = jasmine.createSpy('suggest').and.returnValues(first, second);
      host.suggestions = fn;
      fixture.detectChanges();
      type('11');
      tick(300);
      type('110');
      tick(300);
      expect(first.observed).toBeFalse();
      first.next([{value: '9999'}]);
      second.next([{value: '1103'}]);
      fixture.detectChanges();
      expect(options().map((o) => o.querySelector('strong')!.textContent)).toEqual(['1103']);
    }));
  });

  describe('ngModel', () => {
    it('funciona com [(ngModel)]: escreve o valor inicial e devolve string[]', async () => {
      const f = TestBed.createComponent(NgModelHostComponent);
      f.detectChanges();
      await f.whenStable();
      f.detectChanges();
      const el: HTMLElement = f.nativeElement;
      expect(Array.from(el.querySelectorAll('.chip__text')).map((c) => c.textContent!.trim())).toEqual(['1102']);
      const inputEl = el.querySelector('input')!;
      inputEl.value = '5102';
      inputEl.dispatchEvent(new Event('input'));
      inputEl.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true, cancelable: true}));
      f.detectChanges();
      expect(f.componentInstance.model).toEqual(['1102', '5102']);
    });
  });

  describe('commitPending', () => {
    let chipsCmp: ChipsInput;
    beforeEach(() => {
      fixture = TestBed.createComponent(HostComponent);
      host = fixture.componentInstance;
      root = fixture.nativeElement;
      fixture.detectChanges();
      chipsCmp = fixture.debugElement.query(By.directive(ChipsInput)).componentInstance;
    });

    it('vazio: true e nada muda', () => {
      expect(chipsCmp.commitPending()).toBeTrue();
      expect(host.control.value).toEqual([]);
    });

    it('valido: adiciona, limpa o texto e emite no controle', () => {
      type('6102');
      expect(chipsCmp.commitPending()).toBeTrue();
      fixture.detectChanges();
      expect(host.control.value).toEqual(['6102']);
      expect(input().value).toBe('');
    });

    it('invalido: false, mostra o erro e mantem o texto', () => {
      type('61');
      expect(chipsCmp.commitPending()).toBeFalse();
      fixture.detectChanges();
      expect(host.control.value).toEqual([]);
      expect(errorText()).toContain('4 dígitos');
      expect(input().value).toBe('61');
    });

    it('repetido: false com a mensagem de duplicado', () => {
      host.control.setValue(['6102']);
      fixture.detectChanges();
      type('6102');
      expect(chipsCmp.commitPending()).toBeFalse();
      fixture.detectChanges();
      expect(errorText()).toContain('já está');
      expect(host.control.value).toEqual(['6102']);
    });

    it('limite de 20: false com a mensagem do limite', () => {
      host.control.setValue(Array.from({length: 20}, (_, n) => String(1000 + n)));
      fixture.detectChanges();
      type('6102');
      expect(chipsCmp.commitPending()).toBeFalse();
      fixture.detectChanges();
      expect(errorText()).toContain('Limite de 20');
      expect(host.control.value.length).toBe(20);
    });

    it('somente leitura: true e nao altera o valor', () => {
      type('6102');
      host.readonly = true;
      fixture.detectChanges();
      expect(chipsCmp.commitPending()).toBeTrue();
      expect(host.control.value).toEqual([]);
    });
  });
});
