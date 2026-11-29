import { HttpContext, HttpContextToken } from '@angular/common/http';

/**
 * Chamada de fundo cujo erro a própria tela trata em silêncio (sem toast): a revalidação da empresa do contexto
 * de trabalho e o link com empresa fora da carteira (CTX-RN-11 e 19). O 401 continua encerrando a sessão.
 */
export const QUIET_ERRORS = new HttpContextToken<boolean>(() => false);

export function quietErrors(): HttpContext {
  return new HttpContext().set(QUIET_ERRORS, true);
}
