import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faCircleInfo, faLock, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { ToastrService } from 'ngx-toastr';
import { Subscription } from 'rxjs';
import {
  HOLIDAYS_NOT_LOADED_TEXT,
  MONTH_CLOSING_DISCLAIMER,
  MONTH_CLOSING_ERROR_FALLBACKS,
  PREVIEW_DISCLAIMER,
  SheetDTO,
  SheetObligationDTO,
} from '../../core/models/month-closing.model';
import { KIND_LABELS } from '../../core/models/obligation-catalog.model';
import { TAX_REGIME_LABELS } from '../../core/models/tax-assessment.model';
import { AuthService } from '../../core/services/auth.service';
import { MonthClosingService } from '../../core/services/month-closing.service';
import { WorkContextService } from '../../core/services/work-context.service';
import { Button } from '../../shared/components/button/button';
import { LoaderComponent } from '../../shared/components/loader/loader';
import { MonthNavComponent } from '../../shared/components/month-nav/month-nav.component';
import { Page } from '../../shared/components/page/page';
import { formatDocument } from '../../shared/utils/document-mask';
import { formatInstant, formatLocalDate, formatLocalDateTime } from '../../shared/utils/format';
import { previousMonth } from '../assessment/assessment-format';
import { MarkObligationPanelComponent, MarkOutcome } from './mark-obligation-panel.component';
import {
  badgeClass,
  dueLabel,
  errorText,
  formatMoney,
  formatRateText,
  holidaysNotice,
  isFeatureOff,
  isPreviewBlock,
  originLabel,
  safeSourceUrl,
  sheetBlocks,
  statusBadge,
  statusHint,
  statusLabel,
  statusTone,
} from './month-closing-view';

/**
 * Ficha de digitação da empresa no mês (F-FM-02): as obrigações com prazo, fonte e regra em texto, e os blocos de
 * valores que o Taxify já tem (prévia do DAS, retenções, PIS/COFINS do Presumido, DAE da Fronteira) com a memória de
 * cada linha. Nada é calculado aqui; os valores são prévia e os prazos são apoio (avisos fixos).
 */
@Component({
  selector: 'app-month-closing-sheet',
  standalone: true,
  imports: [RouterLink, FaIconComponent, Button, LoaderComponent, MonthNavComponent, Page, MarkObligationPanelComponent],
  templateUrl: './month-closing-sheet.component.html',
  styleUrl: './month-closing-sheet.component.scss',
})
export class MonthClosingSheetComponent implements OnInit {
  private readonly service = inject(MonthClosingService);
  private readonly auth = inject(AuthService);
  private readonly workContext = inject(WorkContextService);
  private readonly toastr = inject(ToastrService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly infoIcon = faCircleInfo;
  readonly warnIcon = faTriangleExclamation;
  readonly lockIcon = faLock;
  readonly disclaimer = MONTH_CLOSING_DISCLAIMER;
  readonly previewDisclaimer = PREVIEW_DISCLAIMER;

  readonly formatDocument = formatDocument;
  readonly formatMoney = formatMoney;
  readonly formatRate = formatRateText;
  readonly formatDate = formatLocalDate;
  readonly formatDateTime = formatLocalDateTime;
  readonly formatInstant = formatInstant;
  readonly dueLabel = dueLabel;
  readonly statusLabel = statusLabel;
  readonly statusBadge = statusBadge;
  readonly statusHint = statusHint;
  readonly statusTone = statusTone;
  readonly badgeClass = badgeClass;
  readonly originLabel = originLabel;
  readonly isPreviewBlock = isPreviewBlock;
  readonly safeSourceUrl = safeSourceUrl;
  readonly kindLabel = (kind: string): string => KIND_LABELS[kind as keyof typeof KIND_LABELS] ?? kind;
  readonly regimeLabel = (regime: SheetDTO['taxRegime']): string => (regime ? TAX_REGIME_LABELS[regime] : 'Regime não informado');

  /** Marcar exige TAX_ASSESSMENT_CLOSE (o botão também respeita o somente leitura do escritório). */
  readonly canMark = this.auth.can('TAX_ASSESSMENT_CLOSE');

  readonly companyId = signal('');
  readonly month = signal(previousMonth());
  readonly monthNotice = signal<string | null>(null);
  readonly sheet = signal<SheetDTO | null>(null);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly featureOff = signal(false);
  readonly marking = signal<SheetObligationDTO | null>(null);
  private sub: Subscription | null = null;

  readonly blocks = computed(() => sheetBlocks(this.sheet()?.blocks));
  readonly holidays = computed(() => {
    const sheet = this.sheet();
    return sheet ? holidaysNotice(sheet.holidaysLoaded, sheet.holidaysWarning, HOLIDAYS_NOT_LOADED_TEXT) : null;
  });

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.readRoute());
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.readRoute());
  }

  private lastKey = '';

  private readRoute(): void {
    const id = this.route.snapshot.paramMap.get('companyId') ?? '';
    const resolved = this.workContext.initMonth(this.route.snapshot.queryParamMap.get('mes'), previousMonth());
    const key = `${id}|${resolved.month}`;
    if (key === this.lastKey) return;
    this.lastKey = key;
    this.companyId.set(id);
    this.month.set(resolved.month);
    this.monthNotice.set(resolved.notice);
    this.marking.set(null);
    this.load();
  }

  load(): void {
    this.sub?.unsubscribe();
    this.loading.set(true);
    this.loadError.set(null);
    this.sub = this.service.sheet(this.companyId(), this.month()).subscribe({
      next: (sheet) => {
        this.sheet.set(sheet);
        this.featureOff.set(false);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.sheet.set(null);
        if (isFeatureOff(error)) {
          this.featureOff.set(true);
          return;
        }
        this.loadError.set(errorText(error, MONTH_CLOSING_ERROR_FALLBACKS, 'Não foi possível abrir a ficha da empresa.'));
      },
    });
  }

  onMonthChange(month: string): void {
    this.workContext.rememberPeriod({ kind: 'month', month });
    this.router.navigate([], { relativeTo: this.route, queryParams: { mes: month }, replaceUrl: true });
  }

  backParams(): { mes: string } {
    return { mes: this.month() };
  }

  openMark(obligation: SheetObligationDTO): void {
    this.marking.set(obligation);
  }

  closeMark(): void {
    this.marking.set(null);
  }

  onOutcome(outcome: MarkOutcome): void {
    this.marking.set(null);
    if (outcome.kind === 'conflict') {
      this.toastr.warning(outcome.message, 'Obrigação alterada');
    } else {
      this.toastr.success('Marcação salva.', 'Fechamento do mês');
    }
    // Relê a ficha inteira: a situação, a versão e os valores vêm do servidor.
    this.load();
  }
}
