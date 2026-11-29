import { HttpErrorResponse } from '@angular/common/http';
import { apiErrorCode, httpStatusOf, planLimitMessage, planLimitSentence, planLimitTitle, planNameInSentence, withJsonErrorBody } from './api-error.model';

describe('api-error.model (texto do limite do teste)', () => {
  it('nome do plano no meio da frase começa com minúscula', () => {
    expect(planNameInSentence('Teste grátis')).toBe('teste grátis');
    expect(planNameInSentence(null)).toBe('teste grátis');
  });

  it('frase da spec: "O teste grátis permite..."', () => {
    expect(planLimitSentence('COMPANY', 'Teste grátis', 5, 5)).toBe(
      'O teste grátis permite 5 empresas e o escritório já tem 5. Fale com a CS Hub para contratar.',
    );
    expect(planLimitSentence('USER', 'Teste grátis', 2, 2)).toBe(
      'O teste grátis permite 2 usuários e o escritório já tem 2. Fale com a CS Hub para contratar.',
    );
  });

  it('409 sem mensagem monta a frase; com mensagem, usa a da API', () => {
    expect(planLimitMessage({ code: 'error.plan.limit.users', limit: 2, inUse: 2, planName: 'Teste grátis' })).toContain(
      'O teste grátis permite 2 usuários',
    );
    expect(planLimitMessage({ message: 'Texto da API.' })).toBe('Texto da API.');
  });

  it('limitSource PLAN: frase própria do plano; TRIAL e ausente mantêm a do teste', () => {
    expect(planLimitSentence('COMPANY', 'Fixo Maior', 30, 34, 'PLAN')).toBe(
      'O plano Fixo Maior permite 30 empresas e o escritório tem 34 em uso. Inative as que não usa ou peça a troca de plano em Assinatura.',
    );
    expect(planLimitSentence('USER', 'Fixo Teste', 2, 3, 'PLAN')).toBe(
      'O plano Fixo Teste permite 2 usuários e o escritório tem 3 em uso. Exclua os que não usa ou peça a troca de plano em Assinatura.',
    );
    expect(planLimitMessage({ code: 'error.plan.limit.companies', limit: 30, inUse: 34, planName: 'Fixo Maior', limitSource: 'PLAN' })).toContain('O plano Fixo Maior');
    expect(planLimitMessage({ code: 'error.plan.limit.companies', limit: 5, inUse: 5, planName: 'Teste grátis', limitSource: 'TRIAL' })).toContain('O teste grátis');
    expect(planLimitTitle('PLAN')).toBe('Limite do plano');
    expect(planLimitTitle('TRIAL')).toBe('Limite do teste grátis');
    expect(planLimitTitle(undefined)).toBe('Limite do teste grátis');
  });
});

describe('withJsonErrorBody', () => {
  it('lê o corpo Blob do erro (CSV) e devolve o code; corpo que não é JSON fica como veio', async () => {
    const json = new HttpErrorResponse({ status: 403, error: new Blob([JSON.stringify({ code: 'error.firm.access.blocked', message: 'Somente leitura.' })]) });
    const read = await withJsonErrorBody(json);
    expect(apiErrorCode(read)).toBe('error.firm.access.blocked');
    expect(httpStatusOf(read)).toBe(403);
    const text = new HttpErrorResponse({ status: 500, error: new Blob(['erro']) });
    expect(await withJsonErrorBody(text)).toBe(text);
    expect(await withJsonErrorBody('x')).toBe('x');
  });
});
