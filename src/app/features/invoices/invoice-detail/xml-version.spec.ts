import { XML_ORIGINAL_LABEL, XML_RECTIFIED_LABEL, xmlVersionView } from './xml-version';

describe('xmlVersionView', () => {
  it('sem retificada: etiqueta de original e sem controle', () => {
    const view = xmlVersionView(false, 'rectified');
    expect(view.label).toBe(XML_ORIGINAL_LABEL);
    expect(view.canToggle).toBe(false);
    expect(view.rectified).toBe(false);
  });

  it('retificada: mostra a retificada por padrão e oferece o original', () => {
    const view = xmlVersionView(true, 'rectified');
    expect(view.label).toBe(XML_RECTIFIED_LABEL);
    expect(view.rectified).toBe(true);
    expect(view.canToggle).toBe(true);
    expect(view.toggleTo).toBe('original');
    expect(view.fileSuffix).toBe('');
  });

  it('retificada com o original escolhido: pede retificado=false e oferece voltar', () => {
    const view = xmlVersionView(true, 'original');
    expect(view.label).toBe(XML_ORIGINAL_LABEL);
    expect(view.rectified).toBe(false);
    expect(view.toggleTo).toBe('rectified');
    expect(view.fileSuffix).toBe('-original');
  });
});
