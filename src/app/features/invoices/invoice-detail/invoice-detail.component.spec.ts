import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { ToastrService } from 'ngx-toastr';
import { FiscalXmlDetailDTO, FiscalXmlSummaryDTO } from '../../../core/models/fiscal-xml.model';
import { ConfirmDialogService } from '../../../shared/components/confirm-dialog/confirm-dialog.service';
import { InvoiceSearchState, InvoiceStateService } from '../invoice-state.service';
import { InvoiceDetailComponent } from './invoice-detail.component';

describe('InvoiceDetailComponent: reflete na lista guardada', () => {
  let controller: HttpTestingController;
  let state: InvoiceStateService;
  let component: InvoiceDetailComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [InvoiceDetailComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => null }, queryParamMap: { get: () => null } } } },
        { provide: ToastrService, useValue: jasmine.createSpyObj('ToastrService', ['success', 'warning', 'error']) },
        { provide: ConfirmDialogService, useValue: { ask: () => Promise.resolve(true) } },
      ],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    controller = TestBed.inject(HttpTestingController);
    state = TestBed.inject(InvoiceStateService);
    state.search.set({
      xmls: [{ id: 'd1', quantidadeItens: 1, retificada: false, ownIssue: false, reviewStatus: 'PENDING' } as FiscalXmlSummaryDTO],
    } as InvoiceSearchState);
    component = TestBed.createComponent(InvoiceDetailComponent).componentInstance;
    component.xml.set({ id: 'd1', companyId: 'c1', accessKey: 'k', retificada: false, quantidadeItens: 1, ownIssue: false } as FiscalXmlDetailDTO);
  });

  afterEach(() => {
    controller.match(() => true);
    state.search.set(null);
  });

  it('conferir atualiza a linha da nota na lista', () => {
    component.review('REVIEWED');
    controller.expectOne((r) => r.url.endsWith('/d1/conferencia')).flush({ id: 'd1', reviewStatus: 'REVIEWED', retificada: false });
    expect(state.search()!.xmls[0].reviewStatus).toBe('REVIEWED');
  });

  it('retificar marca a nota como retificada na lista', async () => {
    await component.retificar();
    controller.expectOne((r) => r.url.endsWith('/d1/retificar')).flush({ documentId: 'd1' });
    expect(state.search()!.xmls[0].retificada).toBeTrue();
  });
});
