const fs = require('fs');
const os = require('os');
const path = require('path');

module.exports = async ({ browser, base, check, watch, shots, root }) => {
  const ePage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(ePage, 'edit mode');
  await ePage.goto(base + 'index.html?noattract=1');
  await ePage.waitForFunction(
    () =>
      window.__game &&
      (window.__game.state === 'menu' || window.__game.state === 'attract') &&
      typeof allPics === 'function'
  );
  await ePage.click('#play');
  await ePage.click('#modes button[data-mode="story"]');
  await ePage.click('#go');
  await ePage.waitForFunction(() => dialogue && dialogue.kind === 'talk');
  await ePage.keyboard.press('F2');
  check(await ePage.evaluate(() => !editOn), 'edit mode stays shut until it is turned on in Settings');
  await ePage.evaluate(() => {
    openSettings();
    document.getElementById('sEditor').click();
    closeSettings();
  });
  await ePage.keyboard.press('Space');
  await ePage.keyboard.press('F2');
  const edScene = await ePage.evaluate(() => ({
    on: editOn,
    view: ed.view,
    sel: ed.sel,
    typed: document.getElementById('editBox').value === STORY.events[0].lines[1].text,
  }));
  check(
    edScene.on && edScene.view === 'scene' && edScene.sel === 1 && edScene.typed,
    'F2 during a scene opens that very line'
  );
  await ePage.click('#editBox');
  await ePage.keyboard.press('Control+A');
  await ePage.keyboard.type('Two words. 123 4 wasd');
  await ePage.keyboard.press('Enter');
  await ePage.keyboard.type('Added line');
  await ePage.screenshot({ path: path.join(shots, 'edit-dialogue.png') });
  const edTyped = await ePage.evaluate(() => ({
    lines: STORY.events[0].lines.map(l => l.speaker + ':' + l.text),
    live: dialogue.lines[2].text,
    list: EDITS.edits.length,
    saved: JSON.parse(localStorage.getItem(WT_EDITS_KEY)).edits.length,
    words: editWords(EDITS.edits[0]).text,
    n: EDIT_BASE.story.events[0].lines.length,
    back: !document.querySelector('#editPanel .back').hasAttribute('disabled'),
  }));
  check(
    edTyped.lines[1] === 'venor:Two words. 123 4 wasd' &&
      edTyped.lines[2] === 'player:Added line' &&
      edTyped.lines.length === edTyped.n + 1 &&
      edTyped.live === 'Added line' &&
      edTyped.list === 1 &&
      edTyped.saved === 1 &&
      edTyped.back,
    'typing in the dialogue box changes the line, Enter adds one, and it is saved: ' + edTyped.words
  );
  await ePage.click('#editPanel .line:nth-child(1) button[aria-label="Move down"]');
  await ePage.click('#editPanel .line:nth-child(3) button[aria-label="Delete line"]');
  await ePage.selectOption('#editPanel .line:nth-child(1) select', 'nun');
  const edMoved = await ePage.evaluate(() => STORY.events[0].lines.slice(0, 3).map(l => l.speaker + ':' + l.text));
  check(
    edMoved[0] === 'nun:Two words. 123 4 wasd' &&
      edMoved[1].startsWith('player:Venor.') &&
      !edMoved[2].includes('Added'),
    'lines can be moved, deleted and given to someone else'
  );
  await ePage.click('#editPanel .row .main'); // play from here
  const edPlay = await ePage.evaluate(() => {
    const live = !editOn && dialogue && !dialogue.preview;
    while (dialogue) dialogueKey(' ');
    return live && !!story.done.venor_agrees && story.pending === null;
  });
  check(edPlay, 'Play from here goes on with the changed scene and the campaign carries on after it');
  // a person in the world, a preview of a scene that isn't due, and back to the editor
  await ePage.evaluate(() => {
    openEdit();
    openScene(['story', 'events', 'survivors_meet', 'lines'], 1);
  });
  await ePage.waitForTimeout(100);
  await ePage.click('#editPanel .row .main');
  const edPreview = await ePage.evaluate(() => {
    const cast = speakerMember('nun'),
      ran = !editOn && dialogue.preview && dialogue.i === 1 && cast.name === 'Beatrice';
    while (dialogue && !editOn) dialogueKey(' ');
    const back = editOn && ed.view === 'scene' && !story.done.survivors_meet;
    closeEdit();
    return ran && back && !dialogue;
  });
  await ePage.evaluate(() => {
    openEdit();
    openScene(['story', 'events', 'venor_agrees', 'lines']);
  });
  await ePage.waitForFunction(() => document.querySelectorAll('#editPanel .history details').length > 1);
  const edPast = await ePage.evaluate(() => {
    const all = [...document.querySelectorAll('#editPanel .history details')];
    const out = { now: all[0].textContent, first: all.at(-1).textContent };
    closeEdit();
    return out;
  });
  check(
    edPast.now.includes('(now)') && edPast.now.includes('Why') && edPast.first.startsWith('Version 1:'),
    'a scene lists its versions and why each was written ' + JSON.stringify(edPast)
  );
  check(edPreview, 'a scene that has not happened yet can be previewed without touching the story');
  // weapons: click the hotbar, drag, undo, copy, delete
  await ePage.evaluate(() => {
    window.__game.paused = false;
    openEdit();
  });
  const belt = await ePage.evaluate(() => ({
    x: (VW - beltWidth()) / 2 + 30,
    y: VH - 60,
    id: ctrl.eq.weapon,
    t: time,
  }));
  await ePage.mouse.move(belt.x, belt.y);
  await ePage.mouse.click(belt.x, belt.y);
  await ePage.fill('#editPanel .field input[aria-label="Damage"]', '40');
  await ePage.waitForTimeout(150);
  const edWeapon = await ePage.evaluate(b => {
    const r = {
      view: ed.view,
      id: ed.id,
      dmg: IT[b.id].damage,
      hits: document.querySelector('#editPanel table').textContent,
      frozen: time === b.t,
      words: editWords(EDITS.edits[EDITS.edits.length - 1]).text,
      was: EDIT_BASE.stats.items[b.id].damage,
    };
    return r;
  }, belt);
  await ePage.screenshot({ path: path.join(shots, 'edit-weapon.png') });
  check(
    edWeapon.view === 'weapon' && edWeapon.id === belt.id && edWeapon.dmg === 40 && edWeapon.frozen,
    'clicking the hotbar opens that weapon, and its new damage counts at once: ' + edWeapon.words
  );
  await ePage.keyboard.press('Control+z');
  const edUndo = await ePage.evaluate(b => IT[b.id].damage, belt);
  await ePage.keyboard.press('Control+y');
  const edRedo = await ePage.evaluate(b => IT[b.id].damage, belt);
  check(edUndo === edWeapon.was && edRedo === 40, 'Ctrl+Z and Ctrl+Y undo and redo a change');
  const edCopy = await ePage.evaluate(b => {
    copyWeapon(b.id);
    const id = ed.id;
    setWeapon(id, 'damage', 55);
    autoPlace(ctrl, id);
    const src = IT[b.id].damage,
      made = findEdit(['stats', 'items', id]),
      had = ctrl.inv.some(e => e.id === id);
    render();
    const ok =
      had &&
      src === 40 &&
      IT[id].damage === 55 &&
      made.new.damage === 55 &&
      made.copyOf === b.id &&
      !!AN['weapon.' + id];
    dropEdit(['stats', 'items', id]);
    const gone = !IT[id] && !ctrl.inv.some(e => e.id === id);
    stepUndo(true);
    return { ok, gone, back: !!IT[id], id };
  }, belt);
  check(
    edCopy.ok && edCopy.gone && edCopy.back,
    'a weapon can be copied as a new one, and undoing it takes it out of every pack'
  );
  // notes: a click on the ground pins one there
  await ePage.evaluate(() => editGo('changes') || editGo('changes'));
  await ePage.mouse.click(640, 560);
  await ePage.keyboard.type('put a bench here');
  const edNote = await ePage.evaluate(() => EDITS.notes[0]);
  check(
    edNote && edNote.text === 'put a bench here' && edNote.spot.place === 'home village',
    'clicking the ground pins a note to that spot'
  );
  // looks: click a person in the world, change them, undo; your own character changes at once
  await ePage.evaluate(() => editGo('note'));
  const venorAt = await ePage.evaluate(() => {
    const m = party.find(o => o.storyId === 'venor'),
      s = toScreenZ(m.x, m.y, m.z || 0);
    ed.view = '';
    drawEdit();
    return { x: s.x, y: s.y - 30 };
  });
  await ePage.mouse.click(venorAt.x, venorAt.y);
  await ePage.getByRole('button', { name: 'Bob + ahoge', exact: true }).click();
  await ePage.click('#editPanel .swatch[aria-label="Ginger hair"]');
  const edLook = await ePage.evaluate(() => {
    const m = party.find(o => o.storyId === 'venor'),
      r = { who: ed.who, hair: m.hair, color: m.hairColor, words: editWords(EDITS.edits[EDITS.edits.length - 1]).text };
    stepUndo(true);
    r.undone = m.hairColor;
    stepUndo(false);
    r.again = m.hairColor;
    ctrl.hair = 'm_swept'; // chosen at character creation
    setLook('player', 'hair', 'm_slick');
    r.mine = ctrl.hair;
    dropEdit(['story', 'player', 'hair']);
    r.mineBack = ctrl.hair;
    setLook('nun', 'color', '#336699');
    setLook('nun', 'size', 0.8);
    setLook('arrival_2', 'hairColor', '#112233');
    const nun = residentById('nun');
    r.nun = nun.c.color + nun.size;
    openLook('nun');
    return r;
  });
  check(
    edLook.who === 'venor' &&
      edLook.hair === 'f_bob' &&
      edLook.color === 'ginger' &&
      edLook.undone === require(path.join(root, 'data/story.json')).companions.venor.hairColor &&
      edLook.again === 'ginger' &&
      edLook.mine === 'm_slick' &&
      edLook.mineBack === 'm_swept' &&
      edLook.nun === '#3366990.8',
    'clicking a person opens their look, and hair, colors and size change at once and can be undone: ' +
      JSON.stringify(edLook)
  );
  // pictures: pasted into the open note, kept in the browser, handed over as one numbered image
  await ePage.evaluate(async () => {
    const c = lookCanvas(2000, 1000);
    c.getContext('2d').fillRect(0, 0, 900, 900);
    const blob = /** @type {Blob} */ (await new Promise(ok => c.toBlob(ok))),
      d = new DataTransfer();
    d.items.add(new File([blob], 'a.png', { type: 'image/png' }));
    d.items.add(new File([blob], 'b.png', { type: 'image/png' }));
    dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }));
  });
  await ePage.waitForFunction(() => document.querySelectorAll('#editPanel .pics img').length === 2);
  await ePage.fill('#editPanel .note', 'a hat like this');
  await ePage.screenshot({ path: path.join(shots, 'edit-look.png') });
  const edPics = await ePage.evaluate(async () => {
    const sheet = await createImageBitmap(await picSheet(0)),
      kept = await createImageBitmap(await picRequest('readonly', s => s.get(allPics()[0].id))),
      full = await picPayload();
    return {
      text: editText(),
      sheets: sheetCount(),
      sheet: sheet.width > 1000 && sheet.height > 300,
      kept: kept.width,
      file: JSON.stringify({ ...editPayload(), pictures: full }),
    };
  });
  check(
    edPics.sheets === 1 &&
      edPics.sheet &&
      edPics.kept === 1600 &&
      edPics.text.includes('- Character, Beatrice: a hat like this (pictures 1, 2)') &&
      JSON.parse(edPics.file).pictures.length === 2,
    'pictures pasted into a note are kept and handed over, numbered, with the changes'
  );
  // interiors: walked into by the front door, looked into from the editor, noted and drawn on
  const inside = await ePage.evaluate(async () => {
    const was = { burned: story.burned, map, n: structures.length, people: residents.length, x: ctrl.x, y: ctrl.y },
      back = () =>
        !interior && map === was.map && structures.length === was.n && residents.length === was.people && !!gate,
      notes = EDITS.notes.length,
      out = {};
    closeEdit();
    const B = VILLAGE.buildings.find(b => b.id === 'church'),
      door = INTERIORS.church.door;
    for (const burned of [false, true]) {
      story.burned = burned;
      const at = { x: B.x + door[0], y: B.y + door[1] + 0.3 };
      Object.assign(ctrl, at);
      out['door' + burned] = storyInteract() && !!interior && interior.version;
      const exit = INTERIORS.church.exit;
      Object.assign(ctrl, { x: exit[0] + 1.5, y: exit[1] - 0.5 });
      storyInteract();
      out['left' + burned] = back() && ctrl.x === at.x && ctrl.y === at.y;
    }
    // rain: survivors you have met and not housed walk to the church and are found inside
    const sky = weather.type,
      done = story.done.survivors_meet,
      finished = story.completed;
    story.completed = 1;
    story.burned = true;
    story.done.survivors_meet = true;
    placeResidents();
    const folk = () => residents.filter(o => o.group === 'survivors' && !o.home);
    weather.type = 'rainy';
    for (let t = 0; t < 30; t++) updateResidents(1);
    out.gone = folk().length > 0 && folk().every(o => o.indoors);
    const n0 = folk().length;
    Object.assign(ctrl, { x: B.x + door[0], y: B.y + door[1] + 0.3 });
    storyInteract();
    const stood = residents.map(o => [o.x, o.y].join()).join();
    for (let t = 0; t < 30; t++) updateResidents(1);
    out.within =
      residents.length === n0 &&
      residents.map(o => [o.x, o.y].join()).join() === stood &&
      !residents.some(o => collides(o.x, o.y, o.r));
    leaveInterior();
    weather.type = 'sunny';
    updateResidents(0.1);
    out.back = folk().every(o => !o.indoors);
    weather.type = sky;
    story.done.survivors_meet = done;
    story.completed = finished;
    story.burned = was.burned;
    placeResidents();
    was.people = residents.length;
    Object.assign(ctrl, { x: was.x, y: was.y });
    openEdit();
    lookInside('church', 'ruined');
    lookInside('church', 'repaired'); // straight from one to the other
    const s = toScreenZ(7.5, 3.5, 0);
    editNoteAt(spotAt(s.x, s.y));
    const field = (name, v) => {
      const t = /** @type {HTMLTextAreaElement} */ (editPanel.querySelector('textarea.' + name));
      t.value = v;
      t.dispatchEvent(new Event('input'));
    };
    field('note', 'taller altar');
    field('why', 'seen from the door');
    await openSketch();
    await saveSketch();
    const n = EDITS.notes[EDITS.notes.length - 1];
    out.note = [n.text, n.why, n.when, n.only, n.spot.interior, n.spot.version, (n.pics || []).length].join('|');
    out.said = editText().includes('  Why: seen from the door\n  When: repaired version (change only this)');
    closeEdit();
    out.closed = back();
    openEdit();
    setNote(n.id, n.about, { text: '', why: '' }, undefined, []);
    out.clean = EDITS.notes.length === notes;
    return out;
  });
  check(
    inside.gone &&
      inside.within &&
      inside.back &&
      inside.doorfalse === 'before' &&
      inside.doortrue === 'ruined' &&
      inside.leftfalse &&
      inside.lefttrue &&
      inside.note === 'taller altar|seen from the door|repaired version|true|church|repaired|1' &&
      inside.said &&
      inside.closed &&
      inside.clean,
    'the church can be walked into, untouched before the fire and ruined after; survivors go in out of the rain, and leaving puts the village back; edit mode looks into either version and a note there keeps where, when, what, why and a drawing ' +
      JSON.stringify(inside)
  );
  // the manor: open only after the fire, two floors joined by stairs, every bed and both stairs within reach
  const manor = await ePage.evaluate(() => {
    const was = { burned: story.burned, map, x: ctrl.x, y: ctrl.y },
      out = {},
      H = VILLAGE.buildings.find(b => b.id === 'manor'),
      I = INTERIORS.manor,
      at = { x: H.x + I.door[0], y: H.y + I.door[1] };
    closeEdit();
    story.burned = false;
    Object.assign(ctrl, at);
    out.shutBefore = doorAt(ctrl) === '' && !enterInterior('manor');
    story.burned = true;
    /** Tiles walked to from (sx, sy), and whether every bed and stair is next to one of them. */
    const reaches = () => {
      const start = INTERIORS[interior.id].start,
        got = new Set([start[1] * MW + start[0]]),
        q = [...got];
      while (q.length) {
        const i = q.pop();
        for (const j of [i - 1, i + 1, i - MW, i + MW])
          if (!got.has(j) && !collides((j % MW) + 0.5, Math.floor(j / MW) + 0.5, 0.3)) (got.add(j), q.push(j));
      }
      const near = (x, y, r) => [...got].some(i => Math.hypot((i % MW) + 0.5 - x, Math.floor(i / MW) + 0.5 - y) < r);
      const beds = INTERIORS[interior.id].versions.ruined.pieces.filter(
        p => p[0] === 'manor_bed' || p[0] === 'manor_fourposter'
      );
      return {
        beds: beds.length,
        cut: beds.filter(p => !near(p[1] + 1, p[2] + 1.5, 2.6)).length,
        stairs: INTERIORS[interior.id].stairs.every(t => near(t.at[0], t.at[1], t.reach)),
        rooms: near(5, 5, 2) && near(5, 18, 2) && near(24, 7, 2.5) && near(15, 14, 2),
      };
    };
    out.door = storyInteract() && !!interior && interior.id + ':' + interior.version;
    out.ground = reaches();
    // a jump lands on the hall table instead of ending inside it
    Object.assign(ctrl, { x: 13, y: 12, z: 1.1 });
    out.tableTop = +groundZ(ctrl).toFixed(2);
    ctrl.z = 0;
    // the rugs are drawn under everything standing on them
    const boxes = worldPrefabs.flatMap(i => i.boxes),
      rugs = boxes.filter(flatBox);
    out.covered = boxes.filter(
      b =>
        !flatBox(b) &&
        rugs.some(r => b.x1 > r.x0 && b.x0 < r.x1 && b.y1 > r.y0 && b.y0 < r.y1 && prefabBoxKey(b) <= prefabBoxKey(r))
    ).length;
    out.rugs = rugs.length;
    const climb = () => {
      const t = INTERIORS[interior.id].stairs[0];
      Object.assign(ctrl, { x: t.at[0], y: t.at[1] });
      storyInteract();
      return interior && interior.id;
    };
    out.up = climb();
    out.upper = reaches();
    out.down = climb();
    const E = I.exit;
    Object.assign(ctrl, { x: E[0] + 1.5, y: E[1] - 0.5 });
    storyInteract();
    out.left = !interior && map === was.map && Math.hypot(ctrl.x - at.x, ctrl.y - at.y) < 0.1;
    const spot = travelSpots().find(q => q.id === 'manor');
    out.travel = !!spot && spot.open && !collides(spot.x, spot.y, ctrl.r);
    story.burned = was.burned;
    Object.assign(ctrl, { x: was.x, y: was.y });
    openEdit();
    return out;
  });
  check(
    manor.shutBefore &&
      manor.door === 'manor:ruined' &&
      manor.up === 'manor_upper' &&
      manor.down === 'manor' &&
      manor.left &&
      manor.travel &&
      manor.upper.beds === 14 &&
      manor.upper.cut === 0 &&
      manor.ground.stairs &&
      manor.upper.stairs &&
      manor.ground.rooms &&
      manor.tableTop === 0.79 &&
      manor.rugs > 0 &&
      manor.covered === 0,
    'the manor opens after the fire, its stairs lead up and down, fourteen places to sleep can be walked to, and the courtyard has a travel point ' +
      JSON.stringify(manor)
  );
  await ePage.evaluate(() => editGo('changes'));
  await ePage.waitForTimeout(100);
  await ePage.screenshot({ path: path.join(shots, 'edit-changes.png') });
  const edText = await ePage.evaluate(() => editText());
  // after a reload the edits are still there; a value the game itself now has drops off the list
  await ePage.evaluate(b => {
    const s = JSON.parse(localStorage.getItem(WT_EDITS_KEY));
    s.edits.push({ path: ['stats', 'items', 'torch', 'name'], old: 'x', new: IT.torch.name });
    s.edits.push({ path: ['stats', 'classes', 'knight'], old: null, new: 1 }, { path: 5 }, null);
    s.edits.find(e => e.path[2] === b.id && e.path[3] === 'damage').old = 1; // as if an update had changed it
    localStorage.setItem(WT_EDITS_KEY, JSON.stringify(s));
    SET.guardCtrlW = false;
  }, belt);
  // the page reads its own scripts in the background; a reload in the middle of that counts as a failed request
  await ePage.waitForFunction(() => recRun.names, null, { timeout: 60000 });
  await ePage.reload();
  await ePage.waitForFunction(
    () =>
      window.__game &&
      (window.__game.state === 'menu' || window.__game.state === 'attract') &&
      typeof allPics === 'function'
  );
  const edKept = await ePage.evaluate(
    b => ({
      dmg: IT[b.id].damage,
      n: EDITS.edits.length,
      clash: EDITS.edits.filter(editClash).length,
      line: STORY.events[0].lines[0].text,
      weapon: !!Object.keys(IT).find(id => IT[id].damage === 55),
      venor: STORY.companions.venor.hair + allPics().length,
    }),
    belt
  );
  check(
    edKept.dmg === 40 &&
      edKept.n === 8 &&
      edKept.clash === 1 &&
      edKept.weapon &&
      edKept.venor === 'f_bob2' &&
      edKept.line.startsWith('Two words'),
    'edits survive a reload, finished and damaged ones drop off, and one an update also changed is flagged ' +
      JSON.stringify(edKept)
  );
  await ePage.close();
  // the copied text goes through npm run import, in a copy of the repo
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wt-import-'));
  for (const d of ['data', 'js', 'tools', 'sounds', 'models'])
    if (fs.existsSync(path.join(root, d))) fs.cpSync(path.join(root, d), path.join(tmp, d), { recursive: true });
  fs.writeFileSync(path.join(tmp, 'edits.txt'), edText);
  fs.writeFileSync(path.join(tmp, 'edits.json'), edPics.file);
  const runImport = f =>
    require('child_process').spawnSync(process.execPath, ['tools/import.js', f], {
      cwd: tmp,
      encoding: 'utf8',
      env: { ...process.env, NODE_PATH: path.join(root, 'node_modules') },
    });
  const imp = runImport('edits.txt'),
    again = runImport('edits.json'); // the saved file: same changes, plus the pictures
  const now = JSON.parse(fs.readFileSync(path.join(tmp, 'data/defaults.json'), 'utf8')),
    said = JSON.parse(fs.readFileSync(path.join(tmp, 'data/story.json'), 'utf8'));
  check(
    imp.status === 0 &&
      now.items[belt.id].damage === 40 &&
      now.items[edCopy.id].damage === 55 &&
      said.events[0].lines[0].speaker === 'nun' &&
      said.companions.venor.hair === 'f_bob' &&
      said.residents.survivors.people[0].size === 0.8 &&
      said.town.newcomerLooks[1].hairColor === '#112233' &&
      again.status === 0 &&
      fs.statSync(path.join(tmp, 'edit-picture-2.jpg')).size > 100 &&
      imp.stdout.includes('NOTE') &&
      imp.stdout.includes('0 errors'),
    'the copied changes import into the game files ' + [imp, again].map(r => r.stdout + r.stderr).join(' | ')
  );
  const talks = path.join(tmp, 'data/dialogue');
  const made = fs.readdirSync(talks).filter(f => f.includes('-edit-mode-'));
  const change = made.length === 1 && JSON.parse(fs.readFileSync(path.join(talks, made[0]), 'utf8'));
  const spoken = JSON.parse(fs.readFileSync(path.join(root, 'data/story.json'), 'utf8')).events[0].lines[0];
  const was = change && change.scenes['events/venor_agrees/lines'].was;
  check(
    was &&
      was[0] === spoken.speaker + ': ' + spoken.text &&
      fs.readFileSync(path.join(talks, 'files.txt'), 'utf8').includes(made[0]),
    'lines typed in edit mode are written down as one new version, with the old words ' + JSON.stringify(was)
  );
  // a line changed by hand fails the data check until its reason is written down
  const run = (...a) =>
    require('child_process').spawnSync(process.execPath, a, {
      cwd: tmp,
      encoding: 'utf8',
      env: { ...process.env, NODE_PATH: path.join(root, 'node_modules') },
    });
  said.events[0].lines[1].text += ' Please.';
  fs.writeFileSync(path.join(tmp, 'data/story.json'), JSON.stringify(said, null, 2));
  const refused = run('tools/check-data.js');
  run('tools/dialogue.js', 'record', 'manners', '--title', 'a', '--asked', 'b', '--why', 'c', '--context', 'd');
  const passed = run('tools/check-data.js');
  check(
    refused.status === 1 && refused.stdout.includes('events/venor_agrees/lines') && passed.status === 0,
    'the data check wants a reason for a changed line ' + refused.stdout.slice(-300) + passed.stdout.slice(-300)
  );
  fs.rmSync(tmp, { recursive: true, force: true });
};
