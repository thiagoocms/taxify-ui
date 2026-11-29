export const environment = {
  production: false,
  apiUrl: 'http://localhost:5000/taxify-service/api/v1',
  features: {
    /** Item NFC-e do menu lateral (spec do menu, MENU-RN-07): ligar só depois das telas do NSU em produção. */
    nfceMenu: true,
    /** Item CT-e do menu lateral: liberado sem esperar o NSU, pois a SEFAZ passa a alimentar a tela (CTD, P-CTD-04). */
    cteMenu: true,
  },
};
