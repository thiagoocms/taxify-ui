import { apiErrorBody, apiErrorCode, apiErrorMessage } from '../../../core/models/api-error.model';
import {
  NSU_ERROR_FALLBACKS,
  NSU_ERRORS,
  ParallelByType,
  ParallelCheckId,
  ParallelCheckResult,
  ParallelDayDTO,
  ParallelReportDTO,
} from '../../../core/models/capture-provider.model';

/**
 * Regras de exibição do relatório do paralelo (N2-RN-04 a 08). Tudo vem pronto do backend (contagens e `ready`): aqui só
 * se escolhe o texto. Nada é recalculado.
 */

const nf = new Intl.NumberFormat('pt-BR');
const ratioFormat = new Intl.NumberFormat('pt-BR', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 2 });
const count = (value: number): string => nf.format(value);

export const CHECK_IDS: ParallelCheckId[] = ['C1', 'C2', 'C3', 'C4', 'C5'];

export const CHECK_LABELS: Record<ParallelCheckId, string> = {
  C1: 'Notas só no período',
  C2: 'Falta pela contagem do SIEG',
  C3: 'Eventos achados só no período',
  C4: 'Saúde do fluxo',
  C5: 'Fluxo em dia',
};

export const CHECK_HINTS: Record<ParallelCheckId, string> = {
  C1: 'Notas (NF-e, NFC-e e NFS-e) que o modo por período entregou e o NSU não trouxe em 24 horas. O esperado é zero.',
  C2: 'Notas que o SIEG diz ter e o NSU não entregou, pela contagem do SIEG. O esperado é zero.',
  C3: 'Eventos novos que a varredura do modo por período achou depois de 24 horas. O esperado é zero.',
  C4: 'Primeira carga terminada, sem lacuna aberta, sem falha na hora da rodada e sem erro de leitura parado.',
  C5: 'Parte das consultas do dia em que o fluxo estava em dia.',
};

export const DAY_RESULT_LABELS: Record<ParallelCheckResult, string> = { PASSED: 'Passou', FAILED: 'Reprovou', SKIPPED: 'Sem rodada' };
export const DAY_RESULT_TONES: Record<ParallelCheckResult, string> = { PASSED: 'ok', FAILED: 'danger', SKIPPED: '' };
export const DAY_RESULT_ICONS: Record<ParallelCheckResult, string> = { PASSED: 'circle-check', FAILED: 'circle-xmark', SKIPPED: 'minus' };

/** "NF-e 2 · NFC-e 0 · NFS-e 1" (NFS-e só onde se aplica). */
export function byTypeText(byType: ParallelByType | null | undefined): string {
  if (!byType) return '—';
  const parts = [`NF-e ${count(byType.NFE)}`, `NFC-e ${count(byType.NFCE)}`];
  if (byType.NFSE != null) parts.push(`NFS-e ${count(byType.NFSE)}`);
  return parts.join(' · ');
}

/** "98,1%" a partir da fração do backend (0 a 1); nulo = sem rodada de fluxo no dia. */
export function ratioText(ratio: number | null | undefined): string {
  return ratio == null ? 'sem dado' : ratioFormat.format(ratio);
}

/** Valor curto de cada verificação do dia, como o analista lê ("0", "2", "98,1%"). */
export function checkValueText(day: ParallelDayDTO, check: ParallelCheckId): string {
  const checks = day.checks;
  switch (check) {
    case 'C1':
      return count(checks.onlyPeriod);
    case 'C2':
      return count(checks.countShortfall);
    case 'C3':
      return count(checks.periodEventsFound);
    case 'C4':
      if (checks.pendingReadFailures > 0) return `${count(checks.pendingReadFailures)} não lidos`;
      return checks.streamHealthy ? 'ok' : 'com problema';
    default:
      return ratioText(checks.upToDateRatio);
  }
}

/** Detalhe de uma verificação (por tipo, empresas sem contagem), ou `null` quando não há o que detalhar. */
export function checkDetailText(day: ParallelDayDTO, check: ParallelCheckId): string | null {
  switch (check) {
    case 'C1':
      return day.checks.onlyPeriod > 0 ? byTypeText(day.checks.onlyPeriodByType) : null;
    case 'C2': {
      const parts: string[] = [];
      if (day.checks.countShortfall > 0) parts.push(byTypeText(day.checks.countShortfallByType));
      if (day.checks.countsMissing > 0) {
        parts.push(`${count(day.checks.countsMissing)} ${day.checks.countsMissing === 1 ? 'empresa' : 'empresas'} sem contagem recente`);
      }
      return parts.length ? parts.join(' · ') : null;
    }
    default:
      return null;
  }
}

export interface CheckCell {
  id: ParallelCheckId;
  ok: boolean;
  /** "✓ 0" / "✗ 2": o símbolo e o número juntos (nunca só a cor). */
  text: string;
}

/** Célula de uma verificação num dia; o dia sem rodada não marca nada. */
export function checkCell(day: ParallelDayDTO, check: ParallelCheckId): CheckCell {
  if (day.result === 'SKIPPED') return { id: check, ok: true, text: '—' };
  const ok = !day.failingChecks.includes(check);
  return { id: check, ok, text: `${ok ? '✓' : '✗'} ${checkValueText(day, check)}` };
}

/** "12 de 30 dias". */
export function streakText(streakDays: number, requiredDays: number): string {
  return `${count(streakDays)} de ${count(requiredDays)} ${requiredDays === 1 ? 'dia' : 'dias'}`;
}

/**
 * Por que o "Encerrar paralelo" está desabilitado, ou `null` quando `ready`. A sequência completa mas sem a virada de
 * mês é o caso que mais confunde: a tela diz.
 */
export function notReadyReason(report: Pick<ParallelReportDTO, 'ready' | 'streakDays' | 'requiredDays' | 'crossesMonthTurn'>): string | null {
  if (report.ready) return null;
  if (report.streakDays >= report.requiredDays && !report.crossesMonthTurn) {
    return 'A sequência já tem os dias pedidos, mas ainda não atravessou uma virada de mês.';
  }
  return `Faltam dias seguidos aprovados: a sequência está em ${streakText(report.streakDays, report.requiredDays)}.`;
}

export const OVERDUE_TEXT = 'Atrasado: passou da data-alvo e a saída ainda não foi aprovada.';

function checkName(id: string): string {
  const label = (CHECK_LABELS as Record<string, string>)[id];
  return label ? `${id} (${label.toLowerCase()})` : id;
}

/** Texto do 409/400 da saída do paralelo: a `message` da API vence; a reserva é por code. O `not.ready` lista o que reprovou. */
export function parallelExitErrorText(error: unknown): string {
  const code = apiErrorCode(error);
  const message = apiErrorMessage(error);
  if (code === NSU_ERRORS.notReady) {
    const body = apiErrorBody(error);
    const streak = Number(body?.['streakDays']);
    const required = Number(body?.['requiredDays']);
    const failing = Array.isArray(body?.['failingChecks']) ? (body['failingChecks'] as string[]) : [];
    const progress = !message && Number.isFinite(streak) && Number.isFinite(required) && required > 0 ? ` (${streakText(streak, required)})` : '';
    const checks = failing.length ? ` Reprovaram: ${failing.map(checkName).join(', ')}.` : '';
    return `${message ?? NSU_ERROR_FALLBACKS[NSU_ERRORS.notReady]}${progress}${checks}`;
  }
  if (message) return message;
  return (code && NSU_ERROR_FALLBACKS[code]) || 'Não foi possível encerrar o paralelo. Tente de novo.';
}

/** Dias mostrados antes do "Mostrar todos". */
export const REPORT_DAYS_COLLAPSED = 14;

export function visibleDays(days: ParallelDayDTO[], showAll: boolean): ParallelDayDTO[] {
  return showAll ? days : days.slice(0, REPORT_DAYS_COLLAPSED);
}

/** Verificação do dia mais recente; `null` sem nenhuma rodada ainda. */
export function latestDay(report: Pick<ParallelReportDTO, 'days'> | null | undefined): ParallelDayDTO | null {
  return report?.days?.[0] ?? null;
}

export const NO_DAYS_TEXT = 'Nenhuma verificação rodou ainda neste período. A rotina grava um dia por vez, de manhã.';
