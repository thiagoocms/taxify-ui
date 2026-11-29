import { FirmPlanLimitsDTO } from '../../core/models/firm-access.model';
import { limitBlocks, limitIsAdvisory, limitNotice, limitReached, usageText } from './plan-limit';

const limits = (over: Partial<FirmPlanLimitsDTO>): FirmPlanLimitsDTO => ({
  planName: 'Fixo Maior', maxCompanies: 30, companiesInUse: 10, maxUsers: 5, usersInUse: 2, limitSource: 'PLAN', limitsEnforced: false, ...over,
});

describe('plan-limit', () => {
  it('máximo nulo é ilimitado: nunca atingido', () => {
    expect(limitReached(500, null)).toBeFalse();
    expect(limitReached(500, undefined)).toBeFalse();
    expect(limitReached(30, 30)).toBeTrue();
    expect(limitReached(29, 30)).toBeFalse();
  });

  it('bloqueia no teste e no plano com a chave ligada; o plano com a chave desligada é só aviso', () => {
    expect(limitBlocks(limits({ companiesInUse: 30 }), 'COMPANY')).toBeFalse();
    expect(limitBlocks(limits({ companiesInUse: 30, limitsEnforced: true }), 'COMPANY')).toBeTrue();
    expect(limitBlocks(limits({ companiesInUse: 30, limitSource: 'TRIAL' }), 'COMPANY')).toBeTrue();
    expect(limitBlocks(limits({ companiesInUse: 30, limitSource: undefined, limitsEnforced: undefined }), 'COMPANY')).toBeTrue();
    expect(limitBlocks(limits({ maxCompanies: null, companiesInUse: 999, limitsEnforced: true }), 'COMPANY')).toBeFalse();
    expect(limitBlocks(limits({ usersInUse: 5, limitsEnforced: true }), 'USER')).toBeTrue();
    expect(limitBlocks(null, 'COMPANY')).toBeFalse();
    expect(limitIsAdvisory(limits({}))).toBeTrue();
  });

  it('aviso por origem e por chave', () => {
    expect(limitNotice(limits({ companiesInUse: 5 }), 'COMPANY')).toBeNull();
    const advisory = limitNotice(limits({ companiesInUse: 34 }), 'COMPANY')!;
    expect(advisory.blocking).toBeFalse();
    expect(advisory.text).toContain('Seu escritório tem 34 empresas em uso e o plano Fixo Maior permite 30.');
    const enforced = limitNotice(limits({ usersInUse: 5, limitsEnforced: true }), 'USER')!;
    expect(enforced.blocking).toBeTrue();
    expect(enforced.text).toBe('O plano Fixo Maior permite 5 usuários e o escritório tem 5 em uso. Exclua os que não usa ou peça a troca de plano em Assinatura.');
    const trial = limitNotice(limits({ planName: 'Teste grátis', maxUsers: 2, usersInUse: 2, limitSource: 'TRIAL' }), 'USER')!;
    expect(trial.blocking).toBeTrue();
    expect(trial.text).toContain('permite 2 usuários (contando o administrador) e o escritório já tem 2');
    expect(limitNotice(limits({ maxCompanies: null, companiesInUse: 900 }), 'COMPANY')).toBeNull();
  });

  it('uso e limite em texto', () => {
    expect(usageText(12, 30, 'empresas')).toBe('12 de 30 empresas');
    expect(usageText(3, null, 'usuários')).toBe('3 usuários (ilimitado)');
  });
});
