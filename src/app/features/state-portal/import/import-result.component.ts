import { Component, computed, input } from '@angular/core';
import { StatePortalImportResultDTO } from '../../../core/models/state-portal.model';
import { formatLocalDate } from '../../../shared/utils/format';
import { modelLabel, rejectionText, totalsHeadline, totalsLines } from '../state-portal-view';

/** Resumo da importação (6.1): contagens totais, por empresa (só as visíveis) e rejeições por arquivo. */
@Component({
  selector: 'app-import-result',
  standalone: true,
  template: `
    <section class="result" aria-labelledby="import-result-title" role="status">
      <h6 id="import-result-title">Importação concluída</h6>
      <p class="headline">{{ headline() }}</p>
      <ul class="totals">
        @for (line of lines(); track line.key) {
          <li [class]="'state-badge ' + line.tone">{{ line.text }}</li>
        }
      </ul>

      @if (result().companies.length) {
        <div class="table-responsive">
          <table class="table table-sm align-middle companies">
            <caption class="visually-hidden">Notas por empresa</caption>
            <thead>
              <tr>
                <th scope="col">Empresa</th>
                <th scope="col">Modelo</th>
                <th scope="col" class="text-end">Novas</th>
                <th scope="col" class="text-end">Já existentes</th>
                <th scope="col">Importado até</th>
              </tr>
            </thead>
            <tbody>
              @for (company of result().companies; track company.companyId + company.model) {
                <tr>
                  <td>{{ company.companyName }}</td>
                  <td>{{ modelLabel(company.model) }}</td>
                  <td class="text-end">{{ company.stored }}</td>
                  <td class="text-end">{{ company.alreadyPresent }}</td>
                  <td>{{ company.coveredUntil ? formatDate(company.coveredUntil) : '—' }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <p class="cell-sub">Nenhuma nota foi gravada em empresa que você acompanha.</p>
      }

      @if (result().rejections.length) {
        <details class="rejections">
          <summary>{{ result().rejections.length }} {{ result().rejections.length === 1 ? 'arquivo recusado' : 'arquivos recusados' }}{{ result().rejections.length >= 100 ? ' (mostrando os 100 primeiros)' : '' }}</summary>
          <ul>
            @for (item of result().rejections; track $index) {
              <li><span class="file">{{ item.fileName }}</span> — {{ rejectionText(item.code) }}</li>
            }
          </ul>
        </details>
      }
    </section>
  `,
  styles: `
    @use '../../../shared/styles/page-patterns' as *;
    .result { margin-top: 18px; padding: 14px 16px; border: 1px solid #cfe3d6; border-radius: 8px; background: #f7fbf8; }
    h6 { margin: 0 0 4px; font-weight: 600; }
    .headline { margin: 0 0 8px; font-size: 14px; }
    .totals { list-style: none; display: flex; flex-wrap: wrap; gap: 6px; padding: 0; margin: 0 0 12px; }
    .totals .state-badge { white-space: normal; }
    .companies { font-size: 13px; background: transparent; }
    .rejections summary { cursor: pointer; font-size: 13px; font-weight: 600; color: #842029; }
    .rejections ul { font-size: 12px; margin: 6px 0 0; padding-left: 18px; max-height: 220px; overflow: auto; }
    .file { word-break: break-all; font-family: var(--bs-font-monospace, monospace); }
  `,
})
export class ImportResultComponent {
  readonly result = input.required<StatePortalImportResultDTO>();
  readonly headline = computed(() => totalsHeadline(this.result().files, this.result().totals));
  readonly lines = computed(() => totalsLines(this.result().totals));
  readonly modelLabel = modelLabel;
  readonly rejectionText = rejectionText;
  readonly formatDate = formatLocalDate;
}
