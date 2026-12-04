// Seletores contra HTML FICTÍCIO no formato observado na LEV-PE. A tela real só se confirma no teste com o Fiscal.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { parseHTML } = require('linkedom');
const S = require('../src/lib/selectors.js');
const { toBrDate } = require('../src/lib/plan.js');

function load(name) {
  return parseHTML(readFileSync(join(__dirname, 'fixtures', name), 'utf8')).document;
}

test('classifica as páginas: formulário, resultados, mais de 500, sem resultado, login e menu', () => {
  assert.equal(S.classifyPage(load('query-form.html')), 'QUERY_FORM');
  assert.equal(S.classifyPage(load('results.html')), 'RESULTS');
  assert.equal(S.classifyPage(load('too-many.html')), 'TOO_MANY');
  assert.equal(S.classifyPage(load('no-results.html')), 'NO_RESULTS');
  assert.equal(S.classifyPage(load('login.html')), 'LOGIN');
  assert.equal(S.classifyPage(load('menu.html')), 'EFISCO_MENU');
  assert.equal(S.classifyPage(parseHTML('<html><body><p>Manutenção</p></body></html>').document), 'UNEXPECTED');
});

test('preenche o formulário como o Fiscal: emitente, IE, CNPJ, período e limpa número/série; não toca no captcha', () => {
  const doc = load('query-form.html');
  const result = S.fillQueryForm(doc, { from: '2026-11-24', to: '2026-11-30', ie: '012345678', cnpj: '12345678000195' }, toBrDate);
  assert.deepEqual(result, { ok: true });
  const form = S.findQueryForm(doc);
  assert.equal(form.querySelector('[name="dataIni"]').value, '24/11/2026');
  assert.equal(form.querySelector('[name="dataFim"]').value, '30/11/2026');
  assert.equal(form.querySelector('[name="tipoContrib"][value="E"]').checked, true);
  assert.equal(form.querySelector('[name="tipoContrib"][value="D"]').checked, false);
  assert.equal(form.querySelector('[name="ieEmitente"]').value, '012345678');
  assert.equal(form.querySelector('[name="numNota"]').value, '');
  assert.equal(form.querySelector('[name="serie"]').value, '');
  // hidden e captcha intactos
  assert.equal(form.querySelector('[name="execCons"]').getAttribute('value'), 'S');
  assert.equal(form.querySelector('[name="g-recaptcha-response"]').value || '', '');
  assert.ok(form.querySelector('[name="g-recaptcha-response"]'), 'o campo do captcha continua no formulário');
});

test('meio-dia só com campo de hora (LEV-PE-3 d): sem hora, recusa', () => {
  const doc = load('query-form.html');
  assert.equal(S.formAcceptsHour(doc), false);
  assert.deepEqual(S.fillQueryForm(doc, { from: '2026-11-26', to: '2026-11-26', half: 'AM' }, toBrDate), { ok: false, reason: 'NO_HOUR' });
});

test('captcha: presente e não marcado; marcado só como booleano', () => {
  const doc = load('query-form.html');
  assert.deepEqual(S.captchaState(doc), { present: true, checked: false });
  doc.querySelector('[name="g-recaptcha-response"]').value = 'x'; // simula o widget marcado pelo Fiscal
  assert.deepEqual(S.captchaState(doc), { present: true, checked: true });
  assert.deepEqual(S.captchaState(load('results.html')), { present: false, checked: false });
});

test('linhas com chave de 44 dígitos e paginação displaytag', () => {
  const doc = load('results.html');
  const rows = S.readRows(doc);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].key, '26261112345678000195550010000000011000000011');
  const pagination = S.readPagination(doc);
  assert.equal(pagination.current, 1);
  assert.equal(pagination.last, 3);
  assert.equal(pagination.nextHref, 'downloadNfe?d-1234-p=2');
});

test('marca só as chaves que faltam e acha o Download da página', () => {
  const doc = load('results.html');
  const keys = S.readRows(doc).map((r) => r.key);
  assert.equal(S.markKeys(doc, [keys[1]]), 1);
  const boxes = doc.querySelectorAll('input[name="cb"]');
  assert.deepEqual(Array.from(boxes).map((b) => !!b.checked), [false, true, false]);
  const target = S.downloadTarget(doc);
  assert.ok(target);
  assert.equal(target.button.getAttribute('value'), 'Download');
});

test('menu do e-Fisco: link da NF-e e da NFC-e e a URL da janela auxiliar (fica no navegador)', () => {
  const doc = load('menu.html');
  const nfe = S.menuLink(doc, '55');
  const nfce = S.menuLink(doc, '65');
  assert.match(nfe.textContent, /NFe/);
  assert.match(nfce.textContent, /NFCe/);
  assert.equal(new URL(S.menuTargetUrl(nfe, 'https://efiscoi.sefaz.pe.gov.br/')).hostname, 'nfeconsulta.sefaz.pe.gov.br');
  assert.equal(new URL(S.menuTargetUrl(nfce, 'https://efiscoi.sefaz.pe.gov.br/')).pathname, '/nfce-web/downloadNfce');
  assert.ok(S.loginCertificateButton(load('login.html')));
});

test('captcha pedido de novo depois do envio', () => {
  const doc = parseHTML('<html><body><p>Marque o captcha "Não sou um robô" para consultar.</p><form><input name="dataIni"></form></body></html>').document;
  assert.equal(S.captchaRequested(doc), true);
});
