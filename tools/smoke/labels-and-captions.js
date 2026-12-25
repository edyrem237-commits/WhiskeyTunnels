const fs = require('fs');
const os = require('os');
const path = require('path');

module.exports = async ({ browser, base, check, watch, shots, root }) => {
  // AI detection and captions: off by default, anyone can turn them on, a label changed in edit mode imports
  const aPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(aPage, 'ai detection');
  await aPage.goto(base + 'index.html?stage=devtest');
  await aPage.waitForFunction(() => window.__game && window.__game.state === 'play' && typeof originAt === 'function');
  const aOff = await aPage.evaluate(() => {
    sfx('chop', ctrl);
    return originPanel.hidden && captionBox.hidden && captions.size === 0;
  });
  check(aOff, 'AI detection and captions are off until turned on in Settings');
  await aPage.waitForFunction(() => WT_SND.ready);
  await aPage.evaluate(() => {
    openSettings();
    document.getElementById('sCaptions').click();
    document.getElementById('sAiDetect').click();
    closeSettings();
    WT_SND.source.chop = 'synth'; // as if its recording had not loaded: placeholders are stamped AI
    sfx('chop', ctrl);
    sfx('musket_shot', { x: ctrl.x + 8, y: ctrl.y - 8 });
    sfx('ui_click');
    sfx('parry', { x: ctrl.x + 100, y: ctrl.y });
  });
  await aPage.waitForTimeout(600);
  await aPage.screenshot({ path: path.join(shots, 'ai-detection.png') });
  const aOn = await aPage.evaluate(() => ({
    panel: !originPanel.hidden && originPanel.textContent.includes('Ground'),
    caps: captionBox.textContent,
    names: [...captions.keys()],
    me: originAt(toScreenZ(ctrl.x, ctrl.y, ctrl.z || 0).x, toScreenZ(ctrl.x, ctrl.y, ctrl.z || 0).y - 30),
  }));
  check(
    aOn.panel &&
      aOn.caps.includes('ChoppingAI') &&
      aOn.caps.includes('Musket shot›OUTSIDE') &&
      !aOn.names.some(n => /click|Parry/.test(n)) &&
      aOn.me.kind === 'people' &&
      aOn.me.o.origin === 'ai',
    'the panel lists what is on screen, captions are stamped, UI and far sounds have none, a person can be inspected ' +
      JSON.stringify(aOn)
  );
  const aText = await aPage.evaluate(() => {
    setMark('sound:musket_shot', { origin: 'outside', source: 'https://example.org/shot' });
    setMark('kind:grass', { origin: 'yours' });
    setMark('kind:trees', { origin: 'nobody' });
    setMark('sound:chop', { origin: 'outside', source: 'javascript:alert(1)' });
    EDITS.edits = EDITS.edits.filter(e => WT_editOk(e));
    return editText();
  });
  check(
    aText.includes('found at https://example.org/shot') && !aText.includes('javascript:'),
    'label changes are copied for Claude, and only web links are kept'
  );
  await aPage.close();
  const aTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wt-origins-'));
  for (const d of ['data', 'js', 'tools', 'sounds'])
    if (fs.existsSync(path.join(root, d))) fs.cpSync(path.join(root, d), path.join(aTmp, d), { recursive: true });
  const talk = JSON.parse(fs.readFileSync(path.join(aTmp, 'data/story.json'), 'utf8')).events[0].lines;
  const typed = talk.map((l, i) => (i ? l : { ...l, text: 'Words of my own' }));
  const aPayload = JSON.parse(/```json\s*([\s\S]*?)```/.exec(aText)[1]);
  aPayload.edits.push({ path: ['story', 'events', 'venor_agrees', 'lines'], old: talk, new: typed });
  fs.writeFileSync(path.join(aTmp, 'edits.json'), JSON.stringify(aPayload));
  require('child_process').execFileSync(process.execPath, [path.join(aTmp, 'tools/import.js'), 'edits.json'], {
    cwd: aTmp,
    env: { ...process.env, NODE_PATH: path.join(root, 'node_modules') },
    stdio: 'ignore',
  });
  const marks = JSON.parse(fs.readFileSync(path.join(aTmp, 'data/origins.json'), 'utf8')).marks;
  check(
    marks['sound:musket_shot'].source === 'https://example.org/shot' &&
      marks['kind:grass'].origin === 'yours' &&
      Object.keys(marks).some(k => k.startsWith('line:')),
    'import writes labels and source links, and marks typed words as the designer’s'
  );
};
