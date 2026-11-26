import { createServer } from 'node:http';
import { createServer as createSecureServer } from 'node:https';
import { createReadStream, statSync, readFileSync } from 'node:fs';
import { resolve, sep, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { networkInterfaces } from 'node:os';

const root = fileURLToPath(new URL('.', import.meta.url));
const publicFiles = new Set(['index.html', 'android-platform.mjs', 'ui-controls.mjs', 'places.mjs', 'manifest.webmanifest', 'sw.js', 'style.css', 'app.mjs', 'data.mjs', 'views.mjs', 'calendar.mjs', 'flow-views.mjs', 'icons.mjs', 'media.mjs', 'recognize.mjs', 'recognition-worker.js', 'photo-worker.js']);
const type = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2',
  '.wasm': 'application/wasm', '.svg': 'image/svg+xml'
};

function handle(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(self)');
  if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end();
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname).replace(/^\/+/, '') || 'index.html';
    const filename = resolve(root, path);
    if (!filename.startsWith(root.endsWith(sep) ? root : root + sep) ||
      !(publicFiles.has(path) || /^(assets|vendor)\/[a-zA-Z0-9_./-]+$/.test(path))) return res.writeHead(404).end();
    const entry = statSync(filename);
    if (!entry.isFile()) return res.writeHead(404).end();
    res.setHeader('Content-Type', type[extname(filename)] || 'application/octet-stream');
    res.setHeader('Content-Length', entry.size);
    res.setHeader('Cache-Control', path.startsWith('vendor/') ? 'public, max-age=86400' : 'no-cache');
    if (req.method === 'HEAD') return res.end();
    const stream = createReadStream(filename);
    stream.on('error', () => res.destroy());
    stream.pipe(res);
  } catch {
    res.writeHead(404).end();
  }
}

const lan = process.argv.includes('--lan');
const host = process.env.SHIGUANG_HOST || (lan ? '0.0.0.0' : '127.0.0.1');
const port = Number(process.env.SHIGUANG_PORT || 4173);
const tls = process.env.SHIGUANG_TLS_CERT && process.env.SHIGUANG_TLS_KEY;
const server = tls ? createSecureServer({
  cert: readFileSync(process.env.SHIGUANG_TLS_CERT), key: readFileSync(process.env.SHIGUANG_TLS_KEY)
}, handle) : createServer(handle);
server.on('error', error => {
  console.error(error.code === 'EADDRINUSE' ? `端口 ${port} 已在使用。请打开已启动的页面，或设置 SHIGUANG_PORT。` : error);
  process.exitCode = 1;
});
server.listen(port, host, () => {
  const url = `${tls ? 'https' : 'http'}://${host === '0.0.0.0' ? '127.0.0.1' : host}:${port}/`;
  console.log(`拾光已启动 ${url}`);
  if (lan && host === '0.0.0.0') {
    for (const address of Object.values(networkInterfaces()).flat()) {
      if (address?.family === 'IPv4' && !address.internal) {
        console.log(`同一 Wi-Fi 下可试用 ${tls ? 'https' : 'http'}://${address.address}:${port}/`);
      }
    }
  }
  if (process.argv.includes('--open') && process.platform === 'win32') {
    spawn('rundll32.exe', ['url.dll,FileProtocolHandler', url], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
  }
});
