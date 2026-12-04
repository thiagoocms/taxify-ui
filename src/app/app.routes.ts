import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { anyPermissionGuard, permissionGuard } from './core/guards/permission.guard';
import { platformAdminGuard } from './core/guards/platform-admin.guard';
import { ibsCbsSimulationGuard, monthClosingGuard, stockCreditGuard } from './core/guards/reform-feature.guard';

export const routes: Routes = [
  // ------------------------------------------------------------------------
  // Área pública (não autenticado): login e cadastro de conta.
  // ------------------------------------------------------------------------
  {
    path: 'auth',
    loadChildren: () => import('./features/auth/auth.routes').then((m) => m.AUTH_ROUTES),
  },
  // Compatibilidade com links antigos.
  { path: 'login', redirectTo: 'auth/login' },
  { path: 'register', redirectTo: 'auth/register' },

  // Retorno do login OAuth da Conta Azul (CONTA_AZUL_REDIRECT_URI aponta para cá).
  // Fora do layout: normalmente abre na janela pop-up do login, sem menu/cabeçalho.
  {
    path: 'integracoes/conta-azul/callback',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/integrations/conta-azul-callback/conta-azul-callback.component').then(
        (m) => m.ContaAzulCallbackComponent,
      ),
  },

  // ------------------------------------------------------------------------
  // Área autenticada.
  // ------------------------------------------------------------------------
  {
    path: '',
    loadComponent: () =>
      import('./shared/layout/shell.component').then((m) => m.ShellComponent),
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'home' },
      {
        path: 'home',
        loadComponent: () => import('./features/home/home.component').then((m) => m.HomeComponent),
      },
      // Submenu "Cadastro" (empresas, planos, usuários) — ver features/cadastro.routes.ts.
      {
        path: 'cadastro',
        loadChildren: () => import('./features/cadastro.routes').then((m) => m.CADASTRO_ROUTES),
      },
      {
        path: 'notas-fiscais',
        canActivate: [permissionGuard('INVOICES_VIEW')],
        loadComponent: () =>
          import('./features/invoices/invoice-xml-list/invoice-xml-list.component').then(
            (m) => m.InvoiceXmlListComponent,
          ),
      },
      {
        path: 'notas-servico',
        canActivate: [permissionGuard('INVOICES_VIEW')],
        loadComponent: () =>
          import('./features/service-invoices/service-invoices.component').then((m) => m.ServiceInvoicesComponent),
      },
      // Minha conta: qualquer usuário logado (troca da própria senha e avisos por e-mail); link do rodapé do resumo.
      {
        path: 'minha-conta',
        loadComponent: () => import('./features/my-account/my-account.component').then((m) => m.MyAccountComponent),
      },
      // Vitrine de planos e pedido de contratação: qualquer usuário do escritório (também em somente leitura).
      {
        path: 'assinatura',
        loadComponent: () =>
          import('./features/subscription/subscription.component').then((m) => m.SubscriptionComponent),
      },
      {
        path: 'ajuda',
        loadComponent: () => import('./features/help/help-center.component').then((m) => m.HelpCenterComponent),
      },
      {
        path: 'ajuda/:id',
        loadComponent: () => import('./features/help/help-center.component').then((m) => m.HelpCenterComponent),
      },
      {
        path: 'auditoria',
        canActivate: [permissionGuard('INVOICES_VIEW')],
        loadComponent: () => import('./features/audit/audit.component').then((m) => m.AuditComponent),
      },
      {
        path: 'fronteira',
        canActivate: [permissionGuard('INVOICES_VIEW')],
        loadComponent: () => import('./features/fronteira/fronteira.component').then((m) => m.FronteiraComponent),
      },
      {
        path: 'retencoes',
        canActivate: [permissionGuard('INVOICES_VIEW')],
        loadComponent: () => import('./features/retentions/retentions.component').then((m) => m.RetentionsComponent),
      },
      {
        path: 'pendencias',
        canActivate: [permissionGuard('INVOICES_VIEW')],
        loadComponent: () => import('./features/pendencies/pendencies.component').then((m) => m.PendenciesComponent),
      },
      // Painel de controle da captura de XML: ADMIN (escritório inteiro) e INVOICES_SYNC (FISCAL, só a carteira).
      {
        path: 'captura',
        canActivate: [permissionGuard('INVOICES_SYNC')],
        data: { scope: 'firm' },
        loadComponent: () =>
          import('./features/capture-panel/capture-panel.component').then((m) => m.CapturePanelComponent),
      },
      // Paralelo NSU x período e fila de pedidos de período (mesma permissão do painel).
      {
        path: 'captura/comparacao',
        canActivate: [permissionGuard('INVOICES_SYNC')],
        loadComponent: () =>
          import('./features/capture-panel/nsu-comparison.component').then((m) => m.NsuComparisonComponent),
      },
      // Saídas de PE pelo portal estadual (spec 2026-12-04-captura-saidas-por-uf): mesma permissão do painel; a API
      // filtra a carteira do FISCAL e responde 404 com a funcionalidade desligada (a tela explica).
      {
        path: 'captura/saidas-pe',
        canActivate: [permissionGuard('INVOICES_SYNC')],
        loadComponent: () => import('./features/state-portal/state-portal.component').then((m) => m.StatePortalComponent),
      },
      {
        path: 'captura/pedidos',
        canActivate: [permissionGuard('INVOICES_SYNC')],
        loadComponent: () =>
          import('./features/capture-panel/period-requests.component').then((m) => m.PeriodRequestsComponent),
      },
      {
        path: 'manifestacao',
        canActivate: [permissionGuard('INVOICES_VIEW')],
        loadComponent: () =>
          import('./features/invoices/manifestation/manifestation.component').then((m) => m.ManifestationComponent),
      },
      {
        path: 'notas-fiscais/:id',
        canActivate: [permissionGuard('INVOICES_VIEW')],
        loadComponent: () =>
          import('./features/invoices/invoice-detail/invoice-detail.component').then(
            (m) => m.InvoiceDetailComponent,
          ),
      },
      // CT-e da empresa (NSU-RN-32; MENU-RN-09): lista e detalhe; a lista de NF-e não traz CT-e.
      {
        path: 'ct-e',
        canActivate: [permissionGuard('INVOICES_VIEW')],
        loadComponent: () =>
          import('./features/transport-documents/cte-list/cte-list.component').then((m) => m.CteListComponent),
      },
      {
        path: 'ct-e/:id',
        canActivate: [permissionGuard('INVOICES_VIEW')],
        loadComponent: () =>
          import('./features/transport-documents/cte-detail/cte-detail.component').then((m) => m.CteDetailComponent),
      },
      {
        path: 'apuracao',
        canActivate: [permissionGuard('TAX_ASSESSMENT_VIEW')],
        loadComponent: () =>
          import('./features/assessment/tax-assessment.component').then((m) => m.TaxAssessmentComponent),
      },
      // Fechamento do mês (fase 1): só com a funcionalidade ligada; desligada, o backend responde 404 de qualquer jeito.
      {
        path: 'fechamento',
        canActivate: [permissionGuard('TAX_ASSESSMENT_VIEW'), monthClosingGuard],
        loadComponent: () =>
          import('./features/month-closing/month-closing-board.component').then((m) => m.MonthClosingBoardComponent),
      },
      {
        path: 'fechamento/:companyId',
        canActivate: [permissionGuard('TAX_ASSESSMENT_VIEW'), monthClosingGuard],
        loadComponent: () =>
          import('./features/month-closing/month-closing-sheet.component').then((m) => m.MonthClosingSheetComponent),
      },
      {
        path: 'relatorios',
        canActivate: [permissionGuard('TAX_ASSESSMENT_VIEW')],
        loadComponent: () => import('./features/reports/reports.component').then((m) => m.ReportsComponent),
      },
      {
        path: 'apuracao/:companyId',
        canActivate: [permissionGuard('TAX_ASSESSMENT_VIEW')],
        loadComponent: () =>
          import('./features/assessment/tax-assessment-detail/tax-assessment-detail.component').then(
            (m) => m.TaxAssessmentDetailComponent,
          ),
      },
      // Reforma Tributária: levantamento do crédito presumido de CBS sobre o estoque (F5a). Só com o recurso ligado.
      { path: 'reforma', pathMatch: 'full', redirectTo: 'reforma/credito-estoque' },
      // Consulta (só leitura) das alíquotas de IBS/CBS por ano, para quem confere notas ou apura (menu, MENU-RN-10).
      {
        path: 'reforma/aliquotas-ibs-cbs',
        canActivate: [anyPermissionGuard('INVOICES_VIEW', 'TAX_ASSESSMENT_VIEW')],
        loadComponent: () =>
          import('./features/reform/ibs-cbs-rates-reference/ibs-cbs-rates-reference.component').then(
            (m) => m.IbsCbsRatesReferenceComponent,
          ),
      },
      // Calculadora de IBS/CBS (F-CA-02): simulação de uma operação, só com o recurso ligado.
      {
        path: 'reforma/calculadora',
        canActivate: [anyPermissionGuard('INVOICES_VIEW', 'TAX_ASSESSMENT_VIEW'), ibsCbsSimulationGuard],
        loadComponent: () =>
          import('./features/reform/ibs-cbs-calculator/ibs-cbs-calculator.component').then(
            (m) => m.IbsCbsCalculatorComponent,
          ),
      },
      {
        path: 'reforma/credito-estoque',
        canActivate: [permissionGuard('TAX_ASSESSMENT_VIEW'), stockCreditGuard],
        loadComponent: () =>
          import('./features/reform/stock-credit/stock-credit.component').then((m) => m.StockCreditComponent),
      },
      // Console da plataforma (CS Hub): escritórios, situação de acesso e revisão.
      { path: 'plataforma', pathMatch: 'full', redirectTo: 'plataforma/escritorios' },
      {
        path: 'plataforma/escritorios',
        canActivate: [platformAdminGuard],
        loadComponent: () =>
          import('./features/platform/platform-firms/platform-firms.component').then((m) => m.PlatformFirmsComponent),
      },
      // Captura de todos os escritórios (CS Hub). Desligada no ambiente, a API responde 404 e a tela explica.
      {
        path: 'plataforma/captura',
        canActivate: [platformAdminGuard],
        data: { scope: 'platform' },
        loadComponent: () =>
          import('./features/capture-panel/capture-panel.component').then((m) => m.CapturePanelComponent),
      },
      // Saúde do NSU por escritório e erros de leitura (o e-mail de alerta aponta para esta rota).
      {
        path: 'plataforma/captura-nsu',
        canActivate: [platformAdminGuard],
        loadComponent: () =>
          import('./features/platform/nsu-health/nsu-console.component').then((m) => m.NsuConsoleComponent),
      },
      // Alíquotas de referência de IBS/CBS por ano, com status (F1a-0): dado global, mantido pela CS Hub.
      {
        path: 'plataforma/aliquotas-ibs-cbs',
        canActivate: [platformAdminGuard],
        loadComponent: () =>
          import('./features/platform/ibs-cbs-rates/ibs-cbs-rate-list.component').then((m) => m.IbsCbsRateListComponent),
      },
      // Catálogo de obrigações e feriados do fechamento do mês (dado público, mantido pela CS Hub; não dependem da flag).
      {
        path: 'plataforma/obrigacoes',
        canActivate: [platformAdminGuard],
        loadComponent: () =>
          import('./features/platform/obligations/obligation-type-list.component').then((m) => m.ObligationTypeListComponent),
      },
      {
        path: 'plataforma/feriados',
        canActivate: [platformAdminGuard],
        loadComponent: () =>
          import('./features/platform/obligations/holiday-list.component').then((m) => m.HolidayListComponent),
      },
      // Catálogo de planos do Taxify (vitrine, versões, publicação, pré-visualização) e pedidos de contratação.
      {
        path: 'plataforma/planos',
        canActivate: [platformAdminGuard],
        loadComponent: () =>
          import('./features/platform/plans/platform-plan-list.component').then((m) => m.PlatformPlanListComponent),
      },
      {
        path: 'plataforma/planos/pre-visualizacao',
        canActivate: [platformAdminGuard],
        loadComponent: () =>
          import('./features/platform/plans/platform-plan-preview.component').then((m) => m.PlatformPlanPreviewComponent),
      },
      {
        path: 'plataforma/planos/:id',
        canActivate: [platformAdminGuard],
        loadComponent: () =>
          import('./features/platform/plans/platform-plan-detail.component').then((m) => m.PlatformPlanDetailComponent),
      },
      {
        path: 'plataforma/pedidos-contratacao',
        canActivate: [platformAdminGuard],
        loadComponent: () =>
          import('./features/platform/contact-requests/contact-request-list.component').then(
            (m) => m.ContactRequestListComponent,
          ),
      },
      // Rollout de funcionalidades: catálogo, estágio, kill switch, escritórios do piloto e histórico.
      {
        path: 'plataforma/funcionalidades',
        canActivate: [platformAdminGuard],
        loadComponent: () =>
          import('./features/platform/features/platform-feature-list.component').then((m) => m.PlatformFeatureListComponent),
      },
      {
        path: 'plataforma/funcionalidades/:key',
        canActivate: [platformAdminGuard],
        loadComponent: () =>
          import('./features/platform/features/platform-feature-detail.component').then((m) => m.PlatformFeatureDetailComponent),
      },
      // Compatibilidade com links antigos.
      { path: 'companies', redirectTo: 'cadastro/empresas' },
      { path: 'planos', redirectTo: 'cadastro/planos' },
      { path: 'usuarios', redirectTo: 'cadastro/usuarios' },
    ],
  },
  { path: '**', redirectTo: '' },
];
