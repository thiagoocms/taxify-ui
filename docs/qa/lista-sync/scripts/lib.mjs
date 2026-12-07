import puppeteer from 'puppeteer-core';
import fs from 'fs';
export const SP = 'C:/Users/thiag/AppData/Local/Temp/claude/s/000526098421/scratchpad';
export const info = Object.fromEntries(fs.readFileSync(SP + '/info.txt', 'utf8').split('\n').filter(l => l.includes('=')).map(l => l.split('=')));
export async function open(w = 1366, h = 900) {
  const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: w, height: h } });
  const page = await browser.newPage();
  const log = { console: [], requests: [] };
  page.on('console', m => { if (['error', 'warning'].includes(m.type())) log.console.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', e => log.console.push('pageerror: ' + e.message));
  page.on('request', r => { if (r.url().includes('/taxify-service/')) log.requests.push(r.method() + ' ' + r.url().split('/api/v1')[1]); });
  return { browser, page, log };
}
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export async function login(page) {
  await page.goto('http://localhost:4311/auth/login', { waitUntil: 'networkidle2' });
  await page.type('#login-user', info.login); await page.type('#login-password', info.password);
  await page.click('button[type=submit]'); await page.waitForFunction(() => location.pathname === '/home', { timeout: 15000 });
}
export async function clickText(page, text, sel = 'button') {
  const ok = await page.evaluate((text, sel) => {
    const el = [...document.querySelectorAll(sel)].find(e => e.textContent.trim().replace(/\s+/g, ' ').startsWith(text) && !e.disabled);
    if (el) { el.click(); return true; } return false;
  }, text, sel);
  if (!ok) throw new Error('nao achei: ' + text);
}
export async function pickCompany(page, name) {
  const input = await page.$('app-input[formcontrolname=company] input');
  await input.click({ clickCount: 3 }); await input.type(name.split(' ')[0]);
  await sleep(1200);
  const opts = await page.evaluate(() => [...document.querySelectorAll('[role=option], .autocomplete-option, li')].map(e => e.className + '|' + e.textContent.trim().slice(0, 40)));
  return opts;
}
export async function selectByLabel(page, label, value) {
  const handle = await page.evaluateHandle((label) => [...document.querySelectorAll('app-input')].find(e => e.textContent.includes(label) && e.querySelector('select'))?.querySelector('select'), label);
  await handle.asElement().select(value);
}
export async function state(page) {
  return page.evaluate(() => ({
    url: location.pathname + location.search,
    rows: document.querySelectorAll('app-table tbody tr').length,
    pageInfo: document.querySelector('.page-info')?.textContent.trim() ?? null,
    count: document.querySelector('.tabs-count')?.textContent.trim() ?? null,
    review: [...document.querySelectorAll('app-input')].find(e => e.textContent.includes('Conferência') && e.querySelector('select'))?.querySelector('select')?.selectedOptions[0]?.textContent.trim() ?? null,
    firstRows: [...document.querySelectorAll('app-table tbody tr')].slice(0, 2).map(r => r.innerText.replace(/\s+/g, ' ').slice(0, 160)),
  }));
}
export async function search(page, name) {
  await pickCompany(page, name);
  await clickText(page, name, '.result-item').catch(async () => { await page.click('.result-item'); });
  await sleep(300);
  await page.keyboard.press('Enter'); await sleep(2500);
}
