// Editor: the stage of the Animations tab. The game's own character plays what is being edited (characterStudio in
// js/24-characters.js), with one timeline for combos, guard poses and held poses.
/** What plays now: its length in seconds and how to draw it. @type {{ len: number, draw(studio: any, cv: any): any, offset?(): number } | null} */
let scene = null;
const stage = { t: 0, playing: true, speed: 0.5, dir: 2, cid: 'knight', weapon: 'iron_sword', last: 0 };
/** @type {any} */
let studioNow = null;

/** The canvas with its controls. `weapon` says which weapons can be picked, null hides the choice. */
function stageEl({ weapon }) {
  const cv = el('canvas', { id: 'anStage', width: 1040, height: 420 });
  const play = el('button', { id: 'anPlay', className: 'go', title: 'Space' });
  const pick = (title, options, value, on) => {
    const s = el('select', { title });
    for (const [v, t] of options) s.add(new Option(t, v));
    s.value = String(value);
    s.onchange = () => on(s.value);
    s.setAttribute('aria-label', title);
    return s;
  };
  play.onclick = () => {
    stage.playing = !stage.playing;
    playLabel();
  };
  const bar = el(
    'div',
    { className: 'stageBar' },
    play,
    pick('Speed', [[1, 'Game speed'], [0.5, 'Half speed'], [0.25, 'Quarter speed'], [0.1, 'Tenth speed']], stage.speed, v => (stage.speed = +v)), // prettier-ignore
    pick('Seen from', [[2, 'Front'], [1, 'Front right'], [3, 'Front left'], [6, 'Back'], [7, 'Back right'], [5, 'Back left']], stage.dir, v => (stage.dir = +v)), // prettier-ignore
    pick('Class', Object.entries(data.classes).map(([id, c]) => [id, c.name]), stage.cid, v => (stage.cid = v)) // prettier-ignore
  );
  if (weapon) {
    const list = Object.keys(data.items).filter(id => data.items[id].type === 'weapon' && weapon(id));
    if (!list.includes(stage.weapon)) stage.weapon = list[0] || '';
    if (list.length) bar.append(pick('Weapon', list.map(id => [id, data.items[id].name]), stage.weapon, v => (stage.weapon = v))); // prettier-ignore
  }
  bar.append(lab('Show the game’s version', el('input', { type: 'checkbox', id: 'anOriginal' })));
  const box = el('div', { className: 'stage' }, cv, bar);
  if (!studioNow) {
    const wait = el('p', { className: 'stageWait', textContent: 'Loading the character…' });
    box.append(wait);
    withStudio().then(
      s => {
        studioNow = s;
        wait.remove();
      },
      e => (wait.textContent = e.message)
    );
  }
  setTimeout(playLabel);
  return box;
}
function playLabel() {
  const b = $('anPlay');
  if (b) b.textContent = stage.playing ? 'Pause' : 'Play';
}
/** Draw the character with what the scene adds, on a floor that slides by as the step carries it forward. */
function stageDraw(studio, cv, settings, gone = [0, 0]) {
  const res = studio.draw(
    cv,
    {
      dir: stage.dir,
      cid: stage.cid,
      action: 'idle',
      expression: 'auto',
      zoom: 'stage',
      primary: stage.weapon,
      secondary: '',
      hair: 'f_bob',
      color: 'auburn',
      ...settings,
    },
    1
  );
  const c = cv.getContext('2d'),
    { HW, HH } = studio.tile,
    face = ((stage.dir - 1) * Math.PI) / 4,
    // where the feet are on the tiles
    px = Math.cos(face) * gone[0] - Math.sin(face) * gone[1],
    py = Math.sin(face) * gone[0] + Math.cos(face) * gone[1],
    P = (x, y) => [cv.width / 2 + (x - px - (y - py)) * HW * res.zoom, res.feet + (x - px + (y - py)) * HH * res.zoom];
  c.save();
  c.globalCompositeOperation = 'destination-over';
  for (let x = Math.floor(px) - 3; x <= px + 3; x++)
    for (let y = Math.floor(py) - 3; y <= py + 3; y++) {
      const far = Math.hypot(x + 0.5 - px, y + 0.5 - py);
      if (far > 3) continue;
      c.fillStyle = (x + y) & 1 ? '#ffffff' : '#c9b8a4';
      c.globalAlpha = 0.09 * (1 - far / 3);
      c.beginPath();
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) c.lineTo(...P(x + u, y + v)); // prettier-ignore
      c.fill();
    }
  c.restore();
  return res;
}

/** @type {{ draw(): void } | null} */
let line = null;
/**
 * The timeline: bands for the phases, a marker per keyframe, the playhead. Drag a marker to move it in time, click
 * elsewhere to look at that moment. `marks` are extra draggable points: [time, label, move(t)].
 */
function timeline({ len, bands, keys, move, done, marks = () => [] }) {
  const cv = el('canvas', { id: 'anTl', width: 1040, height: 96 }),
    pad = 16,
    X = t => pad + (t / len()) * (cv.width - pad * 2),
    T = x => Math.max(0, Math.min(len(), ((x - pad) / (cv.width - pad * 2)) * len())),
    where = e => {
      const r = cv.getBoundingClientRect();
      return [((e.clientX - r.left) * cv.width) / r.width, ((e.clientY - r.top) * cv.height) / r.height];
    };
  /** @type {any} */
  let drag = null;
  cv.onpointerdown = e => {
    if (e.button) return;
    const [x, y] = where(e);
    cv.setPointerCapture(e.pointerId);
    const extra = marks().find(m => Math.abs(X(m[0]) - x) < 9 && y > 64),
      near = keys()
        .map((t, i) => [Math.abs(X(t) - x), i])
        .sort((a, b) => a[0] - b[0])[0];
    if (extra) drag = { mark: marks().indexOf(extra) };
    else if (near && near[0] < 12 && y > 26 && y <= 64) {
      drag = { key: near[1], x, moved: false };
      anKey = near[1];
    } else {
      drag = { scrub: true };
      stage.playing = false;
      stage.t = T(x) + (scene?.offset?.() || 0);
      playLabel();
    }
  };
  cv.onpointermove = e => {
    if (!drag) return;
    const [x] = where(e);
    if (drag.scrub) stage.t = T(x) + (scene?.offset?.() || 0);
    else if (drag.mark !== undefined) marks()[drag.mark][2](T(x));
    else if (drag.moved || Math.abs(x - drag.x) > 3) {
      drag.moved = true;
      move(drag.key, T(x));
    }
  };
  cv.onlostpointercapture = () => {
    const was = drag;
    drag = null;
    if (was && !was.scrub) done();
  };
  line = {
    draw() {
      const c = cv.getContext('2d'),
        h = 40,
        top = 22;
      c.clearRect(0, 0, cv.width, cv.height);
      c.font = '600 13px system-ui';
      bands().forEach(([a, b, text], i) => {
        c.fillStyle = ['#3a3431', '#6b3f2c', '#2c3438'][i % 3];
        c.fillRect(X(a), top, Math.max(1, X(b) - X(a) - 2), h);
        c.fillStyle = '#b9afa6';
        if (X(b) - X(a) > c.measureText(text).width) c.fillText(text, X(a) + 2, 15);
      });
      for (const [t, text] of marks()) {
        c.fillStyle = '#8fc3b5';
        c.fillRect(X(t) - 1, top, 2, h + 8);
        c.beginPath();
        c.moveTo(X(t), top + h + 2);
        c.lineTo(X(t) + 7, top + h + 14);
        c.lineTo(X(t) - 7, top + h + 14);
        c.fill();
        c.fillText(text, Math.min(X(t) + 11, cv.width - c.measureText(text).width - 4), top + h + 15);
      }
      keys().forEach((t, i) => {
        c.save();
        c.translate(X(t), top + h / 2);
        c.rotate(Math.PI / 4);
        c.fillStyle = i === anKey ? '#e59a6b' : '#ece7e1';
        c.fillRect(-7, -7, 14, 14);
        c.restore();
      });
      const at = stage.t - (scene?.offset?.() || 0);
      if (at >= 0 && at <= len()) {
        c.fillStyle = '#ffffff';
        c.fillRect(X(at) - 1, top - 5, 2, h + 10);
      }
    },
  };
  return cv;
}
/** Add and Delete for the selected keyframe. `add` returns the new one's place. */
function keyButtons(add, del, count, after) {
  const go = () => {
    after();
    anPanel();
  };
  return rowEl(
    el('b', { textContent: 'Keyframe ' + (Math.min(anKey, count - 1) + 1) + ' of ' + count }),
    el('button', {
      id: 'anAddKey',
      textContent: 'Add one at the playhead',
      disabled: count >= 24,
      onclick: () => {
        const i = add();
        if (i === null) return toast('There is already a keyframe there. Move the playhead inside the strike first.');
        anKey = i;
        go();
      },
    }),
    el('button', {
      className: 'quiet',
      textContent: 'Delete it',
      disabled: count < 2,
      onclick: () => {
        del();
        anKey = Math.max(0, anKey - 1);
        go();
      },
    })
  );
}
addEventListener('keydown', e => {
  const t = /** @type {HTMLElement} */ (e.target);
  if (e.key !== ' ' || $('anims').hidden || !$('anPlay') || /^(INPUT|SELECT|TEXTAREA|BUTTON|SUMMARY)$/.test(t.tagName))
    return;
  e.preventDefault();
  $('anPlay').click();
});
function stageLoop(now) {
  const dt = Math.min(0.1, (now - stage.last) / 1000);
  stage.last = now;
  if (!$('anims').hidden) {
    drawSpritePreview();
    const cv = $('anStage');
    if (cv && scene && studioNow) {
      if (stage.playing) stage.t += dt * stage.speed;
      if (stage.t >= scene.len) stage.t = stage.playing ? stage.t % scene.len : scene.len;
      try {
        scene.draw(studioNow, cv);
      } catch (e) {
        // one bad value must not stop the page
        console.warn(e);
        scene = null;
        toast('The preview could not draw that. Press Ctrl+Z to go back.', true);
      }
    }
    if (cv && $('anTl')) line?.draw();
  }
  requestAnimationFrame(stageLoop);
}
