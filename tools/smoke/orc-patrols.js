/** Orc patrols in the burned village: they walk, notice, chase, stay beaten and leave at the church meeting. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(page, 'orc patrols');
  await page.goto(base + 'index.html?noaudio=1&noattract=1');
  await page.waitForFunction(() => window.WT_DEV && typeof updatePatrols === 'function', null, { timeout: 30000 });
  const s = await page.evaluate(() => {
    const out = {};
    window.__game.paused = true;
    const load = id => {
      window.WT_DEV.load(id, { seed: 3 });
      window.__game.paused = true;
      dialogue = null;
    };
    const run = (seconds, each) => {
      for (let i = 0; i < seconds * 30; i++) {
        if (each) each();
        update(1 / 30);
      }
    };
    const put = (x, y) => {
      for (const m of party) Object.assign(m, { x, y, z: elevAt(Math.floor(x), Math.floor(y)) });
    };
    load('village');
    out.noneBefore = !patrolBands.length && !stealthOn();
    load('village-stage-2');
    out.noneLater = !patrolBands.length && !ents.length;

    load('village-search');
    delete story.done.orcs_in_village;
    out.three = patrolBands.length === 3 && patrolBands.every(b => b.alive.length >= 2) && stealthOn();
    // every band walks its whole route and back, without anyone left behind
    const been = patrolBands.map(() => new Set());
    run(110, () => patrolBands.forEach((b, i) => b.alive.every(e => e.arrived) && been[i].add(b.to)));
    out.walked = patrolBands.every((b, i) => b.path.every((_, k) => been[i].has(k)));
    out.quiet = !patrolAlert() && !dialogue;

    // seen close up: Venor speaks once, then they fight and the local map is shut
    const north = patrolBands.find(b => b.id === 'north'),
      foe = north.alive[0];
    const spot = freeNear(foe.x + Math.cos(foe.face) * 5, foe.y + Math.sin(foe.face) * 5, 3);
    put(spot.x, spot.y);
    run(0.2);
    out.spoke =
      !!dialogue && dialogue.lines[0].text === STORY.events.find(e => e.id === 'orcs_in_village').lines[0].text;
    while (dialogue) dialogueKey(' ');
    out.once = !!story.done.orcs_in_village;
    party.forEach(m => (m.hp = m.maxhp = 9999));
    for (const e of north.alive) e.hp = e.maxhp = 9999;
    run(6, () => (foe.face = Math.atan2(ctrl.y - foe.y, ctrl.x - foe.x)));
    out.found = patrolAlert() && homeRegen() === 1;
    openManage();
    const at = [ctrl.x, ctrl.y];
    travelTo(travelSpots()[0]);
    out.noTravel = ctrl.x === at[0] && ctrl.y === at[1];
    dialogue = null;

    // a companion who falls is in the save, and back once it is quiet
    const venor = party.find(m => m.storyId === 'venor');
    venor.hp = 0;
    memberDied(venor);
    const kept = sandbox;
    sandbox = false;
    saveCampaign();
    sandbox = kept;
    out.saved = campaignSave().party.some(m => m.storyId === 'venor' && m.hp > 0);
    for (const e of north.alive) e.hp = 0;
    run(0.1);
    out.beaten = story.patrols.beaten.join() === 'north' && patrolBands.length === 2;
    run(6);
    out.back = party.includes(venor) && venor.hp > 0;
    depth = 0;
    enterFloor();
    out.stays = patrolBands.length === 2 && !patrolBands.some(b => b.id === 'north');

    // indoors there are none; the meeting sends the rest away
    enterInterior('church');
    out.indoors = !stealthOn();
    ctrl.hp = 1;
    ctrl.maxhp = 100;
    story.search.over = true;
    story.search.priority = 'none';
    leaveInterior();
    run(0.1);
    out.gone = !patrolBands.length && !ents.some(e => e.band) && !stealthOn() && ctrl.hp >= 50;
    return out;
  });
  check(Object.values(s).every(Boolean), 'orc patrols in the burned village ' + JSON.stringify(s));
  await page.close();
};
