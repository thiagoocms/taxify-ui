// Revisão estática (PES-RN-17, 24, 27): permissões mínimas e padrões proibidos no código da extensão.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, readdirSync, statSync } = require('node:fs');
const { join } = require('node:path');

const SRC = join(__dirname, '..', 'src');
function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : path.endsWith('.js') ? [path] : [];
  });
}

test('manifest: sem cookies, webRequest, tabs ou <all_urls>; hosts só da SEFAZ-PE e do Taxify', () => {
  const manifest = JSON.parse(readFileSync(join(__dirname, '..', 'manifest.template.json'), 'utf8'));
  assert.deepEqual(manifest.permissions.sort(), ['alarms', 'notifications', 'storage']);
  for (const host of manifest.host_permissions) {
    assert.ok(/sefaz\.pe\.gov\.br\/\*$/.test(host) || host === '__TAXIFY_HOST_PERMISSIONS__', host);
  }
  assert.deepEqual(manifest.externally_connectable.matches, ['__TAXIFY_EXTERNAL_MATCHES__']);
});

test('código: não resolve nem preenche captcha, não lê cookie, não usa localStorage nem serviço de captcha', () => {
  const forbidden = [
    /document\.cookie/, /chrome\.cookies/, /grecaptcha\./, /2captcha|anti-?captcha|capmonster|deathbycaptcha/i,
    /g-recaptcha-response[^\n]*\.value\s*=[^=]/, /localStorage/, /\beval\(/, /new Function\(/,
  ];
  for (const file of files(SRC)) {
    const code = readFileSync(file, 'utf8');
    for (const re of forbidden) assert.ok(!re.test(code), `${re} em ${file}`);
  }
});

test('sem keep-alive: o service worker só chama o e-Fisco dentro de uma rodada (nenhum fetch direto para a SEFAZ)', () => {
  const background = readFileSync(join(SRC, 'background.js'), 'utf8');
  assert.ok(!/fetch\([^)]*sefaz/i.test(background));
  assert.ok(!/setInterval\([^)]*(fetch|reload|tabs\.update)/.test(background));
  // Alarmes só em applySchedule (principal, a cada 2 h e atraso), nunca um "ping".
  assert.equal((background.match(/chrome\.alarms\.create\(/g) || []).length, 1);
});

test('o Taxify só recebe ZIP, chaves, contagens e tempos: o cliente não envia URL, HTML ou id_sessao', () => {
  const api = readFileSync(join(SRC, 'lib', 'api.js'), 'utf8');
  assert.ok(!/id_sessao|location\.href|outerHTML|innerHTML/.test(api));
  const background = readFileSync(join(SRC, 'background.js'), 'utf8');
  assert.ok(!/taxify\.[a-zA-Z]+\([^)]*reply\.url/.test(background));
});
