import { Component, computed, ElementRef, EventEmitter, HostListener, input, Output, viewChild, effect } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import {
  CAPTURE_CHANNEL_LABELS,
  CAPTURE_DIRECT_LAST_STATUS_LABELS,
  CAPTURE_STAGE_LABELS,
  CAPTURE_STATUS_LABELS,
  CAPTURE_STATUS_TONES,
  CaptureChannel,
  CapturePanelDetailDTO,
  CaptureSideDTO,
  CaptureStageStatusDTO,
  CaptureScope,
  CaptureStatus,
  displayPosition,
} from '../../core/models/capture-panel.model';
import { Button } from '../../shared/components/button/button';
import { LoaderComponent } from '../../shared/components/loader/loader';
import { formatLocalDate, formatLocalDateTime } from '../../shared/utils/format';
import { dateTimeOrNever, failureText, freshnessView, shortDateTime, shortMonth, sideMemoText, timeOf } from './capture-format';
import { completenessBadge, groupByMonth, ORIGIN_NOTE, rowView, signalView } from './capture-completeness';
import { NsuHealthStripComponent } from './nsu-strip/nsu-health-strip.component';
import { CAPTURE_MODE_HINTS, CAPTURE_MODE_LABELS, captureMode, gapText, lagText, NO_COUNT_TEXT, noCountInNsu, parallelLines } from './capture-nsu';
import { CAPTURE_STATUS_ICONS, CertificateActionView, isMissingCertificateStage, priorityRequestText, SyncButtonView } from './capture-view';

interface DocLine {
  label: string;
  at: string | null;
}

/**
 * Detalhe da empresa no painel de captura (F-CP-2, CP-RN-09): cada número com a memória de onde veio - contadores
 * com a janela, "vindas do SIEG" e "no Taxify (qualquer origem)", o mês anterior, a última nota por origem, SEFAZ e ADN, as falhas por
 * etapa (resolvidas ou não) e a recuperação. Painel lateral; Esc fecha.
 */
@Component({
  selector: 'app-capture-detail-panel',
  standalone: true,
  imports: [FaIconComponent, RouterLink, Button, LoaderComponent, NsuHealthStripComponent],
  templateUrl: './capture-detail-panel.component.html',
  styleUrl: './capture-detail-panel.component.scss',
})
export class CaptureDetailPanelComponent {
  readonly scope = input.required<CaptureScope>();
  /** Nome da linha clicada (aparece no título enquanto o detalhe carrega). */
  readonly title = input('');
  readonly detail = input<CapturePanelDetailDTO | null>(null);
  readonly loading = input(false);
  readonly error = input<string | null>(null);
  readonly sync = input<SyncButtonView | null>(null);
  /** Link para a ficha da empresa (aba Certificado): só no escritório e com COMPANIES_VIEW. */
  readonly canOpenCompany = input(false);
  /** "Enviar certificado" (ADMIN do escritório), orientação (FISCAL) ou nada (plataforma, ou empresa com certificado). */
  readonly certificate = input<CertificateActionView>(null);

  @Output() closed = new EventEmitter<void>();
  @Output() retry = new EventEmitter<void>();
  @Output() syncNow = new EventEmitter<void>();
  @Output() sendCertificate = new EventEmitter<void>();

  readonly isMissingCertificateStage = isMissingCertificateStage;

  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');

  readonly statusLabels: Record<string, string> = CAPTURE_STATUS_LABELS;
  readonly statusTones: Record<string, string> = CAPTURE_STATUS_TONES;
  readonly statusIcons: Record<string, string> = CAPTURE_STATUS_ICONS;
  readonly channelLabels = CAPTURE_CHANNEL_LABELS;
  readonly directLabels = CAPTURE_DIRECT_LAST_STATUS_LABELS;
  readonly channels: CaptureChannel[] = ['SIEG', 'SEFAZ', 'ADN', 'SEFAZ_CTE'];
  readonly formatDate = formatLocalDate;
  readonly formatDateTime = formatLocalDateTime;
  readonly orNever = dateTimeOrNever;
  readonly shortMonth = shortMonth;
  readonly shortDateTime = shortDateTime;
  readonly timeOf = timeOf;
  readonly displayPosition = displayPosition;
  readonly originNote = ORIGIN_NOTE;

  constructor() {
    // Abriu: o foco vai para o painel (leitor de tela anuncia o diálogo; Tab segue dentro dele).
    effect(() => {
      this.panel()?.nativeElement.focus();
    });
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closed.emit();
  }

  /** Memórias prontas do backend (CP-RN-09); a montagem local abaixo de cada uma é só reserva se vier nula. */
  readonly siegQueueText = computed(() => {
    const ready = this.detail()?.memory?.queue;
    if (ready) return ready;
    const sieg = this.detail()?.channels.SIEG;
    if (!sieg) return null;
    const position = displayPosition(sieg.queuePosition);
    if (position == null) return null;
    return sieg.nextAttemptEstimate
      ? `Posição ${position} na fila; estimativa ${shortDateTime(sieg.nextAttemptEstimate)}`
      : `Posição ${position} na fila`;
  });

  readonly verifiedMemo = computed(() => {
    const ready = this.detail()?.memory?.verification;
    if (ready) return ready;
    const sieg = this.detail()?.channels.SIEG;
    if (!sieg) return '';
    const received = sieg.received?.checkedAt ? shortDateTime(sieg.received.checkedAt) : 'nunca';
    const issued = sieg.issued?.checkedAt ? shortDateTime(sieg.issued.checkedAt) : 'nunca';
    return `A mais antiga entre recebidas (${received}) e emitidas (${issued}).`;
  });

  /** Modo da captura SIEG e o NSU (aditivo da spec do NSU); sem o campo, é o modo por período. */
  readonly mode = computed(() => captureMode(this.detail()?.channels.SIEG.mode));
  readonly modeLabel = computed(() => CAPTURE_MODE_LABELS[this.mode()]);
  readonly modeHint = computed(() => CAPTURE_MODE_HINTS[this.mode()]);
  readonly nsu = computed(() => (this.mode() === 'PERIOD' ? null : (this.detail()?.channels.SIEG.nsu ?? null)));
  readonly lagLine = computed(() => lagText(this.nsu()));
  readonly gapLine = computed(() => gapText(this.nsu()?.gap));
  readonly parallelList = computed(() => parallelLines(this.nsu()?.parallel));

  /** "Tudo desta empresa está no Taxify?" (spec CMP): nulo com a chave desligada, e a seção some. */
  readonly completeness = computed(() => {
    const c = this.detail()?.completeness;
    const badge = completenessBadge(c);
    if (!c || !badge) return null;
    return {
      badge,
      signals: (c.signals ?? []).map(signalView),
      months: groupByMonth(c.rows).map((group) => ({ label: group.label, rows: group.rows.map(rowView) })),
    };
  });

  readonly priorityText = computed(() => {
    const request = this.detail()?.channels.SIEG.priorityRequest;
    return request ? priorityRequestText(request, this.scope()) : null;
  });

  readonly lastDocuments = computed<{ nfe: DocLine[]; nfse: DocLine[]; cte: DocLine[] } | null>(() => {
    const docs = this.detail()?.lastDocuments;
    if (!docs) return null;
    return {
      nfe: [
        { label: 'NF-e pelo SIEG', at: docs.nfe.SIEG },
        { label: 'NF-e pela SEFAZ', at: docs.nfe.SEFAZ_DIST },
        { label: 'NF-e por upload', at: docs.nfe.UPLOAD },
      ],
      nfse: [
        { label: 'NFS-e pelo SIEG', at: docs.nfse.SIEG },
        { label: 'NFS-e pelo ADN', at: docs.nfse.ADN },
        { label: 'NFS-e por upload', at: docs.nfse.UPLOAD },
      ],
      cte: docs.cte
        ? [
            { label: 'CT-e pelo SIEG', at: docs.cte.SIEG },
            { label: 'CT-e pela SEFAZ', at: docs.cte.SEFAZ_DFE },
            { label: 'CT-e por upload', at: docs.cte.UPLOAD },
          ]
        : [],
    };
  });

  readonly recoveryText = computed(() => {
    const ready = this.detail()?.memory?.recovery;
    if (ready) return ready;
    const months = this.detail()?.recoveringMonths ?? [];
    if (!months.length) return null;
    const list = months.length === 1 ? months[0] : `${months.slice(0, -1).join(', ')} e ${months[months.length - 1]}`;
    return `Recuperando ${list}`;
  });

  /** Etapas com falha atual primeiro; depois as resolvidas e as com aviso. */
  readonly stages = computed(() =>
    [...(this.detail()?.stages ?? [])].sort((a, b) => Number(b.lastOutcome === 'FAILURE') - Number(a.lastOutcome === 'FAILURE')),
  );

  statusOf(channel: CaptureChannel): CaptureStatus | null {
    return this.detail()?.channels[channel]?.status ?? null;
  }

  freshnessOf(channel: CaptureChannel) {
    return channel === 'SIEG' ? freshnessView(this.detail()?.channels.SIEG.freshness) : null;
  }

  reasonOf(channel: CaptureChannel): string | null {
    return this.detail()?.channels[channel]?.reason ?? null;
  }

  /** SEFAZ e ADN com erro: a mensagem do código seguro (CP-RN-11), se não for a mesma do motivo. */
  directFailureOf(channel: CaptureChannel): string | null {
    if (channel === 'SIEG') return null;
    const direct = this.detail()?.channels[channel];
    if (!direct?.failureCode) return null;
    const text = failureText(direct.failureCode, direct.failureMessage);
    return text === direct.reason ? null : text;
  }

  /** Memória do lado: a pronta do backend; a montada é só reserva ({@link sideMemoText}). */
  sideMemo(side: CaptureSideDTO | null | undefined): string {
    return sideMemoText(side);
  }

  /** Mês dos contadores (um lado verificado no mês anterior mostra os números daquele mês - CP-RN-06). */
  sideMonth(side: CaptureSideDTO | null | undefined): string | null {
    const month = side?.month ?? side?.from;
    return month ? shortMonth(month) : null;
  }

  readonly noCountText = NO_COUNT_TEXT;

  /** No modo NSU a contagem velha não vale: "Sem contagem (captura pelo NSU)" no lugar do total e da falta. */
  noCount(side: CaptureSideDTO | null | undefined): boolean {
    return noCountInNsu(this.mode(), side);
  }

  /** Quantas NF-e do lado estão no Taxify (de qualquer origem); nulo com a chave desligada. */
  present(side: CaptureSideDTO | null | undefined): number | null {
    return side?.present ?? null;
  }

  /** O presente; sem ele (chave desligada), o `storedAnySource` de antes. */
  stored(side: CaptureSideDTO | null | undefined): number | null {
    return side?.present ?? side?.storedAnySource ?? null;
  }

  /** Só a contagem que falta para exibir; a pendência em si é a situação que o backend calculou. */
  missing(side: CaptureSideDTO | null | undefined): number {
    if (noCountInNsu(this.mode(), side)) return 0;
    if (side?.missing != null) return Math.max(side.missing, 0);
    if (!side || side.imported == null || side.totalSieg == null) return 0;
    return Math.max(side.totalSieg - side.imported, 0);
  }

  previousMonthText(side: CaptureSideDTO | null | undefined, what: string): string | null {
    const prev = side?.previousMonth;
    if (!prev) return null;
    if (prev.memory) return prev.memory;
    return `${shortMonth(prev.month)} fechou com ${prev.imported} de ${prev.totalSieg} NF-e ${what}`;
  }

  eventsText(day: string | null | undefined): string {
    return day ? `Cancelamentos dos últimos 3 dias relidos em ${formatLocalDate(day)}` : 'Ainda não varridos';
  }

  stageLabel(stage: CaptureStageStatusDTO): string {
    return CAPTURE_STAGE_LABELS[stage.stage] ?? stage.stage;
  }

  stageFailure(stage: CaptureStageStatusDTO): string | null {
    if (!stage.failureCode) return null;
    return failureText(stage.failureCode, stage.failureMessage, stage.providerStatus);
  }

  stageWarning(stage: CaptureStageStatusDTO): string | null {
    if (!stage.warningCode) return null;
    return failureText(stage.warningCode, stage.warningMessage, stage.providerStatus, stage.warningCount);
  }

  /** "Falhou 3 vezes seguidas; último sucesso em 24/11 14:05" / "última falha em 27/11 09:40 (resolvida)". */
  stageHistory(stage: CaptureStageStatusDTO): string {
    if (stage.memory) {
      return stage.memory;
    }
    const lastFailure = this.detail()?.lastFailure;
    if (lastFailure?.memory && lastFailure.stage === stage.stage) {
      return lastFailure.memory;
    }
    const success = stage.lastSuccessAt ? `último sucesso em ${shortDateTime(stage.lastSuccessAt)}` : 'nunca teve sucesso';
    if (stage.lastOutcome === 'FAILURE') {
      const times = stage.consecutiveFailures === 1 ? '1 vez' : `${stage.consecutiveFailures} vezes seguidas`;
      return `Falhou ${times}; ${success}`;
    }
    const lastOk = stage.lastSuccessAt ? `OK em ${shortDateTime(stage.lastSuccessAt)}` : 'OK';
    return stage.lastFailureAt ? `${lastOk} · última falha em ${shortDateTime(stage.lastFailureAt)} (resolvida)` : lastOk;
  }
}
