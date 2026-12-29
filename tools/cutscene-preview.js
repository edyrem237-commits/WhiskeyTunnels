#!/usr/bin/env node
// Renders a cutscene to a contact sheet PNG (and optional frames) for agent review.
//   node tools/cutscene-preview.js venor_agrees
//   node tools/cutscene-preview.js venor_agrees --out /opt/cursor/artifacts
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { serve } = require('./devlab-browser');

const id = process.argv[2];
if (!id) {
  console.error('Usage: node tools/cutscene-preview.js <scene-id> [--out dir]');
  process.exit(1);
}
const outDir = (() => {
  const i = process.argv.indexOf('--out');
  return i >= 0 ? process.argv[i + 1] : path.join(__dirname, '..', 'cutscene-preview-out');
})();
fs.mkdirSync(outDir, { recursive: true });

(async () => {
  const { server, base } = await serve();
  const browser = await chromium.launch();
  const context = await browser.newContext({ recordVideo: { dir: outDir, size: { width: 1280, height: 720 } } });
  const page = await context.newPage();
  await page.goto(base + '/index.html?noattract=1', { waitUntil: 'networkidle' });
  await page.click('#play');
  await page.click('#modes button[data-mode="story"]');
  await page.fill('#slots input[name=name]', 'Preview');
  await page.click('#go');
  await page.waitForFunction(() => window.__game.state === 'play');
  await page.evaluate(sceneId => {
    window.__game.paused = true;
    if (story) story.done = {};
    playCutscene(sceneId, () => {
      window.__cutscenePreviewDone = true;
    });
  }, id);
  const shots = [];
  for (let i = 0; i < 600 && !(await page.evaluate(() => window.__cutscenePreviewDone)); i++) {
    await page.evaluate(() => {
      cutsceneTick(1 / 30);
      if (dialogue) dialogueKey(' ');
      render();
    });
    if (i % 6 === 0) shots.push(await page.screenshot({ type: 'png' }));
  }
  const sheetPath = path.join(outDir, id + '-contact.png');
  if (shots.length) {
    const b64 = await page.evaluate(
      async list => {
        const blobs = await Promise.all(list.map(b => fetch('data:image/png;base64,' + b).then(r => r.blob())));
        const imgs = await Promise.all(blobs.map(b => createImageBitmap(b)));
        const cols = Math.min(6, imgs.length);
        const rows = Math.ceil(imgs.length / cols);
        const w = 320,
          h = 200;
        const cv = document.createElement('canvas');
        cv.width = cols * w;
        cv.height = rows * h;
        const ctx = cv.getContext('2d');
        ctx.fillStyle = '#111';
        ctx.fillRect(0, 0, cv.width, cv.height);
        for (let i = 0; i < imgs.length; i++) {
          const c = i % cols,
            r = (i / cols) | 0;
          ctx.drawImage(imgs[i], c * w, r * h, w, h);
        }
        const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
        const buf = await blob.arrayBuffer();
        let s = '';
        const bytes = new Uint8Array(buf);
        for (let j = 0; j < bytes.length; j++) s += String.fromCharCode(bytes[j]);
        return btoa(s);
      },
      shots.map(b => b.toString('base64'))
    );
    fs.writeFileSync(sheetPath, Buffer.from(b64, 'base64'));
  } else await page.screenshot({ path: sheetPath });
  await context.close();
  const webm = fs.readdirSync(outDir).find(f => f.endsWith('.webm'));
  if (webm) fs.renameSync(path.join(outDir, webm), path.join(outDir, id + '.webm'));
  console.log('Wrote', sheetPath, webm ? 'and video' : '');
  await browser.close();
  server.close();
})().catch(e => {
  console.error(e);
  process.exit(1);
});
