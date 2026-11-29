import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CteSefazStatusDTO } from '../../../core/models/company.model';
import { CteSefazStatusComponent } from './cte-sefaz-status.component';

describe('CteSefazStatusComponent (F-CTD-02)', () => {
  let fixture: ComponentFixture<CteSefazStatusComponent>;
  const render = (cte: CteSefazStatusDTO): HTMLElement => {
    fixture = TestBed.createComponent(CteSefazStatusComponent);
    fixture.componentRef.setInput('cte', cte);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('desligado: mostra só o aviso', () => {
    const el = render({ enabled: false });
    expect(el.textContent).toContain('desligada');
    expect(el.querySelector('[data-test="cte-last"]')).toBeNull();
  });

  it('nunca consultou: "ainda não rodou"', () => {
    expect(render({ enabled: true }).textContent).toContain('ainda não rodou');
  });

  it('sucesso: situação em texto, contagens e a próxima consulta', () => {
    const future = new Date(Date.now() + 3_600_000).toISOString();
    const el = render({ enabled: true, lastRunAt: '2026-11-29T09:30:00-03:00', lastStatus: 'OK', lastNewDocuments: 3, lastEvents: 0, nextQueryAt: future });
    expect(el.textContent).toContain('Documentos recebidos');
    expect(el.textContent).toContain('3 CT-e novos · 0 eventos');
    expect(el.querySelector('[data-test="cte-next"]')).not.toBeNull();
  });

  it('falha e aviso aparecem em texto; a falha é anunciada (role alert)', () => {
    const el = render({
      enabled: true,
      lastRunAt: '2026-11-29T09:30:00-03:00',
      lastStatus: 'ERRO',
      failureCode: 'CERT_EXPIRED',
      failureMessage: 'Certificado vencido.',
      warningCode: 'SEFAZ_CONSUMO_INDEVIDO',
      warningMessage: 'A SEFAZ pediu para aguardar.',
      nsuJumped: true,
    });
    expect(el.querySelector('[data-test="cte-failure"]')?.getAttribute('role')).toBe('alert');
    expect(el.textContent).toContain('Certificado vencido.');
    expect(el.querySelector('[data-test="cte-warning"]')?.textContent).toContain('A SEFAZ pediu para aguardar.');
  });
});
