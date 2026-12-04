/*
 * TODO o conhecimento das telas do e-Fisco fica AQUI (seletores e textos). Quando a SEFAZ mudar a tela, só este
 * arquivo muda. Os seletores vêm do que foi observado na LEV-PE (03/12/2026) e de suposições marcadas com
 * "LEV-PE-3": essas só se confirmam no teste real com o Fiscal (a extensão para com UNEXPECTED_PAGE se não achar).
 *
 * Regras (PES-RN-17): nada aqui preenche, lê, copia ou envia token de captcha, nem remove campo de formulário.
 * `captchaState` só responde se o widget existe e se foi marcado (um booleano), sem guardar o conteúdo.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.TaxifyEfisco = root.TaxifyEfisco || {}).selectors = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  const KEY_RE = /\b(\d{44})\b/;

  const SELECTORS = Object.freeze({
    // Formulário de consulta (observado: POST downloadNfe/downloadNfce com estes campos).
    queryForm: 'form',
    dateFrom: 'input[name="dataIni"]',
    dateTo: 'input[name="dataFim"]',
    contribType: '[name="tipoContrib"]',
    issuerIe: 'input[name="ieEmitente"]',
    issuerDoc: 'input[name="cpfCnpjEmitDest"]',
    clearFields: ['numNota', 'serie', 'chave', 'prot'],
    // LEV-PE-3 (d): nomes dos campos de hora, se o formulário aceitar (meio-dia).
    hourFrom: 'input[name="horaIni"], input[name="hrIni"]',
    hourTo: 'input[name="horaFim"], input[name="hrFim"]',
    // Tabela displaytag (LEV-PE-3 (c)): a primeira tabela com chaves de 44 dígitos.
    resultTable: 'table.displaytag, table#row, table#nota, table.tabela, table',
    rowCheckbox: 'input[type="checkbox"][name="cb"]',
    pageLinks: '.pagelinks a, span.pagelinks a',
    pageCurrent: '.pagelinks strong, span.pagelinks strong',
    pageBanner: '.pagebanner',
    // reCAPTCHA v2 da própria página.
    captchaWidget: '.g-recaptcha, iframe[src*="recaptcha"], div[data-sitekey]',
    captchaResponse: 'textarea[name="g-recaptcha-response"]',
    // Login (LEV-PE-3 (e)).
    passwordInput: 'input[type="password"]',
  });

  const TEXT = Object.freeze({
    tooMany: /mais de 500 registros/i,
    noResults: /nenhum (registro|resultado|documento)( foi)? encontrad|n[aã]o foram encontrad/i,
    loggedOut: /sess[aã]o (expirada|encerrada|inv[aá]lida)|usu[aá]rio n[aã]o (est[aá] )?(autenticado|logado)|fa[cç]a (o )?login/i,
    certificateLogin: /certificado/i,
    captchaAsk: /(marque|confirme|resolva|preencha).{0,40}(captcha|rob[oô])|captcha (inv[aá]lido|obrigat[oó]rio)/i,
    consult: /consultar/i,
    download: /download|baixar/i,
    next: /^(pr[oó]x(ima|imo)?|>|»|next)/i,
    menu: { '55': /consulta e download de nf-?e(?!\s*c)/i, '65': /consulta e download de nfc-?e/i },
  });

  function text(node) {
    return (node && node.textContent ? node.textContent : '').replace(/\s+/g, ' ').trim();
  }

  function labelOf(el) {
    return (el.getAttribute && (el.getAttribute('value') || '')) || text(el);
  }

  function findQueryForm(doc) {
    const field = doc.querySelector(SELECTORS.dateFrom);
    return field ? field.closest('form') : null;
  }

  function consultButton(form) {
    const buttons = Array.from(form.querySelectorAll('input[type="submit"], input[type="button"], button'));
    return buttons.find((b) => TEXT.consult.test(labelOf(b))) || null;
  }

  function downloadButton(scope) {
    const buttons = Array.from(scope.querySelectorAll('input[type="submit"], input[type="button"], button'));
    return buttons.find((b) => TEXT.download.test(labelOf(b))) || null;
  }

  function captchaState(doc) {
    const present = !!doc.querySelector(SELECTORS.captchaWidget) || !!doc.querySelector(SELECTORS.captchaResponse);
    const response = doc.querySelector(SELECTORS.captchaResponse);
    // Só o booleano "foi marcado"; o conteúdo não é lido para nada além disso, nem guardado.
    const checked = !!response && String(response.value || '').length > 0;
    return { present, checked };
  }

  /** Linhas da tabela com chave de 44 dígitos e o checkbox `cb` da linha. */
  function readRows(doc) {
    const rows = [];
    const seen = new Set();
    for (const tr of Array.from(doc.querySelectorAll('tr'))) {
      const box = tr.querySelector(SELECTORS.rowCheckbox);
      // Célula por célula: o texto da linha inteira junta as células sem espaço (chave + número viram 45 dígitos).
      const cells = Array.from(tr.querySelectorAll('td'));
      let match = null;
      for (const td of cells) if (!match) match = KEY_RE.exec(text(td));
      if (!match && box) match = KEY_RE.exec(box.getAttribute('value') || '');
      if (!match || !box || seen.has(match[1])) continue;
      seen.add(match[1]);
      rows.push({ key: match[1], checkbox: box });
    }
    return rows;
  }

  /** Paginação displaytag (links GET): página atual, última conhecida e o link da próxima. */
  function readPagination(doc) {
    const links = Array.from(doc.querySelectorAll(SELECTORS.pageLinks));
    const currentNode = doc.querySelector(SELECTORS.pageCurrent);
    const current = currentNode ? Number(text(currentNode)) || 1 : 1;
    let last = current;
    for (const a of links) {
      const n = Number(text(a));
      if (Number.isInteger(n) && n > last) last = n;
    }
    const nextByNumber = links.find((a) => Number(text(a)) === current + 1);
    const nextByText = links.find((a) => TEXT.next.test(text(a)));
    const next = nextByNumber || nextByText || null;
    return { current, last: next ? Math.max(last, current + 1) : last, nextHref: next ? next.getAttribute('href') : null };
  }

  /**
   * O que é a página, nesta ordem: login/sessão encerrada; "mais de 500"; resultados; sem resultado; formulário;
   * menu do e-Fisco; outra coisa (UNEXPECTED).
   */
  function classifyPage(doc) {
    const body = text(doc.body);
    const form = findQueryForm(doc);
    if (!form && (TEXT.loggedOut.test(body) || doc.querySelector(SELECTORS.passwordInput) || (loginCertificateButton(doc) && !menuLink(doc, '55')))) {
      return 'LOGIN';
    }
    if (TEXT.tooMany.test(body)) return 'TOO_MANY';
    if (readRows(doc).length) return 'RESULTS';
    if (form && TEXT.noResults.test(body)) return 'NO_RESULTS';
    if (form) return 'QUERY_FORM';
    if (menuLink(doc, '55') || menuLink(doc, '65')) return 'EFISCO_MENU';
    if (TEXT.loggedOut.test(body)) return 'LOGIN';
    return 'UNEXPECTED';
  }

  /** A página pediu o captcha de novo depois de enviar (mensagem de verificação). */
  function captchaRequested(doc) {
    return TEXT.captchaAsk.test(text(doc.body));
  }

  function formAcceptsHour(doc) {
    return !!doc.querySelector(SELECTORS.hourFrom) && !!doc.querySelector(SELECTORS.hourTo);
  }

  function setValue(el, value) {
    if (!el) return false;
    el.value = value;
    // O Event da própria janela da página (no teste, o do DOM simulado).
    const view = el.ownerDocument && el.ownerDocument.defaultView;
    const EventCtor = (view && view.Event) || (typeof Event === 'function' ? Event : null);
    if (typeof el.dispatchEvent === 'function' && EventCtor) {
      el.dispatchEvent(new EventCtor('input', { bubbles: true }));
      el.dispatchEvent(new EventCtor('change', { bubbles: true }));
    }
    return true;
  }

  /**
   * Preenche o formulário como o Fiscal faria: emitente (tipoContrib=E), IE, CNPJ e período (dd/mm/aaaa), e limpa
   * número, série, chave e protocolo. Não toca em nenhum outro campo (nem no do captcha).
   */
  function fillQueryForm(doc, q, toBrDate) {
    const form = findQueryForm(doc);
    if (!form) return { ok: false, reason: 'NO_FORM' };
    const okFrom = setValue(form.querySelector(SELECTORS.dateFrom), toBrDate(q.from));
    const okTo = setValue(form.querySelector(SELECTORS.dateTo), toBrDate(q.to));
    const types = Array.from(form.querySelectorAll(SELECTORS.contribType));
    let okType = false;
    for (const el of types) {
      if (el.tagName === 'SELECT') okType = setValue(el, 'E') || okType;
      else if (el.type === 'radio') {
        el.checked = el.value === 'E';
        okType = okType || el.checked;
      } else okType = setValue(el, 'E') || okType;
    }
    if (q.ie != null) setValue(form.querySelector(SELECTORS.issuerIe), q.ie);
    if (q.cnpj != null) setValue(form.querySelector(SELECTORS.issuerDoc), q.cnpj);
    for (const name of SELECTORS.clearFields) setValue(form.querySelector(`[name="${name}"]`), '');
    if (q.half) {
      const hasHour = formAcceptsHour(doc);
      if (!hasHour) return { ok: false, reason: 'NO_HOUR' };
      setValue(doc.querySelector(SELECTORS.hourFrom), q.half === 'AM' ? '00:00' : '12:00');
      setValue(doc.querySelector(SELECTORS.hourTo), q.half === 'AM' ? '11:59' : '23:59');
    }
    if (!okFrom || !okTo || !okType) return { ok: false, reason: 'MISSING_FIELDS' };
    if (!consultButton(form)) return { ok: false, reason: 'NO_CONSULT_BUTTON' };
    return { ok: true };
  }

  /** Marca só as linhas das chaves pedidas (as que faltam no Taxify) e desmarca as outras. */
  function markKeys(doc, keys) {
    const wanted = new Set(keys);
    let marked = 0;
    for (const row of readRows(doc)) {
      row.checkbox.checked = wanted.has(row.key);
      if (row.checkbox.checked) marked += 1;
    }
    return marked;
  }

  /** Formulário e botão do Download da página de resultados (o envio usa exatamente esses dois). */
  function downloadTarget(doc) {
    const firstBox = doc.querySelector(SELECTORS.rowCheckbox);
    const form = (firstBox && firstBox.closest('form')) || findQueryForm(doc);
    if (!form) return null;
    const button = downloadButton(form);
    return button ? { form, button } : null;
  }

  // ------------------------------------------------------------- e-Fisco --
  function menuLink(doc, model) {
    const re = TEXT.menu[model];
    return Array.from(doc.querySelectorAll('a')).find((a) => re.test(text(a))) || null;
  }

  /**
   * URL da janela auxiliar a partir do link do menu (window.open('…') no onclick ou no href javascript:). Fica só na
   * memória da extensão, no navegador: nunca vai ao Taxify, ao storage ou ao log.
   */
  function menuTargetUrl(link, baseHref) {
    const source = `${link.getAttribute('onclick') || ''} ${link.getAttribute('href') || ''}`;
    const m = /window\.open\(\s*['"]([^'"]+)['"]/.exec(source);
    const raw = m ? m[1] : /^https?:/i.test(link.getAttribute('href') || '') ? link.getAttribute('href') : null;
    if (!raw) return null;
    try {
      return new URL(raw, baseHref).href;
    } catch (e) {
      return null;
    }
  }

  function loginCertificateButton(doc) {
    const candidates = Array.from(doc.querySelectorAll('a, button, input[type="submit"], input[type="button"]'));
    return candidates.find((el) => TEXT.certificateLogin.test(labelOf(el))) || null;
  }

  return {
    SELECTORS,
    TEXT,
    classifyPage,
    captchaState,
    captchaRequested,
    readRows,
    readPagination,
    formAcceptsHour,
    fillQueryForm,
    findQueryForm,
    consultButton,
    markKeys,
    downloadTarget,
    menuLink,
    menuTargetUrl,
    loginCertificateButton,
  };
});
