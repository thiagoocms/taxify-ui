/**
 * Modo de captura do SIEG por escritório (spec 2026-11-27 captura SIEG por NSU, seção 6, F-NSU-02).
 * `GET/PUT /platform/firms/{firmId}/capture-providers`, só admin da plataforma.
 */

/** Modo gravado: por período ou por NSU (o paralelo é um NSU com data final). */
export type CaptureStoredMode = 'PERIOD' | 'NSU';

/** Modo em vigor hoje (`effectiveMode`): leva em conta a data do paralelo e o NSU ligado no ambiente. */
export type CaptureEffectiveMode = 'PERIOD' | 'PARALLEL' | 'NSU';

export interface CaptureProviderDTO {
  firmId: string;
  providerKey: string;
  mode: CaptureStoredMode;
  enabled: boolean;
  validFrom: string | null;
  parallelUntil: string | null;
  effectiveMode: CaptureEffectiveMode;
  /** NSU ligado no ambiente; desligado, todo escritório captura por período. */
  nsuEnabledInEnvironment: boolean;
  /** Duração padrão do paralelo, em dias (configuração do ambiente). */
  parallelDays: number;
}

export interface CaptureProviderRequestDTO {
  providerKey?: 'SIEG';
  mode: CaptureStoredMode;
  parallelUntil?: string | null;
  /** `false` com `mode: NSU` = NSU direto; não pode vir com `parallelUntil` (400 `invalidField: parallel`). */
  parallel?: boolean;
}

/** O que o admin escolhe na tela (o backend só conhece `mode` e `parallelUntil`). */
export type CaptureChoice = 'PERIOD' | 'PARALLEL' | 'NSU';

export const CAPTURE_ERRORS = {
  filterInvalid: 'error.capture.filter.invalid',
} as const;

/** Campo recusado no 400 (`invalidField`) para o texto de reserva. */
export const CAPTURE_FIELD_LABELS: Record<string, string> = {
  mode: 'o modo de captura',
  providerKey: 'o provedor',
  parallelUntil: 'a data final do paralelo',
  parallel: 'a combinação de NSU direto com data final',
};
