/*
 * Content script das páginas do e-Fisco (mesma origem da aba do Fiscal, PES-RN-24). Executa um comando por vez,
 * pedido pelo service worker, que controla o ritmo. Não guarda nada e não manda nada ao Taxify: só devolve ao
 * service worker o tipo da página, as chaves da página, a paginação e o ZIP baixado.
 *
 * Captcha (PES-RN-17): mostra a faixa e rola até o widget da PRÓPRIA página; nunca preenche, lê, copia ou envia o
 * token. A consulta é enviada pelo botão "Consultar" da própria tela (requestSubmit), como o Fiscal enviaria.
 */
(function () {
  const T = self.TaxifyEfisco;
  const S = T.selectors;
  const BANNER_ID = 'taxify-efisco-banner';
  let captchaWatch = null;

  function navigationStatus() {
    try {
      const entry = performance.getEntriesByType('navigation')[0];
      return entry && entry.responseStatus ? entry.responseStatus : 200;
    } catch (e) {
      return 200;
    }
  }

  function inspect() {
    const kind = S.classifyPage(document);
    const pagination = S.readPagination(document);
    return {
      kind,
      httpStatus: navigationStatus(),
      hasForm: !!S.findQueryForm(document),
      captcha: S.captchaState(document),
      captchaRequested: S.captchaRequested(document),
      keys: S.readRows(document).map((row) => row.key),
      pagination: { current: pagination.current, last: pagination.last, hasNext: !!pagination.nextHref },
      acceptsHour: S.formAcceptsHour(document),
    };
  }

  function banner(textValue) {
    let el = document.getElementById(BANNER_ID);
    if (!el) {
      el = document.createElement('div');
      el.id = BANNER_ID;
      el.setAttribute('role', 'alert');
      el.style.cssText =
        'position:fixed;top:0;left:0;right:0;z-index:2147483647;background:#1f3f7a;color:#fff;font:600 15px/1.4 system-ui,sans-serif;' +
        'padding:10px 16px;text-align:center;box-shadow:0 2px 8px rgba(0,0,0,.25)';
      document.documentElement.appendChild(el);
    }
    el.textContent = textValue;
  }

  function hideBanner() {
    const el = document.getElementById(BANNER_ID);
    if (el) el.remove();
    if (captchaWatch) clearInterval(captchaWatch);
    captchaWatch = null;
  }

  /** Mostra o captcha da própria página e avisa o service worker quando o Fiscal marcar. */
  function showCaptcha() {
    banner('Confirme que você não é um robô para a SEFAZ-PE');
    const widget = document.querySelector(S.SELECTORS.captchaWidget);
    if (widget && widget.scrollIntoView) widget.scrollIntoView({ block: 'center' });
    if (captchaWatch) clearInterval(captchaWatch);
    let ticks = 0;
    captchaWatch = setInterval(() => {
      // Mensagem interna da extensão (não vai ao e-Fisco): evita que o service worker durma enquanto o Fiscal decide.
      if (++ticks % 20 === 0) chrome.runtime.sendMessage({ type: 'captchaWaiting' });
      if (S.captchaState(document).checked) {
        clearInterval(captchaWatch);
        captchaWatch = null;
        banner('Obrigado! A extensão continua sozinha.');
        chrome.runtime.sendMessage({ type: 'captchaChecked' });
      }
    }, 1000);
  }

  async function download(keys) {
    const marked = S.markKeys(document, keys);
    const target = S.downloadTarget(document);
    if (!marked || !target) return { ok: false, unexpected: true };
    const { form, button } = target;
    // Os mesmos campos que o navegador enviaria ao clicar em Download (formulário + botão), sem tirar nem pôr.
    const data = new FormData(form, button);
    const urlencoded = (form.enctype || '').toLowerCase() !== 'multipart/form-data';
    const action = button.getAttribute('formaction') || form.getAttribute('action') || location.href;
    const method = (button.getAttribute('formmethod') || form.getAttribute('method') || 'POST').toUpperCase();
    let response;
    try {
      response = await fetch(new URL(action, location.href).href, {
        method,
        body: urlencoded ? new URLSearchParams(data) : data,
        credentials: 'include',
      });
    } catch (e) {
      return { ok: false, networkError: true };
    }
    const contentType = response.headers.get('content-type') || '';
    const disposition = response.headers.get('content-disposition') || '';
    const bytes = new Uint8Array(await response.arrayBuffer());
    // HTML no lugar do ZIP: pode ser o login (sessão caiu) ou outra página.
    if (contentType.includes('html')) {
      const doc = new DOMParser().parseFromString(new TextDecoder('iso-8859-1').decode(bytes), 'text/html');
      return { ok: false, status: response.status, kind: S.classifyPage(doc) };
    }
    return { ok: response.ok, status: response.status, contentType, disposition, base64: T.zip.toBase64(bytes) };
  }

  function submitQuery() {
    const form = S.findQueryForm(document);
    const button = form && S.consultButton(form);
    if (!form || !button) return { ok: false };
    setTimeout(() => (typeof form.requestSubmit === 'function' ? form.requestSubmit(button.type === 'submit' ? button : undefined) : button.click()), 0);
    return { ok: true };
  }

  function gotoNextPage() {
    const links = Array.from(document.querySelectorAll(S.SELECTORS.pageLinks));
    const { current } = S.readPagination(document);
    const next = links.find((a) => Number((a.textContent || '').trim()) === current + 1) || links.find((a) => S.TEXT.next.test((a.textContent || '').trim()));
    if (!next) return { ok: false };
    setTimeout(() => next.click(), 0);
    return { ok: true };
  }

  function openMenu(model) {
    const link = S.menuLink(document, model);
    if (!link) return { ok: false };
    // A URL (com a sessão) vai só ao service worker, na memória, para abrir a janela se o clique for bloqueado.
    const url = S.menuTargetUrl(link, location.href);
    setTimeout(() => link.click(), 0);
    return { ok: true, url };
  }

  function clickLogin() {
    const button = S.loginCertificateButton(document);
    if (!button) return { ok: false };
    setTimeout(() => button.click(), 0);
    return { ok: true };
  }

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || typeof message.cmd !== 'string' || sender.id !== chrome.runtime.id) return false;
    const reply = (value) => sendResponse(value);
    switch (message.cmd) {
      case 'inspect':
        reply(inspect());
        return false;
      case 'fill':
        reply(S.fillQueryForm(document, message.query, T.plan.toBrDate));
        return false;
      case 'submitQuery':
        reply(submitQuery());
        return false;
      case 'gotoNextPage':
        reply(gotoNextPage());
        return false;
      case 'download':
        download(message.keys || []).then(reply, () => reply({ ok: false, networkError: true }));
        return true;
      case 'showCaptcha':
        showCaptcha();
        reply({ ok: true });
        return false;
      case 'hideBanner':
        hideBanner();
        reply({ ok: true });
        return false;
      case 'openMenu':
        reply(openMenu(message.model));
        return false;
      case 'clickLogin':
        reply(clickLogin());
        return false;
      default:
        return false;
    }
  });
})();
