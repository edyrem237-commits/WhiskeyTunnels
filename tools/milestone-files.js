// Unpack one git commit's playable game files and serve them the way the
// Windows launcher does: no roblox/ or tooling, Dev lab locked, each call
// on its own port so saves stay on that origin.
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const root = path.join(__dirname, '..');
const LOCK = fs.readFileSync(path.join(__dirname, 'launcher', 'lock.js'), 'utf8');
const LOCK_PATH = '/__wt/lock.js';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.glb': 'model/gltf-binary',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wasm': 'application/wasm',
};

function skipFile(file) {
  const n = file.replace(/\\/g, '/');
  if (
    n.startsWith('roblox/') ||
    n.startsWith('tools/') ||
    n.startsWith('docs/') ||
    n.startsWith('.github/') ||
    n.startsWith('node_modules/') ||
    n.startsWith('site/') ||
    n.startsWith('smoke-shots/') ||
    n.startsWith('milestone-shots/') ||
    n.startsWith('tools/launcher/')
  )
    return true;
  if (n.startsWith('.') || n.includes('/.')) return true;
  if (/\.md$/i.test(n)) return true;
  if (
    n === 'package.json' ||
    n === 'package-lock.json' ||
    n === 'release.json' ||
    n === 'public.json' ||
    n === 'versions.json' ||
    n === 'eslint.config.js' ||
    n === '.prettierrc.json' ||
    n === '.gitignore' ||
    n === '.prettierignore'
  )
    return true;
  if (/^(tsconfig|CLAUDE|HANDOFF|types\/)/.test(n)) return true;
  if (n === 'editor.html' || n === 'creator.html' || n === 'dialogue.html' || n === 'export.html') return true;
  if (n.startsWith('js/editor/')) return true;
  if (n === 'css/editor.css' || n === 'css/creator.css' || n === 'css/dialogue.css') return true;
  if (n.startsWith('data/dialogue/')) return true;
  return false;
}

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 80 * 1024 * 1024 });
}

function extractCommit(sha, dest, cwd = root) {
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });
  const archive = spawnSync('git', ['archive', '--format=tar', sha], { cwd, encoding: 'buffer', maxBuffer: 120 * 1024 * 1024 }); // prettier-ignore
  if (archive.status !== 0) throw new Error('git archive ' + sha + ': ' + (archive.stderr || archive.stdout));
  const tar = spawnSync('tar', ['-x', '-C', dest], { input: archive.stdout, maxBuffer: 120 * 1024 * 1024 });
  if (tar.status !== 0) throw new Error('tar extract ' + sha + ': ' + (tar.stderr || tar.stdout));
  const walk = dir => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      const rel = path.relative(dest, full).replace(/\\/g, '/');
      if (e.isDirectory()) {
        if (skipFile(rel + '/')) fs.rmSync(full, { recursive: true, force: true });
        else walk(full);
      } else if (skipFile(rel)) fs.rmSync(full, { force: true });
    }
  };
  walk(dest);
  fs.writeFileSync(path.join(dest, '.ready'), sha);
  return dest;
}

function injectHtml(html) {
  const tag = '<script src="' + LOCK_PATH + '"></script>';
  if (html.includes(LOCK_PATH)) return html;
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, m => m + '\n    ' + tag);
  return tag + html;
}

function stampEdition(js) {
  return js
    .replace(/var WT_EDITION = '__EDITION__';/, "var WT_EDITION = 'public';")
    .replace(/if \(WT_EDITION\.startsWith\('__'\)\) WT_EDITION = 'local';/, "if (WT_EDITION.startsWith('__')) WT_EDITION = 'public';"); // prettier-ignore
}

function serveDir(dir) {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent((req.url || '/').split('?')[0]);
    if (url === LOCK_PATH) {
      res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' });
      return res.end(LOCK);
    }
    if (url === '/sw.js') {
      res.writeHead(404).end();
      return;
    }
    let rel = url === '/' ? 'index.html' : url.replace(/^\/+/, '');
    const file = path.join(dir, rel);
    if (!file.startsWith(dir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404).end('not found');
      return;
    }
    let body = fs.readFileSync(file);
    const ext = path.extname(file).toLowerCase();
    const headers = { 'content-type': TYPES[ext] || 'application/octet-stream', 'cache-control': 'no-store' };
    if (ext === '.html') body = Buffer.from(injectHtml(body.toString('utf8')), 'utf8');
    if (rel.replace(/\\/g, '/') === 'js/edition.js') body = Buffer.from(stampEdition(body.toString('utf8')), 'utf8');
    res.writeHead(200, headers);
    res.end(body);
  });
  return new Promise(ok =>
    server.listen(0, '127.0.0.1', () => {
      const port = /** @type {any} */ (server.address()).port;
      ok({ server, port, base: 'http://127.0.0.1:' + port + '/' });
    })
  );
}

function cacheDir(sha) {
  return path.join(os.tmpdir(), 'wt-milestones', sha);
}

function ensureExtracted(sha, cwd = root) {
  const dest = cacheDir(sha);
  const marker = path.join(dest, '.ready');
  if (fs.existsSync(marker) && fs.readFileSync(marker, 'utf8').trim() === sha) return dest;
  return extractCommit(sha, dest, cwd);
}

module.exports = { skipFile, extractCommit, serveDir, ensureExtracted, injectHtml, stampEdition, LOCK, LOCK_PATH };
if (require.main === module) {
  const sha = process.argv[2];
  if (!sha) throw new Error('node tools/milestone-files.js <sha> [dir]');
  const dest = process.argv[3] || cacheDir(sha);
  extractCommit(sha, dest);
  console.log(dest);
}
