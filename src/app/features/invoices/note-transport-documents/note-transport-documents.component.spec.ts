import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { TransportDocumentSummaryDTO } from '../../../core/models/transport-document.model';
import { NoteTransportDocumentsComponent } from './note-transport-documents.component';

const url = `${environment.apiUrl}/integrations/xmls/n1/transport-documents`;

const CTE = {
  id: 't1',
  number: '1234',
  series: '1',
  issueDate: '2026-11-20T14:05:00',
  status: 'AUTHORIZED',
  roles: ['TAKER'],
  primaryRole: 'TAKER',
  issuerName: 'Transportes Alfa Ltda',
  originUf: 'PE',
  destinationUf: 'SP',
  serviceTotal: 1234.56,
} as TransportDocumentSummaryDTO;

describe('NoteTransportDocumentsComponent ("CT-e desta nota")', () => {
  let controller: HttpTestingController;

  function create() {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    controller = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(NoteTransportDocumentsComponent);
    fixture.componentRef.setInput('documentId', 'n1');
    fixture.detectChanges();
    return fixture;
  }

  afterEach(() => controller.verify());

  it('sem CT-e a nota não ganha bloco nenhum', () => {
    const fixture = create();
    controller.expectOne(url).flush([]);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent?.trim()).toBe('');
  });

  it('com CT-e: link para o CT-e, frete em reais, papéis e o aviso de que o frete não entra na nota', () => {
    const fixture = create();
    controller.expectOne(url).flush([CTE, { ...CTE, id: 't2', number: '77', status: 'CANCELED' }]);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('CT-e desta nota (2)');
    expect(el.textContent).toContain('frete R$');
    expect(el.textContent).toContain('1.234,56');
    expect(el.textContent).toContain('Tomador');
    expect(el.textContent).toContain('Cancelado');
    expect(el.textContent).toContain('O frete do CT-e não entra nos valores desta nota');
    expect(el.querySelector('a')?.getAttribute('href')).toBe('/ct-e/t1');
  });

  it('erro: avisa no lugar e consulta de novo ao tentar', () => {
    const fixture = create();
    controller.expectOne(url).flush({ status: 500 }, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Não foi possível carregar os CT-e');
    (el.querySelector('button') as HTMLButtonElement).click();
    controller.expectOne(url).flush([CTE]);
    fixture.detectChanges();
    expect(el.textContent).toContain('CT-e desta nota (1)');
  });
});

describe('NoteTransportDocumentsComponent: origem do CT-e (F-CTD-03)', () => {
  it('mostra os selos de origem em texto, com a dica de como e quando chegou', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    const controller = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(NoteTransportDocumentsComponent);
    fixture.componentRef.setInput('documentId', 'n1');
    fixture.detectChanges();
    controller.expectOne(url).flush([
      {
        ...CTE,
        sources: [
          { source: 'SIEG', mode: 'NSU', firstSeenAt: '2026-11-20T10:00:00-03:00' },
          { source: 'SEFAZ_DFE', mode: 'CURSOR', firstSeenAt: '2026-11-29T09:30:00-03:00' },
        ],
      },
    ]);
    fixture.detectChanges();
    const badges = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.source-badge')];
    expect(badges.map((b) => b.textContent?.trim())).toEqual(['SIEG', 'SEFAZ']);
    expect(badges[1].getAttribute('title')).toContain('29/11/2026');
    controller.verify();
  });
});
