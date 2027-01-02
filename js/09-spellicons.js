// One small picture for every spell, by spell id, on a 24 by 24 grid: flat shapes with a dark edge, so they read at
// the wheel's size on a phone too. The wheel, the spell list, the strip above the belt and the prayer queue use them.
// A layer is [colour, path] (filled) or [colour, path, width] (a line).
const SPELL_ICON_INK = '#17110d';
const ICON_HEART = 'M12 20 L4.5 12.5 C1.5 9 3.5 4.5 7.5 4.5 C9.8 4.5 11.2 5.8 12 7.2 C12.8 5.8 14.2 4.5 16.5 4.5 C20.5 4.5 22.5 9 19.5 12.5 Z'; // prettier-ignore
const ICON_BOOT = 'M7 3 H14 V12 L20 15.5 Q22 17 21 20 H6 Z';
const ICON_DROP = 'M12 2.5 C15 7.5 19 11 19 15 C19 19 16 21.5 12 21.5 C8 21.5 5 19 5 15 C5 11 9 7.5 12 2.5 Z';
const ICON_SHIELD = 'M12 2.5 L20 5.5 V11.5 Q20 18.5 12 21.5 Q4 18.5 4 11.5 V5.5 Z';
const ICON_FLAME = 'M13 2 C19 8 20 11 19 15.5 C18 19.5 15 22 12 22 C8 22 5 19 5 15 C5 11.5 7 9.5 8.5 7.5 C8.8 10 9.6 11 11 11.5 C13 9 14 6 13 2 Z'; // prettier-ignore
// the corner mark of a prayer: a plus restores, an arrow raises the most you can have, a ring brings it back faster
const markPlus = ['#f4efe2', 'M16 13 H19 V16 H22 V19 H19 V22 H16 V19 H13 V16 H16 Z'];
const markUp = ['#f4efe2', 'M17.5 12 L23 17.5 H19.8 V22.5 H15.2 V17.5 H12 Z'];
const SPELL_ICONS = {
  // Fire
  fire_bolt: [
    ['#c2451f', 'M2 22 L9 9 L12 12 L15 9 Z'],
    ['#ff8a3d', 'M15.5 3 a6 6 0 1 1 -0.1 0 Z'],
    ['#ffe0a0', 'M16 6.5 a2.6 2.6 0 1 1 -0.1 0 Z'],
  ],
  firebolt: [
    ['#8d8a84', 'M2 17 L7 14 L9.5 17.5 L4.5 21 Z'],
    ['#ff8a3d', 'M7.5 14.5 C10 9 14 10 15 5 C17 7 19 5 22 3 C21 7 23 9 20 12 C21 15 17 18 15 16 C13 19 10 18 9 17 Z'],
    ['#ffe0a0', 'M9.5 15.5 Q13 11 18 9 Q15 14 11 16.5 Z'],
  ],
  firewall: [
    [
      '#ff8a3d',
      'M2 18 C2 12 5 11 5 6 C8 8 9 11 9 13 C10 9 12 7 12 2 C16 6 16 10 15.5 13 C17 11 18 9 18.5 7 C22 11 22 14 22 18 Z',
    ],
    ['#ffe0a0', 'M8 18 C8 14 11 13 12 10 C14 13 16 15 16 18 Z'],
    ['#8a5a3a', 'M2 18 H22 V22 H2 Z'],
  ],
  fireball: [
    [
      '#c2451f',
      'M12 2 L14.5 6 L19 4.5 L18.5 9 L22.5 11.5 L19 14.5 L20.5 19 L16 19 L13.5 22.5 L10.5 19 L6 20.5 L5.5 16 L1.5 13.5 L5 10 L3.5 5.5 L8.5 6 Z',
    ],
    ['#ff8a3d', 'M12 6 a6.5 6.5 0 1 1 -0.1 0 Z'],
    ['#ffe0a0', 'M11 9 a3.2 3.2 0 1 1 -0.1 0 Z'],
  ],
  // Water
  water: [
    ['#4ba8e1', 'M3 21 C2 11 8 4 15 6 C19 7.5 18 13 14 12.5 C17 11 16 8.5 13.5 9 C9 10 7 15 7 21 Z'],
    ['#bfe9ff', 'M19 10 L22 7 M19.5 13.5 L23 14 M17.5 16 L19 19', 2],
  ],
  stream: [
    ['#4ba8e1', 'M2 15 L15 7 L22 4 L21 9 L23 12 L18 12 L5 20 Z'],
    ['#bfe9ff', 'M5 16 L18 8 M12 16 L15 14.5', 1.8],
  ],
  freeze: [
    ['#bfe9ff', 'M12 2 V22 M3.3 7 L20.7 17 M20.7 7 L3.3 17 M9 3.5 L12 6 L15 3.5 M9 20.5 L12 18 L15 20.5', 2.2],
    ['#f4fbff', 'M12 8.5 L15.5 12 L12 15.5 L8.5 12 Z'],
  ],
  // Air
  air: [
    [
      '#cfd6de',
      'M2 8.5 H13 C18 8.5 18 2.5 13.5 3.5 M2 13 H18 C23.5 13 22 20.5 17 18.5 M4 17.5 H11 C15 17.5 14 22.5 11 21',
      2.4,
    ],
  ],
  lightning: [
    ['#7fe3ff', 'M14 1.5 L4.5 13.5 H10.5 L8 22.5 L20 9.5 H13.5 L18 1.5 Z'],
    ['#f4fbff', 'M14.5 4 L9 11.5 H12.5 Z'],
  ],
  tornado: [['#cfd6de', 'M2.5 4 H21.5 M5 8.5 H20 M7 13 H16.5 M10 17.5 H16 M11.5 21.5 H13.5', 2.4]],
  tidal_wave: [
    ['#4ba8e1', 'M2 21 C4 9 11 3.5 18 5 C22 6 22 11.5 18.5 11.5 C16 11.5 15 9.5 16 8.5 C11 9 11 16 22 21 Z'],
    ['#d8f0ff', 'M6 14 C8 8 12 6 17 6.5 C13 7.5 10 10 9 15 Z'],
  ],
  // Earth
  earth: [
    ['#a0723c', 'M3 9 L7 4 L12 6 L11.5 11 L6 13 Z'],
    ['#c29a62', 'M13.5 5 L19 3.5 L22 8 L19 11.5 L14.5 10 Z'],
    ['#8a5f31', 'M8 16 L13 13 L18.5 15 L18 20.5 L11 22 Z'],
  ],
  petrify: [
    ['#8d8a84', 'M7 21 V11 C7 6 9 3 12 3 C15 3 17 6 17 11 V21 Z'],
    ['#c9c6bc', 'M9.5 9 H11 M13.5 9 H15 M9 13 L12 12 L11 16 L14 18', 1.8],
    ['#a0723c', 'M3 22 L5 17 L8 22 Z M16 22 L19 16 L22 22 Z'],
  ],
  stone_moon: [
    ['#c29a62', 'M12 3.5 a8.5 8.5 0 1 1 -0.1 0', 1.4],
    ['#a0723c', 'M9 1 L15 2 L14 7 L9 6 Z'],
    ['#8a5f31', 'M18 9 L23 10 L22 15 L17 14 Z'],
    ['#a0723c', 'M9 18 L15 17 L16 23 L10 23 Z'],
    ['#8a5f31', 'M1 9 L6 10 L7 15 L2 15 Z'],
    ['#c29a62', 'M12 9 a3 3 0 1 1 -0.1 0 Z'],
  ],
  // Clerical, both
  heal: [
    ['#7ee07e', 'M8.5 2.5 H15.5 V8.5 H21.5 V15.5 H15.5 V21.5 H8.5 V15.5 H2.5 V8.5 H8.5 Z'],
    ['#eafbe0', 'M12 7 L13.4 10.6 L17 12 L13.4 13.4 L12 17 L10.6 13.4 L7 12 L10.6 10.6 Z'],
  ],
  // Cleric
  melee_divinity: [
    ['#e8c767', 'M8 1.5 L9.5 6 M3 5 L7 8 M21 19 L17 16 M22.5 13 L18 12.5', 1.8],
    ['#dfe3ea', 'M22 2 L21 8 L11 18 L6 13 L16 3 Z'],
    ['#a0723c', 'M4.5 12.5 L11.5 19.5 L9.5 21.5 L7.5 19.5 L4.5 22.5 L1.5 19.5 L4.5 16.5 L2.5 14.5 Z'],
  ],
  divine_barrier: [
    ['#fff1b8', 'M2 7 H22 V20 H2 Z'],
    [
      '#b8923c',
      'M2 11.3 H22 M2 15.7 H22 M9 7 V11.3 M16 7 V11.3 M6 11.3 V15.7 M13 11.3 V15.7 M9 15.7 V20 M16 15.7 V20',
      1.4,
    ],
    ['#f4efe2', 'M5 4 V2 M12 4 V1.5 M19 4 V2', 1.8],
  ],
  // Nun, attacks
  divine_smite: [
    ['#fff1b8', 'M8 1.5 H16 L14 16 H10 Z'],
    ['#e8c767', 'M12 12 L14.5 17 L21 15.5 L17.5 19 L22 22 H2 L6.5 19 L3 15.5 L9.5 17 Z'],
  ],
  angel_summon: [
    ['#f4efe2', 'M10 11 C6 6 3 6 1 4 C1 12 4 17 10 17 Z'],
    ['#f4efe2', 'M14 11 C18 6 21 6 23 4 C23 12 20 17 14 17 Z'],
    ['#e8c767', 'M12 8 L15.5 21 H8.5 Z'],
    ['#fff1b8', 'M12 3.5 a2.6 2.6 0 1 1 -0.1 0 Z'],
  ],
  void_circle: [
    ['#a45cff', 'M12 2 a10 10 0 1 1 -0.1 0 Z'],
    ['#1d0f33', 'M12 6 a6 6 0 1 1 -0.1 0 Z'],
    ['#dcc2ff', 'M12 9 C15 9 16 13 13 14.5 C11 15.3 9.5 13.5 10.5 12', 1.6],
  ],
  // Nun, prayers
  restore_health: [['#e0524a', ICON_HEART], markPlus],
  bless_health: [['#e0524a', ICON_HEART], markUp],
  restore_stamina: [['#8fc95a', ICON_BOOT], markPlus],
  bless_stamina: [['#8fc95a', ICON_BOOT], markUp],
  bless_breath: [
    ['#8fc95a', ICON_BOOT],
    ['#f4efe2', 'M2 7 H5 M1.5 11.5 H5 M2 16 H4', 2.2],
  ],
  restore_mana: [['#5b7cf0', ICON_DROP], markPlus],
  bless_mana: [['#5b7cf0', ICON_DROP], markUp],
  divine_shield: [
    ['#e8c767', ICON_SHIELD],
    ['#fff6d6', 'M10.5 6 H13.5 V9.5 H17 V12.5 H13.5 V18 H10.5 V12.5 H7 V9.5 H10.5 Z'],
  ],
};
const spellIconPaths = new Map();
const iconPath = d => spellIconPaths.get(d) || spellIconPaths.set(d, new Path2D(d)).get(d);
/** The picture of spell `id`, centred on x, y and `size` across; a flame stands in for a spell without one. */
function drawSpellIcon(id, x, y, size, dim = false) {
  const layers = SPELL_ICONS[id] || [['#b8b6b0', ICON_FLAME]];
  ctx.save();
  ctx.translate(x - size / 2, y - size / 2);
  ctx.scale(size / 24, size / 24);
  if (dim) ctx.globalAlpha *= 0.35;
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const [color, d, width] of layers) {
    const p = iconPath(d);
    ctx.strokeStyle = SPELL_ICON_INK;
    ctx.lineWidth = width ? width + 2 : 2;
    ctx.stroke(p);
    if (width) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke(p);
    } else {
      ctx.fillStyle = color;
      ctx.fill(p);
    }
  }
  ctx.restore();
}
