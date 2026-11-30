import { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { MenuEntry } from '../../shared/layout/sidebar/sidebar-menu';

export interface HomeShortcut {
  id: string;
  label: string;
  description: string;
  routerLink: string;
  queryParams?: Record<string, string>;
  icon: IconDefinition;
}

export interface HomeSection {
  title: string;
  shortcuts: HomeShortcut[];
}

/** Descrição de cada card, por id do item do menu. Item sem descrição aqui aparece só com o rótulo. */
export const HOME_DESCRIPTIONS: Readonly<Record<string, string>> = {
  pendencies: 'O que falta em cada empresa da carteira, por prioridade',
  nfe: 'Consulte, confira e exporte as NF-e de entrada e saída',
  nfce: 'Consulte e exporte as NFC-e das empresas da carteira',
  cte: 'Consulte os CT-e emitidos e tomados pelas empresas',
  nfse: 'NFS-e prestadas e tomadas, com ISS e retenções',
  manifestation: 'Notas de entrada que precisam de manifestação, com o prazo',
  capture: 'Acompanhe e dispare a captura dos XMLs das empresas',
  audit: 'Os cruzamentos da fiscalização, antes dela',
  border: 'O ICMS antecipado do e-Fisco conferido nota a nota, com a guia ajustada',
  retentions: 'O que recolher e compensar na competência',
  assessment: 'Faturamento, impostos estimados e fechamento do mês',
  reports: 'Relatório mensal, curva ABC e simulação de regimes',
  'ibs-cbs-rates': 'Consulte as alíquotas do IBS e da CBS vigentes',
  'ibs-cbs-calculator': 'Simule o IBS e a CBS de uma operação, com a memória de cálculo',
  'stock-credit': 'Acompanhe o crédito de estoque da transição, por empresa',
  companies: 'Empresas, regime, certificado A1 e planos assinados',
  plans: 'Os planos e os serviços que cada um liga',
  users: 'Usuários, perfis de acesso e carteira de empresas',
  'platform-firms': 'Escritórios assinantes, situação e limites',
  'platform-capture': 'Painel da captura de XML de todos os escritórios',
  'platform-nsu': 'Saúde da captura por NSU de cada escritório e os erros de leitura',
  'platform-plans': 'Planos da vitrine: versões, preços, publicação e pré-visualização',
  'platform-contact-requests': 'Escritórios que pediram para contratar o Taxify',
  'platform-rates': 'Edição das alíquotas do IBS e da CBS da plataforma',
  'month-closing': 'O que falta fazer em cada empresa no mês, o prazo e os valores para digitar no portal oficial',
  'platform-obligations': 'Catálogo de obrigações do fechamento do mês: prazo, fonte e vigência, com confirmação',
  'platform-holidays': 'Feriados nacionais, estaduais e municipais usados no prazo das obrigações',
  'platform-features': 'Libera funcionalidades por estágio e por escritório, e as desliga com o kill switch',
  subscription: 'Os planos do Taxify, o valor para o seu escritório e o pedido de contratação',
  help: 'Passo a passo dos fluxos principais e como cada tela funciona',
};

/**
 * Cards da Início a partir do menu já filtrado pela visibilidade (mesma fonte do menu lateral): um grupo do menu vira uma
 * seção; itens soltos antes do primeiro grupo ficam em "Principal" e depois do último em "Assinatura e ajuda". "Início" não vira card.
 */
export function buildHomeSections(visibleMenu: readonly MenuEntry[]): HomeSection[] {
  const sections: HomeSection[] = [];
  let loose: HomeSection | null = null;
  let seenGroup = false;

  for (const entry of visibleMenu) {
    if (entry.kind === 'group') {
      seenGroup = true;
      loose = null;
      sections.push({
        title: entry.label,
        shortcuts: entry.items.map((i) => toShortcut(i)),
      });
      continue;
    }
    if (entry.id === 'home') continue;
    if (!loose) {
      loose = { title: seenGroup ? 'Assinatura e ajuda' : 'Principal', shortcuts: [] };
      sections.push(loose);
    }
    loose.shortcuts.push(toShortcut(entry));
  }
  return sections;
}

function toShortcut(item: Extract<MenuEntry, { kind: 'item' }>): HomeShortcut {
  return {
    id: item.id,
    label: item.label,
    description: HOME_DESCRIPTIONS[item.id] ?? '',
    routerLink: item.route,
    queryParams: item.queryParams,
    icon: item.icon,
  };
}
