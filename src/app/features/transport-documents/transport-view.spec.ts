import { HttpErrorResponse } from '@angular/common/http';
import { TransportDocumentSummaryDTO } from '../../core/models/transport-document.model';
import {
  describedCode,
  nfeRefsText,
  orderedRoles,
  participantLine,
  sourceBadges,
  roleLabel,
  routeText,
  statusLabel,
  transportErrorText,
} from './transport-view';

describe('transport-view (exibição do CT-e)', () => {
  it('papéis: o principal vem primeiro, sem repetir, e entra mesmo que falte na lista', () => {
    expect(orderedRoles(['ISSUER', 'TAKER', 'ISSUER'], 'TAKER')).toEqual(['TAKER', 'ISSUER']);
    expect(orderedRoles(['SENDER'], 'TAKER')).toEqual(['TAKER', 'SENDER']);
    expect(orderedRoles(null, null)).toEqual([]);
  });

  it('rótulos em pt, com o valor da API como reserva', () => {
    expect(roleLabel('RECIPIENT')).toBe('Destinatário');
    expect(roleLabel('OUTRO')).toBe('OUTRO');
    expect(roleLabel(null)).toBe('—');
    expect(statusLabel('CANCELED')).toBe('Cancelado');
    expect(statusLabel(null)).toBe('—');
  });

  it('rota com UF de origem e destino', () => {
    expect(routeText('PE', 'SP')).toBe('PE → SP');
    expect(routeText('PE', null)).toBe('PE → —');
    expect(routeText(null, null)).toBe('—');
  });

  it('NF-e transportadas: total e quantas já estão no Taxify', () => {
    const row = (nfeRefCount: number, linkedNfeCount: number) => ({ nfeRefCount, linkedNfeCount }) as TransportDocumentSummaryDTO;
    expect(nfeRefsText(row(0, 0))).toBe('Nenhuma NF-e informada');
    expect(nfeRefsText(row(1, 1))).toBe('1 NF-e transportada · 1 no Taxify');
    expect(nfeRefsText(row(3, 2))).toBe('3 NF-e transportadas · 2 no Taxify');
    expect(nfeRefsText(row(3, 0))).toBe('3 NF-e transportadas · nenhuma no Taxify');
  });

  it('participante: nome e documento formatado; o CPF mascarado da API fica como veio', () => {
    expect(participantLine({ document: '11222333000181', documentType: 'CNPJ', name: 'Transportes Alfa', uf: 'PE' })).toBe(
      'Transportes Alfa · 11.222.333/0001-81',
    );
    expect(participantLine({ document: '***.456.789-**', documentType: 'CPF', name: 'Maria', uf: 'PE' })).toBe('Maria · ***.456.789-**');
    expect(participantLine({ document: null, documentType: null, name: null, uf: null })).toBe('—');
    expect(participantLine(null)).toBe('—');
  });

  it('código do CT-e: a descrição do backend; sem ela o código; sem nada, traço', () => {
    expect(describedCode('Rodoviário', '01')).toBe('Rodoviário');
    expect(describedCode(null, '99')).toBe('99');
    expect(describedCode('  ', '99')).toBe('99');
    expect(describedCode(null, null)).toBe('—');
  });

  it('erro: a mensagem da API vale; senão o texto do code; senão por situação', () => {
    const http = (status: number, error: unknown) => new HttpErrorResponse({ status, error });
    expect(transportErrorText(http(400, { code: 'error.transport.filter.invalid', message: 'Período maior que 366 dias.' }))).toBe('Período maior que 366 dias.');
    expect(transportErrorText(http(400, { code: 'error.transport.filter.invalid' }))).toBe('Filtro inválido.');
    expect(transportErrorText(http(404, { code: 'error.transport.document.not.found' }))).toBe('CT-e não encontrado.');
    expect(transportErrorText(http(0, null))).toContain('conectar');
    expect(transportErrorText(http(500, null))).toContain('Tente de novo');
  });
});

describe('sourceBadges (F-CTD-03)', () => {
  it('rótulos curtos, na ordem do backend, com a dica de como e quando chegou', () => {
    const badges = sourceBadges([
      { source: 'SIEG', mode: 'NSU', firstSeenAt: '2026-11-20T10:00:00-03:00' },
      { source: 'SEFAZ_DFE', mode: 'CURSOR', firstSeenAt: '2026-11-29T09:30:00-03:00' },
    ]);
    expect(badges.map((b) => b.label)).toEqual(['SIEG', 'SEFAZ']);
    expect(badges[1].title).toBe('SEFAZ · pela distribuição da SEFAZ · primeira vez em 29/11/2026');
  });

  it('upload sem modo; origem repetida some; origem desconhecida mostra o código; sem origens, nada', () => {
    const badges = sourceBadges([
      { source: 'UPLOAD', mode: 'NONE', firstSeenAt: null },
      { source: 'UPLOAD', mode: null, firstSeenAt: null },
      { source: 'OUTRA', mode: null, firstSeenAt: null },
    ]);
    expect(badges).toEqual([
      { label: 'Upload', title: 'Upload' },
      { label: 'OUTRA', title: 'OUTRA' },
    ]);
    expect(sourceBadges(null)).toEqual([]);
    expect(sourceBadges(undefined)).toEqual([]);
  });
});
