// Phones and tablets: the move stick, the aim-and-attack pad and the action buttons, plus the page's size, the "turn
// your phone" screen and playing without internet.
//
// How it holds together:
// - Every control ends in the same key and mouse events a keyboard and mouse send, at the bound keys, so the game and
//   the bug recorder need no second way in. Only the move stick has its own event (`movestick`), because it has angles.
// - The cursor still exists. touchAim() puts it where the thumb points, on the nearest enemy, or ahead of your steps.
// - In play a finger on the world is a cursor: hold to look there, tap to attack there. In panels a tap is a click, a
//   drag moves an item or scrolls, and holding still is a right click.
// - Names here start with `touch`, which keeps them out of bug files.

const TOUCH_TAP = 14; // pixels a finger may slip and still tap
const TOUCH_HOLD = 420; // ms of holding still that count as a right click

const touchRoot = el('div', { id: 'touch', hidden: true });
const touchTurn = el('div', { id: 'touchTurn', role: 'status' }, 'Turn your phone sideways to play');
document.body.append(touchRoot, touchTurn);
const touchProbe = el('div', { id: 'touchProbe' }); // its padding is the room the phone's camera takes
document.body.append(touchProbe);

// ---------- sending input ----------
const touchHeld = new Map(); // key -> code, for keys a finger holds
function touchKey(key, down) {
  if (!key || down === touchHeld.has(key)) return;
  if (down) touchHeld.set(key, 'Touch-' + key);
  else touchHeld.delete(key);
  if (key === 'mouse2') return touchMouse(down ? 'mousedown' : 'mouseup', { button: 2, aimed: true });
  const init = { key, code: 'Touch-' + key, bubbles: true, cancelable: true };
  document.body.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', init));
}
function touchPress(key) {
  touchKey(key, true);
  touchKey(key, false);
}
function touchMouse(type, { x = mouse.sx, y = mouse.sy, button = 0, aimed = false } = {}) {
  const e = new MouseEvent(type, { clientX: x, clientY: y, button, bubbles: true, cancelable: true });
  cv.dispatchEvent(Object.assign(e, { aimed }));
}
function touchPoint(x, y) {
  if (Math.abs(x - mouse.sx) + Math.abs(y - mouse.sy) >= 1) touchMouse('mousemove', { x, y });
}
function touchStick(x, y) {
  if (x === moveStick.x && y === moveStick.y) return;
  dispatchEvent(Object.assign(new Event('movestick'), { stickX: x, stickY: y }));
}
/** Things to do some frames from now: panels find what is under the cursor while they update and draw. */
let touchLater = [];
const touchSoon = (f, frames = 2) => touchLater.push({ f, frames });
/** A click at a spot, after the panel has seen the cursor there. */
function touchClick(x, y, button = 0) {
  touchPoint(x, y);
  touchSoon(() => {
    touchPoint(x, y);
    touchMouse('mousedown', { button });
    touchMouse('mouseup', { button });
  });
}

// ---------- what is on screen ----------
/** What the fingers are for right now. */
function touchMode() {
  if (!touchOn || editOn || devView || !ctrl) return '';
  if (state === 'dead') return 'dead';
  if (state !== 'play' || settingsOpen()) return '';
  if (dialogue || cutscene) return 'dialogue';
  if (command) return 'command';
  if (spectating()) return 'watch';
  if (skillsOpen || memOpen || prayerBook || orderMenu || radial || waveShop) return 'panel';
  if (invOpen) return 'pack';
  if (book) return 'book';
  if (burst) return 'burst';
  return buildOn ? 'build' : 'play';
}
/** What the attack pad does with what is in hand. */
function touchWeapon() {
  if (ctrl.hand === 'spell') return 'spell';
  if (ctrl.hand === 'instrument') return 'play';
  if (ctrl.hand === 'heal') return 'heal';
  const shape = weapon(ctrl).shape;
  if (shape === 'bow') return 'bow';
  if (shape === 'crossbow') return 'crossbow';
  if (shape === 'musket' && !ctrl.bayonetFixed && !ctrl.bayonetAction) return 'musket';
  return 'melee';
}

// ---------- aiming ----------
const touchEye = () => {
  const p = toScreenZ(ctrl.x, ctrl.y, ctrl.z || 0);
  return { x: p.x, y: p.y - 14 * ZS };
};
/** The enemy the attack goes for when the thumb gives no direction. */
function touchFoe(reach) {
  let best = null,
    bd = reach;
  for (const e of ents) {
    const i = Math.floor(e.y) * MW + Math.floor(e.x);
    // sense: what the party knows of behind your back, as companions do
    if (e.hp <= 0 || !(vis[i] || sense[i])) continue;
    const d = dist(e, ctrl),
      p = toScreenZ(e.x, e.y, e.z || 0);
    if (d < bd && p.x > 0 && p.x < VW && p.y > 0 && p.y < VH) {
      bd = d;
      best = e;
    }
  }
  return best;
}
/** The friend a healing hand goes for: whoever is hurt most, close enough to reach. */
function touchHurt() {
  const hurt = party.filter(m => m.hp > 0 && m.hp < m.maxhp && dist(m, ctrl) < 9);
  return hurt.sort((a, b) => a.hp / a.maxhp - b.hp / b.maxhp)[0] || ctrl;
}
/** The attack in progress. tap: where a finger tapped the world. steps: what is left to do once the button is up. */
let touchAttack = /** @type {any} */ (null),
  touchFaceUntil = 0, // keep facing the last target until then, so walking on does not turn you away at once
  touchLook = /** @type {any} */ (null); // a finger resting on the world
function touchAim(now) {
  const eye = touchEye(),
    A = touchAttack,
    drag = A && A.dx !== undefined ? A : touchCast && touchCast.dx !== undefined ? touchCast : null;
  let x, y;
  if (A && A.tap) ({ x, y } = A.tap);
  else if (drag) {
    // the pad's edge is as far as the eye can see, so a spell lands where the thumb says
    const k = Math.min(1, Math.hypot(drag.dx, drag.dy)),
      far = 70 + k * (Math.min(VW, VH) * 0.62 - 70),
      a = Math.atan2(drag.dy, drag.dx);
    x = eye.x + Math.cos(a) * far * 1.25;
    y = eye.y + Math.sin(a) * far;
  } else if (touchLook) ({ x, y } = touchLook);
  else {
    const kind = A ? A.kind : touchWeapon(),
      wants = A || touchCast || ctrl.blocking || keys[KB.block] || now < touchFaceUntil,
      melee = kind === 'melee' || kind === 'heal',
      healing = kind === 'spell' && ctrl.spell === 'heal',
      at = !wants ? null : healing ? touchHurt() : touchFoe(melee ? 5 : 15);
    if (at) {
      const p = toScreenZ(at.x, at.y, at.z || 0);
      // the feet: shots go toward the ground under the cursor
      x = p.x;
      y = p.y - 2;
    } else if (moveStick.x || moveStick.y) {
      x = eye.x + moveStick.x * 170;
      y = eye.y + moveStick.y * 170;
    } else if (wants) {
      // nobody there: straight ahead
      const p = toScreenZ(ctrl.x + Math.cos(ctrl.face) * 4, ctrl.y + Math.sin(ctrl.face) * 4, ctrl.z || 0);
      ({ x, y } = p);
    } else return;
  }
  touchPoint(clamp(x, 4, VW - 4), clamp(y, 4, VH - 4));
}
const touchFacing = () =>
  Math.hypot(mouse.x - ctrl.x, mouse.y - ctrl.y) < 0.3 ||
  Math.abs(angDiff(Math.atan2(mouse.y - ctrl.y, mouse.x - ctrl.x), ctrl.face)) < 0.4;
const touchLmb = down => touchMouse(down ? 'mousedown' : 'mouseup', { aimed: true });
const touchRmb = down => touchMouse(down ? 'mousedown' : 'mouseup', { button: 2, aimed: true });
function touchAttackStart(tap = null) {
  if (touchAttack) touchAttackDrop();
  touchAttack = { kind: touchWeapon(), tap, up: !!tap, at: performance.now(), pressed: false };
}
/** Stop without attacking. */
function touchAttackDrop() {
  const A = touchAttack;
  touchAttack = null;
  if (!A || !A.pressed || !ctrl) return;
  if (A.kind === 'spell') touchRmb(true);
  touchRmb(false);
  if (A.kind !== 'bow' && A.kind !== 'musket' && A.kind !== 'crossbow') touchLmb(false);
}
function touchAttackStep(now) {
  const A = touchAttack;
  if (!A) return;
  if (A.kind !== touchWeapon()) return touchAttackDrop();
  const drawn = A.kind === 'bow' || A.kind === 'musket' || A.kind === 'crossbow';
  if (!A.pressed) {
    // one frame for the cursor to arrive, then a moment to turn: a swing keeps the direction it started in
    if (now - A.at < 20 || (A.kind !== 'spell' && A.kind !== 'play' && !touchFacing() && now - A.at < 260)) return;
    A.pressed = true;
    A.since = now;
    if (drawn) touchRmb(true);
    else touchLmb(true);
    return;
  }
  if (!A.up) return;
  // a quick tap still draws the bow fully and shoulders the musket
  if (A.kind === 'bow' && ctrl.bowDrawing && ctrl.bowDraw < BOW_DRAW.fullDraw + 0.05) return;
  if (A.kind === 'musket' && now - A.since < 350) return;
  if (A.kind === 'crossbow' && A.up && now - A.since < 180 && crossbowReady(ctrl)) {
    touchLmb(true);
    touchLmb(false);
    touchAttack = null;
    return;
  }
  if (A.kind !== 'bow' && A.kind !== 'musket' && A.kind !== 'crossbow' && now - A.since < 40) return;
  const volley = isMageMusketeer(ctrl) && runesOf(ctrl) && runesOf(ctrl).list.includes('volley');
  if (A.kind === 'musket' && !A.held && (volley || (isMageMusketeer(ctrl) && !ctrl.crouch && musketReady(ctrl)))) {
    A.held = now; // on their feet, and for a volley, the trigger has to be held
    touchLmb(true);
    return;
  }
  if (A.held && now - A.held < (ctrl.crouch ? 60 : RUNES.stand.hold * 1000 + 150)) return;
  if (A.held && volleyLeft(ctrl) && now - A.held < 4000) return;
  if (drawn && !A.held) touchLmb(true);
  touchLmb(false);
  if (drawn) touchRmb(false);
  touchFaceUntil = now + 600;
  touchAttack = null;
}

// ---------- the controls ----------
/** @type {Record<string, { node: HTMLElement, label: HTMLElement }>} */
const touchButtons = {};
const touchFingers = new Set(); // { node, up } for every button being pressed
/** A button. down and up run as the finger lands and lifts; move gets how far it dragged, in button radii. */
function touchButton(id, parent, { down, up, move, drop } = /** @type {any} */ ({})) {
  const label = el('span', {}),
    node = el('div', { id: 't-' + id, class: 'tb', role: 'button' }, label);
  let finger = null;
  const end = (e, cancelled) => {
    if (!finger || (e && e.pointerId !== finger.id)) return;
    const f = finger;
    finger = null;
    touchFingers.delete(f);
    node.classList.remove('down');
    if (cancelled && drop) drop();
    else if (up) up(f);
  };
  node.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (finger) return;
    finger = { id: e.pointerId, x: pageX(e), y: pageY(e), node, end: () => end(null, true) };
    touchFingers.add(finger);
    node.classList.add('down');
    if (down) down(finger);
  });
  node.addEventListener('pointermove', e => {
    if (!finger || e.pointerId !== finger.id || !move) return;
    const r = node.offsetWidth / 2;
    finger.dx = (pageX(e) - finger.x) / r;
    finger.dy = (pageY(e) - finger.y) / r;
    move(finger);
  });
  node.addEventListener('pointerup', e => end(e, false));
  node.addEventListener('pointercancel', e => end(e, true));
  parent.append(node);
  touchButtons[id] = { node, label };
  return node;
}
/** Hold the key for as long as the finger stays. */
const touchHoldKey = action => ({ down: () => touchKey(KB[action], true), up: () => touchKey(KB[action], false) });
const touchTapKey = action => ({ up: () => touchPress(KB[action]) });

const touchPads = el('div', { id: 'touchPads' });
const touchStickBase = el('div', { id: 'touchStick' }, el('i', {}));
const touchBar = el('div', { id: 'touchBar' });
const touchMenu = el('div', { id: 'touchMenu', hidden: true });
touchRoot.append(touchPads, touchBar, touchMenu);
touchPads.append(touchStickBase);

touchButton('attack', touchPads, {
  down: () => {
    touchAttackStart();
  },
  move: f => {
    const far = Math.hypot(f.dx, f.dy);
    if (touchAttack && !touchAttack.up && (far > 0.22 || touchAttack.dx !== undefined)) {
      Object.assign(touchAttack, { dx: f.dx, dy: f.dy });
      const ld = crossbowLoad(ctrl);
      if (ld?.active) {
        const r = touchButtons.attack.node.offsetWidth / 2 || 48;
        tickCrossbowGesture(ctrl, ld, f.dx * r * 0.9, f.dy * r * 0.9);
      }
    }
  },
  up: () => touchAttack && (touchAttack.up = true),
  drop: touchAttackDrop,
});
/** The ability and glyph buttons aim like the attack pad: the key goes down where the thumb points on letting go. */
let touchCast = /** @type {any} */ (null);
const touchCastKey = action => ({
  down: () => (touchCast = {}),
  move: f => Math.hypot(f.dx, f.dy) > 0.5 && touchCast && Object.assign(touchCast, { dx: f.dx / 2, dy: f.dy / 2 }),
  up: () => {
    const cast = touchCast;
    touchSoon(() => {
      if (touchCast === cast) touchCast = null;
      touchKey(KB[action], true);
      // the glyph page stays open while its key is held; everything else is a press
      if (!book) touchKey(KB[action], false);
    });
  },
  drop: () => (touchCast = null),
});
/** What the ability button says: the class ability in use, and how long until it is ready. */
function touchAbilityWord(own) {
  const id = own.includes(ctrl.activeAbility) ? ctrl.activeAbility : own[0],
    cd = (ctrl.abilityCd && ctrl.abilityCd[id]) || 0;
  return ABILITY_NAME[id].split(' ').pop() + (cd > 0 ? ' ' + Math.ceil(cd) : '');
}
touchButton('ability', touchPads, touchCastKey('ability'));
touchButton('path', touchPads, touchCastKey('pathAbility'));
touchButton('ultimate', touchPads, touchCastKey('ultimate'));
touchButton('execution', touchPads, touchCastKey('execution'));
touchButton('guard', touchPads, touchHoldKey('block'));
touchButton('jump', touchPads, touchHoldKey('jump'));
/** A Mage Musketeer shoots crouched, and one thumb can't hold Crouch and shoot: for them it stays until tapped again. */
const touchDucks = () => isMageMusketeer(ctrl) && holdingMusket(ctrl);
let touchDucked = false;
function touchDuck(on) {
  touchDucked = on;
  touchKey(KB.slide, on);
  if (on) touchRun = false;
}
touchButton('crouch', touchPads, {
  down: () => (touchDucks() ? touchDuck(!touchDucked) : touchKey(KB.slide, true)),
  up: () => touchDucked || touchKey(KB.slide, false),
});
touchButton('use', touchPads, touchHoldKey('interact'));
/** The Sprint button turns running on and off. The key is only held while the stick moves you. */
let touchRun = false;
touchButton('sprint', touchPads, {
  up: () => {
    touchRun = !touchRun;
    if (touchRun && touchDucked) touchDuck(false);
  },
});
/** The reload key of the next step, so one button loads the musket. */
function touchLoadKey() {
  if (holdingCrossbow(ctrl) && !crossbowReady(ctrl)) return KB.reloadA;
  const ld = musketLoad(ctrl);
  if (!ld) return '';
  if (ld.foul || (ld.charge !== 'ok' && ld.step >= MUSKET_STEPS.length)) return KB.dumpCharge;
  const step = MUSKET_STEPS[ld.step + (ld.act && ld.act !== 'pan' ? 1 : 0)];
  return step ? KB[step.key] : '';
}
let touchLoading = '';
touchButton('load', touchPads, {
  down: () => {
    if (holdingCrossbow(ctrl) && !crossbowReady(ctrl)) {
      touchLoading = 'crossbow';
      crossbowKey(KB.reloadA);
      return;
    }
    touchKey((touchLoading = touchLoadKey()), true);
  },
  up: () => {
    if (touchLoading === 'crossbow') {
      const ld = crossbowLoad(ctrl);
      if (ld?.active) crossbowPointer(ld.lastDx || 0, ld.lastDy || 0);
      touchLoading = '';
      return;
    }
    touchKey(touchLoading, false);
  },
  drop: () => {
    if (touchLoading === 'crossbow') return (touchLoading = '');
    touchKey(touchLoading, false);
  },
  move: f => {
    const ld = crossbowLoad(ctrl);
    if (!ld?.active) return;
    const r = touchButtons.attack.node.offsetWidth / 2 || 48;
    tickCrossbowGesture(ctrl, ld, f.dx * r * 0.9, f.dy * r * 0.9);
    ld.lastDx = f.dx * r * 0.9;
    ld.lastDy = f.dy * r * 0.9;
  },
});
for (const r of RUNE_LIST) {
  const node = touchButton('rune-' + r.id, touchPads, touchTapKey(r.key));
  node.classList.add('rune');
  node.style.setProperty('--c', r.col);
}
touchButton('bayonet', touchPads, touchTapKey('bayonet'));
touchButton('cancel', touchPads, { down: touchAttackDrop });

touchButton('pack', touchBar, touchTapKey('inventory'));
touchButton('menu', touchBar, { up: () => touchMenuOpen(touchMenu.hidden) });
touchButton('close', touchBar, {
  up: () => {
    if (book) {
      // let go of the glyph key after the page is gone, so nothing is cast
      closeBook(false);
      return touchKey(KB.ultimate, false);
    }
    touchPress(buildOn && !dialogue && !invOpen ? KB.build : command ? KB.command : KB.settings);
  },
});
touchButton('rotate', touchBar, touchTapKey('rotate'));
touchButton('take', touchBar, { up: () => touchTake() });
touchButton('switch', touchBar, touchTapKey('switchChar'));
touchButton('cast', touchBar, { up: () => touchKey(KB.ultimate, false) });
touchButton('page', touchBar, { up: () => touchMouse('mousedown', { button: 2 }) });
touchButton('place', touchBar, { up: () => touchBuild(0) });
touchButton('remove', touchBar, { up: () => touchBuild(2) });
touchButton('material', touchBar, touchTapKey('buildMaterial'));
touchButton('all', touchBar, { up: () => touchPress('e') });
touchButton('release', touchBar, { up: () => touchPress('r') });
touchButton('cutskip', touchBar, {
  down: () => (keys.escape = true),
  up: () => (keys.escape = false),
});
/** Place or remove the line a finger has drawn, or the tile it last touched. */
const touchBuild = button => {
  if (button === 2) {
    if (buildLine) buildLine.remove = true;
    removeForts();
  } else placeForts();
};

// ---------- the menu: everything that needs no thumb in a fight ----------
/** @type {[string, () => string | false, () => void][]} */
const TOUCH_MENU = [
  ['skills', () => 'Levels' + (unspentPoints(ctrl) ? '  +' + unspentPoints(ctrl) : ''), () => touchPress(KB.skills)],
  ['light', () => (ctrl.lamp ? 'Light off' : 'Light on'), () => touchPress(KB.light)],
  ['quests', () => !!story && 'Quests', () => touchPress(KB.quests)],
  ['worldMap', () => !!story && 'World map', () => touchPress(KB.worldMap)],
  ['manage', () => localMapHere() && (depth === 0 ? 'Village' : 'Local map'), () => touchPress(KB.manage)],
  ['command', () => !!story && commandHere() && 'Command', () => touchPress(KB.command)],
  [
    'nextWave',
    () => {
      if (!wavesMode()) return false;
      const g = typeof waveSkipGate === 'function' ? waveSkipGate() : { ok: true, reason: '' };
      const base = wphase === 'build' ? 'Next wave' : 'Skip wave';
      return g.ok ? base + ' (hold)' : base + ' — ' + g.reason;
    },
    null,
  ],
  ['orders', () => party.some(orderable) && 'Party orders', () => touchOrders()],
  ['scores', () => (scoresOpen ? 'Hide leaderboard' : 'Leaderboard'), () => touchPress(KB.scores)],
  ['switchChar', () => party.some(m => m !== ctrl && canControl(m)) && 'Switch character', () => touchPress(KB.switchChar)],
  ['build', () => canBuild() && 'Build', () => touchPress(KB.build)],
  ['bandage', () => 'Bandage  ×' + ctrl.inv.filter(e => e.id === 'bandage').length, () => touchPress(KB.bandage)],
  ['plant', () => res.seeds > 0 && 'Plant seed', () => touchPress(KB.plant)],
  ['dump', () => holdingMusket(ctrl) && !!musketLoad(ctrl) && 'Dump charge', () => touchPress(KB.dumpCharge)],
  ['full', () => touchCanFill() && (document.fullscreenElement ? 'Leave full screen' : 'Full screen'), () => touchFill(!document.fullscreenElement)],
  ['settings', () => 'Settings', () => openSettings()],
]; // prettier-ignore
function touchMenuOpen(open) {
  touchMenu.hidden = !open;
  if (!open) return;
  touchMenu.replaceChildren();
  for (const [id, name, act] of TOUCH_MENU) {
    const text = name();
    if (!text) continue;
    const skipHold = id === 'nextWave';
    touchButton(
      'menu-' + id,
      touchMenu,
      skipHold
        ? {
            down: () => {
              const g = waveSkipGate();
              if (g.ok) touchKey(KB.nextWave, true);
            },
            up: () => {
              touchMenuOpen(false);
              touchKey(KB.nextWave, false);
            },
            drop: () => touchKey(KB.nextWave, false),
          }
        : {
            up: () => {
              touchMenuOpen(false);
              act();
            },
          }
    );
    touchButtons['menu-' + id].label.textContent = text;
    if (skipHold) {
      const g = typeof waveSkipGate === 'function' ? waveSkipGate() : { ok: true };
      touchButtons['menu-' + id].node.classList.toggle('locked', !g.ok);
    }
  }
}

// ---------- fingers on the picture ----------
/** @type {Map<number, any>} */
const touchOnCanvas = new Map();
const touchZone = e => {
  const x = SET.touchSwap ? VW - pageX(e) : pageX(e);
  return x < VW * 0.36 && pageY(e) > VH * 0.3;
};
/** The satchel or container item under a spot, with what doing something with it means. */
function touchItemAt(x, y) {
  const L = invLayout();
  if (openProp) {
    const P = propLayout(L),
      h = gridHit(openProp, P.gx, P.gy, x, y);
    if (h && h !== 'empty') return openProp.d.shop ? { verb: 'BUY', button: 0 } : { verb: 'TAKE', button: 2 };
  }
  const hit = invHit(L, x, y);
  if (!hit) return null;
  if (hit.entry) {
    const type = IT[hit.entry.id].type;
    return { verb: ['weapon', 'light', 'armor', 'body'].includes(type) ? 'EQUIP' : 'USE', button: 2 };
  }
  return hit.slot && ctrl.eq[hit.slot] ? { verb: '', button: -1 } : null;
}
let touchPicked = /** @type {any} */ (null); // the item last tapped: { x, y, verb, button }
function touchTake() {
  const p = touchPicked;
  touchPicked = null;
  if (p) touchClick(p.x, p.y, p.button);
}
function touchDown(e) {
  if (!touchOn || e.pointerType === 'mouse') return;
  const mode = touchMode();
  if (!mode) return;
  touchMenuOpen(false);
  const x = pageX(e),
    y = pageY(e),
    f = { mode, x0: x, y0: y, x, y, at: performance.now(), still: 0, job: '' };
  touchOnCanvas.set(e.pointerId, f);
  if (mode === 'play' || mode === 'build' || mode === 'command' || mode === 'book') {
    const page = mode === 'book' && inBox(touchPageBox(), x, y);
    if (beltHit(x, y) < 0 && touchZone(e) && !page && ![...touchOnCanvas.values()].some(o => o.job === 'stick')) {
      f.job = 'stick';
      return;
    }
  }
  if (mode === 'play') {
    const belt = beltHit(x, y);
    if (belt === 3) {
      f.job = 'heal';
      touchKey(KB.healing, true);
      touchPoint(clamp(x, 130, VW - 130), y - 150);
    } else if (belt >= 0 || (touchDevBar(x, y) && !touchLook)) {
      f.job = 'hud';
      touchClick(x, y);
    } else if (!touchLook) {
      f.job = 'look';
      f.who = orderTargetAt(x, y); // looking there turns you, and they walk on
      touchLook = f;
    }
  } else if (mode === 'book' || mode === 'burst') {
    f.job = 'pen';
    touchPoint(x, y);
    touchMouse('mousedown', { x, y });
  } else {
    f.job = 'panel';
    // an item is picked up by dragging, so what is under the finger must not be clicked yet
    touchPoint(x, y);
  }
}
const touchDevBar = (x, y) => mode === 'devtest' && y < 58 && x > 200;
const touchPageBox = () => {
  const L = bookLayout();
  return { x: L.x, y: L.y, w: L.w, h: L.h + 30 };
};
function touchMove(e) {
  const f = touchOnCanvas.get(e.pointerId);
  if (!f) return;
  const px = f.x,
    py = f.y;
  f.x = pageX(e);
  f.y = pageY(e);
  if (Math.hypot(f.x - f.x0, f.y - f.y0) > TOUCH_TAP) f.moved = true;
  if (f.job === 'stick') return touchStickMove(f);
  if (f.job === 'pen') return touchPoint(f.x, f.y);
  if (f.job === 'heal') return void (healRad && touchPoint(f.x, f.y));
  if (f.job !== 'panel' || !f.moved || f.done) return;
  const others = [...touchOnCanvas.values()].filter(o => o !== f && o.job === 'panel');
  if (others.length === 1) {
    // two fingers: zoom what can be zoomed
    const o = others[0],
      was = Math.hypot(px - o.x, py - o.y),
      now = Math.hypot(f.x - o.x, f.y - o.y);
    f.zoom = o.zoom = (f.zoom || 0) + (was - now);
    if (Math.abs(f.zoom) > 24) {
      touchWheel(Math.sign(f.zoom) * 100);
      f.zoom = o.zoom = 0;
    }
    return;
  }
  if (skillsOpen) {
    f.drag = true;
    skillsScrollBy(py - f.y);
  } else if (dialogue && dialogue.kind === 'manage') {
    if (dialogue.closing) return;
    const k = manageView().k;
    dialogue.fx -= (f.x - px) / k;
    dialogue.fy -= (f.y - py) / k;
    clampManage();
  } else if (dialogue) {
    f.scroll = (f.scroll || 0) + f.y - py;
    if (Math.abs(f.scroll) > 22) {
      touchWheel(f.scroll > 0 ? -100 : 100);
      f.scroll = 0;
    }
  } else if (invOpen && !memOpen) {
    if (!f.drag) {
      f.drag = true;
      touchPicked = null;
      // a trader's goods can't be dragged off the shelf: tapping one offers to buy it
      const it = !held && touchItemAt(f.x0, f.y0);
      if (it && it.verb !== 'BUY') {
        touchPoint(f.x0, f.y0);
        touchMouse('mousedown');
        touchMouse('mouseup');
      }
    }
    touchPoint(f.x, f.y);
  } else {
    if (buildOn) {
      // the line starts where the finger came down and follows it
      const point = (x, y) => {
        const w = pickWorld(x, y);
        touchPoint(x, y);
        mouse.wx = w.x;
        mouse.wy = w.y;
      };
      if (!f.drag) {
        point(f.x0, f.y0);
        startLine(false);
      }
      f.drag = true;
      point(f.x, f.y);
    } else if (command && !f.drag) {
      f.drag = true;
      touchPoint(f.x0, f.y0);
      touchMouse('mousedown');
    }
    touchPoint(f.x, f.y);
  }
}
const touchWheel = deltaY =>
  dispatchEvent(new WheelEvent('wheel', { deltaY, clientX: mouse.sx, clientY: mouse.sy, cancelable: true }));
function touchUp(e) {
  const f = touchOnCanvas.get(e.pointerId);
  if (!f) return;
  touchOnCanvas.delete(e.pointerId);
  const now = performance.now(),
    cancelled = e.type === 'pointercancel',
    quick = !cancelled && !f.moved && now - f.at < 300;
  if (f.job === 'stick') {
    touchStickBase.classList.remove('on');
    touchStickBase.style.cssText = '';
    touchStick(0, 0);
  } else if (f.job === 'heal') touchKey(KB.healing, false);
  else if (f.job === 'look') {
    touchLook = null;
    if (quick && touchMode() === 'play') touchAttackStart({ x: f.x, y: f.y });
    else touchFaceUntil = 0;
  } else if (f.job === 'pen') touchMouse('mouseup', { x: f.x, y: f.y });
  else if (f.job === 'panel' && !cancelled && !f.done && touchMode() === f.mode) touchPanelTap(f);
}
/** The orders of the nearest companion; a tap on the name at the top goes on to the next. */
function touchOrders() {
  openOrders(party.filter(orderable).sort((a, b) => dist(a, ctrl) - dist(b, ctrl))[0], VW / 2 - 260, 80);
}
/** A finger left a panel. */
function touchPanelTap(f) {
  if (f.mode === 'build' && f.drag) {
    // leave the line there for the Place button
    if (buildLine) {
      plannedTiles();
      buildLine.held = true;
    }
    return;
  }
  if (f.drag) {
    if (skillsOpen) return;
    if (command) touchMouse('mouseup');
    else if (held) touchClick(f.x, f.y); // put the item down here
    return;
  }
  if (f.moved && (dialogue || f.zoom !== undefined)) return;
  if (f.mode === 'dead') return touchPress('r');
  if (f.mode === 'pack' && !held) {
    const it = touchItemAt(f.x, f.y);
    touchPicked = it && it.verb ? { x: f.x, y: f.y, ...it } : null;
    if (it) return; // shown, and the button offers what to do with it
    const L = invLayout(),
      P = openProp && propLayout(L),
      on = r => r && f.x >= r.x && f.x < r.x + r.pw && f.y >= r.y - 100 && f.y < r.y + r.ph;
    if (!on(L) && !on(P)) return; // the game behind the satchel
  }
  if (f.mode === 'build') {
    const { bw, bx, by } = buildPanel(),
      i = Math.floor((f.x - bx) / (bw + 8));
    if (f.y >= by && f.y < by + 58 && i >= 0 && i < buildPieces().length) touchPress(String(i + 1));
    else buildLine = null;
    return;
  }
  if (f.mode === 'command') {
    // on someone: pick them. Anywhere else: that is the order for whoever is picked
    const near = commandable().some(o => {
      const s = bodyScreen(o);
      return Math.hypot(s.x - f.x, s.y - f.y) < 34 * ZS;
    });
    return touchClick(f.x, f.y, near || !command.sel.size ? 0 : 2);
  }
  touchClick(f.x, f.y);
}
function touchStickMove(f) {
  const R = 62 * SET.touchSize,
    dx = f.x - f.x0,
    dy = f.y - f.y0,
    d = Math.hypot(dx, dy),
    k = d > R ? R / d : 1;
  touchStickBase.classList.add('on');
  touchStickBase.style.setProperty('--x', f.x0 + 'px');
  touchStickBase.style.setProperty('--y', f.y0 + 'px');
  touchStickBase.style.setProperty('--dx', dx * k + 'px');
  touchStickBase.style.setProperty('--dy', dy * k + 'px');
  if (d < R * 0.22) touchStick(0, 0);
  else touchStick(+(dx / d).toFixed(3), +(dy / d).toFixed(3));
}
cv.addEventListener('pointerdown', touchDown);
cv.addEventListener('pointermove', touchMove);
cv.addEventListener('pointerup', touchUp);
cv.addEventListener('pointercancel', touchUp);
// the browser would send its own mouse events after a touch, and iPhones would show the magnifier
for (const node of [cv, touchRoot])
  for (const type of ['touchstart', 'touchend'])
    node.addEventListener(type, e => touchOn && touchMode() && e.cancelable && e.preventDefault(), { passive: false });

// ---------- every frame ----------
let touchFrameAt = 0;
let touchWas = '';
/** Let go of everything: a panel opened, the game went to the background, or touch was turned off. */
function touchLetGo() {
  touchAttackDrop();
  touchCast = touchLook = null;
  touchDucked = false;
  for (const f of [...touchFingers]) f.end();
  for (const key of [...touchHeld.keys()]) touchKey(key, false);
}
function touchHide() {
  touchRoot.hidden = true;
}
/** Called by the main loop before each frame, so what the fingers do is recorded and played like keys are. */
function touchFrame() {
  if (!touchOn) return;
  const now = performance.now(),
    mode = touchMode(),
    // a slow frame counts for little: the finger may have left during it, and a tap must not turn into a hold
    still = Math.min(50, now - touchFrameAt);
  touchFrameAt = now;
  for (const f of touchOnCanvas.values()) f.still += still;
  if (mode !== touchWas) {
    touchWas = mode;
    touchRoot.hidden = !mode;
    touchRoot.dataset.mode = mode;
    touchMenuOpen(false);
    touchPicked = null;
    // the glyph key stays down while its page is open, and a held button carries on into it
    if (mode !== 'book' && mode !== 'burst') touchLetGo();
    if (mode !== 'play' && mode !== 'book' && mode !== 'command' && mode !== 'build') {
      touchStick(0, 0);
      touchStickBase.classList.remove('on');
      touchStickBase.style.cssText = '';
    }
  }
  // out of breath: back to a walk, so stamina is never kept at nothing
  if (touchRun && ctrl && ctrl.sta < 1) touchRun = false;
  touchKey(KB.sprint, touchRun && mode === 'play' && !!(moveStick.x || moveStick.y));
  for (const f of touchOnCanvas.values()) {
    // a finger resting on a companion lists their orders
    if (f.job === 'look' && !f.moved && !f.done && f.still > TOUCH_HOLD) {
      f.done = true;
      if (f.who) {
        touchLook = null;
        openOrders(f.who, f.x, f.y);
      }
    }
    if (f.job === 'panel' && !f.moved && !f.done && f.still > TOUCH_HOLD && f.mode !== 'dead' && !dialogue && !command) {
      f.done = true;
      if (f.mode !== 'pack' || !held) touchClick(f.x, f.y, f.mode === 'pack' && touchPicked?.verb === 'BUY' ? 0 : 2);
    }
  } // prettier-ignore
  if (mode === 'play') {
    if (touchDucked && !touchDucks()) touchDuck(false);
    touchAim(now);
    touchAttackStep(now);
  }
  const due = touchLater.filter(t => --t.frames <= 0);
  touchLater = touchLater.filter(t => t.frames > 0);
  if (mode) for (const t of due) t.f();
  if (mode && now - touchDrawn > 90) touchDraw(now);
}
let touchDrawn = 0,
  touchHp = 0;
/** Which buttons show, and what they say. */
function touchDraw(now) {
  touchDrawn = now;
  const show = (id, on, text) => {
    const b = touchButtons[id];
    if (b.node.hidden === !!on) b.node.hidden = !on;
    if (on && text !== undefined && b.label.textContent !== text) b.label.textContent = text;
  };
  const mode = touchWas,
    play = mode === 'play',
    kind = play ? touchWeapon() : '',
    magic = canOpenMagicRadial(ctrl),
    cool = id => (ctrl.abilityCd && ctrl.abilityCd[id]) || 0,
    late = pathCapstone(ctrl), // js/44-paths.js
    ability = late || activeAbility(ctrl),
    pathWait =
      ability === 'kickOff' && typeof rangerSkillData === 'function'
        ? rangerSkillData(ctrl).kickCd || 0
        : ability && cool(ability) > 0
          ? cool(ability)
          : 0,
    wait = pathWait > 0 ? ' ' + Math.ceil(pathWait) : '',
    classE = classAbilities(ctrl).length > 0,
    // the path key falls back to the class ability, which has its own button already
    pathAb = !!late || ABILITY_IDS.some(id => ctrl.abilities && ctrl.abilities[id]),
    heartOn = typeof hasRangerSkill === 'function' && rangerShortbow(ctrl) && hasRangerSkill(ctrl, 'heartseeker'),
    heartCd = heartOn && typeof rangerSkillData === 'function' ? rangerSkillData(ctrl).heartCd || 0 : 0;
  const spellNow = play && kind === 'spell' ? curSpell() : '',
    spellCd = spellNow ? spellCooldownLeft(ctrl, spellNow) : 0,
    specCds = magic && ctrl.slots ? ctrl.slots.filter(id => isSpecialSpell(id) && spellCooldownLeft(ctrl, id) > 0) : [],
    minSpecCd = specCds.length ? Math.min(...specCds.map(id => spellCooldownLeft(ctrl, id))) : 0;
  show(
    'attack',
    play,
    { bow: 'Shoot', crossbow: 'Shoot', musket: 'Shoot', spell: 'Cast', play: 'Play', heal: 'Heal', melee: 'Attack' }[
      kind
    ] +
      (kind === 'spell' && spellCd > 0 ? ' ' + Math.ceil(spellCd) : '') +
      (kind === 'musket' && isMageMusketeer(ctrl) && volleyLeft(ctrl) ? ' ×' + volleyLeft(ctrl) : '')
  );
  touchButtons.attack.node.classList.toggle('wait', kind === 'spell' && spellCd > 0);
  const drumming = kind === 'play' && instrumentOf(ctrl).kind === 'rhythm';
  show('guard', play && (canBlock(ctrl) || drumming), drumming ? 'Accent' + accentWait(ctrl) : 'Guard');
  show('jump', play, 'Jump');
  show('crouch', play, 'Crouch');
  touchButtons.crouch.node.classList.toggle('lit', touchDucked);
  show('use', play, 'Use');
  show('sprint', play, 'Sprint');
  touchButtons.sprint.node.classList.toggle('lit', touchRun);
  show(
    'ability',
    play && (magic || classE || isBard(ctrl)),
    magic
      ? 'Spells' + (minSpecCd > 0 ? ' ' + Math.ceil(minSpecCd) : '')
      : isBard(ctrl)
        ? 'Music'
        : classE
          ? touchAbilityWord(classAbilities(ctrl))
          : 'Ability' + wait
  );
  show('path', play && pathAb, ability ? (ABILITY_NAME[ability] || 'Skill').split(' ')[0] + wait : 'Skill' + wait);
  show(
    'ultimate',
    play && (magic || !!ctrl.c.glyphs || heartOn),
    ctrl.c.glyphs
      ? 'Glyph'
      : heartOn
        ? 'Heart' + (heartCd > 0 ? ' ' + Math.ceil(heartCd) : '')
        : ctrl.c.rite === 'nun'
          ? ctrl.pray
            ? 'Stop'
            : 'Pray'
          : ctrl.c.rite
            ? 'Divinity'
            : 'Ultimate' + wait
  );
  touchButtons.ultimate.node.classList.toggle('lit', !!ctrl.divinity || !!ctrl.pray);
  show(
    'execution',
    play && typeof isGalvanianKnight === 'function' && isGalvanianKnight(ctrl),
    typeof knightExecPick === 'function' && knightExecPick(ctrl) ? 'Execute' : 'Execute'
  );
  touchButtons.ability.node.classList.toggle('wait', magic && minSpecCd > 0);
  if (touchButtons.path) touchButtons.path.node.classList.toggle('wait', pathWait > 0);
  const xb = play && holdingCrossbow(ctrl) && !crossbowReady(ctrl),
    xld = xb && crossbowLoad(ctrl);
  const ld = play && holdingMusket(ctrl) && musketLoad(ctrl),
    step = ld && MUSKET_STEPS[ld.step];
  show(
    'load',
    !!ld || !!xb,
    xld
      ? 'Span'
      : !ld
        ? ''
        : ld.foul
          ? 'Dump'
          : step
            ? step.label + (step.id === 'pan' ? ' (hold)' : '')
            : ld.charge === 'ok'
              ? 'Load'
              : 'Dump'
  ); // prettier-ignore
  const gun = play && holdingMusket(ctrl);
  show('bayonet', gun && touchButtons.ultimate.node.hidden, 'Bayonet');
  touchButtons.bayonet.node.classList.toggle('lit', !!gun && !!ctrl.bayonetFixed);
  // the runes, while the musket is loaded; Cancel takes their place while you aim
  const inscribe = gun && isMageMusketeer(ctrl) && musketReady(ctrl) && !ctrl.bayonetFixed && !ctrl.bayonetAction && !touchAttack, // prettier-ignore
    runes = gun && runesOf(ctrl),
    room = !runes || runes.list.length < RUNES.max; // a full barrel needs no buttons
  for (const r of RUNE_LIST) {
    const busy = !!runes && runes.act === r.id,
      node = touchButtons['rune-' + r.id].node;
    show('rune-' + r.id, inscribe && room, r.name);
    node.classList.toggle('wait', !!runes && !busy && !!runes.act);
    node.style.setProperty('--p', busy ? Math.round(100 * clamp(1 - runes.t / runes.dur, 0, 1)) + '%' : '0%');
  }
  show(
    'cancel',
    !!touchAttack && touchAttack.pressed && !touchAttack.up && kind !== 'melee' && kind !== 'heal' && kind !== 'play',
    'Cancel'
  );
  // the bar
  const d = dialogue,
    closable = d && (['manage', 'quests', 'replies'].includes(d.kind) || (d.kind === 'board' && !d.locked) || d.log !== undefined); // prettier-ignore
  show('pack', play, 'Pack');
  show('menu', play, 'Menu' + (unspentPoints(ctrl) ? ' +' : ''));
  show('close', mode === 'panel' || mode === 'pack' || mode === 'build' || mode === 'command' || mode === 'book' || closable, mode === 'build' || mode === 'command' ? 'Done' : mode === 'book' ? 'Cancel' : 'Close'); // prettier-ignore
  show(
    'rotate',
    (mode === 'pack' && !!held) || (mode === 'build' && ['steps', 'piano'].includes(buildPieces()[buildKind])),
    'Rotate'
  );
  show('take', mode === 'pack' && !!touchPicked && !held, touchPicked ? touchPicked.verb : '');
  show('switch', mode === 'panel' && skillsOpen && party.some(m => m !== ctrl && canControl(m)), 'Next member');
  show('cast', mode === 'book', 'Cast');
  show('page', mode === 'book', !book || book.strokes.length || book.banked ? 'New page' : 'Burst glyph');
  show('place', mode === 'build', 'Place');
  show('remove', mode === 'build', 'Remove');
  show('material', mode === 'build', buildMat === 'wood' ? 'Wood' : 'With iron');
  show('all', mode === 'command', 'Select all');
  show('release', mode === 'command' && command && command.sel.size > 0, 'Release');
  const cutShow =
    typeof cutscene !== 'undefined' &&
    !!cutscene &&
    !(typeof cutscenePreviewMode !== 'undefined' && cutscenePreviewMode);
  const cutPct = typeof cutEscT !== 'undefined' ? Math.min(100, Math.round((cutEscT / 0.55) * 100)) : 0;
  show('cutskip', cutShow, cutPct > 10 ? 'Skip ' + cutPct + '%' : 'Hold: Skip');
  // a buzz when you are hit
  if (play && ctrl.hp < touchHp && navigator.vibrate) navigator.vibrate(25);
  touchHp = play ? ctrl.hp : 0;
}

// ---------- the page ----------
/** A field the keyboard is open for: the keyboard may cover half the page, which must not be laid out again for it. */
const touchTyping = () => {
  const n = /** @type {HTMLInputElement} */ (document.activeElement);
  return (
    !!n &&
    (n.tagName === 'TEXTAREA' || (n.tagName === 'INPUT' && !/^(range|checkbox|radio|button|file|color)$/.test(n.type)))
  );
};
/** Lay the page out for the window as it is now, and for the touch settings. */
function touchSetup() {
  touchOn = touchWanted();
  document.documentElement.classList.toggle('touch', touchOn);
  if (!(touchOn && touchTyping())) resize();
  touchRoot.style.setProperty('--k', String(SET.touchSize));
  touchRoot.classList.toggle('swap', !!SET.touchSwap);
  const room = getComputedStyle(touchProbe);
  touchSafe.l = touchOn ? parseFloat(room.paddingLeft) || 0 : 0;
  touchSafe.r = touchOn ? parseFloat(room.paddingRight) || 0 : 0;
  if (typeof mpChatApplyLayout === 'function') mpChatApplyLayout();
  if (!touchOn) {
    touchLetGo();
    touchStick(0, 0);
    touchRoot.hidden = true;
    touchWas = '';
  }
}
function touchTurned() {
  return touchOn && innerHeight > innerWidth;
}
addEventListener('resize', touchSetup);
/** iPhones reach a new size late and without saying so, after a turn or when Safari's bars come and go: keep looking. */
function touchWatch() {
  if (!touchOn || document.hidden || touchTyping()) return;
  if (windowSize() !== pageFor) touchSetup();
}
setInterval(touchWatch, 250);
addEventListener('pageshow', touchSetup);
addEventListener('focusout', () => {
  if (!touchOn) return;
  // the keyboard pushes the page up on an iPhone and can leave it there
  setTimeout(() => {
    if (touchTyping()) return;
    scrollTo(0, 0);
    touchWatch();
  }, 300);
});
// Safari lets two fingers zoom the page whatever the viewport tag says
for (const type of ['gesturestart', 'gesturechange'])
  document.addEventListener(type, e => touchOn && e.preventDefault(), { passive: false });
addEventListener('blur', touchLetGo);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) touchLetGo();
  else touchStayAwake();
});

const touchInstalled = () => matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || !!(/** @type {any} */ (navigator).standalone); // prettier-ignore
const touchCanFill = () => !touchInstalled() && !!document.documentElement.requestFullscreen;
/** Android can hide the browser's bars and hold the page sideways. iPhones do that from the Home Screen only. */
function touchFill(on) {
  if (!on) return void document.exitFullscreen().catch(() => {});
  document.documentElement
    .requestFullscreen({ navigationUI: 'hide' })
    .then(() => /** @type {any} */ (screen.orientation).lock('landscape'))
    .catch(() => {});
}
let touchWake = null;
/** Keep the screen on while playing. */
function touchStayAwake() {
  if (!touchOn || !navigator.wakeLock || state === 'menu' || (touchWake && !touchWake.released)) return;
  navigator.wakeLock.request('screen').then(
    lock => (touchWake = lock),
    () => {}
  );
}
for (const id of ['go', 'resume'])
  document.getElementById(id).addEventListener('click', () => {
    if (!touchOn || state === 'menu') return;
    if (touchCanFill() && !document.fullscreenElement) touchFill(true);
    touchStayAwake();
  });

// ---------- playing without internet ----------
/** sw.js keeps a copy of the whole game on the device. It only exists on the live site, where builds have an id. */
function touchOffline() {
  const note = document.getElementById('offlineNote'),
    say = text => {
      note.hidden = !touchOn || !text;
      note.textContent = text;
    },
    apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1), // prettier-ignore
    how = touchInstalled()
      ? ''
      : apple
        ? 'To play without internet: Share, Add to Home Screen, then open it from there once while online. '
        : '';
  if (WT_BUILD.startsWith('__') || !navigator.serviceWorker || !isSecureContext) return;
  say(how || 'Saving the game on this device…');
  navigator.serviceWorker
    .register('sw.js')
    .then(() => navigator.serviceWorker.ready)
    .then(() => {
      say(how || 'Saved on this device. It plays without internet.');
      // ask the browser not to clear the game and its saves when space runs low
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    })
    .catch(() => say(how));
}
touchSetup();
touchOffline();
