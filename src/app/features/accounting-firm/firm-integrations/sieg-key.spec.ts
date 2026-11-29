import { HttpErrorResponse } from '@angular/common/http';
import { keyErrorText, providerDocumentsText, REPLACE_KEY_WITH_NSU_TEXT, validatedAtText, validationView } from './sieg-key';

describe('sieg-key (cartão da chave do SIEG)', () => {
  it('situação da validação: texto e tom; outra integração, sem chave ou nunca validada não mostra nada', () => {
    expect(validationView({ type: 'SIEG', configured: true, validation: 'VALID' })?.label).toBe('Chave aceita pelo SIEG');
    expect(validationView({ type: 'SIEG', configured: true, validation: 'INVALID' })?.tone).toBe('danger');
    expect(validationView({ type: 'SIEG', configured: true, validation: 'UNVERIFIED' })?.label).toBe('Chave não confirmada pelo SIEG');
    expect(validationView({ type: 'SIEG', configured: false, validation: 'VALID' })).toBeNull();
    expect(validationView({ type: 'SIEG', configured: true, validation: null })).toBeNull();
    expect(validationView({ type: 'ACESSORIAS', configured: true, validation: 'VALID' })).toBeNull();
    expect(validationView(undefined)).toBeNull();
  });

  it('data da validação e estimativa de documentos (só SIEG)', () => {
    expect(validatedAtText({ validatedAt: '2026-11-28T10:15:00' })).toBe('Validada em 28/11/2026 10:15');
    expect(validatedAtText({ validatedAt: null })).toBeNull();
    expect(providerDocumentsText({ type: 'SIEG', providerDocuments: 1250000 })).toContain('cerca de 1.250.000 documentos');
    expect(providerDocumentsText({ type: 'SIEG', providerDocuments: null })).toBeNull();
    expect(providerDocumentsText({ type: 'ACESSORIAS', providerDocuments: 10 })).toBeNull();
  });

  it('erros do PUT: a message da API vence; a reserva é por code', () => {
    const http = (status: number, error: object | null) => new HttpErrorResponse({ status, error });
    expect(keyErrorText(http(422, { code: 'error.integration.sieg.key.invalid', message: 'O SIEG recusou esta chave.' }))).toBe('O SIEG recusou esta chave.');
    expect(keyErrorText(http(422, { code: 'error.integration.sieg.key.invalid' }))).toContain('O SIEG recusou esta chave');
    expect(keyErrorText(http(409, { code: 'error.integration.api.key.in.use' }))).toContain('já está em uso em outro escritório');
    expect(keyErrorText(http(0, null))).toContain('Verifique sua internet');
    expect(keyErrorText(http(500, {}))).toBe('Não foi possível salvar a chave. Tente de novo.');
  });

  it('a confirmação da troca diz que a primeira carga recomeça', () => {
    expect(REPLACE_KEY_WITH_NSU_TEXT).toContain('recomeça a primeira carga com a conta nova');
  });
});
