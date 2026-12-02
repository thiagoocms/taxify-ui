import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { CertificateImportResponse } from '../models/certificate-import.model';
import { CertificateImportService, splitInChunks } from './certificate-import.service';

const BASE = `${environment.apiUrl}/certificate-imports`;
const BATCH = '11111111-1111-1111-1111-111111111111';

function file(name: string): File {
  return new File(['abc'], name);
}

function response(refs: number[]): CertificateImportResponse {
  return {
    items: refs.map((ref) => ({ ref, result: 'LINKED', certificate: null, company: null, current: null, sameRootCompanies: [], message: null })),
    summary: {} as CertificateImportResponse['summary'],
  };
}

/** O FileReader é assíncrono de verdade: espera o próximo pedido aparecer. */
async function nextRequest(controller: HttpTestingController, url: string): Promise<TestRequest> {
  for (let i = 0; i < 400; i++) {
    const matches = controller.match(url);
    if (matches.length) return matches[0];
    await new Promise((r) => setTimeout(r, 5));
  }
  throw new Error('sem requisição');
}

describe('CertificateImportService', () => {
  let service: CertificateImportService;
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(CertificateImportService);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('divide em blocos de 25', () => {
    expect(splitInChunks(Array.from({ length: 212 }, (_, i) => i), 25).length).toBe(9);
    expect(splitInChunks([], 25)).toEqual([]);
  });

  it('histórico: página começa em 0 e tamanho 20', () => {
    service.history(0).subscribe();
    const req = controller.expectOne((r) => r.url === BASE);
    expect(req.request.params.get('page')).toBe('0');
    expect(req.request.params.get('size')).toBe('20');
    req.flush({});
  });

  it('lote: abre com o total esperado e fecha sem corpo', () => {
    service.createBatch(212).subscribe();
    const open = controller.expectOne(BASE);
    expect(open.request.body).toEqual({ expectedFiles: 212 });
    open.flush({ batchId: BATCH, startedAt: 'x' });
    service.finish(BATCH).subscribe();
    const close = controller.expectOne(`${BASE}/${BATCH}/finish`);
    expect(close.request.body).toBeNull();
    close.flush({});
  });

  it('envia em sequência, em blocos de 25, só com ref, base64 e senha (nunca o nome)', async () => {
    const entries = Array.from({ length: 30 }, (_, i) => ({ ref: i + 1, file: file(`segredo-${i}.pfx`), password: 'senha-x' }));
    const progress: number[] = [];
    let completed = false;
    service
      .sendInChunks(entries, (items) => service.preview(items))
      .subscribe({ next: (p) => progress.push(p.done), complete: () => (completed = true) });

    const first = await nextRequest(controller, `${BASE}/preview`);
    expect(first.request.body.items.length).toBe(25);
    expect(Object.keys(first.request.body.items[0]).sort()).toEqual(['contentBase64', 'password', 'ref']);
    expect(first.request.body.items[0].contentBase64).toBe(btoa('abc'));
    expect(JSON.stringify(first.request.body)).not.toContain('segredo');
    // o segundo bloco só sai depois da resposta do primeiro
    expect(controller.match(`${BASE}/preview`).length).toBe(0);
    first.flush(response(first.request.body.items.map((i: { ref: number }) => i.ref)));

    const second = await nextRequest(controller, `${BASE}/preview`);
    expect(second.request.body.items.length).toBe(5);
    second.flush(response([26, 27, 28, 29, 30]));
    await new Promise((r) => setTimeout(r, 0));
    expect(progress).toEqual([25, 30]);
    expect(completed).toBeTrue();
  });

  it('inclui targetCompanyId só quando escolhido', async () => {
    service
      .sendInChunks(
        [
          { ref: 1, file: file('a.pfx'), password: '', targetCompanyId: 'c1' },
          { ref: 2, file: file('b.pfx'), password: '' },
        ],
        (i) => service.preview(i),
      )
      .subscribe();
    const req = await nextRequest(controller, `${BASE}/preview`);
    expect(req.request.body.items[0].targetCompanyId).toBe('c1');
    expect('targetCompanyId' in req.request.body.items[1]).toBeFalse();
    req.flush(response([1, 2]));
  });

  it('429 busy: tenta de novo no tempo pedido, até 3 vezes; depois falha', async () => {
    let failed = false;
    service.sendInChunks([{ ref: 1, file: file('a.pfx'), password: '' }], (i) => service.preview(i)).subscribe({ error: () => (failed = true) });
    const busy = { code: 'error.certificate.import.busy', retryAfterSeconds: 0.01 };
    for (let attempt = 0; attempt < 4; attempt++) {
      const req = await nextRequest(controller, `${BASE}/preview`);
      req.flush(busy, { status: 429, statusText: 'Too Many Requests' });
    }
    await new Promise((r) => setTimeout(r, 20));
    expect(failed).toBeTrue();
  });

  it('429 busy seguido de sucesso conclui', async () => {
    const done: number[] = [];
    service.sendInChunks([{ ref: 1, file: file('a.pfx'), password: '' }], (i) => service.preview(i)).subscribe((p) => done.push(p.done));
    const first = await nextRequest(controller, `${BASE}/preview`);
    first.flush({ code: 'error.certificate.import.busy', retryAfterSeconds: 0.01 }, { status: 429, statusText: 'x' });
    const second = await nextRequest(controller, `${BASE}/preview`);
    second.flush(response([1]));
    expect(done).toEqual([1]);
  });

  it('outro erro não é repetido', async () => {
    let failed = false;
    service.sendInChunks([{ ref: 1, file: file('a.pfx'), password: '' }], (i) => service.preview(i)).subscribe({ error: () => (failed = true) });
    const req = await nextRequest(controller, `${BASE}/preview`);
    req.flush({ code: 'error.certificate.import.encryption.key.missing' }, { status: 409, statusText: 'Conflict' });
    expect(failed).toBeTrue();
  });
});
