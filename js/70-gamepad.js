// A controller (any with the standard layout). Like the touch controls (js/60-touch.js), every button ends in the same
// key and mouse events a keyboard and mouse send, at the bound keys, so nothing in the game needs a second way in.
//
// In play: left stick walks, right stick aims, right trigger attacks, left trigger guards, A jumps, B crouches or
// slides, X interacts, Y uses the path ability, left bumper the class ability or spells, right bumper the ultimate,
// left stick press sprints, right stick press executes, View opens the satchel, Menu pauses, up on the D-pad opens
// the levels, left and right swap weapons, down takes the next member.
// On the levels screen: the D-pad or left stick picks, A takes, a bumper turns the page, B closes.

const PAD = { dead: 0.22, press: 0.4, reach: 190, repeat: 0.22 };
const PAD_PLAY = {
  0: 'jump',
  1: 'slide',
  2: 'interact',
  3: 'pathAbility',
  4: 'ability',
  5: 'ultimate',
  6: 'block',
  10: 'sprint',
  11: 'execution',
  8: 'inventory',
  12: 'skills',
};
const PAD_LEVELS = {
  0: 'Enter',
  4: 'Tab',
  5: 'Tab',
  12: 'ArrowUp',
  13: 'ArrowDown',
  14: 'ArrowLeft',
  15: 'ArrowRight',
};
const padWas = /** @type {boolean[]} */ ([]); // which buttons were down last frame
const padHeld = new Map(); // button -> the key it holds down
let padSeen = false; // a controller has been used: the cursor follows its stick
let padFire = false;
let padWalking = false;
let padStep = 0; // until the left stick picks again on the levels screen

function padKey(key, down) {
  if (key === 'mouse2') return padMouse(down ? 'mousedown' : 'mouseup', 2);
  const init = { key, code: 'Pad-' + key, bubbles: true, cancelable: true };
  document.body.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', init));
}
function padMouse(type, button = 0, x = mouse.sx, y = mouse.sy) {
  // `aimed`: a button press, not a click on whoever stands under the cursor
  const e = new MouseEvent(type, { clientX: x, clientY: y, button, bubbles: true, cancelable: true });
  cv.dispatchEvent(Object.assign(e, { aimed: true }));
}
const padStick = (x = 0, y = 0) => {
  const l = Math.hypot(x, y);
  return l < PAD.dead ? { x: 0, y: 0 } : { x: x / Math.max(1, l), y: y / Math.max(1, l) };
};
function padRelease() {
  for (const key of padHeld.values()) padKey(key, false);
  padHeld.clear();
  if (padFire) padMouse('mouseup');
  padFire = false;
  if (padWalking) Object.assign(moveStick, { x: 0, y: 0 });
  padWalking = false;
}
/** Read the controller. Called once per frame. */
function updateGamepad(dt) {
  const pad = navigator.getGamepads && [...navigator.getGamepads()].find(p => p && p.connected);
  if (!pad) {
    if (padSeen) padRelease();
    padSeen = false;
    return;
  }
  const down = i => !!pad.buttons[i] && (pad.buttons[i].pressed || pad.buttons[i].value > PAD.press),
    left = padStick(pad.axes[0], pad.axes[1]),
    right = padStick(pad.axes[2], pad.axes[3]),
    hit = i => down(i) && !padWas[i];
  if (pad.buttons.some((b, i) => down(i)) || left.x || left.y || right.x || right.y) padSeen = true;
  if (!padSeen) return;
  padStep = Math.max(0, padStep - dt);
  const inCut = state === 'play' && typeof cutscene !== 'undefined' && !!cutscene;
  if (hit(9) && !inCut) {
    padKey('Escape', true);
    padKey('Escape', false);
  }
  if (typeof codexIsOpen === 'function' && codexIsOpen()) padCodex(left, hit);
  else if (inCut) padCutscene(hit, down);
  else if (state === 'play' && skillsOpen) padLevels(left, hit);
  else if (state === 'play' && (radial || memOpen || prayerBookOpen())) padSpells(left, hit);
  else if (state === 'play' && !settingsOpen()) padPlay(left, right, down, hit);
  else padRelease();
  pad.buttons.forEach((b, i) => (padWas[i] = down(i)));
}
function padSpells(left, hit) {
  padRelease();
  const send = key => (prayerBook ? prayerBookInput(key) : memOpen ? spellListKey(key) : radialKey(key));
  // the bumper that opened a Nun's book begins the prayer
  if (prayerBook && hit(5)) return closePrayerBook(true);
  if (hit(0)) send('enter');
  if (hit(1)) send('escape');
  if (hit(2) && memOpen) send('delete');
  if (hit(12)) send('arrowup');
  if (hit(13)) send('arrowdown');
  if (hit(14)) send('arrowleft');
  if (hit(15)) send('arrowright');
  if (padStep || Math.max(Math.abs(left.x), Math.abs(left.y)) < 0.6) return;
  padStep = PAD.repeat;
  send(Math.abs(left.x) > Math.abs(left.y) ? (left.x > 0 ? 'arrowright' : 'arrowleft') : left.y > 0 ? 'arrowdown' : 'arrowup'); // prettier-ignore
}
let padCutSkip = false;
function padCutscene(hit, down) {
  padRelease();
  if (hit(0)) {
    padKey(' ', true);
    padKey(' ', false);
  }
  const wantSkip = down(9) || down(1);
  if (wantSkip !== padCutSkip) {
    padCutSkip = wantSkip;
    keys.escape = wantSkip;
  }
}
function padPlay(left, right, down, hit) {
  if (waveTipsShown() && hit(1)) skipWaveTips();
  if (left.x || left.y || padWalking) {
    Object.assign(moveStick, left);
    padWalking = !!(left.x || left.y);
  }
  if (ctrl) {
    const eye = toScreenZ(ctrl.x, ctrl.y, (ctrl.z || 0) + 0.5),
      aim = right.x || right.y ? right : left;
    // the cursor stays where the stick last put it, ahead of your steps otherwise
    if (aim.x || aim.y) padMouse('mousemove', 0, eye.x + aim.x * PAD.reach, eye.y + aim.y * PAD.reach);
  }
  for (const [i, action] of Object.entries(PAD_PLAY)) {
    const n = +i,
      key = KB[action];
    if (hit(n) && key) {
      padHeld.set(n, key);
      padKey(key, true);
    } else if (!down(n) && padHeld.has(n)) {
      padKey(padHeld.get(n), false);
      padHeld.delete(n);
    }
  }
  if (down(7) !== padFire) {
    padFire = down(7);
    padMouse(padFire ? 'mousedown' : 'mouseup');
  }
  for (const [i, action] of [
    [13, 'switchChar'],
    [14, 'mainWeapon'],
    [15, 'secondaryWeapon'],
  ])
    // prettier-ignore
    if (hit(i) && KB[action]) {
      padKey(KB[action], true);
      padKey(KB[action], false);
    }
}
function padCodex(left, hit) {
  padRelease();
  const press = key => {
    padKey(key, true);
    padKey(key, false);
  };
  for (const [i, key] of Object.entries(PAD_LEVELS)) if (hit(+i)) press(key);
  if (hit(1)) press('Escape');
  if (padStep || Math.max(Math.abs(left.x), Math.abs(left.y)) < 0.6) return;
  padStep = PAD.repeat;
  press(Math.abs(left.x) > Math.abs(left.y) ? (left.x > 0 ? 'ArrowRight' : 'ArrowLeft') : left.y > 0 ? 'ArrowDown' : 'ArrowUp'); // prettier-ignore
}
function padLevels(left, hit) {
  padRelease();
  const press = key => {
    padKey(key, true);
    padKey(key, false);
  };
  for (const [i, key] of Object.entries(PAD_LEVELS)) if (hit(+i)) press(key);
  if (hit(1)) press(KB.skills);
  if (hit(2) && typeof attackForSkill === 'function' && typeof codexPreviewOpen === 'function') {
    const a = attackForSkill(skillsTarget(skillLayout()));
    if (a) {
      skillsOpen = false;
      codexPreviewOpen(a);
    }
  }
  if (padStep || Math.max(Math.abs(left.x), Math.abs(left.y)) < 0.6) return;
  padStep = PAD.repeat;
  press(Math.abs(left.x) > Math.abs(left.y) ? (left.x > 0 ? 'ArrowRight' : 'ArrowLeft') : left.y > 0 ? 'ArrowDown' : 'ArrowUp'); // prettier-ignore
}
