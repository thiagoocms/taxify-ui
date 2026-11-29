import { CaptureProviderDTO } from '../../../../core/models/capture-provider.model';
import {
  approvalText,
  credentialText,
  exitConfirmationText,
  pendingPreconditionsText,
  preconditionRows,
  showPreconditions,
} from './capture-mode';

const provider = (overrides: Partial<CaptureProviderDTO> = {}): CaptureProviderDTO => ({
  firmId: 'f1', providerKey: 'SIEG', mode: 'PERIOD', enabled: false, validFrom: null, parallelUntil: null, effectiveMode: 'PERIOD',
  nsuEnabledInEnvironment: true, parallelDays: 30, parallelExit: null, overdue: false, ready: false, streakDays: 0, requiredDays: 30,
  credential: null, preconditions: [], ...overrides,
});

describe('capture-mode: pré-condições e chave', () => {
  const preconditions = [
    { code: 'CREDENTIAL_OK' as const, ok: true },
    { code: 'TERMS_ACCEPTED' as const, ok: false },
    { code: 'HAS_SIEG_COMPANIES' as const, ok: false },
  ];

  it('linhas com texto em pt e o que está pendente', () => {
    const rows = preconditionRows(provider({ preconditions }));
    expect(rows.map((row) => row.ok)).toEqual([true, false, false]);
    expect(rows[1].label).toContain('Termos aceitos');
    expect(pendingPreconditionsText(provider({ preconditions }))).toBe(
      'Pendente: termos aceitos pelo administrador do escritório; pelo menos uma empresa ativa com a integração sieg.',
    );
    expect(pendingPreconditionsText(provider({ preconditions: [preconditions[0]] }))).toBeNull();
  });

  it('o checklist some depois que o NSU está em vigor', () => {
    expect(showPreconditions(provider({ preconditions }))).toBeTrue();
    expect(showPreconditions(provider({ preconditions, effectiveMode: 'NSU' }))).toBeFalse();
    expect(showPreconditions(provider())).toBeFalse();
  });

  it('chave do SIEG: situação e estimativa, sem nunca mostrar a chave', () => {
    expect(credentialText(null)).toBe('Sem chave do SIEG cadastrada');
    expect(credentialText({ configured: false, validation: null, validatedAt: null, providerDocuments: null })).toBe('Sem chave do SIEG cadastrada');
    expect(credentialText({ configured: true, validation: 'VALID', validatedAt: '2026-11-28T10:15:00', providerDocuments: 1250000 })).toBe(
      'Chave aceita pelo SIEG · validada em 28/11/2026 10:15 · conta com cerca de 1.250.000 documentos',
    );
    expect(credentialText({ configured: true, validation: 'UNVERIFIED', validatedAt: null, providerDocuments: null })).toContain('não confirmada');
    expect(credentialText({ configured: true, validation: null, validatedAt: null, providerDocuments: null })).toContain('ainda não validada');
  });
});

describe('capture-mode: saída do paralelo', () => {
  it('aprovação: critério, exceção com motivo e NSU direto', () => {
    expect(approvalText(null)).toBeNull();
    expect(approvalText({ approvedAt: '2026-12-02T15:00:00Z', approvedBy: 'admin', kind: 'CRITERIA_MET', reason: null })).toBe(
      'Saída do paralelo aprovada em 02/12/2026 12:00 por admin: critério cumprido.',
    );
    expect(approvalText({ approvedAt: '2026-12-02T15:00:00Z', approvedBy: null, kind: 'OVERRIDE', reason: 'EXPLAINED_PROVIDER_COUNT' })).toContain(
      'com exceção (diferença na contagem do sieg já explicada)',
    );
    expect(approvalText({ approvedAt: '2026-12-02T15:00:00Z', approvedBy: 'x', kind: 'DIRECT', reason: null })).toContain('sem paralelo');
  });

  it('confirmação: diz o efeito, o motivo da exceção e não promete além do backend', () => {
    const criteria = exitConfirmationText('CRITERIA_MET', 'Escritório Fictício', null);
    expect(criteria).toContain('Escritório Fictício');
    expect(criteria).toContain('passa a só NSU');
    const override = exitConfirmationText('OVERRIDE', 'Escritório Fictício', 'EXPLAINED_NEW_COMPANY');
    expect(override).toContain('mesmo sem o critério cumprido');
    expect(override).toContain('Motivo: Diferença de empresa nova já explicada');
  });
});
