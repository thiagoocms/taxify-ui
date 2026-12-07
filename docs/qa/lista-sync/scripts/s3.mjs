import { open, SP, info, sleep, login, search, state, clickText } from './lib.mjs';
const { browser, page, log } = await open();
const rec = (k, v) => console.log(k, JSON.stringify(v));
await login(page);
await page.goto('http://localhost:4311/notas-fiscais', { waitUntil: 'networkidle2' });
await search(page, 'Gama Retif');
rec('3 antes', await state(page));
await page.goto('http://localhost:4311/cadastro/empresas', { waitUntil: 'networkidle2' }); await sleep(1500);
await page.evaluate(() => [...document.querySelectorAll('tr')].find(r => r.innerText.includes('Gama Retif')).querySelector('button').click());
await sleep(2000);
await clickText(page, 'Regras fiscais'); await sleep(1500);
await clickText(page, 'Sugerir regras'); await sleep(2500);
await page.evaluate(() => document.querySelector('.suggestions-list button').click()); await sleep(1500);
// limpa o fornecedor para a regra valer para todas as notas
const sup = await page.evaluateHandle(() => [...document.querySelectorAll('app-input')].find(e => e.textContent.includes('CNPJ/CPF do fornecedor')).querySelector('input'));
await sup.asElement().click(); for (let i = 0; i < 20; i++) await page.keyboard.press('Backspace'); await sleep(300);
await page.screenshot({ path: SP + '/qa-11-regra-form.png' });
await page.evaluate(() => [...document.querySelectorAll('app-rule-form button')].find(b => b.textContent.trim() === 'Salvar').click()); await sleep(3000);
await page.screenshot({ path: SP + '/qa-12-regra-salva.png' });
// "voltar para a lista"
await page.goto('http://localhost:4311/notas-fiscais', { waitUntil: 'networkidle2' }); await sleep(1500);
await sleep(8000); // listener retifica em segundos
await page.reload({ waitUntil: 'networkidle2' }); await sleep(1500);
rec('3 apos regra (estado restaurado)', await state(page));
await page.screenshot({ path: SP + '/qa-13-gama-apos-regra.png' });
rec('console', log.console);
await browser.close();
