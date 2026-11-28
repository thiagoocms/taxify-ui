import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { environment } from '../../../../environments/environment';
import { IbsCbsRatesResponseDTO } from '../../../core/models/ibs-cbs-rate.model';
import { FirmAccessService } from '../../../core/services/firm-access.service';
import { IbsCbsRatesReferenceComponent } from './ibs-cbs-rates-reference.component';

// Dados fictícios (CT-MENU-15).
const RESPONSE: IbsCbsRatesResponseDTO = {
  years: [
    {
      year: 2026, cbsRate: 0.9, ibsStateRate: 0.1, ibsMunicipalRate: null, status: 'LAW', generatesFindings: false,
      legalBasis: 'Fundamento fictício', sourceUrl: 'https://exemplo.test/ato',
    },
    {
      year: 2027, cbsRate: null, ibsStateRate: null, ibsMunicipalRate: null, status: 'PENDING', generatesFindings: false,
      legalBasis: null, sourceUrl: null,
    },
  ],
  warnings: [{ year: 2027, type: 'NO_LAW', text: '2027: sem alíquota oficial cadastrada.' }],
};
const url = `${environment.apiUrl}/reform/ibs-cbs-rates`;

describe('IbsCbsRatesReferenceComponent', () => {
  let fixture: ComponentFixture<IbsCbsRatesReferenceComponent>;
  let controller: HttpTestingController;
  const root = () => fixture.nativeElement as HTMLElement;

  function setup(platformAdmin = false): void {
    TestBed.configureTestingModule({
      imports: [IbsCbsRatesReferenceComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: FirmAccessService, useValue: { platformAdmin: signal(platformAdmin) } },
      ],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    controller = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(IbsCbsRatesReferenceComponent);
    fixture.detectChanges();
  }

  afterEach(() => controller.verify());

  it('carrega pelo endpoint de leitura e mostra o estado de carregamento', () => {
    setup();
    expect(root().querySelector('app-loader')).not.toBeNull();
    controller.expectOne(url).flush(RESPONSE);
  });

  it('CT-MENU-15: mostra os valores como vieram, selo com texto, aviso do backend e link seguro', () => {
    setup();
    controller.expectOne(url).flush(RESPONSE);
    fixture.detectChanges();
    const text = root().textContent ?? '';
    expect(text).toContain('0,9000');
    expect(text).toContain('0,1000');
    expect(text).toContain('Lei');
    expect(text).toContain('Pendente');
    expect(text).toContain('2027: sem alíquota oficial cadastrada.');
    expect(text).toContain('Não');
    const link = root().querySelector<HTMLAnchorElement>('a[href="https://exemplo.test/ato"]')!;
    expect(link.target).toBe('_blank');
    expect(link.rel).toBe('noopener noreferrer');
    expect(root().querySelectorAll('a[target="_blank"]').length).toBe(1);
  });

  it('é só leitura: sem botão de editar para o escritório; o admin da plataforma tem "Editar no console"', () => {
    setup(false);
    controller.expectOne(url).flush(RESPONSE);
    fixture.detectChanges();
    expect(root().textContent).not.toContain('Editar no console');
    TestBed.resetTestingModule();

    setup(true);
    controller.expectOne(url).flush(RESPONSE);
    fixture.detectChanges();
    expect(root().textContent).toContain('Editar no console');
  });

  it('CT-MENU-16: erro mostra a mensagem e "Tentar de novo"; a segunda tentativa traz a tabela', () => {
    setup();
    controller.expectOne(url).flush({ message: 'x' }, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();
    expect(root().textContent).toContain('Não foi possível carregar as alíquotas. Tente de novo.');
    const retry = Array.from(root().querySelectorAll('button')).find((b) => b.textContent?.includes('Tentar de novo'))!;
    retry.click();
    controller.expectOne(url).flush(RESPONSE);
    fixture.detectChanges();
    expect(root().textContent).not.toContain('Tente de novo');
    expect(root().textContent).toContain('0,9000');
  });

  it('lista vazia diz que não há anos cadastrados', () => {
    setup();
    controller.expectOne(url).flush({ years: [], warnings: [] });
    fixture.detectChanges();
    expect(root().textContent).toContain('Nenhum ano cadastrado');
  });
});
