import puppeteer from 'puppeteer-core';
import fs from 'fs';
export const SP = 'C:/Users/thiag/AppData/Local/Temp/claude/s/000526098421/scratchpad';
export const OUT = SP + '/fe/docs/qa/exibicao-fuso';
fs.mkdirSync(OUT, { recursive: true });
export const info = Object.fromEntries(fs.readFileSync(SP + '/info2.txt', 'utf8').split('\n').filter(l => l.includes('=')).map(l => l.split('=')));
export const BASE = 'http://localhost:4300';
export async function open(w = 1366, h = 900) {
  const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'], defaultViewport: { width: w, height: h } });
  const page = await browser.newPage();
  const log = { console: [], requests: [], responses: [] };
  page.on('console', m => { if (['error', 'warning'].includes(m.type())) log.console.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', e => log.console.push('pageerror: ' + e.message));
  page.on('request', r => { if (r.url().includes('/taxify-service/')) log.requests.push(r.method() + ' ' + r.url().split('/api/v1')[1]); });
  page.on('response', r => { if (r.url().includes('/taxify-service/') && r.status() >= 400) log.responses.push(r.status() + ' ' + r.url().split('/api/v1')[1]); });
  return { browser, page, log };
}
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export async function login(page) {
  await page.goto(BASE + '/auth/login', { waitUntil: 'networkidle2' });
  await page.type('#login-user', info.login); await page.type('#login-password', info.password);
  await page.click('button[type=submit]'); await page.waitForFunction(() => location.pathname === '/home', { timeout: 20000 });
}
export async function clickText(page, text, sel = 'button, a, [role=tab], li, .tab') {
  const ok = await page.evaluate((text, sel) => {
    const el = [...document.querySelectorAll(sel)].find(e => e.textContent.trim().replace(/\s+/g, ' ').startsWith(text) && !e.disabled);
    if (el) { el.click(); return true; } return false;
  }, text, sel);
  if (!ok) throw new Error('nao achei: ' + text);
}
export const bodyText = page => page.evaluate(() => document.body.innerText);
export const stamps = txt => [...txt.matchAll(/\d{2}\/\d{2}\/\d{4}(?: \d{2}:\d{2})?/g)].map(m => m[0]);
