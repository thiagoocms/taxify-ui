import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { ToastrService } from 'ngx-toastr';
import { environment } from '../../../../environments/environment';
import { TransportDocumentDetailDTO } from '../../../core/models/transport-document.model';
import { AuthService } from '../../../core/services/auth.service';
import { CteDetailComponent } from './cte-detail.component';

const url = `${environment.apiUrl}/transport-documents/t1`;
const party = (name: string, document: string, documentType = 'CNPJ') => ({ name, document, documentType, uf: 'PE' });

const DETAIL: TransportDocumentDetailDTO = {
  id: 't1',
  accessKey: '3'.repeat(44),
  number: '1234',
  series: '1',
  issueDate: '2026-11-20T14:05:00',
  status: 'AUTHORIZED',
  roles: ['TAKER', 'RECIPIENT'],
  primaryRole: 'TAKER',
  issuerName: 'Transportes Alfa Ltda',
  takerRole: 'RECIPIENT',
  takerRoleLabel: 'Destinatário',
  takerName: 'Comércio Teste Ltda',
  originUf: 'PE',
  destinationUf: 'SP',
  serviceTotal: 1234.56,
  icmsAmount: 148.15,
  nfeRefCount: 2,
  linkedNfeCount: 1,
  parsed: true,
  cteType: '0',
  serviceType: '0',
  modal: '01',
  cteTypeLabel: 'Normal',
  serviceTypeLabel: 'Normal',
  modalLabel: 'Rodoviário',
  cfop: '6353',
  operationNature: 'PRESTACAO DE SERVICO DE TRANSPORTE',
  issuer: party('Transportes Alfa Ltda', '11222333000181'),
  sender: party('Indústria Beta', '44555666000100'),
  shipper: null,
  receiver: null,
  recipient: party('Comércio Teste Ltda', '77888999000122'),
  taker: party('Maria Souza', '***.456.789-**', 'CPF'),
  route: { originCityCode: '2611606', originUf: 'PE', destinationCityCode: '3550308', destinationUf: 'SP' },
  amountReceivable: 1234.56,
  cargoValue: 50000,
  icms: { group: 'ICMS00', cst: '00', base: 1234.56, rate: 12, amount: 148.15 },
  canceledAt: null,
  nfeRefs: [
    { referencedAccessKey: '1'.repeat(44), referencedDocumentId: 'n1', nfeNumber: '555', nfeIssuerName: 'Indústria Beta', fiscalDocumentType: 'NFE' },
    { referencedAccessKey: '2'.repeat(44), referencedDocumentId: null, nfeNumber: null, nfeIssuerName: null, fiscalDocumentType: null },
  ],
  events: [{ type: '110111', date: '2026-11-21T10:00:00' }],
  xmlAvailable: true,
};

describe('CteDetailComponent (F-NSU-05)', () => {
  let controller: HttpTestingController;

  function create(id: string | null = 't1') {
    TestBed.configureTestingModule({
      imports: [CteDetailComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ToastrService, useValue: jasmine.createSpyObj('ToastrService', ['success', 'warning', 'error']) },
        { provide: AuthService, useValue: { can: () => true, isAuthenticated: () => true } },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => id } } } },
      ],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    controller = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(CteDetailComponent);
    fixture.detectChanges();
    return fixture;
  }

  const text = (f: { nativeElement: HTMLElement }) => f.nativeElement.textContent ?? '';

  afterEach(() => controller.verify());

  it('carrega e mostra participantes, tomador, rota, valores, ICMS, NF-e transportadas e eventos', () => {
    const fixture = create();
    controller.expectOne(url).flush(DETAIL);
    fixture.detectChanges();
    const t = text(fixture);
    expect(t).toContain('Transportes Alfa Ltda · 11.222.333/0001-81');
    expect(t).toContain('Maria Souza · ***.456.789-**'); // CPF mascarado como veio
    expect(t).toContain('PE → SP');
    expect(t).toContain('1.234,56');
    expect(t).toContain('50.000,00');
    expect(t).toContain('ICMS00 · CST 00');
    expect(t).toContain('12%');
    expect(t).toContain('Rodoviário');
    expect(t).toContain('Cancelamento');
    expect(t).toContain('Tomador (principal)');
    expect(t).not.toContain('Dados resumidos');
    expect(t).toContain('Tomador · Destinatário'); // papel do tomador vem do backend, não é papel da empresa
  });

  it('código sem descrição (label nulo) aparece como código', () => {
    const fixture = create();
    controller.expectOne(url).flush({ ...DETAIL, modal: '99', modalLabel: null, takerRole: 'OTHER', takerRoleLabel: null });
    fixture.detectChanges();
    expect(text(fixture)).toContain('99');
    expect(text(fixture)).toContain('Tomador · OTHER');
  });

  it('NF-e transportada ligada vira link para a nota; a que não está no Taxify diz isso', () => {
    const fixture = create();
    controller.expectOne(url).flush(DETAIL);
    fixture.detectChanges();
    const links = [...(fixture.nativeElement as HTMLElement).querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(links).toContain('/notas-fiscais/n1');
    expect(text(fixture)).toContain('Ainda não está no Taxify');
  });

  it('parsed = false: aviso de dados resumidos, campos ausentes viram traço', () => {
    const fixture = create();
    controller.expectOne(url).flush({ ...DETAIL, parsed: false, icms: null, route: null, taker: null, nfeRefs: [], events: [] });
    fixture.detectChanges();
    const t = text(fixture);
    expect(t).toContain('Dados resumidos');
    expect(t).toContain('Sem ICMS informado');
    expect(t).toContain('Nenhuma NF-e informada neste CT-e');
    expect(t).toContain('Nenhum evento registrado');
  });

  it('cancelado: faixa com a data e status em texto', () => {
    const fixture = create();
    controller.expectOne(url).flush({ ...DETAIL, status: 'CANCELED', canceledAt: '2026-11-21T10:00:00' });
    fixture.detectChanges();
    expect(text(fixture)).toContain('CT-e cancelado em 21/11/2026 10:00');
  });

  it('XML expurgado: o botão de baixar fica desabilitado', () => {
    const fixture = create();
    controller.expectOne(url).flush({ ...DETAIL, xmlAvailable: false });
    fixture.detectChanges();
    const button = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find((b) => b.textContent?.includes('Baixar XML')) as HTMLButtonElement;
    expect(button.disabled).toBeTrue();
  });

  it('404: mostra a mensagem do code e oferece tentar de novo', () => {
    const fixture = create();
    controller.expectOne(url).flush({ status: 404, code: 'error.transport.document.not.found' }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();
    expect(text(fixture)).toContain('CT-e não encontrado.');
    expect(text(fixture)).toContain('Tentar de novo');
  });
});
