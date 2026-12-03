import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { Button } from '../../shared/components/button/button';
import { SyncSourceLine } from './capture-sync-sources';

export interface SyncResultView {
  companyName: string;
  summary: string;
  lines: SyncSourceLine[];
}

/** Resultado do "Sincronizar agora" por fonte: ícone e texto em cada linha, nunca só a cor (spec SNA, item 6). */
@Component({
  selector: 'app-sync-result',
  standalone: true,
  imports: [FaIconComponent, Button],
  styleUrl: './sync-result.component.scss',
  template: `
    <section class="sync-result" role="status" aria-labelledby="sync-result-title">
      <div class="sync-result-head">
        <strong id="sync-result-title">Sincronizar agora: {{ result.companyName }}</strong>
        <app-button icon="xmark" variant="outlined" tooltip="Fechar o resultado do Sincronizar agora" (onClick)="closed.emit()"></app-button>
      </div>
      <p class="sync-result-summary">{{ result.summary }}</p>
      <ul class="sync-result-list">
        @for (line of result.lines; track line.source) {
          <li [class]="'sync-line ' + line.tone">
            <fa-icon [icon]="['fas', line.icon]" aria-hidden="true"></fa-icon>
            <span class="sync-line-source">{{ line.label }}</span>
            <span>{{ line.text }}</span>
            @if (line.note) {
              <span class="sync-note">({{ line.note }})</span>
            }
          </li>
        }
      </ul>
      @if (showBackgroundNote) {
        <p class="sync-note mb-0">
          As fontes disparadas rodam em segundo plano e a tela não atualiza sozinha: abra o detalhe da empresa mais tarde para ver a última execução de cada canal.
        </p>
      }
    </section>
  `,
})
export class SyncResultComponent {
  @Input({ required: true }) result!: SyncResultView;
  @Input() showBackgroundNote = false;
  @Output() closed = new EventEmitter<void>();
}
