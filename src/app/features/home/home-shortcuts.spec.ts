import { Permission } from '../../core/models/access.model';
import { MENU, MenuContext, visibleMenu } from '../../shared/layout/sidebar/sidebar-menu';
import { buildHomeSections, HOME_DESCRIPTIONS } from './home-shortcuts';

function context(permissions: Permission[], extra: Partial<MenuContext> = {}): MenuContext {
  const admin = extra.isAdmin ?? false;
  return {
    can: (permission) => admin || permissions.includes(permission),
    isAdmin: admin,
    platformAdmin: false,
    capturePanelPlatformEnabled: false,
    stockCreditEnabled: false,
    ibsCbsSimulationEnabled: false,
    nfceMenu: false,
    cteMenu: false,
    monthClosing: false,
    ...extra,
  };
}

const outline = (ctx: MenuContext) =>
  buildHomeSections(visibleMenu(ctx, MENU)).map((s) => `${s.title}: ${s.shortcuts.map((x) => x.label).join(', ')}`);

describe('Início: atalhos do menu', () => {
  it('segue grupos, itens e ordem do menu, sem Início, e mantém Ajuda', () => {
    expect(outline(context([], { isAdmin: true }))).toEqual([
      'Principal: Pendências',
      'Documentos fiscais: NF-e, NFS-e, Manifestação, Captura de XML',
      'Conferência e apuração: Auditoria, Fronteira PE, Retenções, Apuração, Relatórios',
      'Reforma Tributária: Alíquotas IBS/CBS',
      'Cadastro: Empresas, Planos, Usuários',
      'Assinatura e ajuda: Assinatura, Ajuda',
    ]);
  });

  it('item novo no menu aparece na Início (flags ligadas: NFC-e, CT-e, Reforma e Plataforma)', () => {
    const all = outline(
      context([], {
        isAdmin: true,
        platformAdmin: true,
        capturePanelPlatformEnabled: true,
        stockCreditEnabled: true,
        ibsCbsSimulationEnabled: true,
        nfceMenu: true, cteMenu: true,
      }),
    );
    expect(all).toContain('Documentos fiscais: NF-e, NFC-e, CT-e, NFS-e, Manifestação, Captura de XML');
    expect(all).toContain('Reforma Tributária: Alíquotas IBS/CBS, Calculadora, Crédito de estoque');
    expect(all).toContain('Plataforma: Escritórios, Captura (plataforma), Captura NSU, Planos do Taxify, Pedidos de contratação, Alíquotas IBS/CBS (edição), Obrigações, Feriados, Funcionalidades');
  });

  it('item escondido no menu não aparece (flag desligada e perfil sem permissão)', () => {
    expect(outline(context(['INVOICES_VIEW'])).join('|')).not.toMatch(/NFC-e|CT-e|Captura de XML|Apuração|Empresas|Usuários/);
    expect(outline(context([])).join('|')).not.toMatch(/Pendências|Documentos fiscais/);
  });

  it('NFC-e leva o filtro de tipo e todo item do menu tem descrição', () => {
    const sections = buildHomeSections(visibleMenu(context([], { isAdmin: true, nfceMenu: true, cteMenu: true }), MENU));
    const nfce = sections.flatMap((s) => s.shortcuts).find((s) => s.id === 'nfce');
    expect(nfce?.queryParams).toEqual({ tipo: 'NFCE' });
    for (const entry of MENU) {
      const ids = entry.kind === 'item' ? [entry.id] : entry.items.map((i) => i.id);
      for (const id of ids) if (id !== 'home') expect(HOME_DESCRIPTIONS[id]).withContext(id).toBeTruthy();
    }
  });
});
