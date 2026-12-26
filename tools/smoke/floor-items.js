/** Items on the floor: dropped from the satchel by mouse, picked up again, kicked by bodies, tipped over edges. */
module.exports = async ({ browser, base, check, watch, shots }) => {
  const page = await browser.newPage({ viewport: { width: 1000, height: 760 } });
  watch(page, 'floor items');
  await page.goto(base + 'index.html?noaudio=1&noattract=1');
  await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 90000 });
  await page.evaluate(() => {
    window.__game.paused = true;
    window.WT_DEV.load('arena', { cls: 'knight' });
    window.__game.paused = true;
    window.floorSteps = n => {
      for (let i = 0; i < n; i++) {
        time += 1 / 60;
        update(1 / 60);
      }
    };
    ctrl.inv = [];
    autoPlace(ctrl, 'health_potion');
    autoPlace(ctrl, 'iron_sword');
    floorSteps(2);
    invOpen = true;
  });
  /** Where a satchel item is on the screen. */
  const cell = id =>
    page.evaluate(id => {
      const L = invLayout(),
        e = ctrl.inv.find(e => e.id === id);
      return [L.gx + (e.x + 0.5) * CELL, L.gy + (e.y + 0.5) * CELL];
    }, id);
  const ground = [760, 420];
  // drag out of the panel
  await page.mouse.move(...(await cell('health_potion')));
  await page.mouse.down();
  await page.mouse.move(...ground);
  await page.mouse.up();
  // or click it, then click the ground
  await page.mouse.click(...(await cell('iron_sword')));
  await page.mouse.click(ground[0], ground[1] + 60);
  const dropped = await page.evaluate(() => {
    const n = pickups.length;
    floorSteps(120);
    return { n, held, inv: ctrl.inv.length, lie: pickups.map(p => [p.item, p.rest, p.z, dist(p, ctrl)]) };
  });
  check(dropped.n === 2 && !dropped.held && !dropped.inv, 'dragging or clicking an item out of the satchel drops it');
  check(
    dropped.lie.length === 2 && dropped.lie.every(p => p[1] && p[2] === 0 && p[3] > 0.6),
    'both come to rest on the floor, away from the feet, and stay: ' + JSON.stringify(dropped.lie)
  );
  const taken = await page.evaluate(() => {
    invOpen = false;
    const p = pickups.find(p => p.item === 'iron_sword');
    ctrl.x = p.x - 0.8;
    ctrl.y = p.y;
    return true;
  });
  await page.keyboard.press('f');
  check(
    taken && (await page.evaluate(() => ctrl.inv.some(e => e.id === 'iron_sword') && pickups.length === 1)),
    'F picks the nearest item up'
  );
  // held instead of tapped: it follows the cursor, and falls where it is let go
  const carry = () =>
    page.evaluate(() => {
      const p = pickups[0];
      floorSteps(40);
      const s = toScreenZ(p.x, p.y, p.z);
      return { n: pickups.length, off: Math.hypot(s.x - mouse.sx, s.y - mouse.sy), z: p.z, x: p.x, y: p.y };
    });
  const spot = (dx, dy, z) =>
    page.evaluate(([dx, dy, z]) => Object.values(toScreenZ(ctrl.x + dx, ctrl.y + dy, z)).slice(0, 2), [dx, dy, z]);
  await page.evaluate(() => {
    pickups = [];
    ctrl.x = 20;
    ctrl.y = 14;
    floorSteps(90);
    addFloorItem('health_potion', 20.8, 14, 0, 0, 0, 0, true);
  });
  await page.mouse.move(...(await spot(0.8, 0, 0)));
  await page.keyboard.down('f');
  await carry();
  await page.mouse.move(...(await spot(0, 1.3, 0.7)));
  const up = await carry();
  check(up.n === 1 && up.off < 12 && up.z > 0.5, 'holding F lifts an item to the cursor ' + JSON.stringify(up));
  await page.keyboard.up('f');
  const down = await carry();
  check(
    down.n === 1 && down.z === 0 && Math.hypot(down.x - up.x, down.y - up.y) < 0.6,
    'letting go puts it down there'
  );
  await page.mouse.move(...(await spot(0, 1.3, 0)));
  await page.keyboard.down('f');
  await carry();
  await page.mouse.move(...(await spot(6, 0, 0)));
  await carry();
  await page.mouse.down();
  const thrown = await carry();
  await page.mouse.up();
  await page.keyboard.up('f');
  check(thrown.x > 22.5, 'a click while holding throws it ' + JSON.stringify(thrown));
  // with the satchel open the mouse button carries it, into the panel too
  await page.evaluate(() => {
    Object.assign(pickups[0], { x: 21.2, y: 14, z: 0, vx: 0, vy: 0, vz: 0 });
    invOpen = true;
    floorSteps(5);
  });
  await page.mouse.move(...(await spot(1.2, 0, 0)));
  await page.mouse.down();
  await page.mouse.move(...(await spot(1.2, 1, 0.7)));
  const lifted = await carry();
  await page.mouse.move(...(await cell('iron_sword')));
  await carry();
  await page.mouse.up();
  const stowed = await page.evaluate(() => {
    invOpen = false;
    return !pickups.length && !held && ctrl.inv.some(e => e.id === 'health_potion');
  });
  check(lifted.z > 0.5 && stowed, 'the mouse lifts it too, and letting go over the satchel puts it in');
  // held by the pommel, a sword swings round to trail behind the cursor; held by the middle it keeps its angle
  const swing = async end => {
    const from = await page.evaluate(end => {
      pickups = [];
      const p = addFloorItem('iron_sword', 21, 14, 0, 0, 0, 0, true);
      p.a = 0;
      floorSteps(5);
      const s = toScreenZ(p.x, p.y, 0);
      return [s.x + end, s.y];
    }, end);
    await page.mouse.move(...from);
    await page.keyboard.down('f');
    await carry();
    for (let i = 1; i <= 5; i++) {
      await page.mouse.move(from[0], from[1] - 16 * i);
      await page.evaluate(() => floorSteps(6));
    }
    await carry();
    const a = await page.evaluate(() => pickups[0].a);
    await page.keyboard.up('f');
    await carry();
    return a;
  };
  const byEnd = await swing(-24),
    byMiddle = await swing(0);
  check(byEnd > 0.6 && Math.abs(byMiddle) < 0.1, 'it turns on the point it was taken by ' + [byEnd, byMiddle]);
  const kicked = await page.evaluate(() => {
    pickups = [];
    ctrl.x = 20;
    ctrl.y = 14;
    const run = (body, x) => {
      const p = addFloorItem('health_potion', x + 0.6, 14, 0, 0, 0, 0, true);
      floorSteps(40);
      const still = p.x === x + 0.6 && p.rest;
      for (let i = 0; i < 20; i++) {
        moveBody(body, 0.05, 0);
        floorSteps(1);
      }
      floorSteps(60);
      return still && p.rest && p.x > x + 1;
    };
    const player = run(ctrl, 20);
    WT_DEV.spawn('orc', 1);
    WT_DEV.freeze(true);
    const e = ents[0];
    e.x = 30;
    e.y = 14;
    const enemy = run(e, 30);
    ents = [];
    return { player, enemy };
  });
  check(kicked.player, 'walking into an item kicks it along');
  check(kicked.enemy, 'enemies kick items too');
  const edges = await page.evaluate(() => {
    pickups = [];
    if (!elev) elev = new Float32Array(MW * MH);
    for (let y = 4; y < 8; y++) for (let x = 30; x < 34; x++) elev[y * MW + x] = 2;
    const cusp = addFloorItem('iron_sword', 33.93, 6.5, 2, 0, 0, 0, true),
      safe = addFloorItem('iron_sword', 32.5, 6.5, 2, 0, 0, 0, true),
      thrown = addFloorItem('health_potion', 29.2, 6.5, 0.4, 4, 0, 1, true),
      wall = addFloorItem('bread', 2, 6.5, 0.4, -4.5, 0, 1, true);
    floorSteps(150);
    return { cusp: [cusp.x, cusp.z], safe: [safe.x, safe.z], thrown: [thrown.x, thrown.z], wall: wall.x, rest: pickups.every(p => p.rest) }; // prettier-ignore
  });
  check(edges.cusp[1] === 0 && edges.cusp[0] > 34, 'an item on the cusp of an edge tips over and falls');
  check(edges.safe[1] === 2 && edges.safe[0] === 32.5, 'an item well on the ledge stays');
  check(edges.thrown[0] < 30 && edges.wall > 1, 'cliffs and walls stop a thrown item');
  check(edges.rest, 'everything comes to rest: ' + JSON.stringify(edges));
  // all kinds at once, and what 200 of them cost
  const cost = await page.evaluate(() => {
    pickups = [];
    const time = f => {
      const t = performance.now();
      for (let i = 0; i < 300; i++) f();
      return (performance.now() - t) / 300;
    };
    const ids = Object.keys(IT);
    for (let i = 0; i < 200; i++) addFloorItem(ids[i % ids.length], ctrl.x - 5 + (i % 20) * 0.5, ctrl.y - 5 + Math.floor(i / 20), 0, 0, 0, 0, true); // prettier-ignore
    const moving = time(() => pickups.forEach(p => ((p.rest = false), (p.awake = 0), tickFloorItem(p, 1e-6))));
    floorSteps(60);
    const lying = time(() => updatePickups(1e-6));
    render();
    return { moving, lying, n: pickups.length };
  });
  console.log('200 floor items, ms a frame: lying ' + cost.lying.toFixed(3) + ', all moving ' + cost.moving.toFixed(3));
  check(cost.n === 200 && cost.lying < 1, '200 items at rest cost under a millisecond');
  if (shots) await page.screenshot({ path: shots + '/floor-items.png' });
  await page.close();
};
