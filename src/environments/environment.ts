export const environment = {
  production: false,
  apiUrl: 'http://localhost:5000/taxify-service/api/v1',
  features: {
    /** Itens NFC-e e CT-e do menu lateral: ligar só depois das telas do NSU em produção (spec do menu, MENU-RN-07). */
    nfceCteMenu: false,
  },
};
