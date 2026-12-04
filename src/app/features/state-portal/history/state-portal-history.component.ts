import { Component, computed, DestroyRef, inject, OnInit, signal, TemplateRef, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { apiErrorCode, httpStatusOf } from '../../../core/models/api-error.model';
import { CollectionRunDTO, STATE_PORTAL_ERRORS, StatePortalImportHistoryDTO } from '../../../core/models/state-portal.model';
import { StatePortalService } from '../../../core/services/state-portal.service';
import { Button } from '../../../shared/components/button/button';
import { LoaderComponent } from '../../../shared/components/loader/loader';
import { Pagination } from '../../../shared/components/pagination/pagination';
import { Table, TableColumn, TableConfig } from '../../../shared/components/table/table';
import { pageFrom } from '../state-portal-url';
import { errorText, formatDateTimeIso, RUN_TYPE_LABELS, runImportText, runOutcomeText, runOutcomeTone, totalPagesOf, totalsLines } from '../state-portal-view';

interface Section<T> {
  rows: T[];
  totalPages: number;
  totalElements: number;
  loading: boolean;
  loaded: boolean;
  error: string | null;
  /** Rota desligada (404 do teto): a seção explica em vez de mostrar erro. */
  unavailable: boolean;
}

function emptySection<T>(): Section<T> {
  return { rows: [], totalPages: 0, totalElements: 0, loading: false, loaded: false, error: null, unavailable: false };
}

/**
 * Histórico (6.3 e execuções do coletor): importações de ZIP e rodadas da extensão, só com contagens e códigos
 * (sem nome de arquivo, chave ou CNPJ). Páginas na URL: `page` (importações) e `runsPage` (execuções).
 */
@Component({
  selector: 'app-state-portal-history',
  standalone: true,
  imports: [Button, LoaderComponent, Pagination, Table],
  templateUrl: './state-portal-history.component.html',
  styleUrl: './state-portal-history.component.scss',
})
export class StatePortalHistoryComponent implements OnInit {
  private readonly service = inject(StatePortalService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly importsPage = signal(0);
  readonly runsPage = signal(0);
  readonly imports = signal<Section<StatePortalImportHistoryDTO>>(emptySection());
  readonly runs = signal<Section<CollectionRunDTO>>(emptySection());
  private importsSub: Subscription | null = null;
  private runsSub: Subscription | null = null;

  readonly formatDateTime = formatDateTimeIso;
  readonly outcomeText = runOutcomeText;
  readonly importText = runImportText;
  readonly outcomeTone = runOutcomeTone;
  readonly runTypeLabels: Record<string, string> = RUN_TYPE_LABELS;

  private readonly importWhenCell = viewChild.required<TemplateRef<unknown>>('importWhenCell');
  private readonly importTotalsCell = viewChild.required<TemplateRef<unknown>>('importTotalsCell');
  private readonly runWhenCell = viewChild.required<TemplateRef<unknown>>('runWhenCell');
  private readonly runOutcomeCell = viewChild.required<TemplateRef<unknown>>('runOutcomeCell');
  private readonly runCountsCell = viewChild.required<TemplateRef<unknown>>('runCountsCell');

  readonly importColumns = computed<TableColumn[]>(() => [
    { name: 'Quando / quem', cellTemplate: this.importWhenCell() },
    { name: 'Arquivos', property: 'files' },
    { name: 'Resultado', cellTemplate: this.importTotalsCell() },
  ]);
  readonly runColumns = computed<TableColumn[]>(() => [
    { name: 'Quando / quem', cellTemplate: this.runWhenCell() },
    { name: 'Como terminou', cellTemplate: this.runOutcomeCell() },
    { name: 'Requisições e notas', cellTemplate: this.runCountsCell() },
  ]);
  readonly tableConfig: TableConfig = { headerVisible: true };

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const importsPage = pageFrom(params.get('page'));
      const runsPage = pageFrom(params.get('runsPage'));
      if (importsPage !== this.importsPage() || !this.imports().loaded) {
        this.importsPage.set(importsPage);
        this.loadImports();
      }
      if (runsPage !== this.runsPage() || !this.runs().loaded) {
        this.runsPage.set(runsPage);
        this.loadRuns();
      }
    });
  }

  goTo(param: 'page' | 'runsPage', index: number): void {
    this.router
      .navigate([], { relativeTo: this.route, queryParams: { [param]: index > 0 ? index : null }, queryParamsHandling: 'merge', replaceUrl: true })
      .catch(() => undefined);
  }

  loadImports(): void {
    this.importsSub?.unsubscribe();
    this.imports.update((s) => ({ ...s, loading: true, error: null }));
    this.importsSub = this.service.importHistory(this.importsPage()).subscribe({
      next: (page) =>
        this.imports.set({ rows: page.content, totalPages: totalPagesOf(page), totalElements: page.totalElements, loading: false, loaded: true, error: null, unavailable: false }),
      error: (error: unknown) =>
        this.imports.set({
          ...emptySection(),
          loaded: true,
          unavailable: apiErrorCode(error) === STATE_PORTAL_ERRORS.disabled,
          error: errorText(error, 'Não foi possível carregar o histórico. Tente de novo.'),
        }),
    });
  }

  loadRuns(): void {
    this.runsSub?.unsubscribe();
    this.runs.update((s) => ({ ...s, loading: true, error: null }));
    this.runsSub = this.service.collectionRuns(this.runsPage()).subscribe({
      next: (page) =>
        this.runs.set({ rows: page.content, totalPages: totalPagesOf(page), totalElements: page.totalElements, loading: false, loaded: true, error: null, unavailable: false }),
      error: (error: unknown) => {
        const code = apiErrorCode(error);
        this.runs.set({
          ...emptySection(),
          loaded: true,
          unavailable: code === STATE_PORTAL_ERRORS.collectorDisabled || code === STATE_PORTAL_ERRORS.disabled || httpStatusOf(error) === 404,
          error: errorText(error, 'Não foi possível carregar as execuções. Tente de novo.'),
        });
      },
    });
  }

  /** Resumo curto da linha: as três primeiras contagens não nulas. */
  importSummary(row: StatePortalImportHistoryDTO): string {
    const lines = totalsLines(row.totals);
    return lines.length ? lines.slice(0, 3).map((line) => line.text).join(' · ') : 'Nenhuma nota lida';
  }
}
