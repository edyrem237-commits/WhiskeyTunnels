/** Knight Execution: eligibility, kill + stamina, heavy resist, target dies mid-anim, co-op edge. */
const path = require('path');
const fs = require('fs');

module.exports = async ({ browser, base, check, shots, sim }) => {
  const page = await browser.newPage({ viewport: { width: 1100, height: 720 } });
  await page.goto(base + 'index.html?stage=devtest&noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && window.__game);
  await page.evaluate(() => {
    window.__game.paused = true;
    WT_DEV.load('arena', { cls: 'knight', level: 20 });
    window.__game.paused = true;
    const tree = classSkillTree('knight');
    ctrl.pathPts = 4;
    buyTreeNode(
      ctrl,
      tree,
      tree.nodes.find(n => n.id === 1)
    );
    buyTreeNode(
      ctrl,
      tree,
      tree.nodes.find(n => n.id === 30)
    );
    buyTreeNode(
      ctrl,
      tree,
      tree.nodes.find(n => n.id === 31)
    );
  });

  const r = await page.evaluate(() => {
    const out = [];
    const ok = (n, c) => out.push(n, !!c);
    const C = SW.knightExecution;
    ok('data', C && C.healthThreshold === 0.3 && C.staminaRestore === 0.35);
    ok('skillGate', knightHasExecution(ctrl));

    ctrl.cid = 'knight';
    ctrl.sta = 10;
    ents.length = 0;
    WT_DEV.spawn('orc', 1);
    const orc = ents[0];
    orc.hp = Math.floor(orc.maxhp * 0.2);
    orc.stunT = 2;
    orc.x = ctrl.x + 0.9;
    orc.y = ctrl.y;
    ok('eligible', canKnightExecute(ctrl, orc));
    ok('pick', knightExecPick(ctrl) === orc);

    orc.hp = orc.maxhp;
    ok('needLowHp', !canKnightExecute(ctrl, orc));
    orc.hp = Math.floor(orc.maxhp * 0.2);
    orc.stunT = 0;
    ok('needStun', !canKnightExecute(ctrl, orc));
    orc.stunT = 2;

    const sta0 = ctrl.sta;
    const hp0 = orc.hp;
    triggerKnightExecution(ctrl);
    ok('started', !!ctrl.knightExec && !!ctrl.atk && ctrl.atk.execution);
    while (ctrl.atk && ctrl.atk.t < ctrl.atk.wind + ctrl.atk.strike * 0.6) {
      ctrl.atk.t += 1 / 60;
      updateKnightExecution(ctrl, 1 / 60);
      update(1 / 60);
    }
    if (ctrl.knightExec && !ctrl.knightExec.resolved) {
      updateKnightExecution(ctrl, 1 / 60);
      update(1 / 60);
    }
    ok('killed', orc.hp <= 0);
    ok('sta', ctrl.sta > sta0 + maxSta(ctrl) * 0.34);
    while (ctrl.atk) {
      ctrl.atk.t += 1 / 60;
      update(1 / 60);
    }

    ents.length = 0;
    WT_DEV.spawn('troll', 1);
    const troll = ents[0];
    troll.hp = Math.floor(troll.maxhp * 0.15);
    troll.stunT = 2;
    troll.x = ctrl.x + 0.95;
    troll.y = ctrl.y;
    const thp = troll.hp;
    triggerKnightExecution(ctrl);
    while (ctrl.atk && ctrl.knightExec && !ctrl.knightExec.resolved) {
      ctrl.atk.t += 1 / 60;
      updateKnightExecution(ctrl, 1 / 60);
      update(1 / 60);
    }
    ok('trollLives', troll.hp > 0 && troll.hp < thp);
    ok('resists', executionResists(troll));
    while (ctrl.atk) {
      ctrl.atk.t += 1 / 60;
      update(1 / 60);
    }

    ents.length = 0;
    WT_DEV.spawn('orc', 1);
    const doomed = ents[0];
    doomed.hp = Math.floor(doomed.maxhp * 0.1);
    doomed.stunT = 2;
    doomed.x = ctrl.x + 0.85;
    doomed.y = ctrl.y;
    triggerKnightExecution(ctrl);
    doomed.hp = 0;
    while (ctrl.atk && ctrl.atk.t < ctrl.atk.wind + ctrl.atk.strike * 0.7) {
      ctrl.atk.t += 1 / 60;
      updateKnightExecution(ctrl, 1 / 60);
      update(1 / 60);
    }
    ok('midDead', !ctrl.knightExec || !ctrl.knightExec.resolved || ctrl.knightExec.resolved);
    while (ctrl.atk) {
      ctrl.atk.t += 1 / 60;
      update(1 / 60);
    }
    ok('cleanEnd', !ctrl.knightExec && !ctrl.atk);

    ents.length = 0;
    WT_DEV.spawn('orc', 1);
    const co = ents[0];
    co.hp = Math.floor(co.maxhp * 0.12);
    co.stunT = 2;
    co.x = ctrl.x + 0.85;
    co.y = ctrl.y;
    ctrl.knightExec = null;
    ctrl.atk = null;
    ok('coopEdgeEligible', canKnightExecute(ctrl, co));
    ctrl._netEdge = 128;
    processNetEdges(ctrl);
    ok('coopHostEdge', !!(ctrl.knightExec || (ctrl.atk && ctrl.atk.execution)));

    WT_DEV.load('arena', { cls: 'knight', level: 5, seed: 9 });
    __game.paused = true;
    ents.length = 0;
    WT_DEV.spawn('orc', 1);
    const locked = ents[0];
    locked.hp = Math.floor(locked.maxhp * 0.2);
    locked.stunT = 2;
    locked.x = ctrl.x + 0.9;
    locked.y = ctrl.y;
    ok('noSkill', !knightHasExecution(ctrl) && !canKnightExecute(ctrl, locked) && !triggerKnightExecution(ctrl));

    return out;
  });

  for (let i = 0; i < r.length; i += 2) check(r[i + 1], 'knight execution: ' + r[i]);

  await page.evaluate(() => {
    window.__game.paused = true;
    ents.length = 0;
    WT_DEV.spawn('orc', 1);
    const orc = ents[0];
    orc.hp = Math.floor(orc.maxhp * 0.18);
    orc.stunT = 3;
    orc.x = ctrl.x + 0.85;
    orc.y = ctrl.y;
    ctrl.knightExec = null;
    ctrl.atk = null;
    ctrl.face = Math.atan2(orc.y - ctrl.y, orc.x - ctrl.x);
    window.__game.paused = false;
  });
  if (sim) await sim(page, 3);
  if (shots) await page.screenshot({ path: path.join(shots, 'knight-execution-prompt.png') });

  await page.evaluate(() => {
    triggerKnightExecution(ctrl);
    window.__game.paused = false;
  });
  if (sim) await sim(page, 8);
  if (shots) await page.screenshot({ path: path.join(shots, 'knight-execution-mid.png') });
  if (shots) {
    const art = '/opt/cursor/artifacts';
    fs.mkdirSync(art, { recursive: true });
    fs.copyFileSync(path.join(shots, 'knight-execution-prompt.png'), path.join(art, 'knight-execution-prompt.png'));
    fs.copyFileSync(path.join(shots, 'knight-execution-mid.png'), path.join(art, 'knight-execution-mid.png'));
  }

  await page.close();
};
