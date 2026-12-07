import { open, login, info, BASE, sleep, clickText } from './ft-lib.mjs';
const { browser, page } = await open();
await page.evaluateOnNewDocument(() => { window.__copied = []; Object.defineProperty(Navigator.prototype, 'clipboard', { get() { return { writeText: async (t) => { window.__copied.push(t); } }; }, configurable: true }); });
await login(page);
for (const [name, id] of [['retif', info.rectified]]) {
  await page.goto(`${BASE}/notas-fiscais/${id}`, { waitUntil: 'networkidle2' }); await sleep(1500);
  await clickText(page, 'XML', 'nav.tabs button'); await sleep(1800);
  console.log(await page.evaluate(() => [...document.querySelectorAll('button')].map(b => b.textContent.trim()).filter(Boolean)));
  await page.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Copiar').click()); await sleep(800);
  let c = await page.evaluate(() => window.__copied.at(-1) ?? ''); console.log('copiado retificado', c.includes('<CFOP>2556</CFOP>'), c.includes('<CFOP>6105</CFOP>'), c.length);
  await page.click('[data-testid=xml-version-toggle]'); await sleep(1800);
  await page.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Copiar').click()); await sleep(800);
  c = await page.evaluate(() => window.__copied.at(-1) ?? ''); console.log('copiado original', c.includes('<CFOP>2556</CFOP>'), c.includes('<CFOP>6105</CFOP>'), c.length);
}
await browser.close();
