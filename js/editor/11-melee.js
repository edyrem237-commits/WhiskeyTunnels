// Editor: the melee combos (sword.styles) and guard poses (sword.guard) on the Animations tab. They are part of the
// stats data, so they are saved, exported and undone with it.
const STYLE_NAME = {
  blade: 'Sword',
  greatsword: 'Greatsword',
  axe: 'Axe',
  greataxe: 'Great axe',
  mace: 'Mace',
  hammer: 'War hammer',
  knife: 'Dagger',
  staff: 'Staff',
  tome: 'Tome',
  fists: 'Bare hands',
};
const GUARD_NAME = {
  stance: 'Holding the guard',
  left: 'Caught on the left',
  right: 'Caught on the right',
  over: 'Caught overhead',
  thrust: 'Caught a thrust',
};
const DIR_NAME = { left: 'From the left', right: 'From the right', over: 'Overhead', thrust: 'Thrust' };
let stepAt = 0,
  wholeCombo = false;
const fitsStyle = (s, w) =>
  s.shapes.includes(w.shape || 'fist') && (s.twoHanded === undefined || s.twoHanded === !!w.twoHanded);
const comboEntries = () =>
  Object.keys(data.sword.styles).map(id => [
    'combo:' + id,
    STYLE_NAME[id] || label(id),
    data.sword.styles[id].steps.length + ' hits',
    !WT_same(data.sword.styles[id], DEF.sword.styles[id]),
  ]);
const guardOf = (G, id) => (id === 'stance' ? G.stance : G.poses[id]);
const guardEntries = () => [
  ...Object.keys(GUARD_NAME).map(id => [
    'guard:' + id,
    GUARD_NAME[id],
    '',
    !WT_same(guardOf(data.sword.guard, id), guardOf(DEF.sword.guard, id)),
  ]),
];
/** After a change to a combo or the guard. */
function meleeChanged() {
  setDirty(true);
  anList();
  const b = $('anResetOne'),
    [kind, id] = anSel.split(':');
  if (b)
    b.disabled =
      kind === 'combo'
        ? WT_same(data.sword.styles[id], DEF.sword.styles[id])
        : WT_same(guardOf(data.sword.guard, id), guardOf(DEF.sword.guard, id));
}

function comboPanel(E) {
  const id = anSel.slice(6),
    /** @type {any} */ style = data.sword.styles[id];
  stepAt = Math.min(stepAt, style.steps.length - 1);
  const S = style.steps[stepAt],
    again = () => {
      meleeChanged();
      anPanel();
    };
  anKey = Math.min(anKey, S.pose.length - 1);
  E.append(
    panelHead(STYLE_NAME[id] || label(id), !WT_same(style, DEF.sword.styles[id]), () => {
      data.sword.styles[id] = WT_copy(DEF.sword.styles[id]);
      anKey = 0;
      again();
    })
  );
  // the hits in a row
  const chips = el('div', { className: 'steps', id: 'anSteps' });
  style.steps.forEach((_, i) =>
    chips.append(
      el('button', {
        textContent: 'Hit ' + (i + 1),
        className: i === stepAt ? 'on' : '',
        onclick: () => {
          stepAt = i;
          anKey = 0;
          stage.t = 0;
          anPanel();
        },
      })
    )
  );
  const act = (text, title, disabled, fn) =>
    el('button', {
      className: 'quiet',
      textContent: text,
      title,
      disabled,
      onclick: () => {
        fn();
        anKey = 0;
        stage.t = 0;
        again();
      },
    });
  const swap = d => () => {
    [style.steps[stepAt], style.steps[stepAt + d]] = [style.steps[stepAt + d], style.steps[stepAt]];
    stepAt += d;
  };
  const whole = el('input', { type: 'checkbox', checked: wholeCombo, id: 'anWhole' });
  whole.onchange = () => {
    wholeCombo = whole.checked;
    stage.t = 0;
  };
  chips.append(
    act('Copy hit', 'Add a copy of this hit after it', style.steps.length >= 12, () => {
      style.steps.splice(++stepAt, 0, WT_copy(S));
    }),
    act('←', 'Earlier in the combo', stepAt === 0, swap(-1)),
    act('→', 'Later in the combo', stepAt === style.steps.length - 1, swap(1)),
    act('Delete hit', '', style.steps.length < 2, () => {
      style.steps.splice(stepAt, 1);
      stepAt = Math.max(0, stepAt - 1);
    }),
    lab('Play the whole combo', whole)
  );
  E.append(chips, stageEl({ weapon: id === 'fists' ? null : w => fitsStyle(style, data.items[w]) }));
  const weapon = () => (id === 'fists' ? '' : stage.weapon);
  let plan = null;
  const hit = () => plan?.[stepAt];
  scene = {
    len: 1,
    offset: () => (wholeCombo ? hit()?.start || 0 : 0),
    draw(studio, cv) {
      plan = studio.combo(weapon(), style, stage.cid);
      const orig = $('anOriginal').checked ? studio.combo(weapon(), DEF.sword.styles[id], stage.cid) : null,
        steps = orig || plan;
      const now = wholeCombo
        ? steps.findLast(s => stage.t >= s.start) || steps[0]
        : steps[Math.min(stepAt, steps.length - 1)];
      const t = stage.t - (wholeCombo ? now.start : 0),
        last = steps.at(-1);
      scene.len = wholeCombo ? last.start + last.end + 0.3 : now.end + 0.25;
      const k = now.travel(t),
        M = now.a.move;
      [...$('anSteps').children].forEach((b, i) =>
        b.classList.toggle('playing', wholeCombo && stage.playing && i === steps.indexOf(now))
      );
      return stageDraw(studio, cv, { primary: weapon(), atk: t < now.end ? { ...now.a, t } : null }, [
        now.gone[0] + M.fwd * k,
        now.gone[1] + M.side * k,
      ]);
    },
  };
  // times of the hit being edited, from the last plan
  const wind = () => (hit() ? hit().a.wind : 0.3),
    strike = () => (hit() ? hit().a.strike : 0.3);
  const between = (i, u) =>
    +Math.max(i ? S.pose[i - 1][0] + 0.01 : 0, Math.min(i < S.pose.length - 1 ? S.pose[i + 1][0] - 0.01 : 1, u)).toFixed(3); // prettier-ignore
  E.append(
    timeline({
      len: () => (hit() ? hit().end : 1),
      bands: () => [
        [0, wind(), 'Wind-up'],
        [wind(), wind() + strike(), 'Strike'],
        [wind() + strike(), hit() ? hit().end : 1, 'Recovery'],
      ],
      keys: () => S.pose.map(k => wind() + k[0] * strike()),
      move(i, t) {
        S.pose[i][0] = between(i, (t - wind()) / strike());
        meleeChanged();
      },
      done: anPanel,
      marks: () => [
        [
          wind() + S.land * strike(),
          'Hits from here',
          t => {
            S.land = +Math.max(0, Math.min(0.95, (t - wind()) / strike())).toFixed(2);
            meleeChanged();
          },
        ],
      ],
    }),
    keyButtons(
      () => {
        const u = +clamp01((stage.t - scene.offset() - wind()) / strike()).toFixed(3),
          i = S.pose.findIndex(k => k[0] > u),
          to = i < 0 ? S.pose.length : i,
          a = S.pose[to - 1] || S.pose[to],
          b = S.pose[to] || a,
          f = b[0] > a[0] ? (u - a[0]) / (b[0] - a[0]) : 0;
        if (S.pose.some(k => Math.abs(k[0] - u) < 0.01)) return null;
        S.pose.splice(to, 0, [u, ...[1, 2, 3].map(j => +(a[j] + (b[j] - a[j]) * f).toFixed(2))]);
        return to;
      },
      () => S.pose.splice(anKey, 1),
      S.pose.length,
      meleeChanged
    )
  );
  const K = S.pose[anKey],
    key =
      (j, fix = v => v) =>
      v => {
        K[j] = fix(v);
        meleeChanged();
      };
  E.append(
    el(
      'div',
      { className: 'knobs' },
      lab(
        'When',
        num(
          K[0],
          0,
          1,
          0.01,
          key(0, v => between(anKey, v))
        ),
        '0 is the start of the strike, 1 its end'
      ),
      lab('Angle', num(K[1], -720, 720, 1, key(1)), 'Degrees from where the character faces. Past 180 the blade goes all the way round.'), // prettier-ignore
      lab('Height', num(K[2], -60, 100, 1, key(2)), 'How far the tip points up or down'),
      lab('Reach', num(K[3], 0, 2.5, 0.01, key(3)), 'How far the hand is pushed out')
    )
  );
  const knob = (o, k, text, min, max, step, tip) =>
    lab(
      text,
      num(o[k], min, max, step, v => {
        o[k] = v;
        meleeChanged();
      }),
      tip
    );
  const dir = el('select');
  for (const [v, t] of Object.entries(DIR_NAME)) dir.add(new Option(t, v));
  dir.value = S.dir;
  dir.onchange = () => {
    S.dir = dir.value;
    meleeChanged();
  };
  const body = el(
    'div',
    { className: 'knobs' },
    knob(S, 'forward', 'Forward', 0, 3, 0.05, 'Tiles the step carries the character forward'),
    knob(S, 'side', 'Sideways', -2, 2, 0.05, 'Tiles to the side; below 0 is left'),
    knob(S, 'crouch', 'Knee bend', 0, 1, 0.05, ''),
    knob(S, 'wind', 'Wind-up time', 0.05, 5, 0.01, 'Times the weapon’s own wind-up'),
    knob(S, 'strike', 'Strike time', 0.05, 10, 0.01, 'Times the weapon’s own strike'),
    knob(S, 'recover', 'Recovery time', 0.05, 5, 0.01, 'Times the weapon’s own recovery'),
    knob(S, 'hitStop', 'Freeze on hit', 0, 0.5, 0.01, 'Seconds the blade stays in what it hit')
  );
  if (S.offHand !== undefined) {
    const off = el('input', { type: 'checkbox', checked: S.offHand });
    off.onchange = () => {
      S.offHand = off.checked;
      meleeChanged();
    };
    body.append(lab('Punch with the other hand', off));
  }
  E.append(
    el('h3', { textContent: 'Body and timing of hit ' + (stepAt + 1) }),
    body,
    el('h3', { textContent: 'What hit ' + (stepAt + 1) + ' does' }),
    el(
      'div',
      { className: 'knobs' },
      lab('Blocked as', dir, 'Which guard stops it'),
      knob(S, 'damage', 'Damage', 0, 10, 0.01, 'Times the weapon’s own damage'),
      knob(S, 'reach', 'Hit range', 0.1, 5, 0.05, 'Times the weapon’s own reach'),
      knob(S, 'arc', 'Hit width', 0.05, 3.1, 0.05, 'How wide it hits, in radians'),
      knob(S, 'knockback', 'Knockback', 0, 40, 0.5, '')
    ),
    el('h3', { textContent: 'The whole combo' }),
    el(
      'div',
      { className: 'knobs' },
      knob(
        style,
        'reset',
        'Time to go on',
        0,
        3,
        0.05,
        'Seconds you have for the next click before the combo starts over'
      ),
      knob(style, 'link', 'Link', 0, 1, 0.01, 'How much of the recovery plays before the next hit when you click fast'),
      knob(style, 'smear', 'Blade trail', 0, 2, 0.05, ''),
      knob(style.assist, 'range', 'Aim help range', 0, 10, 0.1, 'Tiles'),
      knob(style.assist, 'extra', 'Extra lunge to a target', 0, 5, 0.1, 'Tiles')
    )
  );
}

function guardPanel(E) {
  const id = anSel.slice(6),
    G = data.sword.guard,
    P = guardOf(G, id),
    knob = (o, k, text, min, max, step, tip = '') =>
      lab(
        text,
        num(o[k], min, max, step, v => {
          o[k] = v;
          meleeChanged();
        }),
        tip
      );
  E.append(
    panelHead(GUARD_NAME[id], !WT_same(P, guardOf(DEF.sword.guard, id)), () => {
      if (id === 'stance') G.stance = WT_copy(DEF.sword.guard.stance);
      else G.poses[id] = WT_copy(DEF.sword.guard.poses[id]);
      meleeChanged();
      anPanel();
    }),
    el('p', {
      className: 'note',
      textContent:
        id === 'stance'
          ? 'The stance while block is held. Every melee weapon uses it.'
          : 'Where the weapon sweeps when a blow is caught, before it flows back to the guard.',
    }),
    stageEl({ weapon: w => Object.values(data.sword.styles).some(s => fitsStyle(s, data.items[w])) })
  );
  const len = () => (id === 'stance' ? 1 : G.snap + G.hold + G.recover);
  scene = {
    len: 1,
    draw(studio, cv) {
      const was = $('anOriginal').checked ? DEF.sword.guard : G;
      studio.sword.guard = was;
      scene.len = len() + 0.3;
      const guardHit = id === 'stance' ? null : { dir: id, t: stage.t, hold: was.hold, from: was.stance };
      return stageDraw(studio, cv, { action: 'block', guardHit });
    },
  };
  if (id !== 'stance')
    E.append(
      timeline({
        len,
        bands: () => [
          [0, G.snap, 'Sweep'],
          [G.snap, G.snap + G.hold, 'Hold'],
          [G.snap + G.hold, len(), 'Flow back'],
        ],
        keys: () => [],
        move() {},
        done() {},
      }),
      rowEl(
        el('button', {
          textContent: 'Stop on the pose',
          id: 'anHold',
          onclick: () => {
            stage.playing = false;
            stage.t = G.snap;
            playLabel();
          },
        })
      )
    );
  E.append(
    el(
      'div',
      { className: 'knobs' },
      knob(P.hand, 0, 'Hand forward', -1.5, 1.5, 0.01, 'Tiles in front of the body'),
      knob(P.hand, 1, 'Hand to the right', -1.5, 1.5, 0.01, 'Below 0 is left'),
      knob(P.hand, 2, 'Hand height', 0, 2.5, 0.01, '1 is the top of the body'),
      knob(P, 'a', 'Blade direction', -180, 180, 1, 'Degrees from where the character faces'),
      knob(P, 'tilt', 'Blade tilt', -90, 90, 1, 'Up is above 0'),
      knob(P, 'grip', 'Second hand on the weapon', 0, 1, 0.05, '0 is free, 1 holds the weapon'),
      knob(P, 'twist', 'Hip twist', -1.5, 1.5, 0.05),
      knob(P, 'crouch', 'Knee bend', 0, 1, 0.05)
    ),
    el('h3', { textContent: 'Timing of every guard pose' }),
    el(
      'div',
      { className: 'knobs' },
      knob(G, 'raise', 'Raise', 0.01, 2, 0.01, 'Seconds to take the guard'),
      knob(G, 'lower', 'Lower', 0.01, 2, 0.01, 'Seconds to drop it'),
      knob(G, 'snap', 'Sweep', 0.01, 2, 0.01, 'Seconds to reach the pose of a caught blow'),
      knob(G, 'hold', 'Hold', 0.01, 2, 0.01, 'Seconds the pose is held'),
      knob(G, 'parryHold', 'Hold after a parry', 0.01, 2, 0.01),
      knob(G, 'recover', 'Flow back', 0.01, 2, 0.01),
      knob(G, 'give', 'Give', 0, 0.5, 0.01, 'How far the blow drives the hands in')
    )
  );
}
