// Runs one file of tools/smoke (npm test -- <name> does this): serves the repo, opens headless Chromium and fails on
// any page error, console error, failed request or broken check. Screenshots go to smoke-shots/, which CI keeps.
// Needs Playwright with Chromium. CI installs it; locally use the one you have (npm i --no-save playwright).
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { serve, stillMenu } = require('./devlab-browser');

const root = path.join(__dirname, '..');
const shots = path.join(root, 'smoke-shots');
const failures = [];
let checks = 0;
const check = (ok, what) => {
  checks++;
  console.log((ok ? 'ok   ' : 'FAIL ') + what);
  if (!ok) failures.push(what);
};

function watch(page, label) {
  const fail = text => {
    failures.push(label + ' ' + text);
    console.log('FAIL ' + label + ' ' + text);
  };
  page.on('pageerror', e => fail('page error: ' + e.message));
  page.on('console', m => m.type() === 'error' && fail('console error: ' + m.text()));
  // streamed music is cut off when a test leaves the page mid-download: that cancel is not a missing file
  page.on('requestfailed', r => {
    if (r.resourceType() === 'media' && r.failure()?.errorText === 'net::ERR_ABORTED') return;
    failures.push(label + ' request failed: ' + r.url());
  });
  page.on('response', r => r.status() >= 400 && failures.push(label + ' HTTP ' + r.status() + ': ' + r.url()));
}

// run n simulation frames inside the page (fast and repeatable; the real loop keeps running too)
const sim = (page, n) =>
  page.evaluate(n => {
    const g = window.__game;
    for (let i = 0; i < n; i++) {
      g.update(1 / 60);
      g.render();
    }
  }, n);

(async () => {
  fs.mkdirSync(shots, { recursive: true });
  const { server, base } = await serve(),
    browser = await chromium.launch(),
    liveMenu = stillMenu(browser); // opens a page whose main menu has its fight (js/64-attract.js)
  try {
    await require('./smoke/' + process.argv[2])({ browser, liveMenu, base, check, watch, sim, failures, shots, root });
  } finally {
    await browser.close();
    server.close();
  }
  for (const f of new Set(failures)) console.log('FAIL ' + f);
  console.log('checks: ' + checks);
  process.exit(failures.length ? 1 : 0);
})().catch(e => {
  console.log('FAIL ' + (e.stack || e));
  process.exit(1);
});
