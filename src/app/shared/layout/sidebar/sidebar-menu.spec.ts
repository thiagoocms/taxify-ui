import { Permission } from '../../../core/models/access.model';
import { findActive, MENU, MenuContext, MenuEntry, parseMenuLocation, visibleMenu } from './sidebar-menu';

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

const ADMIN = context([], { isAdmin: true });

/** Rótulos na ordem do menu: itens soltos e, para cada grupo, "Grupo: item, item". */
function outline(menu: MenuEntry[]): string[] {
  return menu.map((entry) => (entry.kind === 'item' ? entry.label : `${entry.label}: ${entry.items.map((i) => i.label).join(', ')}`));
}

function links(menu: MenuEntry[]): number {
  return menu.reduce((total, entry) => total + (entry.kind === 'item' ? 1 : entry.items.length), 0);
}

describe('menu lateral: visibilidade', () => {
  it('CT-MENU-01: ADMIN do escritório vê a estrutura aprovada, sem Plataforma, NFC-e, CT-e e estoque (17 links)', () => {
    const menu = visibleMenu(ADMIN);
    expect(outline(menu)).toEqual([
      'Início',
      'Pendências',
      'Documentos fiscais: NF-e, NFS-e, Manifestação, Captura de XML',
      'Conferência e apuração: Auditoria, Fronteira PE, Retenções, Apuração, Relatórios',
      'Reforma Tributária: Alíquotas IBS/CBS',
      'Cadastro: Empresas, Planos, Usuários',
      'Assinatura',
      'Ajuda',
    ]);
    expect(links(menu)).toBe(17);
  });

  it('CT-MENU-02: FISCAL só com INVOICES_VIEW não vê Cadastro (nem o cabeçalho), Captura, Apuração e Relatórios', () => {
    const menu = visibleMenu(context(['INVOICES_VIEW']));
    expect(outline(menu)).toEqual([
      'Início',
      'Pendências',
      'Documentos fiscais: NF-e, NFS-e, Manifestação',
      'Conferência e apuração: Auditoria, Fronteira PE, Retenções',
      'Reforma Tributária: Alíquotas IBS/CBS',
      'Assinatura',
      'Ajuda',
    ]);
    expect(links(menu)).toBe(11);
  });

  it('CT-MENU-03: só TAX_ASSESSMENT_VIEW com estoque ligado', () => {
    const menu = visibleMenu(context(['TAX_ASSESSMENT_VIEW'], { stockCreditEnabled: true }));
    expect(outline(menu)).toEqual([
      'Início',
      'Conferência e apuração: Apuração, Relatórios',
      'Reforma Tributária: Alíquotas IBS/CBS, Crédito de estoque',
      'Assinatura',
      'Ajuda',
    ]);
  });

  it('F-CA-02: Calculadora só com a flag ligada e INVOICES_VIEW ou TAX_ASSESSMENT_VIEW', () => {
    const calc = 'Reforma Tributária: Alíquotas IBS/CBS, Calculadora';
    expect(outline(visibleMenu(context(['INVOICES_VIEW'], { ibsCbsSimulationEnabled: true })))).toContain(calc);
    expect(outline(visibleMenu(context(['TAX_ASSESSMENT_VIEW'], { ibsCbsSimulationEnabled: true })))).toContain(calc);
    expect(outline(visibleMenu(context(['INVOICES_VIEW'])))).toContain('Reforma Tributária: Alíquotas IBS/CBS');
    expect(outline(visibleMenu(context(['COMPANIES_VIEW'], { ibsCbsSimulationEnabled: true })))).not.toContain(calc);
  });

  it('CT-MENU-04: só COMPANIES_VIEW vê Início, Cadastro (Empresas) e Ajuda', () => {
    expect(outline(visibleMenu(context(['COMPANIES_VIEW'])))).toEqual(['Início', 'Cadastro: Empresas', 'Assinatura', 'Ajuda']);
  });

  it('CA-MENU-03: sem permissões de notas e apuração, os três grupos somem', () => {
    const labels = outline(visibleMenu(context(['PLANS_VIEW'])));
    expect(labels.some((l) => l.startsWith('Documentos') || l.startsWith('Conferência') || l.startsWith('Reforma'))).toBeFalse();
  });

  it('Captura de XML depende de INVOICES_SYNC', () => {
    const menu = visibleMenu(context(['INVOICES_VIEW', 'INVOICES_SYNC']));
    expect(outline(menu)[2]).toBe('Documentos fiscais: NF-e, NFS-e, Manifestação, Captura de XML');
  });

  it('CA-MENU-04: admin da plataforma vê Escritórios e edição; Captura só com o painel ligado', () => {
    const off = visibleMenu(context([], { isAdmin: true, platformAdmin: true }));
    expect(outline(off)).toContain('Plataforma: Escritórios, Captura NSU, Planos do Taxify, Pedidos de contratação, Alíquotas IBS/CBS (edição), Obrigações, Feriados, Funcionalidades');
    const on = visibleMenu(context([], { isAdmin: true, platformAdmin: true, capturePanelPlatformEnabled: true }));
    expect(outline(on)).toContain('Plataforma: Escritórios, Captura (plataforma), Captura NSU, Planos do Taxify, Pedidos de contratação, Alíquotas IBS/CBS (edição), Obrigações, Feriados, Funcionalidades');
  });

  it('P-CTD-04: CT-e e NFC-e têm flags próprias (CT-e aparece sem a do NFC-e)', () => {
    const cteOnly = visibleMenu(context([], { isAdmin: true, cteMenu: true }));
    expect(outline(cteOnly)[2]).toBe('Documentos fiscais: NF-e, CT-e, NFS-e, Manifestação, Captura de XML');
    const nfceOnly = visibleMenu(context([], { isAdmin: true, nfceMenu: true }));
    expect(outline(nfceOnly)[2]).toBe('Documentos fiscais: NF-e, NFC-e, NFS-e, Manifestação, Captura de XML');
  });

  it('MENU-RN-07: NFC-e e CT-e só aparecem com a flag ligada', () => {
    const on = visibleMenu(context([], { isAdmin: true, nfceMenu: true, cteMenu: true }));
    expect(outline(on)[2]).toBe('Documentos fiscais: NF-e, NFC-e, CT-e, NFS-e, Manifestação, Captura de XML');
  });

  it('o menu não depende da situação do escritório: o contexto não traz bloqueio nem plano', () => {
    expect(Object.keys(ADMIN)).not.toContain('readOnly');
  });

  it('ids de grupo estáveis', () => {
    const ids = MENU.filter((entry) => entry.kind === 'group').map((entry) => entry.id);
    expect(ids).toEqual(['documents', 'conference', 'reform', 'registry', 'platform']);
  });
});

describe('menu lateral: item ativo', () => {
  const menu = visibleMenu(context([], { isAdmin: true, platformAdmin: true, capturePanelPlatformEnabled: true, stockCreditEnabled: true, ibsCbsSimulationEnabled: true }));
  const activeOf = (url: string, ctx: MenuContext = ADMIN) => findActive(menu, parseMenuLocation(url), ctx)?.itemId ?? null;

  it('Início só na rota exata', () => {
    expect(activeOf('/home')).toBe('home');
    expect(activeOf('/home/x')).toBeNull();
  });

  it('Apuração marca a lista e o detalhe', () => {
    expect(activeOf('/apuracao')).toBe('assessment');
    expect(activeOf('/apuracao/42')).toBe('assessment');
    expect(activeOf('/apuracao-x')).toBeNull();
  });

  it('Ajuda marca /ajuda e /ajuda/:id; Cadastro e Plataforma pelo prefixo de cada item', () => {
    expect(activeOf('/ajuda/primeiros-passos')).toBe('help');
    expect(activeOf('/cadastro/planos?page=2')).toBe('plans');
    expect(activeOf('/plataforma/aliquotas-ibs-cbs')).toBe('platform-rates');
    expect(activeOf('/plataforma/escritorios')).toBe('platform-firms');
    expect(activeOf('/reforma/aliquotas-ibs-cbs')).toBe('ibs-cbs-rates');
    expect(activeOf('/reforma/credito-estoque')).toBe('stock-credit');
    expect(activeOf('/reforma/calculadora')).toBe('ibs-cbs-calculator');
  });

  it('informa o grupo do item ativo; item solto não tem grupo', () => {
    expect(findActive(menu, parseMenuLocation('/fronteira'), ADMIN)?.groupId).toBe('conference');
    expect(findActive(menu, parseMenuLocation('/pendencias'), ADMIN)?.groupId).toBeNull();
  });

  it('CT-MENU-11: /minha-conta não ativa nada', () => {
    expect(findActive(menu, parseMenuLocation('/minha-conta'), ADMIN)).toBeNull();
  });

  it('MENU-RN-11: com a flag ligada, tipo=NFCE ativa só NFC-e e o detalhe da nota ativa NF-e', () => {
    const on = context([], { isAdmin: true, nfceMenu: true, cteMenu: true });
    const withFlag = visibleMenu(on);
    const find = (url: string) => findActive(withFlag, parseMenuLocation(url), on)?.itemId;
    expect(find('/notas-fiscais')).toBe('nfe');
    expect(find('/notas-fiscais?tipo=NFCE')).toBe('nfce');
    expect(find('/notas-fiscais?empresa=7&tipo=NFE_NFCE')).toBe('nfe');
    expect(find('/notas-fiscais/123')).toBe('nfe');
    expect(find('/ct-e/9')).toBe('cte');
  });

  it('parseMenuLocation ignora fragmento e barra final', () => {
    expect(parseMenuLocation('/captura/?a=1#x')).toEqual({ path: '/captura', query: { a: '1' } });
    expect(parseMenuLocation('/')).toEqual({ path: '/', query: {} });
  });
});

describe('menu lateral: fechamento do mês', () => {
  it('Fechamento só com a flag ligada e TAX_ASSESSMENT_VIEW, logo depois da Apuração', () => {
    const off = visibleMenu(context(['TAX_ASSESSMENT_VIEW'], {}));
    expect(outline(off).join('|')).not.toContain('Fechamento');
    const on = visibleMenu(context(['TAX_ASSESSMENT_VIEW'], { monthClosing: true }));
    expect(outline(on)).toContain('Conferência e apuração: Apuração, Fechamento, Relatórios');
    const noPermission = visibleMenu(context(['INVOICES_VIEW'], { monthClosing: true }));
    expect(outline(noPermission).join('|')).not.toContain('Fechamento');
  });

  it('catálogo de obrigações e feriados só para o admin da plataforma, sem depender da flag', () => {
    const platform = visibleMenu(context([], { isAdmin: true, platformAdmin: true }));
    const text = outline(platform).join('|');
    expect(text).toContain('Obrigações');
    expect(text).toContain('Feriados');
    expect(outline(visibleMenu(ADMIN)).join('|')).not.toContain('Feriados');
  });

  it('a ficha marca o item Fechamento', () => {
    const menu = visibleMenu(context(['TAX_ASSESSMENT_VIEW'], { monthClosing: true }));
    const ctx = context(['TAX_ASSESSMENT_VIEW'], { monthClosing: true });
    expect(findActive(menu, parseMenuLocation('/fechamento/abc?mes=2026-11'), ctx)?.itemId).toBe('month-closing');
  });
});
