import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { FiscalXmlService } from './fiscal-xml.service';
import { FronteiraService } from './fronteira.service';

describe('consultas com filtro de CFOP', () => {
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('notas: a lista e os totais recebem o mesmo corpo com `cfops` (lista) e sem o `cfop` antigo', () => {
    const service = TestBed.inject(FiscalXmlService);
    const filter = { companyId: 'c1', cfops: ['5102', '6102'], participant: 'alfa', divergencia: true };
    service.search({ ...filter, pagination: { page: 0, size: 10 } }).subscribe();
    service.totals(filter).subscribe();
    const list = controller.expectOne(environment.apiUrl + '/integrations/xmls');
    const totals = controller.expectOne(environment.apiUrl + '/integrations/xmls/totais');
    expect(list.request.body.cfops).toEqual(['5102', '6102']);
    expect(totals.request.body).toEqual(filter);
    expect('cfop' in list.request.body).toBeFalse();
    expect('pagination' in totals.request.body).toBeFalse();
    list.flush({});
    totals.flush({});
  });

  it('Fronteira: `cfops` vai como parâmetro repetido, só quando há CFOP', () => {
    const service = TestBed.inject(FronteiraService);
    service.report('c1', '2026-11', ['6102', '6403']).subscribe();
    const withCfops = controller.expectOne((r) => r.url === `${environment.apiUrl}/fronteira`);
    expect(withCfops.request.params.getAll('cfops')).toEqual(['6102', '6403']);
    expect(withCfops.request.params.get('periodo')).toBe('2026-11');
    withCfops.flush({});

    service.report('c1', null).subscribe();
    const without = controller.expectOne((r) => r.url === `${environment.apiUrl}/fronteira`);
    expect(without.request.params.has('cfops')).toBeFalse();
    without.flush({});
  });
});

describe('FiscalXmlService.getXml', () => {
  it('padrão pede o retificado (sem parâmetro); o original manda retificado=false', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const controller = TestBed.inject(HttpTestingController);
    const service = TestBed.inject(FiscalXmlService);
    service.getXml('d1').subscribe();
    const padrao = controller.expectOne((r) => r.url.endsWith('/xmls/d1/xml'));
    expect(padrao.request.params.has('retificado')).toBe(false);
    padrao.flush('<a/>');
    service.getXml('d1', false).subscribe();
    service.downloadXml('d1', false).subscribe();
    const originais = controller.match((r) => r.url.endsWith('/xmls/d1/xml'));
    expect(originais.length).toBe(2);
    originais.forEach((r) => expect(r.request.params.get('retificado')).toBe('false'));
    controller.verify();
  });
});
