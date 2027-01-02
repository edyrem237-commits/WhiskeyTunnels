/** Combo steps stop near the weapon's reach and still connect; light enemies flinch out of a wind-up. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  watch(page, 'melee-safety');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 30000 });
  const r = await page.evaluate(() => {
    window.__game.paused = true;
    window.WT_DEV.load('arena', { cls: 'knight' });
    window.__game.paused = true;
    window.WT_DEV.spawn('orc', 1);
    window.WT_DEV.freeze(true);
    const e = ents[0],
      home = { x: ctrl.x, y: ctrl.y },
      bad = [];
    let swings = 0;
    const reset = d => {
      Object.assign(ctrl, { x: home.x, y: home.y, face: 0, atk: null, combo: null, vx: 0, vy: 0 });
      Object.assign(e, { x: home.x + d, y: home.y, z: ctrl.z, hp: 1e6, maxhp: 1e6, kx: 0, ky: 0, blocking: false });
    };
    // every step of every style, from close up to as far as the step can carry
    for (const [id, style] of Object.entries(SW.styles)) {
      const wid = Object.keys(IT).find(k => IT[k].damage && meleeStyle(IT[k]) === style);
      style.steps.forEach((S, n) => {
        for (const d of [0.8, 1.4, 2, 2.6, 3]) {
          reset(d);
          const w = wid ? IT[wid] : UN,
            a = { t: 0, wind: 0.16, strike: 0.13, rec: 0.22, dmg: 1000, reach: w.reach * armReach(ctrl), hit: new Set(), face: 0 }; // prettier-ignore
          ctrl.face = 0;
          applyStep(a, style, n);
          a.comboStep = { A: style.assist, S, foot: 1 };
          ctrl.atk = a;
          const foe = assistTarget;
          assistTarget = () => e;
          aimSwing(ctrl, a);
          assistTarget = foe;
          const keep = e.r + Math.max(ctrl.r + style.assist.gap, swingReach(a) * style.assist.spacing),
            // what the step could reach before spacing: the old way walked right up to them
            far = swingReach(a) + e.r + S.forward + style.assist.extra;
          if (d > far) continue;
          for (let i = 0; i < 200 && ctrl.atk === a; i++) updateSwing(ctrl, 1 / 120, [e]);
          swings++;
          const end = dist(e, ctrl);
          if (!a.hit.has(e)) bad.push(id + ' step ' + n + ' from ' + d + ' missed');
          if (end < Math.min(d, keep) - 0.05)
            bad.push(id + ' step ' + n + ' from ' + d + ' closed to ' + end.toFixed(2));
          ctrl.atk = null;
        }
      });
    }
    const hit = (by, props) => {
      reset(1);
      Object.assign(e, { st: 'wind', t: 0.4, stunT: 0, flinchReady: 0, boss: false, elite: false }, props);
      by.riposteT = 0;
      meleeHit(by, e, 10, 'left', 0);
      return { st: e.st, stunT: e.stunT, riposte: by.riposteT > 0 };
    };
    const light = hit(ctrl),
      opensExecution = e.stunT > 0;
    // straight back into another wind-up: it gets this one in, until the immunity is over
    e.st = 'wind';
    meleeHit(ctrl, e, 10, 'left', 0);
    const again = e.st;
    time += SW.flinch.immunity + 0.01;
    meleeHit(ctrl, e, 10, 'left', 0);
    const later = e.st;
    const orc = { b: e.b, type: e.type };
    const tough = ['boss', 'elite'].map(k => hit(ctrl, { [k]: true }).st);
    for (const type of ['brute', 'troll', 'zombie_armored', 'demon_red']) {
      tough.push(hit(ctrl, { type, b: D.enemies[type] }).st);
      Object.assign(e, orc);
    }
    // a party member who is not the one you steer, as a co-op guest's is on the host
    const mate = makeMember({ cid: 'ranger', subclass: 'ranger', gender: 'm' }, false);
    Object.assign(mate, { x: home.x, y: home.y, netRemote: true });
    const remote = hit(mate).st;
    return { bad, swings, light, opensExecution, again, later, tough, remote };
  });
  check(r.swings > 100 && !r.bad.length, r.swings + ' combo steps connect and keep their distance ' + JSON.stringify(r.bad.slice(0, 8))); // prettier-ignore
  check(r.light.st === 'rec', 'a light enemy flinches out of its wind-up ' + JSON.stringify(r.light));
  check(!r.light.stunT && !r.light.riposte && !r.opensExecution, 'a flinch opens no Riposte or Execution');
  check(r.again === 'wind' && r.later === 'rec', 'repeated hits cannot lock it ' + r.again + ' ' + r.later);
  check(
    r.tough.every(s => s === 'wind'),
    'heavies, elites and bosses do not flinch ' + JSON.stringify(r.tough)
  );
  check(r.remote === 'rec', 'a hit from another player flinches too ' + r.remote);
  await page.close();
};
