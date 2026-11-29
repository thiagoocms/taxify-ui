import {
  CaptureChoice,
  CaptureCredentialDTO,
  CaptureProviderDTO,
  CaptureProviderRequestDTO,
  CredentialValidation,
  OVERRIDE_REASON_LABELS,
  ParallelExitDTO,
  ParallelOverrideReason,
  PRECONDITION_LABELS,
  PreconditionCode,
} from '../../../../core/models/capture-provider.model';
import { todayIso } from '../platform-actions';
import { formatInstant, formatLocalDate } from '../../../../shared/utils/format';

export const ENVIRONMENT_OFF_NOTICE =
  'A captura por NSU está desligada no ambiente: a troca é gravada, mas nada roda por NSU até ela ser ligada.';

/** Soma dias a uma data "aaaa-mm-dd" sem depender do fuso do navegador. */
export function addDaysIso(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** Modo em vigor, como o analista lê: "Por período", "Paralelo até 28/12/2026" ou "NSU". */
export function effectiveModeText(provider: CaptureProviderDTO): string {
  switch (provider.effectiveMode) {
    case 'NSU':
      return 'NSU';
    case 'PARALLEL':
      return provider.parallelUntil ? `Paralelo até ${formatLocalDate(provider.parallelUntil)}` : 'Paralelo';
    default:
      return 'Por período';
  }
}

/** NSU desligado no ambiente (o backend informa; ausente = não avisa). */
export function nsuOffInEnvironment(provider: CaptureProviderDTO): boolean {
  return provider.nsuEnabledInEnvironment === false;
}

/** O que está gravado quando o ambiente não deixa rodar: "Gravado: paralelo até 28/12/2026" ou "Gravado: NSU". */
export function storedModeText(provider: CaptureProviderDTO, today: string = todayIso()): string | null {
  if (!nsuOffInEnvironment(provider) || !provider.enabled || provider.mode !== 'NSU') return null;
  if (provider.parallelUntil && provider.parallelUntil >= today) {
    return `Gravado: paralelo até ${formatLocalDate(provider.parallelUntil)}`;
  }
  return 'Gravado: NSU';
}

/** O que a tela oferece a partir do modo em vigor (o paralelo sempre pode ter a data trocada). */
export function availableChoices(provider: CaptureProviderDTO): CaptureChoice[] {
  const current = provider.effectiveMode;
  const choices: CaptureChoice[] = [];
  if (current !== 'PERIOD' || provider.enabled) choices.push('PERIOD');
  choices.push('PARALLEL');
  if (current !== 'NSU') choices.push('NSU');
  return choices;
}

export const CHOICE_LABELS: Record<CaptureChoice, string> = {
  PERIOD: 'Voltar para por período',
  PARALLEL: 'Ligar NSU em paralelo',
  NSU: 'Ligar NSU direto',
};

/** Erro da data do paralelo (vazia ou anterior a hoje); `null` = válida. O backend continua recusando data passada. */
export function parallelDateError(date: string, today: string): string | null {
  if (!date) return 'Informe a data final do paralelo.';
  if (date < today) return 'A data final não pode ser anterior a hoje.';
  return null;
}

/** Corpo do PUT. NSU direto é `parallel: false` sem data final. */
export function buildRequest(choice: CaptureChoice, parallelUntil: string): CaptureProviderRequestDTO {
  switch (choice) {
    case 'PERIOD':
      return { providerKey: 'SIEG', mode: 'PERIOD' };
    case 'PARALLEL':
      return { providerKey: 'SIEG', mode: 'NSU', parallelUntil };
    default:
      return { providerKey: 'SIEG', mode: 'NSU', parallel: false };
  }
}

/** Texto da confirmação: o efeito da troca, sem prometer além do que o backend garante. */
export function confirmationText(choice: CaptureChoice, firmName: string, parallelUntil: string, environmentOff = false): string {
  const notice = environmentOff ? `\n\n${ENVIRONMENT_OFF_NOTICE}` : '';
  switch (choice) {
    case 'PERIOD':
      return (
        `Voltar ${firmName} para a captura por período?\n\n` +
        'A captura por NSU deixa de rodar para este escritório. A troca só muda a configuração: nada já capturado é apagado.'
      );
    case 'PARALLEL':
      return (
        `Ligar o NSU em paralelo para ${firmName}?\n\n` +
        `Até ${formatLocalDate(parallelUntil)} as duas capturas (por período e por NSU) rodam e o painel de captura compara o que cada uma trouxe. ` +
        `Depois dessa data o escritório passa a só NSU, se a configuração não for alterada.${notice}`
      );
    default:
      return (
        `Ligar o NSU direto para ${firmName}?\n\n` +
        'Só a captura por NSU roda. A captura automática por período (diária, eventos e NFS-e) deixa de rodar; ' +
        `o modo por período só atende os pedidos da fila. Não há comparação no painel.${notice}`
      );
  }
}

// ------------------------------------------------------------------ Fase 2: aprovação da saída, pré-condições, chave

/** Linha do checklist para ligar o NSU: texto e ✓/✗ (o texto do estado vai junto, nunca só a cor). */
export interface PreconditionRow {
  code: PreconditionCode;
  label: string;
  ok: boolean;
}

export function preconditionRows(provider: Pick<CaptureProviderDTO, 'preconditions'>): PreconditionRow[] {
  return (provider.preconditions ?? []).map((item) => ({
    code: item.code,
    label: PRECONDITION_LABELS[item.code] ?? item.code,
    ok: item.ok,
  }));
}

/** O checklist só importa enquanto o NSU não está em vigor; depois ele é só histórico. */
export function showPreconditions(provider: Pick<CaptureProviderDTO, 'effectiveMode' | 'preconditions'>): boolean {
  return provider.effectiveMode !== 'NSU' && (provider.preconditions?.length ?? 0) > 0;
}

/** O que está pendente no checklist ("Pendente: chave do SIEG..."), ou `null` com tudo marcado. */
export function pendingPreconditionsText(provider: Pick<CaptureProviderDTO, 'preconditions'>): string | null {
  const pending = preconditionRows(provider).filter((row) => !row.ok);
  return pending.length ? `Pendente: ${pending.map((row) => row.label.toLowerCase()).join('; ')}.` : null;
}

const CREDENTIAL_VALIDATION_TEXT: Record<CredentialValidation, string> = {
  VALID: 'Chave aceita pelo SIEG',
  INVALID: 'Chave recusada pelo SIEG',
  UNVERIFIED: 'Chave não confirmada pelo SIEG (o SIEG não respondeu na hora)',
};

/** Linha da chave do SIEG na ficha: situação e estimativa de documentos, nunca a chave. */
export function credentialText(credential: CaptureCredentialDTO | null | undefined): string {
  if (!credential?.configured) return 'Sem chave do SIEG cadastrada';
  const parts = [credential.validation ? CREDENTIAL_VALIDATION_TEXT[credential.validation] : 'Chave cadastrada, ainda não validada'];
  if (credential.validatedAt) parts.push(`validada em ${formatInstant(credential.validatedAt)}`);
  if (credential.providerDocuments != null) {
    parts.push(`conta com cerca de ${new Intl.NumberFormat('pt-BR').format(credential.providerDocuments)} documentos`);
  }
  return parts.join(' · ');
}

/** Aviso da resposta do PUT que ligou o NSU com chave não confirmada. */
export const CREDENTIAL_UNVERIFIED_WARNING =
  'O NSU foi ligado, mas o SIEG não confirmou a chave do escritório na hora. Confira a situação da chave.';

/** "Saída aprovada em 28/12/2026 por fulano: critério cumprido." / "... com exceção (motivo)." / "... NSU direto." */
export function approvalText(exit: ParallelExitDTO | null | undefined): string | null {
  if (!exit) return null;
  const by = exit.approvedBy ? ` por ${exit.approvedBy}` : '';
  const when = `Saída do paralelo aprovada em ${formatInstant(exit.approvedAt)}${by}`;
  if (exit.kind === 'CRITERIA_MET') return `${when}: critério cumprido.`;
  if (exit.kind === 'DIRECT') return `${when}: NSU ligado direto, sem paralelo.`;
  const reason = exit.reason ? OVERRIDE_REASON_LABELS[exit.reason as ParallelOverrideReason] ?? exit.reason : null;
  return `${when}: com exceção${reason ? ` (${reason.toLowerCase()})` : ''}.`;
}

/** Texto da confirmação da saída do paralelo: o efeito, sem prometer além do que o backend garante. */
export function exitConfirmationText(kind: 'CRITERIA_MET' | 'OVERRIDE', firmName: string, reason: ParallelOverrideReason | null): string {
  const effect =
    'O escritório passa a só NSU: a captura automática por período (diária, eventos e NFS-e) deixa de rodar e o painel de captura ' +
    'não compara mais. A aprovação fica registrada com o seu usuário e a data.';
  if (kind === 'CRITERIA_MET') return `Encerrar o paralelo de ${firmName}?\n\nO critério de saída está cumprido. ${effect}`;
  return (
    `Encerrar o paralelo de ${firmName} mesmo sem o critério cumprido?\n\n` +
    `Motivo: ${reason ? OVERRIDE_REASON_LABELS[reason] : 'não informado'}. ${effect}`
  );
}
