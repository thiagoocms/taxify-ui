/**
 * Novo aceite dos termos (NSU-RN-38, P-NSU-14 opção c). Com o aceite pendente, toda rota responde 403
 * `error.terms.acceptance.required` (no topo do corpo: `termsVersion` e `canAccept`), menos o login, a situação de
 * acesso, o cadastro, a plataforma e `GET`/`POST /terms-acceptance`. Só o ADMIN do escritório aceita; vale para o
 * escritório inteiro. Os textos dos termos não ficam no front: só os links que a API manda.
 */
export interface TermsAcceptanceDTO {
  /** O escritório está travado até um ADMIN aceitar `currentVersion`. */
  required: boolean;
  currentVersion: string | null;
  acceptedVersion: string | null;
  /** Horário de Recife, sem fuso. */
  acceptedAt: string | null;
  /** O usuário é ADMIN do escritório. */
  canAccept: boolean;
  termsUrl: string | null;
  privacyUrl: string | null;
  dpaUrl: string | null;
}

export const TERMS_ERRORS = {
  required: 'error.terms.acceptance.required',
  adminOnly: 'error.terms.acceptance.admin.only',
  versionMismatch: 'error.terms.acceptance.version.mismatch',
} as const;

/** Textos de reserva por code (a `message` da API vale mais). */
export const TERMS_ERROR_FALLBACKS: Record<string, string> = {
  [TERMS_ERRORS.required]: 'É preciso aceitar a versão atual dos termos para continuar usando o Taxify.',
  [TERMS_ERRORS.adminOnly]: 'Só o administrador do escritório pode aceitar os termos.',
  [TERMS_ERRORS.versionMismatch]: 'Os termos foram atualizados. Leia a versão atual e aceite de novo.',
};

/** Corpo do 403 (campos extras no topo, como no resto da API). */
export interface TermsRequiredBody {
  code: typeof TERMS_ERRORS.required;
  message?: string;
  termsVersion?: string | null;
  canAccept?: boolean;
}
