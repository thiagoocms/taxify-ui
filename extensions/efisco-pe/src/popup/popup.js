/* Painel mínimo (PES-RN-25): "Empresa X de Y", notas, requisições e Parar; resumo no fim. */
(function () {
  const $ = (id) => document.getElementById(id);

  function render(reply) {
    const status = $('status');
    let text = 'Desconectada';
    let tone = 'warn';
    if (reply.running) {
      text = 'Coletando agora';
      tone = 'ok';
    } else if (reply.session === 'EXPIRED') {
      text = 'Sessão do e-Fisco expirada';
      tone = 'error';
    } else if (reply.connected) {
      text = reply.mode === 'CATCH_UP' ? 'Conectada · ainda há dias atrasados' : 'Conectada · em dia';
      tone = reply.mode === 'CATCH_UP' ? 'warn' : 'ok';
    }
    status.textContent = text;
    status.className = `status ${tone}`;
    $('progress').hidden = !reply.progress;
    $('progress').textContent = reply.progress || '';
    $('summary').hidden = !reply.lastSummary;
    $('summary').textContent = reply.lastSummary || '';
    $('stop').hidden = !reply.running;
    $('start').hidden = reply.running || !reply.connected;
    $('start').textContent = reply.session === 'EXPIRED' ? 'Entrar e confirmar o captcha' : 'Importar agora';
    $('connect').hidden = reply.connected;
  }

  function refresh() {
    chrome.runtime.sendMessage({ type: 'status' }, (reply) => reply && render(reply));
  }

  $('start').addEventListener('click', () => chrome.runtime.sendMessage({ type: 'start' }, refresh));
  $('stop').addEventListener('click', () => chrome.runtime.sendMessage({ type: 'stop' }, refresh));
  $('connect').addEventListener('click', () => chrome.runtime.sendMessage({ type: 'openTaxify' }));
  refresh();
  setInterval(refresh, 1500);
})();
