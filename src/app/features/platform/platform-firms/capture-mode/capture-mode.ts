import { CaptureChoice, CaptureProviderDTO, CaptureProviderRequestDTO } from '../../../../core/models/capture-provider.model';
import { todayIso } from '../platform-actions';
import { formatLocalDate } from '../../../../shared/utils/format';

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
