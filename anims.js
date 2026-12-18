// Animations. Edit them in editor.html (Animations tab), export the file, and send it to be built in here.
// Two kinds:
//   pose   - keyframes for a held weapon over the action's time (t 0..1). a = angle from facing (degrees), z = height (px), ext = reach (x weapon length), ease = 'ease' | 'linear'.
//   sprite - a sprite sheet (your art): cols x rows frames, played in "order" at fps. When a sprite has a sheet, the game draws it instead of the placeholder block.
// Every action has a label and a category (player, enemy, object). Built-in actions are created from the game data, so new classes and enemies appear on their own.
window.WT_ANIMS_KEY = 'wt-anims-v1';
window.WT_ANIMS_SAVED = {}; // permanently integrated edits go here (same shape as an exported file's "actions")
window.WT_animDefaults = function (D) {
  const A = {},
    deg = r => Math.round((r * 180) / Math.PI);
  const rest = { a: deg(0.75), z: 16, ext: 0.85 };
  const swing = {
    left: [
      { a: deg(-1.5), z: 8, ext: 0.95 },
      { a: deg(1.4), z: 4, ext: 1 },
    ],
    right: [
      { a: deg(1.5), z: 8, ext: 0.95 },
      { a: deg(-1.4), z: 4, ext: 1 },
    ],
    over: [
      { a: deg(0.1), z: 46, ext: 0.55 },
      { a: 0, z: -14, ext: 1 },
    ],
    thrust: [
      { a: deg(0.15), z: 4, ext: 0.45 },
      { a: 0, z: 2, ext: 1.3 },
    ],
  };
  const DIRN = { left: 'Swing left', right: 'Swing right', over: 'Overhead swing', thrust: 'Thrust' };
  const poseAction = (cat, label, s, e) => ({
    cat,
    label,
    kind: 'pose',
    keys: [
      Object.assign({ t: 0, ease: 'ease' }, rest),
      Object.assign({ t: 0.31, ease: 'ease' }, s),
      Object.assign({ t: 0.57, ease: 'ease' }, e),
      Object.assign({ t: 1, ease: 'ease' }, rest),
    ],
  });
  const still = (cat, label, p) => ({ cat, label, kind: 'pose', keys: [Object.assign({ t: 0, ease: 'linear' }, p)] });
  const sprite = (cat, label) => ({
    cat,
    label,
    kind: 'sprite',
    sheet: '',
    cols: 1,
    rows: 1,
    count: 1,
    order: '',
    fps: 8,
    loop: true,
    scale: 1,
  });
  A['player.rest'] = still('player', 'Weapon at rest (all classes)', rest);
  A['player.block'] = still('player', 'Weapon while blocking (all classes)', { a: 11, z: 26, ext: 0.7 });
  for (const d of Object.keys(swing))
    A['player.swing_' + d] = poseAction('player', DIRN[d] + ' (all classes)', swing[d][0], swing[d][1]);
  for (const [id, c] of Object.entries(D.classes || {}))
    for (const [k, n] of [
      ['idle', 'idle'],
      ['walk', 'walk'],
      ['attack', 'attack'],
      ['cast', 'casting'],
      ['hurt', 'hurt'],
    ])
      A['player.' + id + '.' + k] = sprite('player', c.name + ': ' + n);
  A['enemy.rest'] = still('enemy', 'Weapon at rest (all enemies)', rest);
  for (const d of Object.keys(swing))
    A['enemy.swing_' + d] = poseAction('enemy', DIRN[d] + ' (all enemies)', swing[d][0], swing[d][1]);
  for (const [id, e] of Object.entries(D.enemies || {}))
    for (const [k, n] of [
      ['walk', 'walk'],
      ['attack', 'attack'],
      ['death', 'death'],
    ])
      A['enemy.' + id + '.' + k] = sprite('enemy', e.name + ': ' + n);
  for (const [id, p] of Object.entries(D.props || {})) A['object.' + id] = sprite('object', p.name + ' (container)');
  for (const [id, p] of Object.entries(D.build || {}))
    if (p && typeof p === 'object') A['object.build.' + id] = sprite('object', p.name + ' (fortification)');
  A['object.tree'] = sprite('object', 'Tree');
  A['object.sapling'] = sprite('object', 'Sapling');
  A['object.stump'] = sprite('object', 'Stump');
  A['object.fx.firewall'] = sprite('object', 'Firewall flame');
  A['object.fx.fireball'] = sprite('object', 'Fireball');
  return A;
};
window.WT_loadAnims = function (D) {
  const A = WT_animDefaults(D);
  const apply = src => {
    for (const [k, v] of Object.entries(src || {}))
      if (A[k] && v && v.kind === A[k].kind) A[k] = Object.assign({}, A[k], v, { cat: A[k].cat, label: A[k].label });
  };
  apply(WT_ANIMS_SAVED);
  try {
    apply(JSON.parse(localStorage.getItem(WT_ANIMS_KEY) || 'null'));
  } catch (e) {}
  return A;
};
