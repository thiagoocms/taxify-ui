import { Component, computed, inject, input, signal } from '@angular/core';
import { FaIconComponent, FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { faArrowsRotate, faBan, faCircleCheck, faCircleQuestion, faCircleXmark, faClock, faHourglassHalf, faMinus, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { apiErrorMessage, httpStatusOf } from '../../../core/models/api-error.model';
import { CaptureMode, CaptureNsuDTO } from '../../../core/models/capture-panel.model';
import { ParallelReportDTO } from '../../../core/models/capture-provider.model';
import { CapturePanelService } from '../../../core/services/capture-panel.service';
import { Button } from '../../../shared/components/button/button';
import { LoaderComponent } from '../../../shared/components/loader/loader';
import { nsuHealthView } from '../capture-nsu';
import { ParallelReportComponent } from '../parallel-report/parallel-report.component';

/**
 * Saúde do NSU do escritório no canal SIEG: a situação, os motivos, a primeira carga e os documentos não lidos. No modo
 * paralelo, o ADMIN abre o relatório do critério de saída (só contagens) com o link para a comparação por empresa.
 */
@Component({
  selector: 'app-nsu-health-strip',
  standalone: true,
  imports: [FaIconComponent, Button, LoaderComponent, ParallelReportComponent],
  templateUrl: './nsu-health-strip.component.html',
  styleUrl: './nsu-health-strip.component.scss',
})
export class NsuHealthStripComponent {
  private readonly service = inject(CapturePanelService);

  readonly nsu = input<CaptureNsuDTO | null>(null);
  readonly mode = input<CaptureMode>('PERIOD');
  /** Só o ADMIN do escritório vê o relatório do paralelo (o FISCAL recebe 403 da API). */
  readonly admin = input(false);

  readonly view = computed(() => nsuHealthView(this.nsu()));
  readonly showReportToggle = computed(() => this.admin() && this.mode() === 'PARALLEL');

  readonly reportOpen = signal(false);
  readonly report = signal<ParallelReportDTO | null>(null);
  readonly reportLoading = signal(false);
  readonly reportError = signal<string | null>(null);

  constructor() {
    inject(FaIconLibrary).addIcons(faArrowsRotate, faBan, faCircleCheck, faCircleQuestion, faCircleXmark, faClock, faHourglassHalf, faMinus, faTriangleExclamation);
  }

  toggleReport(): void {
    const open = !this.reportOpen();
    this.reportOpen.set(open);
    if (open && !this.report()) this.loadReport();
  }

  loadReport(): void {
    this.reportLoading.set(true);
    this.reportError.set(null);
    this.service.nsuParallel().subscribe({
      next: (report) => {
        this.report.set(report);
        this.reportLoading.set(false);
      },
      error: (error: unknown) => {
        this.reportLoading.set(false);
        this.reportError.set(
          httpStatusOf(error) === 403
            ? 'Só o administrador do escritório vê o relatório do paralelo.'
            : (apiErrorMessage(error) ?? 'Não foi possível carregar o relatório do paralelo. Tente de novo.'),
        );
      },
    });
  }
}
