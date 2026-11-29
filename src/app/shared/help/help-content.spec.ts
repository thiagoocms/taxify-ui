import { HELP_ARTICLES, HELP_TUTORIALS, findArticle } from './help-content';
import { helpIdForInvoiceType } from '../../features/invoices/invoice-type-filter';

/** Os `helpId` que as telas usam (templates em features/**). Uma tela nova entra aqui e no help-content. */
const SCREEN_HELP_IDS = [
  'apuracao', 'assinatura', 'auditoria', 'captura', 'captura-nsu', 'cte', 'empresas', 'fronteira', 'manifestacao', 'minha-conta',
  'nfce', 'notas-fiscais', 'notas-servico', 'pendencias', 'planos', 'plataforma', 'plataforma-funcionalidades', 'plataforma-planos', 'reforma-aliquotas',
  'reforma-calculadora', 'reforma-credito-estoque', 'relatorios', 'retencoes', 'usuarios',
];

describe('help-content', () => {
  it('todo helpId de tela aponta para um artigo existente', () => {
    for (const id of SCREEN_HELP_IDS) {
      expect(findArticle(id)).withContext(id).toBeDefined();
    }
  });

  it('ids únicos, com seções e relacionados existentes', () => {
    const ids = HELP_ARTICLES.map((article) => article.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const article of HELP_ARTICLES) {
      expect(article.sections.length).withContext(article.id).toBeGreaterThan(0);
      for (const related of article.related ?? []) {
        expect(ids).withContext(`${article.id} -> ${related}`).toContain(related);
      }
    }
    for (const tutorial of HELP_TUTORIALS) {
      for (const related of tutorial.related ?? []) {
        expect(ids).withContext(`${tutorial.id} -> ${related}`).toContain(related);
      }
    }
  });

  it('o tópico dos planos do console é só do admin da plataforma; o da vitrine é de todos', () => {
    expect(findArticle('plataforma-planos')?.group).toBe('Plataforma');
    expect(findArticle('assinatura')?.group).not.toBe('Plataforma');
  });

  it('a lista de NFC-e abre o artigo próprio; NF-e e "NF-e e NFC-e" usam o de NF-e', () => {
    expect(helpIdForInvoiceType('NFCE')).toBe('nfce');
    expect(helpIdForInvoiceType('NFE')).toBe('notas-fiscais');
    expect(helpIdForInvoiceType('NFE_NFCE')).toBe('notas-fiscais');
  });
});
