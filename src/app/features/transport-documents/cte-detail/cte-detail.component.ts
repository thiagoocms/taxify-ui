import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FaIconComponent, FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { faCircleInfo } from '@fortawesome/free-solid-svg-icons';
import { ToastrService } from 'ngx-toastr';
import { EVENT_LABELS } from '../../../core/models/fiscal-xml.model';
import { TransportDocumentDetailDTO, TransportParticipantDTO } from '../../../core/models/transport-document.model';
import { FiscalXmlService } from '../../../core/services/fiscal-xml.service';
import { TransportDocumentService } from '../../../core/services/transport-document.service';
import { Button } from '../../../shared/components/button/button';
import { LoaderComponent } from '../../../shared/components/loader/loader';
import { Page, PageButton } from '../../../shared/components/page/page';
import { downloadBlob } from '../../../shared/utils/download-blob';
import { formatCurrency, formatLocalDateTime, formatPercent } from '../../../shared/utils/format';
import { formatAccessKey, formatDocument } from '../../invoices/invoice-format';
import { CteSourceBadgesComponent } from '../cte-source-badges/cte-source-badges.component';
import {
  describedCode,
  orderedRoles,
  participantLine,
  roleLabel,
  routeText,
  statusLabel,
  SUMMARY_ONLY_NOTICE,
  transportErrorText,
} from '../transport-view';

interface ParticipantBlock {
  key: string;
  title: string;
  participant: TransportParticipantDTO;
}

/**
 * Detalhe do CT-e (NSU-RN-32): participantes, tomador, rota, valores, ICMS, NF-e transportadas (com link para a nota
 * quando ligada), eventos e download do XML. Só exibe o que o backend mandou; valores como vieram do XML.
 */
@Component({
  selector: 'app-cte-detail',
  standalone: true,
  imports: [RouterLink, FaIconComponent, Button, LoaderComponent, Page, CteSourceBadgesComponent],
  templateUrl: './cte-detail.component.html',
  styleUrl: './cte-detail.component.scss',
})
export class CteDetailComponent implements OnInit {
  private readonly service = inject(TransportDocumentService);
  private readonly fiscalXml = inject(FiscalXmlService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toastr = inject(ToastrService);

  constructor() {
    inject(FaIconLibrary).addIcons(faCircleInfo);
  }

  readonly cte = signal<TransportDocumentDetailDTO | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly notice = SUMMARY_ONLY_NOTICE;

  readonly title = computed(() => {
    const cte = this.cte();
    return cte?.number ? `CT-e nº ${cte.number}` : 'CT-e';
  });
  readonly subtitle = computed(() => {
    const cte = this.cte();
    if (!cte) return '';
    return [cte.series ? `Série ${cte.series}` : '', cte.issueDate ? `Emitido em ${formatLocalDateTime(cte.issueDate)}` : '', cte.operationNature ?? '']
      .filter(Boolean)
      .join(' · ');
  });

  readonly participants = computed<ParticipantBlock[]>(() => {
    const cte = this.cte();
    if (!cte) return [];
    const all: [string, string, TransportParticipantDTO | null][] = [
      ['issuer', 'Emitente', cte.issuer],
      ['sender', 'Remetente', cte.sender],
      ['shipper', 'Expedidor', cte.shipper],
      ['receiver', 'Recebedor', cte.receiver],
      ['recipient', 'Destinatário', cte.recipient],
      ['taker', 'Tomador', cte.taker],
    ];
    return all.filter((item): item is [string, string, TransportParticipantDTO] => !!item[2]).map(([key, title, participant]) => ({ key, title, participant }));
  });

  readonly pageButtons = computed<PageButton[]>(() => [
    { label: 'Voltar para CT-e', icon: 'arrow-left', variant: 'text', severity: 'secondary', handler: () => this.back() },
    { label: 'Copiar chave', icon: 'copy', variant: 'outlined', severity: 'secondary', isShow: !!this.cte()?.accessKey, handler: () => this.copyKey() },
    {
      label: 'Baixar XML',
      icon: 'download',
      variant: 'outlined',
      isShow: !!this.cte(),
      isDisabled: !this.cte()?.xmlAvailable,
      tooltip: this.cte()?.xmlAvailable === false ? 'O arquivo XML deste CT-e não está mais disponível.' : undefined,
      handler: () => this.downloadXml(),
    },
  ]);

  readonly formatCurrency = formatCurrency;
  readonly formatPercent = formatPercent;
  readonly formatDateTime = formatLocalDateTime;
  readonly formatAccessKey = formatAccessKey;
  readonly formatDocument = formatDocument;
  readonly participantLine = participantLine;
  readonly orderedRoles = orderedRoles;
  readonly roleLabel = roleLabel;
  readonly statusLabel = statusLabel;
  readonly routeText = routeText;
  readonly describedCode = describedCode;
  readonly eventLabel = (type: string): string => EVENT_LABELS[type] ?? type;

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) {
      this.loading.set(false);
      this.error.set('CT-e não encontrado.');
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.service.getById(id).subscribe({
      next: (cte) => {
        this.cte.set(cte);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.error.set(transportErrorText(error));
      },
    });
  }

  back(): void {
    // Volta à lista com os mesmos filtros quando veio dela.
    const previous = this.router.lastSuccessfulNavigation?.previousNavigation?.finalUrl;
    const url = previous ? this.router.serializeUrl(previous) : '';
    this.router.navigateByUrl(url.startsWith('/ct-e') && !url.startsWith('/ct-e/') ? url : '/ct-e');
  }

  copyKey(): void {
    const key = this.cte()?.accessKey;
    if (key) navigator.clipboard.writeText(key).then(() => this.toastr.success('Chave de acesso copiada.'));
  }

  downloadXml(): void {
    const cte = this.cte();
    if (!cte?.xmlAvailable) return;
    this.fiscalXml.downloadXml(cte.id).subscribe((blob) => downloadBlob(blob, `${cte.accessKey || 'cte'}.xml`));
  }
}
