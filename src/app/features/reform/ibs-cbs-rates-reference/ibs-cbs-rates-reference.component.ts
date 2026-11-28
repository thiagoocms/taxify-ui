import { Component, computed, inject, OnInit, signal, TemplateRef, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import {
  IBS_CBS_RATE_STATUS_HINTS,
  IBS_CBS_RATE_STATUS_LABELS,
  IBS_CBS_RATE_STATUS_TONES,
  IbsCbsRateDTO,
  IbsCbsRateWarningDTO,
} from '../../../core/models/ibs-cbs-rate.model';
import { FirmAccessService } from '../../../core/services/firm-access.service';
import { IbsCbsRateService } from '../../../core/services/ibs-cbs-rate.service';
import { Button } from '../../../shared/components/button/button';
import { LoaderComponent } from '../../../shared/components/loader/loader';
import { Page, PageButton } from '../../../shared/components/page/page';
import { Table, TableColumn, TableConfig } from '../../../shared/components/table/table';
import {
  formatRateValue,
  generatesFindingsLabel,
  officialActUrl,
  RATES_LOAD_ERROR,
} from './ibs-cbs-rates-reference-view';

/**
 * Consulta das alíquotas de IBS/CBS por ano para o escritório (só leitura; `GET /reform/ibs-cbs-rates`).
 * A edição continua só da plataforma (`/plataforma/aliquotas-ibs-cbs`).
 */
@Component({
  selector: 'app-ibs-cbs-rates-reference',
  standalone: true,
  imports: [FaIconComponent, Button, LoaderComponent, Page, Table],
  templateUrl: './ibs-cbs-rates-reference.component.html',
  styleUrl: './ibs-cbs-rates-reference.component.scss',
})
export class IbsCbsRatesReferenceComponent implements OnInit {
  private readonly service = inject(IbsCbsRateService);
  private readonly router = inject(Router);
  private readonly firmAccess = inject(FirmAccessService);

  readonly rows = signal<IbsCbsRateDTO[]>([]);
  readonly warnings = signal<IbsCbsRateWarningDTO[]>([]);
  readonly loading = signal(false);
  readonly loaded = signal(false);
  readonly failed = signal(false);

  readonly errorText = RATES_LOAD_ERROR;
  readonly warnIcon = faTriangleExclamation;
  readonly statusLabels: Partial<Record<string, string>> = IBS_CBS_RATE_STATUS_LABELS;
  readonly statusTones: Record<string, string> = IBS_CBS_RATE_STATUS_TONES;
  readonly statusHints: Record<string, string> = IBS_CBS_RATE_STATUS_HINTS;
  readonly generatesFindingsLabel = generatesFindingsLabel;
  readonly officialActUrl = officialActUrl;

  /** Admin da plataforma ganha o atalho para a tela de edição. */
  readonly pageButtons = computed<PageButton[]>(() => [
    {
      label: 'Editar no console',
      icon: 'pen',
      variant: 'outlined',
      isShow: this.firmAccess.platformAdmin(),
      handler: () => void this.router.navigate(['/plataforma/aliquotas-ibs-cbs']),
    },
  ]);

  private readonly statusCell = viewChild.required<TemplateRef<unknown>>('statusCell');
  private readonly findingsCell = viewChild.required<TemplateRef<unknown>>('findingsCell');
  private readonly basisCell = viewChild.required<TemplateRef<unknown>>('basisCell');
  private readonly actCell = viewChild.required<TemplateRef<unknown>>('actCell');

  readonly columns = computed<TableColumn[]>(() => [
    { name: 'Ano', property: 'year', cellClass: 'year-cell' },
    { name: 'CBS (%)', property: 'cbsRate', format: formatRateValue, cellClass: 'rate-cell' },
    { name: 'IBS estadual (%)', property: 'ibsStateRate', format: formatRateValue, cellClass: 'rate-cell' },
    { name: 'IBS municipal (%)', property: 'ibsMunicipalRate', format: formatRateValue, cellClass: 'rate-cell' },
    { name: 'Status', cellTemplate: this.statusCell() },
    { name: 'Gera achado', cellTemplate: this.findingsCell() },
    { name: 'Fundamento', cellTemplate: this.basisCell() },
    { name: 'Ato oficial', cellTemplate: this.actCell() },
  ]);

  readonly tableConfig: TableConfig = { headerVisible: true };

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.failed.set(false);
    this.service.reference().subscribe((response) => {
      this.loading.set(false);
      if (!response) {
        // `reference()` devolve nulo na falha de rede ou HTTP; a próxima chamada tenta de novo.
        this.failed.set(true);
        return;
      }
      this.rows.set(response.years ?? []);
      this.warnings.set(response.warnings ?? []);
      this.loaded.set(true);
    });
  }
}
