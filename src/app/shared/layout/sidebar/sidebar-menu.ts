import { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import {
  faBoxesStacked,
  faBuilding,
  faBuildingShield,
  faCalculator,
  faCalendarCheck,
  faCalendarDays,
  faListCheck,
  faChartColumn,
  faCircleQuestion,
  faClipboardCheck,
  faCreditCard,
  faInbox,
  faFileContract,
  faFileInvoice,
  faFileSignature,
  faFolderOpen,
  faHandHoldingDollar,
  faHouse,
  faLandmark,
  faLayerGroup,
  faMagnifyingGlassChart,
  faReceipt,
  faHeartPulse,
  faSatelliteDish,
  faScaleBalanced,
  faPercent,
  faTags,
  faToggleOn,
  faTriangleExclamation,
  faTruck,
  faTruckFast,
  faUsers,
} from '@fortawesome/free-solid-svg-icons';
import { Permission } from '../../../core/models/access.model';

/**
 * Menu lateral em dados (spec 2026-11-28-menu-lateral-agrupado, MENU-RN-01): grupos, itens, ordem, rótulos, rotas e
 * regras de visibilidade e de "ativo". Funções puras: o componente só desenha o resultado.
 */

/** O que as regras de visibilidade precisam saber (montado pelo componente a partir dos serviços). */
export interface MenuContext {
  can: (permission: Permission) => boolean;
  isAdmin: boolean;
  platformAdmin: boolean;
  capturePanelPlatformEnabled: boolean;
  stockCreditEnabled: boolean;
  ibsCbsSimulationEnabled: boolean;
  /** Item NFC-e do menu (funcionalidade `taxify.menu.nfce`). */
  nfceMenu: boolean;
  /** Item CT-e do menu (funcionalidade `taxify.menu.cte`). */
  cteMenu: boolean;
  /** Fechamento do mês (funcionalidade `taxify.fiscal.month-closing-board`). */
  monthClosing: boolean;
}

/** Endereço atual, já separado: `path` sem query e sem barra final; `query` com o valor de cada parâmetro. */
export interface MenuLocation {
  path: string;
  query: Record<string, string>;
}

export interface MenuItem {
  kind: 'item';
  id: string;
  label: string;
  icon: IconDefinition;
  route: string;
  queryParams?: Record<string, string>;
  visible: (ctx: MenuContext) => boolean;
  isActive: (location: MenuLocation, ctx: MenuContext) => boolean;
}

export type MenuGroupId = 'documents' | 'conference' | 'reform' | 'registry' | 'platform';

export interface MenuGroup {
  kind: 'group';
  id: MenuGroupId;
  label: string;
  icon: IconDefinition;
  items: MenuItem[];
}

export type MenuEntry = MenuItem | MenuGroup;

export const MENU_GROUP_IDS: readonly MenuGroupId[] = ['documents', 'conference', 'reform', 'registry', 'platform'];

/** Mesmo caminho ou um filho dele (`/apuracao` e `/apuracao/42`, mas não `/apuracao-x`). */
export function pathIsOrUnder(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(prefix + '/');
}

function item(
  id: string,
  label: string,
  icon: IconDefinition,
  route: string,
  visible: MenuItem['visible'],
  isActive?: MenuItem['isActive'],
  queryParams?: Record<string, string>,
): MenuItem {
  return {
    kind: 'item',
    id,
    label,
    icon,
    route,
    queryParams,
    visible,
    isActive: isActive ?? ((location) => pathIsOrUnder(location.path, route)),
  };
}

const always = () => true;
const invoicesView: MenuItem['visible'] = (ctx) => ctx.can('INVOICES_VIEW');
const assessmentView: MenuItem['visible'] = (ctx) => ctx.can('TAX_ASSESSMENT_VIEW');
const isNfceList = (location: MenuLocation) =>
  pathIsOrUnder(location.path, '/notas-fiscais') && location.query['tipo'] === 'NFCE';

export const MENU: readonly MenuEntry[] = [
  item('home', 'Início', faHouse, '/home', always, (location) => location.path === '/home'),
  item('pendencies', 'Pendências', faTriangleExclamation, '/pendencias', invoicesView),
  {
    kind: 'group',
    id: 'documents',
    label: 'Documentos fiscais',
    icon: faLayerGroup,
    items: [
      // Com NFC-e no menu (flag ligada), a lista com tipo=NFCE é do item NFC-e; o detalhe da nota marca NF-e.
      item(
        'nfe',
        'NF-e',
        faFileInvoice,
        '/notas-fiscais',
        invoicesView,
        (location, ctx) => pathIsOrUnder(location.path, '/notas-fiscais') && !(ctx.nfceMenu && isNfceList(location)),
      ),
      item(
        'nfce',
        'NFC-e',
        faReceipt,
        '/notas-fiscais',
        (ctx) => ctx.can('INVOICES_VIEW') && ctx.nfceMenu,
        isNfceList,
        { tipo: 'NFCE' },
      ),
      item('cte', 'CT-e', faTruckFast, '/ct-e', (ctx) => ctx.can('INVOICES_VIEW') && ctx.cteMenu),
      item('nfse', 'NFS-e', faFileContract, '/notas-servico', invoicesView),
      item('manifestation', 'Manifestação', faFileSignature, '/manifestacao', invoicesView),
      item('capture', 'Captura de XML', faSatelliteDish, '/captura', (ctx) => ctx.can('INVOICES_SYNC')),
    ],
  },
  {
    kind: 'group',
    id: 'conference',
    label: 'Conferência e apuração',
    icon: faMagnifyingGlassChart,
    items: [
      item('audit', 'Auditoria', faClipboardCheck, '/auditoria', invoicesView),
      item('border', 'Fronteira PE', faTruck, '/fronteira', invoicesView),
      item('retentions', 'Retenções', faHandHoldingDollar, '/retencoes', invoicesView),
      item('assessment', 'Apuração', faCalculator, '/apuracao', assessmentView),
      item('month-closing', 'Fechamento', faCalendarCheck, '/fechamento', (ctx) => ctx.can('TAX_ASSESSMENT_VIEW') && ctx.monthClosing),
      item('reports', 'Relatórios', faChartColumn, '/relatorios', assessmentView),
    ],
  },
  {
    kind: 'group',
    id: 'reform',
    label: 'Reforma Tributária',
    icon: faLandmark,
    items: [
      item(
        'ibs-cbs-rates',
        'Alíquotas IBS/CBS',
        faScaleBalanced,
        '/reforma/aliquotas-ibs-cbs',
        (ctx) => ctx.can('INVOICES_VIEW') || ctx.can('TAX_ASSESSMENT_VIEW'),
      ),
      item(
        'ibs-cbs-calculator',
        'Calculadora',
        faPercent,
        '/reforma/calculadora',
        (ctx) => ctx.ibsCbsSimulationEnabled && (ctx.can('INVOICES_VIEW') || ctx.can('TAX_ASSESSMENT_VIEW')),
      ),
      item(
        'stock-credit',
        'Crédito de estoque',
        faBoxesStacked,
        '/reforma/credito-estoque',
        (ctx) => ctx.stockCreditEnabled && ctx.can('TAX_ASSESSMENT_VIEW'),
      ),
    ],
  },
  {
    kind: 'group',
    id: 'registry',
    label: 'Cadastro',
    icon: faFolderOpen,
    items: [
      item('companies', 'Empresas', faBuilding, '/cadastro/empresas', (ctx) => ctx.can('COMPANIES_VIEW')),
      item('plans', 'Planos', faTags, '/cadastro/planos', (ctx) => ctx.can('PLANS_VIEW')),
      item('users', 'Usuários', faUsers, '/cadastro/usuarios', (ctx) => ctx.isAdmin),
    ],
  },
  {
    kind: 'group',
    id: 'platform',
    label: 'Plataforma',
    icon: faBuildingShield,
    items: [
      item('platform-firms', 'Escritórios', faBuildingShield, '/plataforma/escritorios', (ctx) => ctx.platformAdmin),
      item(
        'platform-capture',
        'Captura (plataforma)',
        faSatelliteDish,
        '/plataforma/captura',
        (ctx) => ctx.platformAdmin && ctx.capturePanelPlatformEnabled,
      ),
      item('platform-nsu', 'Captura NSU', faHeartPulse, '/plataforma/captura-nsu', (ctx) => ctx.platformAdmin),
      item('platform-plans', 'Planos do Taxify', faTags, '/plataforma/planos', (ctx) => ctx.platformAdmin),
      item(
        'platform-contact-requests',
        'Pedidos de contratação',
        faInbox,
        '/plataforma/pedidos-contratacao',
        (ctx) => ctx.platformAdmin,
      ),
      item(
        'platform-rates',
        'Alíquotas IBS/CBS (edição)',
        faScaleBalanced,
        '/plataforma/aliquotas-ibs-cbs',
        (ctx) => ctx.platformAdmin,
      ),
      item('platform-obligations', 'Obrigações', faListCheck, '/plataforma/obrigacoes', (ctx) => ctx.platformAdmin),
      item('platform-holidays', 'Feriados', faCalendarDays, '/plataforma/feriados', (ctx) => ctx.platformAdmin),
      item('platform-features', 'Funcionalidades', faToggleOn, '/plataforma/funcionalidades', (ctx) => ctx.platformAdmin),
    ],
  },
  item('subscription', 'Assinatura', faCreditCard, '/assinatura', always),
  item('help', 'Ajuda', faCircleQuestion, '/ajuda', always),
];

/** Menu visível para o contexto: item sem permissão e grupo sem item visível não existem (MENU-RN-03). */
export function visibleMenu(ctx: MenuContext, menu: readonly MenuEntry[] = MENU): MenuEntry[] {
  const result: MenuEntry[] = [];
  for (const entry of menu) {
    if (entry.kind === 'item') {
      if (entry.visible(ctx)) result.push(entry);
    } else {
      const items = entry.items.filter((child) => child.visible(ctx));
      if (items.length) result.push({ ...entry, items });
    }
  }
  return result;
}

/** Separa a URL do roteador em caminho e parâmetros (sem fragmento; sem barra final). */
export function parseMenuLocation(url: string): MenuLocation {
  const [withoutFragment] = url.split('#');
  const [rawPath, rawQuery = ''] = withoutFragment.split('?');
  const path = rawPath.length > 1 ? rawPath.replace(/\/+$/, '') : rawPath;
  const query: Record<string, string> = {};
  for (const [key, value] of new URLSearchParams(rawQuery)) {
    if (!(key in query)) query[key] = value;
  }
  return { path: path || '/', query };
}

/** Um único item ativo por vez (MENU-RN-11): o primeiro visível, na ordem do menu, que reconhece o endereço. */
export function findActive(
  menu: readonly MenuEntry[],
  location: MenuLocation,
  ctx: MenuContext,
): { itemId: string; groupId: MenuGroupId | null } | null {
  for (const entry of menu) {
    if (entry.kind === 'item') {
      if (entry.isActive(location, ctx)) return { itemId: entry.id, groupId: null };
    } else {
      const found = entry.items.find((child) => child.isActive(location, ctx));
      if (found) return { itemId: found.id, groupId: entry.id };
    }
  }
  return null;
}
