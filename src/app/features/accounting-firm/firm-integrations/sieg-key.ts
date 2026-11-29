import { apiErrorCode, apiErrorMessage, httpStatusOf } from '../../../core/models/api-error.model';
import {
  FirmIntegrationStatusDTO,
  INTEGRATION_ERROR_FALLBACKS,
  IntegrationValidation,
} from '../../../core/models/integration.model';
import { formatLocalDateTime } from '../../../shared/utils/format';

/** Regras de exibição do cartão da chave do SIEG (N2-RN-16 a 18). Nunca a chave: só a situação da validação. */

export interface ValidationView {
  label: string;
  /** `ok`, `danger` ou `warn`: junto do texto e do ícone, nunca só a cor. */
  tone: 'ok' | 'danger' | 'warn';
  icon: 'circle-check' | 'circle-xmark' | 'triangle-exclamation';
  hint: string;
}

const VALIDATION_VIEWS: Record<IntegrationValidation, ValidationView> = {
  VALID: { label: 'Chave aceita pelo SIEG', tone: 'ok', icon: 'circle-check', hint: 'O SIEG confirmou a chave quando ela foi salva.' },
  INVALID: {
    label: 'Chave recusada pelo SIEG',
    tone: 'danger',
    icon: 'circle-xmark',
    hint: 'O SIEG recusou esta chave. Informe a X-API-Key correta para a captura voltar a funcionar.',
  },
  UNVERIFIED: {
    label: 'Chave não confirmada pelo SIEG',
    tone: 'warn',
    icon: 'triangle-exclamation',
    hint: 'O SIEG não respondeu quando a chave foi salva, então ela não foi conferida.',
  },
};

/** Situação da validação do cartão, ou `null` quando a integração não é SIEG, não tem chave ou nunca foi validada. */
export function validationView(status: Pick<FirmIntegrationStatusDTO, 'type' | 'configured' | 'validation'> | undefined): ValidationView | null {
  if (!status || status.type !== 'SIEG' || !status.configured || !status.validation) return null;
  return VALIDATION_VIEWS[status.validation] ?? null;
}

/** "Validada em 29/11/2026 14:30"; vazio sem data. */
export function validatedAtText(status: Pick<FirmIntegrationStatusDTO, 'validatedAt'> | undefined): string | null {
  return status?.validatedAt ? `Validada em ${formatLocalDateTime(status.validatedAt)}` : null;
}

/** Estimativa de documentos da conta no SIEG (o tamanho da primeira carga); é uma estimativa na hora da validação. */
export function providerDocumentsText(status: Pick<FirmIntegrationStatusDTO, 'type' | 'providerDocuments'> | undefined): string | null {
  if (status?.type !== 'SIEG' || status.providerDocuments == null) return null;
  const count = new Intl.NumberFormat('pt-BR').format(status.providerDocuments);
  return `A conta do SIEG tem cerca de ${count} documentos (estimativa na hora da validação); é o tamanho da primeira carga do NSU.`;
}

/** Texto do erro do PUT da chave: a `message` da API vence; a reserva é por code. */
export function keyErrorText(error: unknown): string {
  const message = apiErrorMessage(error);
  if (message) return message;
  const code = apiErrorCode(error);
  if (code && INTEGRATION_ERROR_FALLBACKS[code]) return INTEGRATION_ERROR_FALLBACKS[code];
  if (httpStatusOf(error) === 0) return 'Não foi possível falar com o Taxify. Verifique sua internet.';
  return 'Não foi possível salvar a chave. Tente de novo.';
}

/** Confirmação ao trocar a chave com o NSU ligado: o fluxo da conta antiga não serve para a nova. */
export const REPLACE_KEY_WITH_NSU_TEXT =
  'A captura por NSU está ligada neste escritório. Ao trocar a chave do SIEG, a captura recomeça a primeira carga com a conta nova.';
