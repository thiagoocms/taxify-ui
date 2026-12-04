import { apiErrorBody, apiErrorCode, apiErrorMessage, httpStatusOf } from '../../core/models/api-error.model';
import { StatePortalCollectorStatusDTO, StatePortalSyncReason } from '../../core/models/state-portal-contract';
import {
  CollectorRunType,
  CollectorStopReason,
  STATE_PORTAL_ERROR_TEXTS,
  STATE_PORTAL_REJECTION_TEXTS,
  StatePortalCoverageModelDTO,
  StatePortalImportTotalsDTO,
  StatePortalModel,
  StatePortalNotApplicableReason,
  StatePortalStatus,
} from '../../core/models/state-portal.model';
import { formatLocalDate } from '../../shared/utils/format';

/**
 * Regras de exibição da captura das saídas no portal estadual (PES). Só texto: situação, datas, dias e previsão vêm
 * prontos do backend; a única conta é a de horas desde a última importação, para o texto da faixa.
 */

export const SOURCE_LABEL = 'Portal estadual – saídas';

export const STATUS_ORDER: StatePortalStatus[] = ['NEVER_IMPORTED', 'STALE', 'NOT_LINKED', 'COVERED', 'NO_RECENT_EMISSION', 'NOT_APPLICABLE'];

export const STATUS_LABELS: Record<StatePortalStatus, string> = {
  NEVER_IMPORTED: 'Nunca importada',
  STALE: 'Desatualizada',
  NOT_LINKED: 'Não vinculada',
  COVERED: 'Em dia',
  NO_RECENT_EMISSION: 'Sem emissão recente',
  NOT_APPLICABLE: 'Não se aplica',
};

export const STATUS_HINTS: Record<StatePortalStatus, string> = {
  NEVER_IMPORTED: 'Emitiu saídas nos últimos 90 dias (por outra origem), mas nada foi importado do e-Fisco ainda.',
  STALE: 'A última nota importada do e-Fisco é mais antiga que o prazo do lembrete.',
  NOT_LINKED: 'A empresa não está na lista "Empresas sob Responsabilidade" do contador no e-Fisco. Vincule a empresa ao contador no e-Fisco.',
  COVERED: 'Importada recentemente. "Importado até" não garante que não faltou nenhuma página no meio do período.',
  NO_RECENT_EMISSION: 'Nenhuma saída deste modelo em 90 dias, por nenhuma origem. Sem lembrete.',
  NOT_APPLICABLE: 'A UF da empresa não tem importação pelo portal estadual. Não é erro.',
};

export const STATUS_TONES: Record<StatePortalStatus, string> = {
  NEVER_IMPORTED: 'danger',
  STALE: 'warn',
  NOT_LINKED: 'warn',
  COVERED: 'ok',
  NO_RECENT_EMISSION: '',
  NOT_APPLICABLE: '',
};

export const STATUS_ICONS: Record<StatePortalStatus, string> = {
  NEVER_IMPORTED: 'circle-xmark',
  STALE: 'clock',
  NOT_LINKED: 'link-slash',
  COVERED: 'circle-check',
  NO_RECENT_EMISSION: 'circle-minus',
  NOT_APPLICABLE: 'circle-minus',
};

export const MODEL_LABELS: Record<StatePortalModel, string> = { '55': 'NF-e', '65': 'NFC-e' };

const NOT_APPLICABLE_TEXT: Record<StatePortalNotApplicableReason, string> = {
  UF_WITHOUT_PROVIDER: 'UF sem importação pelo portal',
  UF_DISABLED: 'UF ainda não ligada',
  COMPANY_WITHOUT_UF: 'empresa sem UF no cadastro',
};

/** Motivos do "Sincronizar agora" para a fonte do portal (SUPOSIÇÃO 7 do contrato). */
export const SYNC_REASON_TEXT: Record<StatePortalSyncReason, string> = {
  UF_WITHOUT_PROVIDER: 'UF sem importação pelo portal',
  UF_DISABLED: 'UF ainda não ligada',
  COMPANY_WITHOUT_UF: 'empresa sem UF no cadastro',
  ASSISTED_ONLY: 'importação pelo ZIP do e-Fisco ou pela extensão do Chrome',
  NO_STATE_REGISTRATION: 'empresa sem IE de PE (a NFC-e exige)',
  NOT_LINKED: 'empresa não vinculada ao contador no e-Fisco',
};

export function statusLabel(status: string | null | undefined): string {
  return (status && STATUS_LABELS[status as StatePortalStatus]) || 'Sem informação';
}

/** "Não se aplica: UF sem importação pelo portal". */
export function notApplicableText(reason: string | null | undefined): string {
  const text = reason ? NOT_APPLICABLE_TEXT[reason as StatePortalNotApplicableReason] : null;
  return text ? `Não se aplica: ${text}` : 'Não se aplica';
}

export function modelLabel(model: string): string {
  return MODEL_LABELS[model as StatePortalModel] ?? `Modelo ${model}`;
}

function plural(count: number, one: string, many: string): string {
  return `${count.toLocaleString('pt-BR')} ${count === 1 ? one : many}`;
}

/** Linha de um modelo na cobertura: "importado até 24/11/2026 · 10 dias sem importar · 3 dias pendentes". */
export function coverageModelText(model: StatePortalCoverageModelDTO): string {
  if (model.status === 'NOT_APPLICABLE') return notApplicableText(model.reason);
  if (model.status === 'NO_RECENT_EMISSION' && !model.coveredUntil) return 'sem saída em 90 dias';
  const parts: string[] = [];
  parts.push(model.coveredUntil ? `importado até ${formatLocalDate(model.coveredUntil)}` : 'nunca importado');
  if (model.daysWithoutImport != null && model.daysWithoutImport > 0) {
    parts.push(plural(model.daysWithoutImport, 'dia sem importar', 'dias sem importar'));
  }
  if (model.pendingDays) parts.push(plural(model.pendingDays, 'dia pendente', 'dias pendentes'));
  if (model.tooManyResultsDays) {
    parts.push(`${plural(model.tooManyResultsDays, 'dia', 'dias')} acima de 500 notas no e-Fisco (coberto pelo SIEG)`);
  }
  return parts.join(' · ');
}

/** Horas inteiras desde a última importação (texto da faixa); nulo sem data. */
export function hoursSince(iso: string | null | undefined, now: Date = new Date()): number | null {
  if (!iso) return null;
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return null;
  return Math.max(0, Math.floor((now.getTime() - at) / 3_600_000));
}

export interface CollectorStrip {
  /** "Última importação de saídas PE: 03/12/2026 10:02" ou "nunca". */
  lastImport: string;
  /** Faixa amarela (PES-RN-28) ou nulo. */
  staleBanner: string | null;
  /** Progresso da carga no modo atraso, ou nulo. */
  catchUp: string | null;
}

/** Faixa da 1b: nulo com a 1b desligada (sem o bloco `collector`). A decisão de "atrasado" é do backend. */
export function collectorStrip(collector: StatePortalCollectorStatusDTO | null | undefined, now: Date = new Date()): CollectorStrip | null {
  if (!collector) return null;
  const hours = hoursSince(collector.lastImportAt, now);
  const lastImport = collector.lastImportAt ? formatDateTimeIso(collector.lastImportAt) : 'nunca';
  let staleBanner: string | null = null;
  if (collector.stale) {
    staleBanner =
      hours == null
        ? 'Saídas de PE ainda não importadas pela extensão. Abra o Chrome e confirme o captcha do e-Fisco.'
        : `Saídas de PE sem importar há ${hours} h. Abra o Chrome e confirme o captcha do e-Fisco.`;
  }
  let catchUp: string | null = null;
  if (collector.mode === 'CATCH_UP' && collector.catchUp && collector.catchUp.pendingDays > 0) {
    const finish = collector.catchUp.estimatedFinishDate
      ? `; previsão de término em ${formatLocalDate(collector.catchUp.estimatedFinishDate)}, se a sessão do e-Fisco continuar válida`
      : '';
    catchUp = `Carga em andamento: ${plural(collector.catchUp.pendingDays, 'dia pendente', 'dias pendentes')} (empresa × modelo × dia)${finish}.`;
  }
  return { lastImport: `Última importação de saídas PE: ${lastImport}`, staleBanner, catchUp };
}

/** ISO com fuso (`2026-12-03T10:02:00-03:00`) → "03/12/2026 10:02", sem conversão (já vem no horário de Recife). */
export function formatDateTimeIso(value: string | null | undefined): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(value ?? '');
  return match ? `${match[3]}/${match[2]}/${match[1]} ${match[4]}:${match[5]}` : formatLocalDate(value);
}

export interface TotalsLine {
  key: keyof StatePortalImportTotalsDTO;
  count: number;
  text: string;
  tone: 'ok' | 'info' | 'warn' | 'danger' | '';
}

const TOTALS_TEXT: { key: keyof StatePortalImportTotalsDTO; one: string; many: string; tone: TotalsLine['tone'] }[] = [
  { key: 'stored', one: 'nota nova gravada', many: 'notas novas gravadas', tone: 'ok' },
  { key: 'alreadyPresent', one: 'nota já estava no Taxify (ganhou a origem do portal)', many: 'notas já estavam no Taxify (ganharam a origem do portal)', tone: 'info' },
  { key: 'events', one: 'evento gravado', many: 'eventos gravados', tone: 'info' },
  { key: 'notRegistered', one: 'nota de emitente sem cadastro no escritório (inclui notas de entrada)', many: 'notas de emitente sem cadastro no escritório (inclui notas de entrada)', tone: 'warn' },
  { key: 'notInPortfolio', one: 'nota de empresa fora da sua carteira', many: 'notas de empresas fora da sua carteira', tone: 'warn' },
  { key: 'notInPlan', one: 'nota de empresa sem importação de XML no plano', many: 'notas de empresas sem importação de XML no plano', tone: 'warn' },
  { key: 'inactive', one: 'nota de empresa inativa', many: 'notas de empresas inativas', tone: 'warn' },
  { key: 'notNfe', one: 'XML de modelo diferente de NF-e/NFC-e', many: 'XMLs de modelo diferente de NF-e/NFC-e', tone: 'warn' },
  { key: 'unsupported', one: 'XML de tipo não aceito', many: 'XMLs de tipo não aceito', tone: 'warn' },
  { key: 'parseErrors', one: 'XML que não abre', many: 'XMLs que não abrem', tone: 'danger' },
  { key: 'ignoredCteAuthorized', one: 'arquivo _cteAtz ignorado', many: 'arquivos _cteAtz ignorados', tone: '' },
  { key: 'ignoredPassageRecord', one: 'arquivo _RegPassag ignorado', many: 'arquivos _RegPassag ignorados', tone: '' },
  { key: 'ufMismatch', one: 'nota de emitente fora de PE (gravada, só aviso)', many: 'notas de emitentes fora de PE (gravadas, só aviso)', tone: 'info' },
];

/** Linhas do resumo da importação, só as contagens maiores que zero, na ordem de importância. */
export function totalsLines(totals: StatePortalImportTotalsDTO | null | undefined): TotalsLine[] {
  if (!totals) return [];
  return TOTALS_TEXT.filter((item) => (totals[item.key] ?? 0) > 0).map((item) => ({
    key: item.key,
    count: totals[item.key],
    text: plural(totals[item.key], item.one, item.many),
    tone: item.tone,
  }));
}

/** Frase de topo: "104 XMLs lidos em 3 arquivos: 30 novas, 20 já existiam". */
export function totalsHeadline(files: number, totals: StatePortalImportTotalsDTO | null | undefined): string {
  if (!totals) return '';
  return `${plural(totals.xmlRead, 'XML lido', 'XMLs lidos')} em ${plural(files, 'arquivo', 'arquivos')}: ${plural(totals.stored, 'nota nova', 'notas novas')} e ${plural(totals.alreadyPresent, 'já existente', 'já existentes')}.`;
}

export function rejectionText(code: string): string {
  return STATE_PORTAL_REJECTION_TEXTS[code] ?? code;
}

/** Só ZIP e XML entram na lista; o resto é recusado na escolha (o backend valida quantidade e tamanho). */
export function acceptedFile(name: string): boolean {
  return /\.(zip|xml)$/i.test(name.trim());
}

/** "1,2 MB" / "350 KB". */
export function fileSizeText(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;
  return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString('pt-BR')} KB`;
}

/** Mensagem do erro: a da API; senão a de reserva por code (com `maxFiles`/`maxMb` do topo do corpo); senão por status. */
export function errorText(error: unknown, fallback: string): string {
  const message = apiErrorMessage(error);
  if (message) return message;
  const code = apiErrorCode(error);
  const body = apiErrorBody(error) ?? {};
  if (code && STATE_PORTAL_ERROR_TEXTS[code]) {
    return STATE_PORTAL_ERROR_TEXTS[code]
      .replace('{maxFiles}', String(body['maxFiles'] ?? '?'))
      .replace('{maxMb}', String(body['maxMb'] ?? '?'));
  }
  if (httpStatusOf(error) === 0) return 'Não foi possível conectar ao servidor. Verifique sua conexão e tente de novo.';
  if (httpStatusOf(error) === 413) return 'Os arquivos passam do tamanho aceito por envio. Envie em partes.';
  return fallback;
}

export const STOP_REASON_LABELS: Record<CollectorStopReason, string> = {
  COMPLETED: 'Concluída',
  LIMIT_REACHED: 'Teto de consultas atingido',
  LOGGED_OUT: 'Sessão do e-Fisco encerrada',
  HTTP_ERROR: 'Erro HTTP do e-Fisco',
  UNEXPECTED_PAGE: 'Página inesperada do e-Fisco',
  UNEXPECTED_DOWNLOAD: 'Download inesperado (não era ZIP)',
  TAB_CLOSED: 'Aba do e-Fisco fechada',
  IMPORT_FAILED: 'Falha ao enviar ao Taxify',
  STOPPED_BY_USER: 'Parada pelo Fiscal',
  CAPTCHA_ABANDONED: 'Captcha não confirmado',
};

export const STOP_REASON_TONES: Record<CollectorStopReason, string> = {
  COMPLETED: 'ok',
  LIMIT_REACHED: 'info',
  LOGGED_OUT: 'warn',
  HTTP_ERROR: 'danger',
  UNEXPECTED_PAGE: 'danger',
  UNEXPECTED_DOWNLOAD: 'danger',
  TAB_CLOSED: 'warn',
  IMPORT_FAILED: 'danger',
  STOPPED_BY_USER: '',
  CAPTCHA_ABANDONED: 'warn',
};

export const RUN_TYPE_LABELS: Record<CollectorRunType, string> = {
  MAIN: 'Rodada diária',
  INTRADAY: 'Rodada a cada 2 h',
  CATCH_UP: 'Rodada de atraso',
  MANUAL: 'Manual',
};

/** "Teto de consultas atingido" / "Erro HTTP do e-Fisco (503)" / "Em andamento" / "Abandonada". */
export function runOutcomeText(run: { status: string; stopReason: string | null; httpStatus: number | null }): string {
  if (run.status === 'STARTED') return 'Em andamento';
  if (run.status === 'ABANDONED') return 'Abandonada (sem sinal da extensão por 10 min)';
  const label = run.stopReason ? STOP_REASON_LABELS[run.stopReason as CollectorStopReason] ?? run.stopReason : 'Encerrada';
  return run.stopReason === 'HTTP_ERROR' && run.httpStatus ? `${label} (${run.httpStatus})` : label;
}

/** Segunda linha das contagens de uma execução: notas novas e já existentes (de `importTotals`) e a versão, se vier. */
export function runImportText(run: {
  importTotals?: { stored: number; alreadyPresent: number } | null;
  skippedTooMany?: number | null;
  extensionVersion?: string | null;
}): string {
  const stored = run.importTotals?.stored ?? 0;
  const present = run.importTotals?.alreadyPresent ?? 0;
  const parts = [`${stored} ${stored === 1 ? 'nova' : 'novas'}`, `${present} ${present === 1 ? 'já existente' : 'já existentes'}`];
  if (run.skippedTooMany) parts.push(`${run.skippedTooMany} ${run.skippedTooMany === 1 ? 'dia' : 'dias'} acima de 500`);
  if (run.extensionVersion) parts.push(`extensão ${run.extensionVersion}`);
  return parts.join(' · ');
}

export function runOutcomeTone(run: { status: string; stopReason: string | null }): string {
  if (run.status === 'STARTED') return 'info';
  if (run.status === 'ABANDONED') return 'warn';
  return run.stopReason ? STOP_REASON_TONES[run.stopReason as CollectorStopReason] ?? '' : '';
}

/** Total de páginas a partir do formato `{page, size, totalElements}` da API. */
export function totalPagesOf(page: { size: number; totalElements: number } | null | undefined): number {
  if (!page || page.size <= 0) return 0;
  return Math.ceil(page.totalElements / page.size);
}

export interface PortalChannelView {
  label: string;
  tone: string;
  /** "importado até 24/11/2026 · 10 dias sem importar"; nulo quando não há o que dizer. */
  text: string | null;
}

/** Canal `STATE_PORTAL` na coluna "Canais" do painel (6.4). */
export function portalChannelView(
  channel: { status: string; reason?: string | null; coveredUntil: string | null; daysWithoutImport: number | null } | null | undefined,
): PortalChannelView | null {
  if (!channel) return null;
  const status = channel.status as StatePortalStatus;
  let text: string | null = null;
  if (status === 'NOT_APPLICABLE') {
    text = notApplicableText(channel.reason);
  } else if (status === 'NOT_LINKED') {
    text = 'vincule ao contador no e-Fisco';
  } else if (channel.coveredUntil) {
    text = `importado até ${formatLocalDate(channel.coveredUntil)}`;
    if (channel.daysWithoutImport) text += ` · ${plural(channel.daysWithoutImport, 'dia sem importar', 'dias sem importar')}`;
  }
  return { label: statusLabel(status), tone: STATUS_TONES[status] ?? '', text };
}
