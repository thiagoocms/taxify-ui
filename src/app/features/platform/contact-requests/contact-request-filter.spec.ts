import {
  contactRequestEmptyText,
  contactRequestFilterFromParams,
  contactRequestParamsFromFilter,
} from './contact-request-filter';

const params = (values: Record<string, string>) => ({ get: (name: string) => values[name] ?? null });

describe('filtro dos pedidos de contratação na URL', () => {
  it('padrão: só os abertos, primeira página (0)', () => {
    expect(contactRequestFilterFromParams(params({}))).toEqual({ status: 'OPEN', page: 0 });
  });

  it('restaura situação e página; desconhecido usa o padrão', () => {
    expect(contactRequestFilterFromParams(params({ situacao: 'tratados', page: '2' }))).toEqual({ status: 'HANDLED', page: 2 });
    expect(contactRequestFilterFromParams(params({ situacao: 'todos' })).status).toBe('');
    expect(contactRequestFilterFromParams(params({ situacao: 'lixo', page: '-3' }))).toEqual({ status: 'OPEN', page: 0 });
    expect(contactRequestFilterFromParams(params({ page: 'abc' })).page).toBe(0);
  });

  it('volta para a URL sem o que é padrão', () => {
    expect(contactRequestParamsFromFilter({ status: 'OPEN', page: 0 })).toEqual({ situacao: null, page: null });
    expect(contactRequestParamsFromFilter({ status: '', page: 3 })).toEqual({ situacao: 'todos', page: 3 });
  });

  it('texto de vazio verdadeiro: página fora do intervalo não diz "nenhum pedido"', () => {
    expect(contactRequestEmptyText({ status: 'OPEN', page: 4 }, 3)).toContain('Esta página não existe mais');
    expect(contactRequestEmptyText({ status: 'OPEN', page: 0 }, 0)).toContain('Nenhum pedido aberto');
    expect(contactRequestEmptyText({ status: 'HANDLED', page: 0 }, 0)).toContain('Nenhum pedido tratado');
  });
});
