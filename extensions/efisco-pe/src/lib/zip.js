/* Conferência mínima do download (PES-RN-20 UNEXPECTED_DOWNLOAD): ZIP pela assinatura, base64 para as mensagens. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.TaxifyEfisco = root.TaxifyEfisco || {}).zip = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  /** "PK\x03\x04" (arquivo com conteúdo) ou "PK\x05\x06" (ZIP vazio, que também é inesperado aqui). */
  function isZip(bytes) {
    return !!bytes && bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
  }

  /** Tipo de conteúdo aceito: zip ou octet-stream (o e-Fisco pode mandar qualquer um dos dois). */
  function acceptableContentType(contentType) {
    const type = String(contentType || '').toLowerCase();
    return type.includes('zip') || type.includes('octet-stream') || type === '';
  }

  function toBase64(bytes) {
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    return btoa(binary);
  }

  function fromBase64(text) {
    const binary = atob(text);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  /** Nome do arquivo pelo Content-Disposition; senão downloadNotas_AAAAMMDD.zip. */
  function fileNameFrom(disposition, todayCompact) {
    const m = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition || '');
    const name = m ? m[1].trim() : '';
    return /^[\w.-]+\.zip$/i.test(name) ? name : `downloadNotas_${todayCompact}.zip`;
  }

  return { isZip, acceptableContentType, toBase64, fromBase64, fileNameFrom };
});
