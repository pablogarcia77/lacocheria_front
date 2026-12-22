import { writeFileSync } from 'node:fs';
const apiUrl = (process.env.BACKEND_API_URL || '/api').replace(/\/$/, '');
const receiptFormat = process.env.RECEIPT_FORMAT === 'a4' ? 'a4' : 'ticket80';
writeFileSync(new URL('../public/config.js', import.meta.url), `window.__LACOCHERIA_CONFIG__ = ${JSON.stringify({ apiUrl, receiptFormat })};\n`);
const proxyTarget = process.env.BACKEND_PROXY_TARGET || 'http://localhost:8080';
writeFileSync(new URL('../proxy.conf.json', import.meta.url), JSON.stringify({
  '/api': { target: proxyTarget, secure: false, changeOrigin: true,
    headers: { Origin: new URL(proxyTarget).origin } },
}) + '\n');
