module.exports = async ({ browser, base, check }) => {
  // 5. Devkit editor weapon filter & editability
  const edWPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await edWPage.goto(base + '/editor.html', { waitUntil: 'networkidle' });
  await edWPage.waitForSelector('#forms .mbar button');
  const edWInfo = await edWPage.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('#forms .mbar button'));
    const knightBtn = btns.find(b => b.textContent.includes('Knight weapons'));
    if (knightBtn) knightBtn.click();
    const heads = Array.from(document.querySelectorAll('#forms section h2')).map(h => h.textContent);
    return { count: heads.length, first: heads[0], last: heads[heads.length - 1] };
  });
  check(
    edWInfo.count === 10 && edWInfo.first.includes('Iron sword') && edWInfo.last.includes('Mythril zweihander'),
    'editor.html devkit exposes all 10 class weapons per class for editing ' + JSON.stringify(edWInfo)
  );
  await edWPage.close();
};
