/*
 * Configuração da extensão "Taxify Coletor e-Fisco". Os valores entre "__" são trocados pelo build (build.mjs).
 * Os mínimos de ritmo são embutidos e NÃO podem ser reduzidos por plano, opção ou build (PES-RN-19).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.TaxifyEfisco = root.TaxifyEfisco || {}).config = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  return Object.freeze({
    /** Base da API do Taxify (sem barra no fim). Fixa no build: a página do Taxify não escolhe para onde vai o token. */
    TAXIFY_API_BASE: '__TAXIFY_API_BASE__',
    /** Página do Taxify que conecta a extensão (aba "Extensão do Chrome"). */
    TAXIFY_CONNECT_URL: '__TAXIFY_APP_ORIGIN__/captura/saidas-pe?aba=coletor',
    /** Origens que podem mandar mensagens (externally_connectable). */
    TAXIFY_ORIGINS: '__TAXIFY_ORIGINS__'.split(',').filter(Boolean),
    UF: 'PE',

    /** Ritmo mínimo entre duas requisições quaisquer ao e-Fisco: 2,5 s (no máximo 24 por minuto). Embutido. */
    MIN_PAUSE_MS: 2500,
    DEFAULT_PAUSE_MAX_MS: 3000,
    /** Erro de rede: no máximo 1 nova tentativa depois de 30 s; depois para (regra do Tony). */
    NETWORK_RETRY_DELAY_MS: 30000,
    /** Bloco de cota pedido ao Taxify por vez (6.6). */
    DEFAULT_QUOTA_BLOCK: 25,
    /** Espera do captcha antes de desistir (CAPTCHA_ABANDONED). */
    CAPTCHA_TIMEOUT_MS: 30 * 60 * 1000,
    /** Espera do login com certificado (o Fiscal escolhe o certificado no seletor do Chrome). */
    LOGIN_TIMEOUT_MS: 5 * 60 * 1000,
    /** Espera de cada navegação do e-Fisco (consulta, página). */
    NAVIGATION_TIMEOUT_MS: 90 * 1000,

    /** Entrada do e-Fisco (LEV-PE-3 (e): confirmar a URL e os passos até o menu). */
    EFISCO_ENTRY_URL: 'https://efisco.sefaz.pe.gov.br/',
    EFISCO_HOSTS: ['efisco.sefaz.pe.gov.br', 'efiscoi.sefaz.pe.gov.br'],
    /** Hosts das janelas auxiliares de consulta e download, por modelo. */
    QUERY_HOSTS: { '55': 'nfeconsulta.sefaz.pe.gov.br', '65': 'nfce.sefaz.pe.gov.br' },
    ZONE_OFFSET_MINUTES: -180, // America/Recife, sem horário de verão
  });
});
