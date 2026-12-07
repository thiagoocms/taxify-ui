import fs from 'fs';
import { open, login, info, BASE, sleep, bodyText, stamps, clickText, OUT, SP } from './ft-lib.mjs';
const rec = (k, v) => console.log(k, typeof v === 'string' ? v : JSON.stringify(v));
const { browser, page, log } = await open();
await login(page);
const dl = SP + '/dl';
fs.rmSync(dl, { recursive: true, force: true }); fs.mkdirSync(dl, { recursive: true });
const cdp = await page.createCDPSession();
await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl.replace(/\//g, '\\') });
await page.evaluateOnNewDocument(() => { window.__copied = []; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied.push(t); } }, configurable: true }); });

// ---------- 1. audit of the plain note
await page.goto(`${BASE}/notas-fiscais/${info.plain}`, { waitUntil: 'networkidle2' }); await sleep(1500);
const head = await bodyText(page);
rec('1 detalhe (datas)', stamps(head));
rec('1 tem 10:35 (SIEG)?', head.includes('07/12/2026 10:35'));
await clickText(page, 'Auditoria', 'nav.tabs button'); await sleep(1500);
const audit = await bodyText(page);
rec('1 auditoria 13:35 -> 10:35', audit.includes('07/12/2026 10:35'));
rec('1 auditoria 01:30 08/12 -> 22:30 07/12', audit.includes('07/12/2026 22:30'));
rec('1 auditoria NAO mostra 13:35/01:30/08/12', { has1335: audit.includes('13:35'), has0130: audit.includes('01:30'), has0812: audit.includes('08/12/2026') });
await page.screenshot({ path: OUT + '/ft-01-auditoria-1366.png' });
// ---------- 6. XML tab, plain note
await clickText(page, 'XML', 'nav.tabs button'); await sleep(1500);
rec('6 plain: etiqueta', await page.evaluate(() => document.querySelector('[data-testid=xml-version]')?.innerText.replace(/\s+/g, ' ')));
rec('6 plain: botao de troca?', await page.evaluate(() => !!document.querySelector('[data-testid=xml-version-toggle]')));
rec('6 plain: xml carregou', (await bodyText(page)).includes('<CFOP>6102</CFOP>') || (await bodyText(page)).includes('6102'));
await page.screenshot({ path: OUT + '/ft-02-xml-sem-retificacao.png' });

// ---------- 6. XML tab, rectified note
let mark = log.requests.length;
await page.goto(`${BASE}/notas-fiscais/${info.rectified}`, { waitUntil: 'networkidle2' }); await sleep(1500);
await clickText(page, 'XML', 'nav.tabs button'); await sleep(2000);
const tag1 = await page.evaluate(() => document.querySelector('[data-testid=xml-version]')?.innerText.replace(/\s+/g, ' '));
let txt = await bodyText(page);
rec('6 retif: etiqueta inicial', tag1); rec('6 retif: mostra 2556 e nao 6105', { has2556: txt.includes('2556'), has6105: txt.includes('6105') });
rec('6 retif: requests do xml', log.requests.slice(mark).filter(r => r.includes('/xml')));
await page.screenshot({ path: OUT + '/ft-03-xml-retificado.png' });
// copy (retificado)
await clickText(page, 'Copiar'); await sleep(500);
const copied1 = await page.evaluate(() => window.__copied.at(-1) ?? '');
rec('6 copiar retificado: 2556?', { has2556: copied1.includes('<CFOP>2556</CFOP>'), has6105: copied1.includes('<CFOP>6105</CFOP>') });
// download (retificado)
await clickText(page, 'Baixar'); await sleep(2000);
rec('6 baixar retificado', fs.readdirSync(dl));
// toggle to original
mark = log.requests.length;
await page.click('[data-testid=xml-version-toggle]'); await sleep(2000);
const tag2 = await page.evaluate(() => document.querySelector('[data-testid=xml-version]')?.innerText.replace(/\s+/g, ' '));
txt = await bodyText(page);
rec('6 retif: etiqueta apos alternar', tag2); rec('6 original: mostra 6105 e nao 2556', { has6105: txt.includes('6105'), has2556: txt.includes('2556') });
rec('6 original: requests do xml', log.requests.slice(mark).filter(r => r.includes('/xml')));
await page.screenshot({ path: OUT + '/ft-04-xml-original.png' });
await clickText(page, 'Copiar'); await sleep(500);
const copied2 = await page.evaluate(() => window.__copied.at(-1) ?? '');
rec('6 copiar original', { has6105: copied2.includes('<CFOP>6105</CFOP>'), has2556: copied2.includes('<CFOP>2556</CFOP>') });
await clickText(page, 'Baixar'); await sleep(2000);
rec('6 baixar original', fs.readdirSync(dl));
// back to rectified
await page.click('[data-testid=xml-version-toggle]'); await sleep(1500);
rec('6 volta ao retificado', await page.evaluate(() => document.querySelector('[data-testid=xml-version]')?.innerText.replace(/\s+/g, ' ')));
// PDF tab of rectified note loads
await clickText(page, 'PDF', 'nav.tabs button'); await sleep(2500);
await page.screenshot({ path: OUT + '/ft-05-pdf-retificada.png' });

// ---------- 7. scan
const pages = ['/home', '/notas-fiscais', '/notas-servico', '/ct-e', '/captura', '/pendencias', '/apuracao', '/assinatura', '/auditoria', '/fronteira', '/retencoes', '/manifestacao', '/cadastro'];
const nowRecife = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Recife', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
rec('agora em Recife', nowRecife);
let n = 0;
for (const p of pages) {
  const before = log.console.length, rbefore = log.responses.length;
  await page.goto(BASE + p, { waitUntil: 'networkidle2' }).catch(() => {}); await sleep(1800);
  const t = await bodyText(page);
  const s = [...t.matchAll(/\d{2}\/\d{2}(?:\/\d{4})? \d{2}:\d{2}/g)].map(m => m[0]);
  rec('scan ' + p, { url: await page.evaluate(() => location.pathname), horarios: [...new Set(s)].slice(0, 12), consoleNovo: log.console.slice(before), http4xx5xx: log.responses.slice(rbefore) });
  await page.screenshot({ path: `${OUT}/ft-scan-${String(++n).padStart(2, '0')}-${p.replace(/\W+/g, '') || 'x'}-1366.png` });
}
// subscription form of the company (assinatura edit): date + lastSyncedAt
rec('console total', log.console); rec('http 4xx/5xx total', log.responses);
await browser.close();
