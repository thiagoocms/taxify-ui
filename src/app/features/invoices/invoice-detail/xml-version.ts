export type XmlVersion = 'rectified' | 'original';

export interface XmlVersionView {
  /** Versão exibida (sem retificada, sempre o original). */
  rectified: boolean;
  label: string;
  canToggle: boolean;
  toggleTo: XmlVersion;
  toggleLabel: string;
  /** Sufixo do nome do arquivo baixado: só o original de uma nota retificada se distingue. */
  fileSuffix: string;
}

export const XML_ORIGINAL_LABEL = 'Original (autorizado na SEFAZ)';
export const XML_RECTIFIED_LABEL = 'Versão retificada pelo Taxify';

/** Etiqueta da aba XML: o controle de troca só existe quando a nota tem versão retificada. */
export function xmlVersionView(hasRectified: boolean, selected: XmlVersion): XmlVersionView {
  if (!hasRectified) {
    return { rectified: false, label: XML_ORIGINAL_LABEL, canToggle: false, toggleTo: 'original', toggleLabel: '', fileSuffix: '' };
  }
  return selected === 'original'
    ? { rectified: false, label: XML_ORIGINAL_LABEL, canToggle: true, toggleTo: 'rectified', toggleLabel: 'Ver versão retificada pelo Taxify', fileSuffix: '-original' }
    : { rectified: true, label: XML_RECTIFIED_LABEL, canToggle: true, toggleTo: 'original', toggleLabel: 'Ver original (autorizado na SEFAZ)', fileSuffix: '' };
}
