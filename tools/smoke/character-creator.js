const fs = require('fs');
const os = require('os');
const path = require('path');

module.exports = async ({ browser, base, check, root }) => {
  // the stand-alone character creator: draws, keeps the draft, and its saved file unpacks
  const crPage = await browser.newPage({ acceptDownloads: true });
  const crErrors = [];
  crPage.on('pageerror', e => crErrors.push(String(e)));
  await crPage.goto(base + 'creator.html');
  await crPage.waitForSelector('#parts .look-tile');
  await crPage.selectOption('#outfit', 'mage');
  await crPage.click('#randomize');
  await crPage.fill('#name', 'Smoke');
  await crPage.fill('#comment', 'a longer braid');
  await crPage.setInputFiles('#pics', path.join(root, 'ui/mage.webp'));
  await crPage.waitForSelector('#thumbs img');
  const [crDownload] = await Promise.all([crPage.waitForEvent('download'), crPage.click('#save')]);
  const crDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wt-creator-')),
    crFile = path.join(crDir, crDownload.suggestedFilename());
  await crDownload.saveAs(crFile);
  const crRead = require('child_process').spawnSync(
    process.execPath,
    [path.join(root, 'tools/read-character.js'), crFile, crDir],
    { encoding: 'utf8' }
  );
  await crPage.reload();
  await crPage.waitForSelector('#parts .look-tile');
  check(
    crRead.status === 0 &&
      crRead.stdout.includes('a longer braid') &&
      fs.existsSync(path.join(crDir, 'sheet.png')) &&
      fs.existsSync(path.join(crDir, 'reference-1.jpg')) &&
      (await crPage.inputValue('#name')) === 'Smoke' &&
      (await crPage.inputValue('#outfit')) === 'mage' &&
      !crErrors.length,
    'character creator keeps the draft and saves a file that unpacks ' + crErrors.join(' ')
  );
  await crPage.close();
};
