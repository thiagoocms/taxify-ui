import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  forwardRef,
  inject,
  untracked,
  Injector,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {ControlValueAccessor, NG_VALUE_ACCESSOR} from '@angular/forms';
import {catchError, concat, debounce, defer, distinctUntilChanged, map, Observable, of, Subject, switchMap, timer} from 'rxjs';
import {
  attemptAdd,
  AttemptConfig,
  ChipRejection,
  ChipSuggestion,
  counterText,
  DEFAULT_SEPARATORS,
  defaultDuplicateMessage,
  defaultLimitMessage,
  defaultNormalize,
  defaultValidate,
  filterStaticSuggestions,
  hasSeparator,
  splitBySeparators,
  summarizeRejections,
  visibleSuggestions,
} from './chips-input.utils';

export type {ChipSuggestion, ChipRejection} from './chips-input.utils';

export type ChipSuggestionSource = readonly ChipSuggestion[] | ((term: string) => Observable<ChipSuggestion[]>);

type SearchState = { status: 'idle' | 'loading' | 'ok' | 'error'; options: ChipSuggestion[] };
type PanelState = 'closed' | 'loading' | 'error' | 'empty' | 'options';

let nextId = 0;

/**
 * Campo de múltiplos valores em chips (CFOP, NCM, CST...), com autocomplete opcional.
 * ControlValueAccessor: o valor é sempre um string[] (vazio = []).
 */
@Component({
  selector: 'app-chips-input',
  standalone: true,
  templateUrl: './chips-input.html',
  styleUrl: './chips-input.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => ChipsInput), multi: true}],
  host: {
    '[class.is-disabled]': 'isDisabled()',
    '[class.is-readonly]': 'readonly()',
  },
})
export class ChipsInput implements ControlValueAccessor {
  readonly label = input.required<string>();
  readonly placeholder = input('');
  readonly normalize = input<(raw: string) => string>(defaultNormalize);
  readonly validate = input<(value: string) => string | null>(defaultValidate);
  readonly maxItems = input<number | null>(null);
  readonly allowDuplicates = input(false);
  readonly addLabel = input('Adicionar');
  readonly hint = input('');
  readonly listLabel = input<string | null>(null);
  readonly readonly = input(false);
  /**
   * Com formulário reativo, desabilite pelo controle (`control.disable()`); o atributo `[disabled]` junto com
   * `formControl` faz o Angular avisar no console. `[disabled]` serve para uso sem controle.
   */
  readonly disabledInput = input(false, {alias: 'disabled'});
  readonly separators = input<readonly string[]>(DEFAULT_SEPARATORS);
  /**
   * Fonte do autocomplete: lista estática, função `(term) => Observable` ou `null` (sem autocomplete).
   * Erro HTTP da função vira "Não foi possível buscar sugestões" no painel; como a chamada passa pelo interceptor,
   * a tela deve incluir a rota de sugestões nos codes/URLs que o interceptor não transforma em toast, se não quiser
   * o toast genérico além do aviso do painel.
   */
  readonly suggestions = input<ChipSuggestionSource | null>(null);
  readonly suggestionsMinChars = input(1);
  readonly suggestionsDebounceMs = input(300);
  readonly maxSuggestions = input(10);
  readonly duplicateMessage = input<(value: string) => string>(defaultDuplicateMessage);
  readonly limitMessage = input<(max: number) => string>(defaultLimitMessage);

  readonly added = output<string>();
  readonly removed = output<string>();
  readonly rejected = output<ChipRejection>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');

  private readonly uid = ++nextId;
  readonly inputId = `chips-input-${this.uid}`;
  readonly labelId = `${this.inputId}-label`;
  readonly hintId = `${this.inputId}-hint`;
  readonly errorId = `${this.inputId}-error`;
  readonly listboxId = `${this.inputId}-listbox`;

  readonly values = signal<string[]>([]);
  readonly text = signal('');
  readonly error = signal<string | null>(null);
  readonly announcement = signal('');
  readonly open = signal(false);
  readonly focused = signal(false);
  readonly activeIndex = signal(-1);
  private readonly disabledByForm = signal(false);
  private readonly search = signal<SearchState>({status: 'idle', options: []});
  private readonly term$ = new Subject<string>();

  /** Label flutuante (igual ao app-input): sobe com foco, texto digitado ou chips. */
  readonly floated = computed(() => this.focused() || this.text() !== '' || this.values().length > 0);
  readonly isDisabled = computed(() => this.disabledInput() || this.disabledByForm());
  readonly canEdit = computed(() => !this.isDisabled() && !this.readonly());
  readonly hasSuggestions = computed(() => this.suggestions() !== null);
  readonly effectiveListLabel = computed(() => this.listLabel() ?? this.label());
  readonly counter = computed(() => counterText(this.values().length, this.maxItems()));
  readonly describedBy = computed(() => {
    const ids: string[] = [];
    if (this.hint() || this.counter()) ids.push(this.hintId);
    if (this.error()) ids.push(this.errorId);
    return ids.length ? ids.join(' ') : null;
  });

  readonly visibleOptions = computed(() =>
    visibleSuggestions(this.search().options, this.values(), this.normalize(), this.allowDuplicates(), this.maxSuggestions()),
  );

  readonly panelState = computed<PanelState>(() => {
    if (!this.hasSuggestions() || !this.canEdit() || !this.open()) return 'closed';
    const {status} = this.search();
    if (status === 'idle') return 'closed';
    if (status === 'loading') return 'loading';
    if (status === 'error') return 'error';
    return this.visibleOptions().length ? 'options' : 'empty';
  });

  readonly activeOptionId = computed(() =>
    this.panelState() === 'options' && this.activeIndex() >= 0 ? this.optionId(this.activeIndex()) : null,
  );

  private onChange: (value: string[]) => void = () => {};
  private onTouched: () => void = () => {};

  constructor() {
    this.term$
      .pipe(
        map((t) => t.trim()),
        debounce(() => timer(this.suggestionsDebounceMs())),
        distinctUntilChanged(),
        switchMap((term) => this.runSearch(term)),
        takeUntilDestroyed(),
      )
      .subscribe((state) => {
        this.search.set(state);
        this.activeIndex.set(-1);
      });

    // "Buscando...", "Nenhuma sugestão" e o erro são anunciados na região aria-live (CI-RN-26).
    effect(() => {
      const state = this.panelState();
      // untracked: announce() lê o próprio signal e o effect não pode depender dele.
      if (state === 'loading') untracked(() => this.announce('Buscando...'));
      else if (state === 'empty') untracked(() => this.announce('Nenhuma sugestão'));
      else if (state === 'error') untracked(() => this.announce('Não foi possível buscar sugestões'));
    });
  }

  // ---- ControlValueAccessor ----

  writeValue(value: string[] | null): void {
    this.values.set(Array.isArray(value) ? [...value] : []);
  }

  registerOnChange(fn: (value: string[]) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabledByForm.set(isDisabled);
    if (isDisabled) this.open.set(false);
  }

  // ---- Autocomplete ----

  private runSearch(term: string): Observable<SearchState> {
    const source = this.suggestions();
    if (source === null || !this.canEdit() || term.length < this.suggestionsMinChars()) {
      return of({status: 'idle', options: []});
    }
    if (typeof source !== 'function') {
      return of({status: 'ok', options: filterStaticSuggestions(source, term)});
    }
    return concat(
      of<SearchState>({status: 'loading', options: []}),
      defer(() => source(term)).pipe(
        map((options): SearchState => ({status: 'ok', options: options ?? []})),
        catchError(() => of<SearchState>({status: 'error', options: []})),
      ),
    );
  }

  optionId(index: number): string {
    return `${this.inputId}-option-${index}`;
  }

  private termIsSearchable(text: string): boolean {
    return this.hasSuggestions() && text.trim().length >= this.suggestionsMinChars();
  }

  private moveActive(step: 1 | -1): void {
    const last = this.visibleOptions().length - 1;
    if (last < 0) return;
    // Para nas pontas, sem dar a volta; seta para cima sem opção ativa continua no input.
    this.activeIndex.update((i) => (step === 1 ? Math.min(i + 1, last) : i < 0 ? -1 : Math.max(i - 1, 0)));
  }

  closePanel(): void {
    this.open.set(false);
    this.activeIndex.set(-1);
  }

  onDocumentClick(event: Event): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) this.closePanel();
  }

  onOptionMouseDown(event: MouseEvent): void {
    event.preventDefault();
  }

  pickOption(option: ChipSuggestion): void {
    if (this.tryAdd(option.value)) this.setText('');
    this.closePanel();
    this.focusInput();
  }

  // ---- Entrada ----

  onInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.setText(value);
    this.error.set(null);
    // Digitar tira a opção ativa: o Enter passa a adicionar o texto digitado.
    this.activeIndex.set(-1);
    this.open.set(this.canEdit() && this.termIsSearchable(value));
  }

  private setText(value: string): void {
    this.text.set(value);
    this.term$.next(value);
  }

  onKeydown(event: KeyboardEvent): void {
    switch (event.key) {
      case 'Enter': {
        // Enter que confirma a composição (IME) não é "adicionar".
        if (event.isComposing) return;
        event.preventDefault();
        const active = this.panelState() === 'options' ? this.visibleOptions()[this.activeIndex()] : undefined;
        if (active) {
          this.pickOption(active);
        } else if (this.canEdit()) {
          this.submitText();
        }
        break;
      }
      case 'ArrowDown':
        if (!this.hasSuggestions() || !this.canEdit()) return;
        event.preventDefault();
        if (this.panelState() === 'closed') {
          if (this.termIsSearchable(this.text())) this.open.set(true);
        } else {
          this.moveActive(1);
        }
        break;
      case 'ArrowUp':
        if (!this.hasSuggestions() || !this.canEdit()) return;
        event.preventDefault();
        if (this.panelState() === 'options') this.moveActive(-1);
        break;
      case 'Escape':
        if (this.open()) {
          event.preventDefault();
          event.stopPropagation();
          this.closePanel();
        }
        break;
      case 'Tab':
        this.closePanel();
        break;
      case 'Backspace':
        if (this.canEdit() && this.text() === '' && this.values().length > 0) {
          event.preventDefault();
          this.removeAt(this.values().length - 1);
        }
        break;
    }
  }

  onBlur(): void {
    this.onTouched();
    this.closePanel();
  }

  /** Clique em "Adicionar" ou Enter. */
  submitText(): void {
    const raw = this.text();
    if (raw.trim() === '') return;
    if (this.tryAdd(raw)) {
      this.setText('');
      this.closePanel();
    }
    this.focusInput();
  }

  /**
   * Confirma o texto digitado e ainda não adicionado (quem salva o formulário chama antes de ler o valor).
   * Vazio = true; texto inválido, repetido ou acima do limite fica no campo com a mensagem e devolve false.
   */
  commitPending(): boolean {
    if (this.text().trim() === '') return true;
    if (!this.canEdit()) return true;
    if (this.tryAdd(this.text())) {
      this.setText('');
      this.closePanel();
      return true;
    }
    return false;
  }

  onPaste(event: ClipboardEvent): void {
    if (!this.canEdit()) return;
    const pasted = event.clipboardData?.getData('text') ?? '';
    if (!hasSeparator(pasted, this.separators())) return;
    event.preventDefault();
    const el = event.target as HTMLInputElement;
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    const full = el.value.slice(0, start) + pasted + el.value.slice(end);
    const rejections: ChipRejection[] = [];
    let addedCount = 0;
    for (const part of splitBySeparators(full, this.separators())) {
      const result = this.attempt(part);
      if (result.ok) addedCount++;
      else rejections.push(result);
    }
    this.setText('');
    this.closePanel();
    if (rejections.length) this.showError(summarizeRejections(rejections));
    else {
      this.error.set(null);
      if (addedCount > 1) this.announce(`${addedCount} adicionados. ${this.values().length} no total.`);
    }
    this.focusInput();
  }

  private get config(): AttemptConfig {
    return {
      normalize: this.normalize(),
      validate: this.validate(),
      maxItems: this.maxItems(),
      allowDuplicates: this.allowDuplicates(),
      duplicateMessage: this.duplicateMessage(),
      limitMessage: this.limitMessage(),
    };
  }

  /** Aplica a CI-RN-04 e atualiza o valor. Emite `added` ou `rejected`, sem mexer na mensagem visível. */
  private attempt(raw: string): {ok: true} | ({ok: false} & ChipRejection) {
    const result = attemptAdd(raw, this.values(), this.config);
    if (!result.ok) {
      const {ok: _ok, ...rejection} = result;
      this.rejected.emit(rejection);
      return result;
    }
    this.values.update((list) => [...list, result.value]);
    this.onChange(this.values());
    this.added.emit(result.value);
    this.announce(`${result.value} adicionado. ${this.values().length} no total.`);
    return {ok: true};
  }

  private tryAdd(raw: string): boolean {
    const result = this.attempt(raw);
    if (result.ok) {
      this.error.set(null);
      return true;
    }
    this.showError(result.message);
    return false;
  }

  private showError(message: string): void {
    this.error.set(message);
    this.announce(message);
  }

  /** Repetir a mesma mensagem muda o texto (espaço sem quebra no fim) para o leitor de tela anunciar de novo. */
  private announce(message: string): void {
    this.announcement.update((previous) => (previous === message ? `${message} ` : message));
  }

  // ---- Remoção ----

  /** Remove o chip daquela posição (certo mesmo com valores repetidos). */
  removeAt(index: number): void {
    if (!this.canEdit()) return;
    const value = this.values()[index];
    if (value === undefined) return;
    this.values.update((list) => list.filter((_, i) => i !== index));
    this.onChange(this.values());
    this.removed.emit(value);
    this.announce(`${value} removido. ${this.values().length} no total.`);
  }

  onChipRemoveClick(index: number): void {
    this.removeAt(index);
    this.focusInput();
  }

  onChipKeydown(event: KeyboardEvent, index: number): void {
    if (event.key !== 'Delete' && event.key !== 'Backspace') return;
    event.preventDefault();
    this.removeAt(index);
    afterNextRender(
      () => {
        const buttons = this.host.nativeElement.querySelectorAll<HTMLButtonElement>('.chip-remove');
        const target = index > 0 ? buttons[index - 1] : null;
        (target ?? this.field()?.nativeElement)?.focus();
      },
      {injector: this.injector},
    );
  }

  /** Leva o foco ao campo de texto (ex.: o formulário que barrou o salvar por texto inválido). */
  focus(): void {
    this.focusInput();
  }

  private focusInput(): void {
    this.field()?.nativeElement.focus();
  }
}
