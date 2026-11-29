import { CteSefazStatusDTO } from '../../../core/models/company.model';
import { CTE_OFF_TEXT, cteSefazView } from './cte-sefaz-view';

const NOW = new Date('2026-11-29T12:00:00-03:00');
const base: CteSefazStatusDTO = { enabled: true };

describe('cteSefazView (F-CTD-02)', () => {
  it('desligado: só o aviso, sem datas nem situação', () => {
    const view = cteSefazView({ enabled: false }, NOW);
    expect(view.off).toBeTrue();
    expect(view.lastRun).toBeNull();
    expect(CTE_OFF_TEXT).toContain('desligada');
  });

  it('nunca consultou: sem última consulta, sem contagem', () => {
    const view = cteSefazView(base, NOW);
    expect(view.off).toBeFalse();
    expect(view.lastRun).toBeNull();
    expect(view.counts).toBeNull();
    expect(view.statusLabel).toBeNull();
  });

  it('com sucesso: data como veio (sem mudar de fuso), contagens no singular e no plural e próxima consulta futura', () => {
    const view = cteSefazView(
      { enabled: true, lastRunAt: '2026-11-29T09:30:00-03:00', lastStatus: 'OK', lastNewDocuments: 1, lastEvents: 2, nextQueryAt: '2026-11-29T13:35:00-03:00' },
      NOW,
    );
    expect(view.lastRun).toBe('29/11/2026 09:30');
    expect(view.counts).toBe('1 CT-e novo · 2 eventos');
    expect(view.statusLabel).toBe('Documentos recebidos');
    expect(view.tone).toBe('ok');
    expect(view.nextQuery).toBe('29/11/2026 13:35');
  });

  it('próxima consulta no passado não aparece', () => {
    expect(cteSefazView({ enabled: true, lastRunAt: '2026-11-29T09:00:00-03:00', nextQueryAt: '2026-11-29T10:05:00-03:00' }, NOW).nextQuery).toBeNull();
  });

  it('falha: mensagem do backend; sem ela o texto de reserva (nunca o código cru)', () => {
    const withMessage = cteSefazView({ enabled: true, lastRunAt: '2026-11-29T09:00:00-03:00', lastStatus: 'ERRO', failureCode: 'CERT_EXPIRED', failureMessage: 'Certificado vencido.' }, NOW);
    expect(withMessage.failure).toBe('Certificado vencido.');
    expect(withMessage.tone).toBe('error');
    const fallback = cteSefazView({ enabled: true, lastStatus: 'ERRO', failureCode: 'XYZ' }, NOW);
    expect(fallback.failure).toContain('não foi concluída');
    expect(fallback.failure).not.toContain('XYZ');
  });

  it('aviso de consumo indevido: mensagem do backend ou texto de reserva; nsuJumped sozinho também avisa', () => {
    expect(cteSefazView({ enabled: true, lastStatus: 'OK', warningCode: 'SEFAZ_CONSUMO_INDEVIDO', warningMessage: 'Aguarde.', nsuJumped: true }, NOW).warning).toBe('Aguarde.');
    const fallback = cteSefazView({ enabled: true, lastStatus: 'OK', warningCode: 'SEFAZ_CONSUMO_INDEVIDO' }, NOW);
    expect(fallback.warning).toContain('aguardar');
    expect(fallback.tone).toBe('warn');
    expect(cteSefazView({ enabled: true, nsuJumped: true }, NOW).warning).not.toBeNull();
    expect(cteSefazView({ enabled: true, lastStatus: 'OK' }, NOW).warning).toBeNull();
  });
});
