// Build simples da extensão: copia src/ para dist/, troca os endereços do Taxify, gera os ícones e confere as
// proibições (permissões e padrões de código). Uso: node build.mjs --target=prod|dev [--app=URL] [--api=URL]
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const here = dirname(fileURLToPath(import.meta.url));
const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const target = args.target || 'prod';

/** Chave pública que fixa o ID da extensão carregada sem empacotar (dfjgkdifdnipnoeanbjibddpjjkeajkd). */
const MANIFEST_KEY = 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAtVtyjlJcYXvKxxXrbhSbTLb6ET4z1oNRIk5xiGVPTZdkYsC9UHx768SQnhf1a2AAblU4Mw9L+NoJ2PdOkuEr89wJqXxJCzH3pJPV9GGMkqwwOI/FzJTsLYRcPvXY3DI08QVdyY5EURPOOrKNhoeEDRRumz2eMZT1czVZZRzGqmAgw2qE5Sqyr67hgSumOImhWIFCVC+bMbBSXeSpfRxBwj6f/VAD6IO4WSLJsNPMdwwXhnVTqrCuNSxROXAikSNwn3Cl8VmR9trizspUYRJYZtWwxKg6qyOrdjhikyr6XjPqeCG5gwGifSVm2AXz55hq7ktiIlZebw2w8ZQK46DEyQIDAQAB';

const TARGETS = {
  prod: { app: 'https://taxify.cshub.com.br', api: 'https://taxify.cshub.com.br/taxify-service/api/v1', host: 'https://taxify.cshub.com.br/*', external: 'https://taxify.cshub.com.br/*' },
  dev: { app: 'http://localhost:4200', api: 'http://localhost:5000/taxify-service/api/v1', host: 'http://localhost/*', external: 'http://localhost/*' },
};
const cfg = { ...TARGETS[target] };
if (!TARGETS[target]) throw new Error('target inválido: ' + target);
if (args.app) cfg.app = args.app.replace(/\/$/, '');
if (args.api) cfg.api = args.api.replace(/\/$/, '');
const appOrigin = new URL(cfg.app).origin;

const dist = join(here, 'dist');
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
cpSync(join(here, 'src'), dist, { recursive: true });

// Endereços fixos no build (a página do Taxify nunca escolhe para onde vai o token).
const configPath = join(dist, 'lib', 'config.js');
writeFileSync(
  configPath,
  readFileSync(configPath, 'utf8')
    .replace('__TAXIFY_API_BASE__', cfg.api)
    .replace('__TAXIFY_APP_ORIGIN__', appOrigin)
    .replace('__TAXIFY_ORIGINS__', appOrigin),
);

const manifest = readFileSync(join(here, 'manifest.template.json'), 'utf8')
  .replace('__MANIFEST_KEY__', MANIFEST_KEY)
  .replace('__TAXIFY_HOST_PERMISSIONS__', cfg.host)
  .replace('__TAXIFY_EXTERNAL_MATCHES__', cfg.external);
const parsed = JSON.parse(manifest);

// Proibições (PES-RN-24 e PES-RN-17).
const forbiddenPermissions = ['cookies', 'webRequest', 'webRequestBlocking', 'tabs', 'history', 'debugger', 'scripting', '<all_urls>'];
for (const p of [...parsed.permissions, ...parsed.host_permissions]) {
  if (forbiddenPermissions.includes(p) || p.includes('<all_urls>') || p.startsWith('*://*')) throw new Error('permissão proibida: ' + p);
}
const forbiddenCode = [
  /document\.cookie/, /chrome\.cookies/, /grecaptcha\.(execute|getResponse)/, /2captcha|anti-?captcha|capmonster|deathbycaptcha/i,
  /g-recaptcha-response[^\n]*\.value\s*=/, /localStorage/, /eval\(/,
];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (path.endsWith('.js')) {
      const code = readFileSync(path, 'utf8');
      for (const re of forbiddenCode) if (re.test(code)) throw new Error(`padrão proibido ${re} em ${path}`);
    }
  }
}
walk(dist);
writeFileSync(join(dist, 'manifest.json'), JSON.stringify(parsed, null, 2));

// Ícones: quadrado azul com faixa clara (PNG gerado aqui, sem dependência).
function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const i = y * (size * 4 + 1) + 1 + x * 4;
      const stripe = y > size * 0.62 && y < size * 0.78;
      raw[i] = stripe ? 0xe6 : 0x1f; raw[i + 1] = stripe ? 0xf0 : 0x3f; raw[i + 2] = stripe ? 0xfb : 0x7a; raw[i + 3] = 0xff;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
mkdirSync(join(dist, 'icons'), { recursive: true });
for (const size of [16, 48, 128]) writeFileSync(join(dist, 'icons', `icon${size}.png`), png(size));

console.log(`dist/ pronto (${target}): app ${appOrigin}, api ${cfg.api}`);
