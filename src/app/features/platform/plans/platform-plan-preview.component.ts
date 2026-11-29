import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faEye, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { debounceTime, distinctUntilChanged, map, Observable } from 'rxjs';
import { PLAN_CYCLE_LABELS, PlanCycle, PlanShowcaseDTO } from '../../../core/models/plan-catalog.model';
import { PlatformFirmService } from '../../../core/services/platform-firm.service';
import { PlatformPlanService } from '../../../core/services/platform-plan.service';
import { Button } from '../../../shared/components/button/button';
import { InputComponent } from '../../../shared/components/input/input';
import { LoaderComponent } from '../../../shared/components/loader/loader';
import { Page, PageButton } from '../../../shared/components/page/page';
import { Toggle } from '../../../shared/components/toggle/toggle';
import { planErrorView } from '../../../shared/utils/plan-view';
import { PlanCardComponent } from '../../subscription/plan-card.component';

/**
 * Console: pré-visualização da vitrine (CC-RN-03). Mostra os planos como o escritório escolhido os veria (sem escolher,
 * como um escritório qualquer), com ou sem os rascunhos, para um número de empresas simulado. Os cards são os mesmos
 * da vitrine, com o selo "Pré-visualização" e, em cada um, a visibilidade e o status da versão.
 */
@Component({
  selector: 'app-platform-plan-preview',
  standalone: true,
  imports: [ReactiveFormsModule, FaIconComponent, Button, InputComponent, LoaderComponent, Page, Toggle, PlanCardComponent],
  templateUrl: './platform-plan-preview.component.html',
  styleUrl: './platform-plan-preview.component.scss',
})
export class PlatformPlanPreviewComponent implements OnInit {
  private readonly service = inject(PlatformPlanService);
  private readonly firmService = inject(PlatformFirmService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly showcase = signal<PlanShowcaseDTO | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly firm = signal<{ id: string; name: string } | null>(null);
  readonly cycle = signal<PlanCycle>('MONTHLY');
  readonly cycles: PlanCycle[] = ['MONTHLY', 'ANNUAL'];
  readonly cycleLabels = PLAN_CYCLE_LABELS;

  readonly firmForm = this.fb.group({ search: [''] });
  readonly draftsControl = new FormControl(false, { nonNullable: true });
  readonly companiesControl = new FormControl<string | number | null>('');
  readonly searchFirms = (term: string): Observable<{ id: string; name: string }[]> =>
    this.firmService.getAll({ page: 0, size: 8 }, { q: term }).pipe(map((page) => page.content));

  readonly eyeIcon = faEye;
  readonly warnIcon = faTriangleExclamation;
  readonly pageButtons: PageButton[] = [
    { label: 'Voltar', icon: 'arrow-left', variant: 'outlined', severity: 'secondary', handler: () => this.router.navigate(['/plataforma/planos']) },
  ];

  ngOnInit(): void {
    this.load();
    this.draftsControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
    this.companiesControl.valueChanges
      .pipe(debounceTime(500), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.load());
  }

  selectFirm(firm: { id: string; name: string }): void {
    if (!firm?.id) return;
    this.firm.set(firm);
    this.load();
  }

  clearFirm(): void {
    this.firm.set(null);
    this.firmForm.reset({ search: '' });
    this.load();
  }

  load(): void {
    const raw = String(this.companiesControl.value ?? '').trim();
    const companies = raw ? Number(raw) : null;
    if (companies != null && (!Number.isInteger(companies) || companies < 1 || companies > 100000)) {
      this.error.set('Informe de 1 a 100.000 empresas.');
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.service
      .preview({ firmId: this.firm()?.id, includeDrafts: this.draftsControl.value, companies })
      .subscribe({
        next: (showcase) => {
          this.showcase.set(showcase);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.error.set(planErrorView(error, 'Não foi possível abrir a pré-visualização.').message);
        },
      });
  }
}
