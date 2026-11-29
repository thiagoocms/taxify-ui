import { safeExternalUrl } from './safe-url';

describe('safeExternalUrl', () => {
  it('aceita http e https', () => {
    expect(safeExternalUrl('https://cshub.example/termos')).toBe('https://cshub.example/termos');
    expect(safeExternalUrl(' http://cshub.example/p ')).toBe('http://cshub.example/p');
  });

  it('descarta esquema perigoso, texto solto e vazio', () => {
    expect(safeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(safeExternalUrl('data:text/html,x')).toBeNull();
    expect(safeExternalUrl('/termos')).toBeNull();
    expect(safeExternalUrl('')).toBeNull();
    expect(safeExternalUrl(null)).toBeNull();
  });
});
