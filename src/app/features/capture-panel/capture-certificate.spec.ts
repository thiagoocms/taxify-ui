import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { CapturePanelRowDTO } from '../../core/models/capture-panel.model';
import { READ_ONLY_HINT } from '../../core/models/firm-access.model';
import { CapturePanelService } from '../../core/services/capture-panel.service';
import { EMPTY_FILTER } from './capture-url';
import { CAPTURE_STATUS_ICONS, CERTIFICATE_GUIDANCE, certificateActionView, isMissingCertificateStage, needsCertificate } from './capture-view';

const row = (status: string, sefaz: string, adn: string) =>
  ({ status, channels: { SIEG: { status: 'EM_DIA' }, SEFAZ: { status: sefaz }, ADN: { status: adn } } }) as unknown as CapturePanelRowDTO;

describe('"Não configurado" e "Sem certificado" (CNC)', () => {
  it('empresa precisa de certificado com SEFAZ ou ADN não configurados, mesmo com a situação geral "Em dia"', () => {
    expect(needsCertificate(row('EM_DIA', 'NOT_CONFIGURED', 'FORA_DO_PLANO'))).toBeTrue();
    expect(needsCertificate(row('EM_DIA', 'EM_DIA', 'NOT_CONFIGURED'))).toBeTrue();
    expect(needsCertificate(row('NOT_CONFIGURED', 'FORA_DO_PLANO', 'FORA_DO_PLANO'))).toBeTrue();
    expect(needsCertificate(row('COM_ERRO', 'COM_ERRO', 'EM_DIA'))).toBeFalse(); // certificado vencido é erro, não falta
  });

  it('ADMIN do escritório vê "Enviar certificado"; no somente leitura fica desabilitado com o motivo', () => {
    const r = row('EM_DIA', 'NOT_CONFIGURED', 'NOT_CONFIGURED');
    expect(certificateActionView(r, { scope: 'firm', isAdmin: true, readOnly: false })).toEqual({ kind: 'upload', disabled: false, reason: null });
    expect(certificateActionView(r, { scope: 'firm', isAdmin: true, readOnly: true })).toEqual({ kind: 'upload', disabled: true, reason: READ_ONLY_HINT });
  });

  it('FISCAL vê a orientação, a plataforma não vê ação, e quem tem certificado não vê nada', () => {
    const r = row('EM_DIA', 'NOT_CONFIGURED', 'EM_DIA');
    expect(certificateActionView(r, { scope: 'firm', isAdmin: false, readOnly: false })).toEqual({ kind: 'guidance', text: CERTIFICATE_GUIDANCE });
    expect(certificateActionView(r, { scope: 'platform', isAdmin: true, readOnly: false })).toBeNull();
    expect(certificateActionView(row('EM_DIA', 'EM_DIA', 'EM_DIA'), { scope: 'firm', isAdmin: true, readOnly: false })).toBeNull();
  });

  it('a etapa CERT_MISSING é histórico cinza; outras falhas continuam falha', () => {
    expect(isMissingCertificateStage({ failureCode: 'CERT_MISSING' })).toBeTrue();
    expect(isMissingCertificateStage({ failureCode: 'CERT_EXPIRED' })).toBeFalse();
    expect(isMissingCertificateStage({ failureCode: null })).toBeFalse();
  });

  it('o status novo tem ícone (texto e ícone, nunca só a cor)', () => {
    expect(CAPTURE_STATUS_ICONS.NOT_CONFIGURED).toBe('circle-minus');
  });
});

describe('CapturePanelService: filtro "Sem certificado"', () => {
  it('manda missingCertificate=true só quando ligado, com canal opcional', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const service = TestBed.inject(CapturePanelService);
    const controller = TestBed.inject(HttpTestingController);
    service.list('firm', EMPTY_FILTER).subscribe();
    const off = controller.expectOne((r) => r.url === `${environment.apiUrl}/capture-panel`);
    expect(off.request.params.has('missingCertificate')).toBeFalse();
    off.flush({});
    service.list('platform', { ...EMPTY_FILTER, semCertificado: true, canal: 'SEFAZ' }).subscribe();
    const on = controller.expectOne((r) => r.url === `${environment.apiUrl}/platform/capture-panel`);
    expect(on.request.params.get('missingCertificate')).toBe('true');
    expect(on.request.params.get('canal')).toBe('SEFAZ');
    expect(on.request.params.has('situacao')).toBeFalse();
    on.flush({});
    controller.verify();
  });
});

describe('canal SEFAZ CT-e (CTD-RN-21)', () => {
  const withCte = (cte: string) =>
    ({ status: 'EM_DIA', channels: { SIEG: { status: 'EM_DIA' }, SEFAZ: { status: 'EM_DIA' }, ADN: { status: 'EM_DIA' }, SEFAZ_CTE: { status: cte } } }) as unknown as CapturePanelRowDTO;

  it('SEFAZ CT-e não configurado também pede o certificado; certificado vencido (erro) não', () => {
    expect(needsCertificate(withCte('NOT_CONFIGURED'))).toBeTrue();
    expect(needsCertificate(withCte('COM_ERRO'))).toBeFalse();
    expect(needsCertificate(withCte('FORA_DO_PLANO'))).toBeFalse();
  });

  it('backend sem o canal (SEFAZ_CTE ausente) continua valendo', () => {
    expect(needsCertificate(row('EM_DIA', 'EM_DIA', 'EM_DIA'))).toBeFalse();
  });
});
