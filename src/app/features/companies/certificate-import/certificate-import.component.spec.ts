import { computed, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { Observable, of, Subject, throwError } from 'rxjs';
import { CertificateImportBatchDTO, CertificateImportItemResult, CertificateImportResult, CertificateImportSettings } from '../../../core/models/certificate-import.model';
import { CertificateImportProgress, CertificateImportService } from '../../../core/services/certificate-import.service';
import { FirmAccessService } from '../../../core/services/firm-access.service';
import { ConfirmDialogService } from '../../../shared/components/confirm-dialog/confirm-dialog.service';
import { CertificateImportWizardComponent } from './certificate-import-wizard.component';
import { CertificateImportHistoryComponent, batchCounts, statusLabel } from './certificate-import-history.component';
import { provideRouter } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { CertificateImportComponent } from './certificate-import.component';

const SETTINGS: CertificateImportSettings = {
  enabled: true,
  encryptionConfigured: true,
  allowWithoutEncryptionKey: false,
  maxFilesPerRequest: 25,
  maxFilesPerBatch: 500,
  maxFileSizeBytes: 51200,
  expiringWarningDays: 30,
};

function item(ref: number, result: CertificateImportResult, extra: Partial<CertificateImportItemResult> = {}): CertificateImportItemResult {
  return { ref, result, certificate: null, company: null, current: null, sameRootCompanies: [], message: null, ...extra };
}

function progress(items: CertificateImportItemResult[], total = items.length): CertificateImportProgress {
  return { done: items.length, total, items };
}

describe('CertificateImportWizardComponent', () => {
  let fixture: ComponentFixture<CertificateImportWizardComponent>;
  let component: CertificateImportWizardComponent;
  let service: jasmine.SpyObj<CertificateImportService>;
  let confirm: jasmine.SpyObj<ConfirmDialogService>;
  const reload = jasmine.createSpy('reload');

  function setup(settings: CertificateImportSettings = SETTINGS): void {
    service = jasmine.createSpyObj('CertificateImportService', ['sendInChunks', 'preview', 'sendItems', 'createBatch', 'finish']);
    confirm = jasmine.createSpyObj('ConfirmDialogService', ['ask']);
    confirm.ask.and.resolveTo(true);
    TestBed.configureTestingModule({
      imports: [CertificateImportWizardComponent],
      providers: [
        { provide: CertificateImportService, useValue: service },
        { provide: ConfirmDialogService, useValue: confirm },
        { provide: FirmAccessService, useValue: { readOnly: computed(() => false), reload } },
      ],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    fixture = TestBed.createComponent(CertificateImportWizardComponent);
    component = fixture.componentInstance;
    component.settings = settings;
    fixture.detectChanges();
  }

  function choose(...names: string[]): void {
    const files = names.map((n) => new File(['x'], n));
    const input = { files, value: 'x' } as unknown as HTMLInputElement;
    component.onFilesChosen({ target: input } as unknown as Event);
    fixture.detectChanges();
  }

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  it('sem arquivos: só o passo 1', () => {
    setup();
    expect(text()).toContain('1. Escolha os certificados');
    expect(text()).not.toContain('2. Informe as senhas');
  });

  it('só aceita .pfx/.p12, avisa dos ignorados e respeita o limite do lote', () => {
    setup({ ...SETTINGS, maxFilesPerBatch: 2 });
    choose('a.pfx', 'b.P12', 'c.pfx', 'nota.txt');
    expect(component.rows().map((r) => r.ref)).toEqual([1, 2]);
    expect(component.notice()).toContain('1 arquivo(s) que não são .pfx/.p12');
    expect(component.notice()).toContain('1 ficaram de fora');
  });

  function conferirButton(): HTMLButtonElement {
    const buttons = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('app-button button')) as HTMLButtonElement[];
    return buttons.find((b) => b.textContent?.trim() === 'Conferir')!;
  }

  it('chave configurada: sem aviso e Conferir habilitado', () => {
    setup();
    choose('a.pfx');
    expect(text()).not.toContain('sem a chave de criptografia');
    expect(conferirButton().disabled).toBeFalse();
  });

  it('chave ausente e sem liberação: aviso de bloqueio e Conferir desabilitado', () => {
    setup({ ...SETTINGS, encryptionConfigured: false });
    choose('a.pfx');
    expect(text()).toContain('sem a chave de criptografia');
    expect((fixture.nativeElement as HTMLElement).querySelector('.notice-danger')).not.toBeNull();
    expect(conferirButton().disabled).toBeTrue();
  });

  it('chave ausente com liberação: aviso amarelo não bloqueante e Conferir habilitado', () => {
    setup({ ...SETTINGS, encryptionConfigured: false, allowWithoutEncryptionKey: true });
    choose('a.pfx');
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.notice-warn')?.textContent).toContain('serão gravados sem criptografia');
    expect(el.querySelector('.notice-danger')).toBeNull();
    expect(conferirButton().disabled).toBeFalse();
  });

  it('aplicar senha aos selecionados e aos sem senha', () => {
    setup();
    choose('a.pfx', 'b.pfx', 'c.pfx');
    component.toggleSelected(2);
    component.bulkPassword.setValue('padrao');
    component.applyToSelected();
    expect(component.rows().map((r) => r.password)).toEqual(['padrao', '', 'padrao']);
    component.setPassword(1, 'outra');
    component.applyToEmpty();
    expect(component.rows().map((r) => r.password)).toEqual(['outra', 'padrao', 'padrao']);
  });

  it('senha do nome do arquivo: desmarcada por padrão, com aviso quando ligada', () => {
    setup();
    choose('a-s1.pfx');
    expect(component.fromName()).toBeFalse();
    expect(text()).not.toContain('expõe o certificado');
    component.setFromName(true);
    fixture.detectChanges();
    expect(text()).toContain('expõe o certificado');
    component.extractFromNames(false);
    expect(component.rows()[0].password).toBe('s1');
  });

  it('conferir: mostra "N de M", resultado por linha e o resumo; senha errada é reconferível', () => {
    setup();
    choose('a.pfx', 'b.pfx');
    const subject = new Subject<CertificateImportProgress>();
    service.sendInChunks.and.returnValue(subject);
    component.check(false);
    fixture.detectChanges();
    expect(component.busy()).toBeTrue();
    subject.next(progress([item(1, 'LINKED'), item(2, 'WRONG_PASSWORD')], 2));
    fixture.detectChanges();
    expect(text()).toContain('Conferindo: 2 de 2');
    subject.complete();
    fixture.detectChanges();
    expect(component.busy()).toBeFalse();
    expect(component.summary().LINKED).toBe(1);
    expect(text()).toContain('Senha incorreta');
    expect(component.toImport().map((r) => r.ref)).toEqual([1]);
    expect(component.toCheckFailed().map((r) => r.ref)).toEqual([2]);
    // corrigir a senha limpa o resultado da linha, que volta a ser "não conferida"
    component.setPassword(2, 'certa');
    expect(component.rows()[1].result).toBeNull();
  });

  it('arquivo acima do limite não é enviado: sai INVALID_FILE na hora', () => {
    setup({ ...SETTINGS, maxFileSizeBytes: 0 });
    choose('a.pfx');
    service.sendInChunks.and.returnValue(of());
    component.check(false);
    expect(service.sendInChunks).not.toHaveBeenCalled();
    expect(component.rows()[0].result?.result).toBe('INVALID_FILE');
  });

  it('importar: pede confirmação, abre o lote, envia, fecha e descarta as senhas', async () => {
    setup();
    choose('a.pfx', 'b.pfx');
    component.setPassword(1, 'segredo');
    component.setPassword(2, 'segredo');
    service.sendInChunks.and.returnValue(of(progress([item(1, 'LINKED'), item(2, 'REPLACED')], 2)));
    component.check(false);
    expect(component.toImport().length).toBe(2);

    service.createBatch.and.returnValue(of({ batchId: 'b1', startedAt: 'x' }));
    service.finish.and.returnValue(of({ batchId: 'b1' } as CertificateImportBatchDTO));
    service.sendInChunks.and.returnValue(of(progress([item(1, 'LINKED'), item(2, 'REPLACED')], 2)));
    await component.importAll();
    expect(confirm.ask).toHaveBeenCalled();
    expect(service.createBatch).toHaveBeenCalledWith(2);
    expect(service.finish).toHaveBeenCalledWith('b1');
    expect(component.finished()).toBeTrue();
    expect(component.rows().every((r) => r.password === '' && r.imported)).toBeTrue();
    expect(component.toImport().length).toBe(0);
  });

  it('depois de importar, Conferir não reenvia as linhas importadas nem estraga o resumo', async () => {
    setup();
    choose('a.pfx');
    component.setPassword(1, 's');
    service.sendInChunks.and.returnValue(of(progress([item(1, 'LINKED')])));
    component.check(false);
    service.createBatch.and.returnValue(of({ batchId: 'b1', startedAt: 'x' }));
    service.finish.and.returnValue(of({ batchId: 'b1' } as CertificateImportBatchDTO));
    await component.importAll();
    service.sendInChunks.calls.reset();
    component.check(false);
    expect(service.sendInChunks).not.toHaveBeenCalled();
    expect(component.rows()[0].imported).toBeTrue();
    expect(component.summary().LINKED).toBe(1);
  });

  it('importar cancelado na confirmação não abre o lote', async () => {
    setup();
    choose('a.pfx');
    service.sendInChunks.and.returnValue(of(progress([item(1, 'LINKED')])));
    component.check(false);
    confirm.ask.and.resolveTo(false);
    await component.importAll();
    expect(service.createBatch).not.toHaveBeenCalled();
  });

  it('erro da API na importação: mostra a message, fecha o lote e mantém as senhas para tentar de novo', async () => {
    setup();
    choose('a.pfx');
    component.setPassword(1, 'segredo');
    service.sendInChunks.and.returnValue(of(progress([item(1, 'LINKED')])));
    component.check(false);
    service.createBatch.and.returnValue(of({ batchId: 'b1', startedAt: 'x' }));
    service.finish.and.returnValue(of({ batchId: 'b1' } as CertificateImportBatchDTO));
    service.sendInChunks.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 409, error: { code: 'error.certificate.import.batch.closed', message: 'Encerrada.' } })),
    );
    await component.importAll();
    fixture.detectChanges();
    expect(text()).toContain('Encerrada.');
    expect(service.finish).toHaveBeenCalledWith('b1');
    expect(component.finished()).toBeFalse();
    expect(component.rows()[0].password).toBe('segredo');
  });

  it('bloqueio do escritório recarrega o /firm-access', async () => {
    setup();
    choose('a.pfx');
    service.sendInChunks.and.returnValue(throwError(() => new HttpErrorResponse({ status: 403, error: { code: 'error.firm.access.blocked' } })));
    component.check(false);
    expect(reload).toHaveBeenCalled();
  });

  it('matriz não cadastrada: oferece as filiais da mesma raiz e guarda a escolhida', () => {
    setup();
    choose('a.pfx');
    service.sendInChunks.and.returnValue(
      of(progress([item(1, 'COMPANY_NOT_FOUND', { sameRootCompanies: [{ id: 'f2', name: 'Alfa Filial', cnpj: '11222333000262' }] })])),
    );
    component.check(false);
    fixture.detectChanges();
    expect(text()).toContain('Vincular à filial');
    expect(text()).toContain('Alfa Filial (11.222.333/0002-62)');
    expect(component.toImport().length).toBe(0);
    component.setTarget(1, 'f2');
    expect(component.toImport().map((r) => r.ref)).toEqual([1]);
  });

  it('sair da tela descarta arquivos e senhas', () => {
    setup();
    choose('a.pfx');
    component.setPassword(1, 'segredo');
    fixture.destroy();
    expect(component.rows()).toEqual([]);
  });

  it('não escreve senha em localStorage nem sessionStorage', () => {
    setup();
    choose('a.pfx');
    component.setPassword(1, 'segredo-unico');
    const dump = JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage });
    expect(dump).not.toContain('segredo-unico');
  });
});

describe('histórico', () => {
  it('rótulos e contagens só dos resultados com ocorrência', () => {
    expect(statusLabel('INTERRUPTED')).toBe('Interrompida');
    expect(batchCounts({ summary: { LINKED: 3, ERROR: 0, WRONG_PASSWORD: 2 } })).toEqual([
      { result: 'LINKED', count: 3 },
      { result: 'WRONG_PASSWORD', count: 2 },
    ]);
  });

  it('lista vazia e erro com "tentar de novo"', () => {
    const service = jasmine.createSpyObj('CertificateImportService', ['history']);
    service.history.and.returnValue(of({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 }));
    TestBed.configureTestingModule({ imports: [CertificateImportHistoryComponent], providers: [{ provide: CertificateImportService, useValue: service }] });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    const fixture = TestBed.createComponent(CertificateImportHistoryComponent);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Nenhuma importação feita ainda.');

    service.history.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500, error: {} })));
    fixture.componentInstance.load(0);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Tentar de novo');
  });
});

describe('CertificateImportComponent', () => {
  function create(settings$: Observable<CertificateImportSettings>) {
    const service = jasmine.createSpyObj('CertificateImportService', ['settings', 'history']);
    service.settings.and.returnValue(settings$);
    service.history.and.returnValue(of({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 }));
    TestBed.configureTestingModule({
      imports: [CertificateImportComponent],
      providers: [
        provideRouter([]),
        { provide: CertificateImportService, useValue: service },
        { provide: FirmAccessService, useValue: { readOnly: signal(false), reload: () => undefined } },
        { provide: ConfirmDialogService, useValue: { ask: () => Promise.resolve(true) } },
      ],
    });
    TestBed.inject(FaIconLibrary).addIconPacks(fas);
    const fixture = TestBed.createComponent(CertificateImportComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('funcionalidade desligada: mensagem verdadeira, sem a tela de importação', () => {
    const fixture = create(of({ ...SETTINGS, enabled: false }));
    const html = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(html).toContain('não está disponível');
    expect(html).not.toContain('Escolher arquivos');
  });

  it('ligada: mostra as abas e o passo de escolher arquivos', () => {
    const fixture = create(of(SETTINGS));
    const html = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(html).toContain('Nova importação');
    expect(html).toContain('Importações anteriores');
    expect(html).toContain('Escolher arquivos');
  });

  it('falha ao carregar: erro com "tentar de novo"', () => {
    const fixture = create(throwError(() => new HttpErrorResponse({ status: 500 })));
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Tentar de novo');
  });

  it('trocar de aba e voltar mantém o assistente (arquivos e senhas)', () => {
    const fixture = create(of(SETTINGS));
    const root = fixture.nativeElement as HTMLElement;
    const wizardBefore = root.querySelector('app-certificate-import-wizard');
    fixture.componentInstance.tab.set('history');
    fixture.detectChanges();
    expect(root.querySelector('app-certificate-import-history')).not.toBeNull();
    fixture.componentInstance.tab.set('new');
    fixture.detectChanges();
    expect(root.querySelector('app-certificate-import-wizard')).toBe(wizardBefore);
    expect(root.querySelector('app-certificate-import-history')).toBeNull();
  });
});
