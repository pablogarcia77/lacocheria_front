import { writeFileSync } from 'node:fs';
const apiUrl = (process.env.BACKEND_API_URL || '/api').replace(/\/$/, '');
writeFileSync(new URL('../public/config.js', import.meta.url), `window.__LACOCHERIA_CONFIG__ = ${JSON.stringify({ apiUrl })};\n`);
const proxyTarget = process.env.BACKEND_PROXY_TARGET || 'http://localhost:8080';
writeFileSync(new URL('../proxy.conf.json', import.meta.url), JSON.stringify({
  '/api': { target: proxyTarget, secure: false, changeOrigin: true,
    headers: { Origin: new URL(proxyTarget).origin } },
}) + '\n');
