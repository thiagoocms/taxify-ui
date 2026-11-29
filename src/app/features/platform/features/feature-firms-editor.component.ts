import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { map, Observable } from 'rxjs';
import { FEATURE_FIRMS_MAX, PlatformFeatureFirmDTO } from '../../../core/models/feature-flag.model';
import { PlatformFirmService } from '../../../core/services/platform-firm.service';
import { Button } from '../../../shared/components/button/button';
import { InputComponent } from '../../../shared/components/input/input';

interface FirmChip {
  id: string;
  name: string;
}

/**
 * Lista de escritórios do piloto (ROM-RN-13): busca por nome no `/platform/firms`, até 500, e grava a lista inteira
 * (o motivo é pedido por quem usa este componente). Só guarda o rascunho; `firms` novo (depois de gravar ou recarregar)
 * descarta o rascunho.
 */
@Component({
  selector: 'app-feature-firms-editor',
  standalone: true,
  imports: [ReactiveFormsModule, Button, InputComponent],
  template: `
    @if (!applies()) {
      <p class="muted">Esta lista só vale nos estágios Piloto e Beta; nos outros ela fica guardada.</p>
    }
    @if (draft().length) {
      <ul class="chips" aria-label="Escritórios da lista">
        @for (firm of draft(); track firm.id) {
          <li class="chip-firm" [class.invalid]="invalidIds().includes(firm.id)">
            <span>{{ firm.name }}@if (invalidIds().includes(firm.id)) { (inexistente ou excluído) }</span>
            <button type="button" class="remove" [disabled]="blocked()" [attr.aria-label]="'Tirar ' + firm.name + ' da lista'" (click)="remove(firm.id)">×</button>
          </li>
        }
      </ul>
    } @else {
      <p class="muted">Nenhum escritório na lista: só o CS Hub vê a funcionalidade no piloto.</p>
    }
    <p class="muted" aria-live="polite">{{ draft().length }} de {{ max }} escritórios</p>
    @if (atLimit()) {
      <p class="form-error" role="alert">A lista aceita no máximo {{ max }} escritórios.</p>
    } @else if (!blocked()) {
      <app-input
        [formControl]="search"
        type="autocomplete"
        label="Buscar escritório por nome ou CNPJ"
        inputId="feature-firm-search"
        [searchFn]="searchFirms"
        displayField="name"
        [minRequired]="2"
        (itemSelected)="add($event)"
      ></app-input>
    }
    <div class="block-actions">
      <app-button
        label="Salvar escritórios..."
        [disabled]="!dirty() || blocked()"
        [write]="true"
        [tooltip]="blocked() ? blockedReason() : ''"
        (onClick)="saveRequested.emit(draftIds())"
      ></app-button>
      @if (dirty()) {
        <app-button label="Descartar mudanças" variant="outlined" (onClick)="reset()"></app-button>
      }
    </div>
    @if (blocked() && blockedReason()) {
      <p class="muted">{{ blockedReason() }}</p>
    }
  `,
  styles: `
    .muted { color: #6c757d; font-size: 13px; margin: 6px 0; }
    .form-error { color: #b42318; font-size: 13px; margin: 6px 0; }
    .chips { list-style: none; display: flex; flex-wrap: wrap; gap: 6px; padding: 0; margin: 0 0 8px; max-height: 220px; overflow-y: auto; }
    .chip-firm { display: inline-flex; align-items: center; gap: 6px; border: 1px solid #dde1ea; border-radius: 999px; padding: 3px 6px 3px 12px; font-size: 13px; background: #fff; }
    .chip-firm.invalid { border-color: #b42318; color: #b42318; background: #fde8e8; }
    .remove { border: none; background: transparent; font-size: 18px; line-height: 1; padding: 0 6px; color: #6c757d; border-radius: 50%; }
    .remove:hover, .remove:focus-visible { background: #eef1f6; color: #1f2937; }
    .block-actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 12px; }
  `,
})
export class FeatureFirmsEditorComponent {
  private readonly firmService = inject(PlatformFirmService);

  readonly firms = input.required<PlatformFeatureFirmDTO[]>();
  /** A lista vale no estágio atual (Piloto ou Beta). */
  readonly applies = input(true);
  /** Sem poder gravar (módulo desligado): só leitura, com o motivo. */
  readonly blocked = input(false);
  readonly blockedReason = input('');
  /** Ids que o backend recusou (`invalidFirmIds`): marcados na lista. */
  readonly invalidIds = input<string[]>([]);

  readonly saveRequested = output<string[]>();

  readonly max = FEATURE_FIRMS_MAX;
  readonly search = new FormControl('', { nonNullable: true });
  readonly draft = signal<FirmChip[]>([]);
  private readonly original = computed(() => this.firms().map((firm) => firm.firmId).sort());
  readonly draftIds = computed(() => this.draft().map((firm) => firm.id));
  readonly dirty = computed(() => {
    const now = [...this.draftIds()].sort();
    const before = this.original();
    return now.length !== before.length || now.some((id, index) => id !== before[index]);
  });
  readonly atLimit = computed(() => this.draft().length >= this.max);

  readonly searchFirms = (term: string): Observable<FirmChip[]> =>
    this.firmService.getAll({ page: 0, size: 8 }, { q: term }).pipe(map((page) => page.content));

  constructor() {
    effect(() => {
      const firms = this.firms();
      untracked(() => this.draft.set(firms.map((firm) => ({ id: firm.firmId, name: firm.name }))));
    });
  }

  add(firm: FirmChip | null): void {
    if (!firm?.id) return;
    if (!this.draftIds().includes(firm.id) && !this.atLimit()) {
      this.draft.update((list) => [...list, { id: firm.id, name: firm.name }]);
    }
    this.search.reset('');
  }

  remove(id: string): void {
    this.draft.update((list) => list.filter((firm) => firm.id !== id));
  }

  reset(): void {
    this.draft.set(this.firms().map((firm) => ({ id: firm.firmId, name: firm.name })));
  }
}
