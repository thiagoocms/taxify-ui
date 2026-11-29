export type IntegrationType = 'SIEG' | 'ACESSORIAS' | 'CONTA_AZUL';

/** O que o front vê de uma integração — nunca a credencial em si. */
export interface FirmIntegrationStatusDTO {
  type: IntegrationType;
  /** Configurada colando uma chave de API (SIEG, Acessórias) em vez de login OAuth. */
  apiKeyBased: boolean;
  configured: boolean;
  /** Chave mascarada ("••••1234") quando há uma salva. */
  apiKeyHint?: string | null;
  connectedAt?: string | null;
  lastSyncAt?: string | null;
  /** Só SIEG: resultado da validação da chave (nulo = nunca validada). */
  validation?: IntegrationValidation | null;
  validatedAt?: string | null;
  /** Só SIEG: tamanho da conta no SIEG na hora da validação (estimativa de documentos). */
  providerDocuments?: number | null;
}

export const INTEGRATION_LABELS: Record<IntegrationType, string> = {
  SIEG: 'SIEG',
  ACESSORIAS: 'Acessórias',
  CONTA_AZUL: 'Conta Azul',
};

/** Validação da chave do SIEG (N2-RN-16a): aceita, recusada ou não confirmada (SIEG fora do ar na hora). */
export type IntegrationValidation = 'VALID' | 'INVALID' | 'UNVERIFIED';

export const INTEGRATION_ERRORS = {
  siegKeyInvalid: 'error.integration.sieg.key.invalid',
  apiKeyInUse: 'error.integration.api.key.in.use',
} as const;

/** Textos de reserva por code (a `message` da API vence quando vem). */
export const INTEGRATION_ERROR_FALLBACKS: Record<string, string> = {
  [INTEGRATION_ERRORS.siegKeyInvalid]: 'O SIEG recusou esta chave. Confira a X-API-Key e tente de novo.',
  [INTEGRATION_ERRORS.apiKeyInUse]: 'Esta chave já está em uso em outro escritório do Taxify. Fale com o suporte.',
};
