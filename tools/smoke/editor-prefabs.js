module.exports = async ({ browser, base, check, failures }) => {
  // 10. Editor Prefabs tab + Ctrl+Z undo/redo check
  const pfPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  pfPage.on('pageerror', e => failures.push('editor prefabs pageerror: ' + e.message));
  await pfPage.goto(base + 'editor.html', { waitUntil: 'networkidle' });
  await pfPage.click('nav button[data-tab="prefabs"]');
  const pfRes = await pfPage.evaluate(() => {
    const before = document.querySelectorAll('#pfBoxList button').length;
    document.getElementById('pfAddBox').click();
    const afterAdd = document.querySelectorAll('#pfBoxList button').length;
    return { before, afterAdd };
  });
  await pfPage.waitForTimeout(450); // allow debounced history commit
  await pfPage.keyboard.press('Control+z');
  const afterUndo = await pfPage.evaluate(() => document.querySelectorAll('#pfBoxList button').length);
  check(
    pfRes.before >= 5 && pfRes.afterAdd === pfRes.before + 1 && afterUndo === pfRes.before,
    'editor Prefabs tab loads voxel prefabs, adds box, and Ctrl+Z undoes cleanly ' +
      JSON.stringify({ ...pfRes, afterUndo })
  );
  await pfPage.close();
};
