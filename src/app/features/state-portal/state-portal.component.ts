import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FaIconComponent, FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { faArrowLeft } from '@fortawesome/free-solid-svg-icons';
import { map } from 'rxjs';
import { Page } from '../../shared/components/page/page';
import { CollectorConnectComponent } from './collector/collector-connect.component';
import { CoverageListComponent } from './coverage/coverage-list.component';
import { StatePortalGuideComponent } from './guide/state-portal-guide.component';
import { StatePortalHistoryComponent } from './history/state-portal-history.component';
import { ImportUploadComponent } from './import/import-upload.component';
import { STATE_PORTAL_TABS, StatePortalTab, tabFromParams } from './state-portal-url';

/**
 * Saídas de PE pelo portal estadual (spec 2026-12-04-captura-saidas-por-uf): cobertura, importação de ZIP, extensão
 * do Chrome, histórico e guia, em abas. A aba fica na URL (`?aba=`); trocar de aba limpa os filtros da anterior.
 */
@Component({
  selector: 'app-state-portal',
  standalone: true,
  imports: [
    RouterLink,
    FaIconComponent,
    Page,
    CoverageListComponent,
    ImportUploadComponent,
    CollectorConnectComponent,
    StatePortalHistoryComponent,
    StatePortalGuideComponent,
  ],
  templateUrl: './state-portal.component.html',
  styleUrl: './state-portal.component.scss',
})
export class StatePortalComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly tabs = STATE_PORTAL_TABS;
  readonly tab = signal<StatePortalTab>(tabFromParams(this.route.snapshot.queryParamMap));

  constructor() {
    inject(FaIconLibrary).addIcons(faArrowLeft);
    this.route.queryParamMap.pipe(map(tabFromParams), takeUntilDestroyed(inject(DestroyRef))).subscribe((tab) => this.tab.set(tab));
  }

  select(tab: StatePortalTab): void {
    if (tab === this.tab()) return;
    this.router.navigate([], { relativeTo: this.route, queryParams: { aba: tab === 'cobertura' ? null : tab } }).catch(() => undefined);
  }

  /** Setas mudam de aba (padrão de tablist). */
  onTabKey(event: KeyboardEvent, index: number): void {
    const delta = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!delta) return;
    event.preventDefault();
    const next = this.tabs[(index + delta + this.tabs.length) % this.tabs.length];
    this.select(next.id);
    setTimeout(() => document.getElementById(`sp-tab-${next.id}`)?.focus());
  }
}
