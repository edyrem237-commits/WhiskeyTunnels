// The deaths of js/59-deaths.js: five for each kind of magic and each kind of weapon. An entry is
// [what happens, seconds, how many tiles the body slides, its drawing]. `p` is the painter (DeathArt): p.t is the time
// since the blow in seconds, the feet are at 0,0, up is negative, the body is 100 tall and was hit toward +x. A
// drawing must depend on nothing but p, so that it looks the same whenever it is drawn.

/** Turned over its feet by `r`, lying on the ground rather than half in it. */
const fallen = (r, o = {}) => ({ r, py: 0, y: -10 * Math.min(1, Math.abs(r) / 1.5), ...o });
/** Down in a heap: squashed by `k` toward the ground. */
const heaped = (k, o = {}) => ({ sx: 1 + 0.3 * k, sy: 1 - 0.72 * k, sf: true, ...o });

/**
 * The knees give and it folds over where it stands, `k` from 0 to 1. `slumpSpot`
 * is where the spot `h` up its body is then.
 */
function slumped(k, o = {}) {
  const over = Math.max(0, k * 1.6 - 0.6) ** 2,
    r = 1.5 * over,
    sy = 1 - 0.38 * Math.sin(Math.min(1, k * 1.15) * Math.PI);
  return { r, py: 0, x: -48 * over, y: -10 * over, sy, ...o };
}
const slumpSpot = (k, h) => {
  const s = slumped(k);
  return [s.x + Math.sin(s.r) * h * s.sy, s.y - Math.cos(s.r) * h * s.sy, s.r];
};

/** @type {Object<string, [string, number, number, (p: any) => void][]>} */
const DEATHS = {
  // ---------- magic ----------
  fire: [
    [
      'burns to ash from the head down',
      1.6,
      0,
      p => {
        const k = p.seg(p.t, 0.45, 1.35);
        if (k <= 0) p.body({ tint: 'char', k: p.seg(p.t, 0, 0.4), x: Math.sin(p.t * 40) * 1.5 });
        else p.erode(k, 'top', 'char');
        p.disc(0, 0, 30 * k, '#241d1a', 0.8);
        p.flames(5, 46, 60 * (1 - k), 13, 1 - k);
        p.rise(0.4, 1.3, 26, { c: ['#3a322d', '#5b514a', '#ff8a3d'], w: 46, h: 40, v: 60, drift: 45, spin: 6, s: 3.4 });
      },
    ],
    [
      'staggers about in flames, then drops',
      1.7,
      0.6,
      p => {
        const r = -p.topple(0.85, 1.2),
          k = p.seg(p.t, 0.1, 1);
        if (r) p.body(fallen(r, { tint: 'char', k }));
        else p.body({ act: 'walk', n: Math.floor(p.t * 14) % 6, r: Math.sin(p.t * 13) * 0.16, py: 0, tint: 'char', k });
        p.flames(6, r ? 80 : 44, r ? 12 : 85, 14, 1 - p.seg(p.t, 1.1, 1.6), r ? -45 : 0);
        p.rise(0, 1.4, 18, { c: ['#ff8a3d', '#ffd27a', '#2b2421'], v: 90 });
        p.dust(1.2, -40, { c: '#3a322d' });
      },
    ],
    [
      'sinks to the knees and burns down like a pyre',
      1.7,
      0,
      p => {
        const d = p.out(p.seg(p.t, 0.1, 0.5)),
          low = p.seg(p.t, 0.8, 1.4);
        p.body({ sink: 20 * d, r: -0.16 * d, py: 0, ...heaped(low * 0.9), tint: 'char', k: p.seg(p.t, 0.1, 0.8) });
        p.flames(7, 58, 50 * (1 - low), 19, Math.min(p.seg(p.t, 0, 0.3), 1 - p.seg(p.t, 1.3, 1.65)));
        p.rise(0.2, 1.4, 20, { c: ['#ff8a3d', '#ffe9a0'], v: 120, s: 2.6 });
      },
    ],
    [
      'goes up in one pillar of flame; the bones clatter down',
      1.5,
      0,
      p => {
        const k = p.seg(p.t, 0.5, 0.85),
          high = Math.min(p.seg(p.t, 0, 0.15), 1 - p.seg(p.t, 0.45, 0.8));
        if (p.t < 0.35) p.body({ tint: 'char', k: p.seg(p.t, 0, 0.25) });
        else p.bones({ ...heaped(p.inn(k)), tint: 'char', k: 0.75 });
        p.flames(6, 50, 20, 34, high);
        p.disc(0, 0, 40, '#ff8a3d', high * 0.4);
        p.burst(0.82, 10, { c: ['#4a4038', '#2b2421'], v: 90, up: 60, y: -10, s: 4, spin: 9 });
        p.rise(0.1, 1.2, 16, { c: ['#ff8a3d', '#5b514a'], v: 130 });
      },
    ],
    [
      'throws itself down and rolls, too late',
      1.7,
      1.6,
      p => {
        const d = p.topple(0.05, 0.35, 1.5),
          roll = p.out(p.seg(p.t, 0.35, 1.15));
        // rolling along the ground: the body turns about its own length
        if (roll <= 0) p.body(fallen(d, { tint: 'char', k: p.t }));
        else p.body({ r: 1.5, py: 0, y: -12, sx: Math.cos(roll * Math.PI * 4) * 0.35 + 0.85, tint: 'char', k: 0.3 + 0.7 * roll }); // prettier-ignore
        p.flames(5, 40 + 34 * d, 60 - 32 * d, 12, 1 - p.seg(p.t, 0.7, 1.2), 32 * d);
        p.dust(0.36, 50);
        p.dust(0.7, 45, { c: '#4a4038', up: 30 });
        p.rise(1, 1.4, 8, { c: '#5b514a', x: 45, w: 80, h: 8, v: 40, s: 5 });
      },
    ],
  ],

  blast: [
    [
      'thrown high, turning over, and lands hard',
      1.5,
      1.8,
      p => {
        const a = p.fly(p.t, 30, 390, 900);
        p.body({ x: a.x, y: a.y + 38 * a.k, r: a.k * 7.8, tint: 'char', k: 0.55 });
        p.rise(0, 0.8, 16, { c: ['#3a322d', '#ff8a3d'], v: 20, y: a.y, s: 5 });
        p.dust(0.87, 30, { r: 60, s: 12 });
        p.burst(0, 14, { c: ['#ffd27a', '#ff8a3d', '#2b2421'], v: 260, s: 4 });
      },
    ],
    [
      'blown to pieces',
      1.4,
      0,
      p => {
        p.cut(
          'shards',
          (i, b) => {
            const a = p.fly(p.t, b.x * 3 + 60 * p.rand(i), 170 - b.y * 2.2 * p.rand(i, 1), 800);
            return { x: a.x, y: a.y - Math.min(0, a.k * (b.y + 8)), r: a.k * (p.rand(i, 2) - 0.5) * 12 };
          },
          'soot'
        );
        p.glow(0, -40, 70 * p.out(p.seg(p.t, 0, 0.2)), '#ffe9a0', 1 - p.seg(p.t, 0.05, 0.25));
        p.burst(0, 18, { c: ['#ff8a3d', '#ffd27a'], v: 300, s: 3.5 });
        p.dust(0.05, 0, { r: 70, s: 13, c: '#4a4038', up: 40, n: 8 });
      },
    ],
    [
      'the upper half is gone; the boots smoke',
      1.6,
      0,
      p => {
        const drop = p.topple(0.9, 1.2);
        p.cut(
          'waist',
          i => {
            if (i) return { r: drop, x: drop * 14, y: drop * 16 };
            const a = p.fly(p.t, 150, 330, 800);
            return { x: a.x, y: a.y + a.k * 52, r: a.k * 8 };
          },
          'soot'
        );
        p.rise(0.2, 1.2, 14, { c: ['#5b514a', '#3a322d', '#ff8a3d'], y: -35, w: 26, h: 6, v: 70, s: 4.5 });
        p.dust(0.83, 125);
        p.burst(0, 14, { c: ['#ffd27a', '#ff8a3d'], v: 240 });
      },
    ],
    [
      'cartwheels away along the ground',
      1.5,
      3,
      p => {
        const k = p.out(p.seg(p.t, 0, 1.05));
        p.body({ r: k * 14.05, y: 6 + 30 * k - Math.abs(Math.sin(k * 14)) * 24, tint: 'char', k: 0.4 });
        for (const at of [0.12, 0.3, 0.55, 0.95]) p.dust(at, -20, { n: 4 });
        p.burst(0, 12, { c: ['#ffd27a', '#ff8a3d', '#2b2421'], v: 220, dir: 0 });
      },
    ],
    [
      'gone in the flash; only the boots stand',
      1.6,
      0,
      p => {
        const k = p.seg(p.t, 0.08, 0.3);
        p.pool(6, 44 * p.seg(p.t, 0.05, 0.2), '#1d1613', 0.75);
        if (k < 1) p.body({ tint: 'white', a: 1 - k, sx: 1 + k * 0.5, sy: 1 + k * 0.2 });
        p.cut('boots', i => i && {}, 'soot');
        p.glow(0, -45, 90 * p.out(k), '#fff2c4', 1 - k);
        p.rise(0.3, 1.3, 12, { c: ['#5b514a', '#7a7068'], y: -12, w: 30, h: 4, v: 60, s: 5 });
        p.burst(0.05, 20, { c: ['#ffd27a', '#2b2421'], v: 330, s: 3 });
      },
    ],
  ],

  water: [
    [
      'swept off its feet by a wave',
      1.6,
      2.4,
      p => {
        const d = p.topple(0, 0.3, -1.5),
          w = 1 - p.seg(p.t, 0.8, 1.25);
        p.body(fallen(d, { x: 40, y: -10 - 12 * w * Math.sin(p.t * 12) }));
        const crest = (h, c, a) => p.fill([[-75, 4], [-60, -h * 0.5], [-20, -h], [14, -h * 0.75], [2, -h * 0.4], [34, 4], [-20, 12]], c, 0, a); // prettier-ignore
        crest(52 * w, '#2f7fb8', 0.75);
        crest(34 * w, '#8fd2f2', 0.7);
        p.pool(0, 62 * p.seg(p.t, 0.6, 1.2), '#5fb4e8', 0.45);
        p.rise(0, 0.9, 20, { kind: 'drop', c: ['#8fd2f2', '#e6f7ff'], w: 90, h: 30, v: 60 });
      },
    ],
    [
      'lifted by a spout and dropped',
      1.7,
      0,
      p => {
        const up = p.out(p.seg(p.t, 0, 0.45)) * (1 - p.inn(p.seg(p.t, 0.85, 1.1))),
          h = 95 * up;
        p.pool(0, 48 * p.seg(p.t, 0, 0.3), '#5fb4e8', 0.5);
        if (h > 2) {
          const s = Math.sin(p.t * 30) * 4;
          p.fill([[-22, 0], [-13 + s, -h * 0.5], [-24, -h - 8], [24, -h - 8], [13 + s, -h * 0.5], [22, 0], [0, 9]], '#3d93cc', 0, 0.8); // prettier-ignore
          p.fill([[-9, 0], [-4 + s, -h * 0.5], [-12, -h - 6], [4, -h - 6], [3 + s, -h * 0.5], [6, 0]], '#c9ecfb', 0, 0.7); // prettier-ignore
        }
        const d = p.seg(p.t, 0.85, 1.1);
        p.body({ y: -h - 12 * d, sx: d ? 1 : Math.cos(p.t * 16), r: d * 1.5, py: 0, x: -30 * d });
        p.burst(1.1, 20, { kind: 'drop', c: ['#8fd2f2', '#e6f7ff'], v: 130, up: 140, y: 0, s: 4 });
        p.rise(0, 0.9, 14, { kind: 'drop', c: '#c9ecfb', h: 90, v: 40 });
      },
    ],
    [
      'drowns in a floating bubble',
      1.8,
      0,
      p => {
        const up = 34 * p.out(p.seg(p.t, 0, 0.7)),
          pop = p.seg(p.t, 1.1, 1.38);
        const drop = p.inn(pop);
        p.body({ y: -up * (1 - drop) - 10 * drop, r: Math.sin(p.t * 5) * 0.22 * (1 - drop) + 1.5 * drop, py: -50 * (1 - drop), x: -20 * drop }); // prettier-ignore
        if (!pop) {
          p.fill(
            Array.from({ length: 22 }, (_, i) => {
              const a = (i / 22) * 6.283,
                r = 62 * p.out(p.seg(p.t, 0, 0.25)) * (1 + 0.05 * Math.sin(i * 1.7 + p.t * 9));
              return [Math.cos(a) * r, -50 - up + Math.sin(a) * r * 1.05];
            }),
            '#5fb4e8',
            0,
            0.45
          );
          p.ring(0, -50 - up, 62 * p.out(p.seg(p.t, 0, 0.25)), '#d6f1fd', 3, 0.9, 1.05);
          p.rise(0.1, 0.9, 12, { kind: 'bubble', c: '#e6f7ff', y: -40 - up, w: 30, h: 20, v: 45, s: 4, life: 0.5 });
        }
        p.burst(1.1, 26, { kind: 'drop', c: ['#8fd2f2', '#e6f7ff'], v: 190, y: -80, s: 4 });
        p.pool(0, 52 * p.seg(p.t, 1.2, 1.5), '#5fb4e8', 0.45);
      },
    ],
    [
      'melts into a puddle',
      1.6,
      0,
      p => {
        const k = p.seg(p.t, 0.15, 1.1),
          m = p.inn(k);
        p.pool(0, 62 * p.out(k), '#4ba8e1', 0.6);
        if (m < 1) p.body({ sx: 1 + 0.55 * m + 0.06 * Math.sin(p.t * 20), sy: 1 - 0.94 * m, sf: true, tint: 'water', k: p.seg(p.t, 0, 0.5) }); // prettier-ignore
        for (let i = 0; i < 3; i++) {
          const s = p.seg(p.t, 0.8 + i * 0.2, 1.4 + i * 0.2);
          if (s) p.ring(0, 0, 10 + 45 * s, '#d6f1fd', 2.5, 1 - s);
        }
        p.rise(0.2, 1, 12, { kind: 'drop', c: '#8fd2f2', h: 70, v: -60, life: 0.4 });
      },
    ],
    [
      'staggers, sodden, and falls on its face with a splash',
      1.5,
      0.4,
      p => {
        const d = p.topple(0.55, 0.9);
        p.pool(-10, 26 + 40 * p.seg(p.t, 0.85, 1.1), '#5fb4e8', 0.45);
        if (d) p.body(fallen(-d));
        else
          p.body({
            act: 'walk',
            n: Math.floor(p.t * 9) % 6,
            r: Math.sin(p.t * 8) * 0.12,
            py: 0,
            tint: 'water',
            k: 0.35,
          });
        p.rise(0, 0.7, 14, { kind: 'drop', c: ['#8fd2f2', '#5fb4e8'], h: 80, v: -90, life: 0.4 });
        p.burst(0.9, 24, { kind: 'drop', c: ['#8fd2f2', '#e6f7ff'], x: -50, y: 0, v: 110, up: 150, s: 4 });
        p.ring(-45, 0, 60 * p.seg(p.t, 0.9, 1.3), '#d6f1fd', 3, 1 - p.seg(p.t, 0.9, 1.3));
      },
    ],
  ],

  ice: [
    [
      'freezes solid and shatters',
      1.5,
      0,
      p => {
        if (p.t < 0.45) {
          p.body({ tint: 'ice', k: p.seg(p.t, 0, 0.2) });
          p.burst(0.2, 8, { kind: 'cross', c: '#ffffff', v: 60, g: 0, s: 3.5 });
          return;
        }
        p.cut(
          'shards',
          (i, b) => {
            const a = p.fly(p.t - 0.45, b.x * 2.4 + 30, 90 + 90 * p.rand(i), 900);
            return { x: a.x, y: a.y - a.k * (b.y + 6), r: a.k * (p.rand(i, 2) - 0.5) * 7 };
          },
          'ice'
        );
        p.burst(0.45, 22, { c: ['#e8f8ff', '#a9dcf5', '#ffffff'], v: 210, spin: 12, s: 3.5 });
        p.dust(0.45, 0, { c: '#d6eef9', r: 55 });
      },
    ],
    [
      'topples stiff as a statue and breaks on the ground',
      1.5,
      0,
      p => {
        const d = p.t < 0.75 ? 1.5 * p.inn(p.seg(p.t, 0.3, 0.75)) : 1.5;
        if (p.t < 0.75)
          return p.body({ r: d, py: 0, y: -8 * p.seg(p.t, 0.3, 0.75), tint: 'ice', k: p.seg(p.t, 0, 0.15) });
        p.cut(
          'shards',
          (i, b) => {
            // where the piece lay when the statue hit the ground: the body turned a quarter
            const a = p.fly(p.t - 0.75, (p.rand(i) - 0.3) * 150, 60 + 90 * p.rand(i, 1), 900);
            return { x: -b.y - b.x + a.x, y: -b.y - 6 + a.y - (1 - a.k) * 8, r: 1.5 + a.k * (p.rand(i, 2) - 0.5) * 5 };
          },
          'ice'
        );
        p.burst(0.75, 20, { c: ['#e8f8ff', '#a9dcf5'], x: 50, y: -8, v: 150, up: 90, spin: 12 });
        p.dust(0.75, 50, { c: '#d6eef9', r: 60 });
      },
    ],
    [
      'cracks across and slides apart',
      1.6,
      0,
      p => {
        if (p.t < 0.5) {
          p.body({ tint: 'ice', k: p.seg(p.t, 0, 0.2) });
          const k = p.seg(p.t, 0.25, 0.42);
          if (k) p.fill([[-42, -68], [-42 + 84 * k, -68 + 42 * k], [-42 + 84 * k, -64 + 42 * k], [-20, -53]], '#1f4a63'); // prettier-ignore
          return;
        }
        const s = p.inn(p.seg(p.t, 0.5, 0.95)),
          a = p.seg(p.t, 0.95, 1.05);
        p.cut('slant', i => (i ? { r: -a * 0.12 } : { x: 62 * s, y: 38 * s + 8 * a, r: a * 0.7 }), 'ice');
        p.burst(0.95, 16, { c: ['#e8f8ff', '#a9dcf5'], x: 60, y: -8, v: 130, up: 60, spin: 10 });
        p.dust(0.95, 60, { c: '#d6eef9' });
      },
    ],
    [
      'pierced by ice from below, then blown away as snow',
      1.7,
      0,
      p => {
        const h = p.out(p.seg(p.t, 0.05, 0.2)) * (1 - p.seg(p.t, 1.2, 1.5)),
          k = p.seg(p.t, 0.7, 1.4);
        p.spike(-26, 70 * h, 10, '#8fc9e6', -0.12);
        p.spike(22, 86 * h, 11, '#8fc9e6', 0.14);
        const o = { y: -24 * p.out(p.seg(p.t, 0.05, 0.2)) };
        if (k) p.erode(k, 'side', 'ice', o);
        else p.body({ ...o, tint: 'ice', k: p.seg(p.t, 0.1, 0.4) });
        p.spike(-4, 58 * h, 12, '#c3e8f8', 0.05);
        p.spike(36, 40 * h, 8, '#c3e8f8', 0.3);
        p.rise(0.7, 1.4, 34, { c: ['#ffffff', '#d6eef9'], h: 90, v: 10, drift: 130, s: 3 });
      },
    ],
    [
      'frosts over and crumbles into a heap of snow',
      1.6,
      0,
      p => {
        const k = p.seg(p.t, 0.4, 1.1);
        p.pool(0, 48 * p.out(k), '#e8f6fd', 0.95);
        if (k <= 0) return p.body({ tint: 'ice', k: p.seg(p.t, 0, 0.35) });
        p.cut(
          'blocks',
          (i, b) => {
            const from = ((b.y + 105) / 105) * 0.35, // the top goes first
              s = p.seg(p.t, 0.4 + from, 0.75 + from);
            return { x: (p.rand(i) - 0.5) * 50 * s, y: -b.y * p.inn(s) - 5 * s * p.rand(i, 1), r: s * (p.rand(i, 2) - 0.5) * 4, s: 1 - 0.35 * s }; // prettier-ignore
          },
          'ice'
        );
        p.fill([[-40 * k, 3], [-22 * k, -15 * k], [2, -24 * k], [26 * k, -13 * k], [42 * k, 3], [0, 10]], '#f4fbff', 0, 0.9); // prettier-ignore
        p.rise(0.4, 1.2, 14, { c: '#ffffff', v: 25, s: 2.6 });
      },
    ],
  ],

  air: [
    [
      'hurled into the sky and never comes down',
      1.2,
      1,
      p => {
        const k = p.inn(p.u);
        p.body({ y: -k * 420, x: k * 90, r: p.t * 9, sx: 1 - 0.55 * k, sy: 1 - 0.55 * k });
        for (let i = 0; i < 3; i++) p.ring(0, -i * 30 - k * 160, 26 + i * 9, '#e6ecf2', 3, (1 - p.u) * 0.8, 0.3);
        p.dust(0, 0, { c: '#cfd6de', r: 60 });
      },
    ],
    [
      'spun up in a whirlwind and flung out',
      1.7,
      0.8,
      p => {
        const spin = p.seg(p.t, 0, 0.9),
          a = p.fly(p.t - 0.9, 190, 170, 900),
          up = 60 * p.out(spin);
        const gone = 1 - p.seg(p.t, 0.9, 1.2);
        for (let i = 0; i < 6; i++)
          p.ring(Math.sin(p.t * 9 + i) * 6, -i * 24, (16 + i * 8) * p.seg(p.t, 0, 0.2), i % 2 ? '#cfd6de' : '#f4f8fb', 3.5, 0.75 * gone, 0.32); // prettier-ignore
        if (spin < 1) p.body({ y: -up, sx: Math.cos(p.t * p.t * 40), r: 0.15 });
        else p.body({ x: a.x, y: -up * (1 - a.k) + a.y + 38 * a.k, r: 0.15 + a.k * 7.6 });
        p.dust(1.28, 80);
        p.rise(0, 0.9, 16, { kind: 'page', c: ['#b9a987', '#7f8a5a'], w: 90, h: 100, v: 60, spin: 9, s: 3 });
      },
    ],
    [
      'tumbled away like a leaf',
      1.6,
      3.4,
      p => {
        const k = p.out(p.seg(p.t, 0, 1.2));
        p.body({ r: k * 17.2, y: 30 * k - 26 * Math.abs(Math.sin(k * 9)) * (1 - k) });
        for (let i = 0; i < 4; i++) p.fill([[-120 - i * 14, -20 - i * 22], [-30 - i * 9, -23 - i * 22], [-30 - i * 9, -20 - i * 22]], '#eef3f7', 0, 0.8 * (1 - p.seg(p.t, 0.3, 0.9))); // prettier-ignore
        for (const at of [0.15, 0.4, 0.75]) p.dust(at, -25, { n: 3 });
      },
    ],
    [
      'stripped away by the wind',
      1.4,
      0,
      p => {
        const k = p.seg(p.t, 0.12, 1.05);
        p.erode(k, 'side', k > 0.25 ? 'grey' : '', { r: 0.18 * p.out(p.seg(p.t, 0, 0.2)), py: 0 });
        p.rise(0.1, 1.05, 48, { c: ['#cfd6de', '#8d939a', '#f4f8fb'], h: 95, v: 14, drift: 260, s: 3, life: 0.6 });
        for (let i = 0; i < 5; i++) {
          const x = -90 + ((p.t * 420 + i * 63) % 220);
          p.fill(
            [
              [x, -14 - i * 19],
              [x + 60, -16 - i * 19],
              [x + 60, -14 - i * 19],
            ],
            '#ffffff',
            0,
            0.75 * (1 - p.u)
          );
        }
      },
    ],
    [
      'hangs in the air, then is slammed down',
      1.5,
      0,
      p => {
        const up = 105 * p.out(p.seg(p.t, 0, 0.5)),
          k = p.inn(p.seg(p.t, 0.72, 0.86));
        if (k < 1) p.body({ y: -up * (1 - k), r: Math.sin(p.t * 6) * 0.25, tint: 'white', k: 0.12 });
        else p.body(heaped(1 - 0.12 * Math.sin(p.seg(p.t, 0.86, 1.05) * Math.PI)));
        if (p.t < 0.75) p.ring(0, 0, 34, '#e6ecf2', 3, 0.8);
        if (k) p.column(24, '#cfd6de', 0.5 * (1 - p.seg(p.t, 0.86, 1.05)), 190);
        p.ring(0, 0, 90 * p.out(p.seg(p.t, 0.86, 1.2)), '#f4f8fb', 4, 1 - p.seg(p.t, 0.86, 1.2));
        p.dust(0.86, 0, { r: 75, s: 12, n: 9 });
      },
    ],
  ],

  lightning: [
    [
      'lit up to the bones',
      1.4,
      0,
      p => {
        const on = p.t < 0.6,
          d = p.topple(0.65, 0.95);
        if (on && Math.floor(p.t * 15) % 2 === 0) {
          p.body({ tint: 'ink', sx: 1.06, sy: 1.04, sf: true });
          p.bones({ tint: 'white', k: 0.5 });
          p.disc(0, 0, 50, '#7fe3ff', 0.5);
        } else p.body(d ? fallen(d, { tint: 'char', k: 0.55 }) : { tint: 'char', k: 0.4 });
        if (on) p.arcs(4, '#7fe3ff');
        p.dust(0.95, 55);
        p.rise(0.6, 1.2, 8, { c: '#5b514a', x: 20, h: 20, v: 50, s: 4.5 });
      },
    ],
    [
      'jerks upright, then falls like a plank',
      1.5,
      0,
      p => {
        const d = p.topple(0.75, 1.02),
          s = p.t < 0.75 ? 1 : 0,
          j = Math.floor(p.t * 26);
        p.body(d ? fallen(-d, { act: 'idle' }) : { act: j % 3 ? 'hurt' : 'wind', n: j % 3 ? 0 : 1, x: (p.rand(j) - 0.5) * 11 * s, r: (p.rand(j, 1) - 0.5) * 0.24, py: 0 }); // prettier-ignore
        if (s) p.arcs(3, '#aef0ff');
        p.dust(1.02, -55);
        if (p.t > 1.05 && j % 5 === 0) p.arc(-85, -14, -20, -10, '#aef0ff', 2);
        p.rise(0.3, 1.3, 10, { c: ['#7a7068', '#5b514a'], y: -60, h: 20, v: 50, s: 4, life: 0.5 });
      },
    ],
    [
      'overloads and bursts into sparks',
      1.2,
      0,
      p => {
        const k = p.seg(p.t, 0, 0.42);
        if (k < 1) {
          p.disc(0, -4, 60 * k, '#7fe3ff', 0.6 * k);
          p.body({ tint: 'white', k, sx: 1 + 0.12 * k * Math.sin(p.t * 60), y: -10 * k });
          p.arcs(5, '#7fe3ff');
          return;
        }
        p.cut(
          'shards',
          (i, b) => {
            const s = p.t - 0.42;
            return { x: b.x * 7 * s, y: (b.y + 50) * 7 * s, s: Math.max(0.01, 1 - s * 2.4), r: s * 9 * (p.rand(i) - 0.5), a: 1 - s * 2 }; // prettier-ignore
          },
          'white'
        );
        p.ring(0, -50, 120 * p.out(p.seg(p.t, 0.42, 0.7)), '#cdf3ff', 5, 1 - p.seg(p.t, 0.42, 0.7), 1);
        p.burst(0.42, 40, { c: ['#ffffff', '#7fe3ff', '#fff6a8'], v: 330, g: 500, s: 3, life: 0.75 });
        p.pool(0, 34, '#1d1613', 0.5);
      },
    ],
    [
      'struck from the sky: a black figure that falls to soot',
      1.6,
      0,
      p => {
        if (p.t < 0.22) {
          p.column(16, '#7fe3ff', 0.6, 330);
          for (const x of [-60, 20, 70]) p.arc(x, -330, 0, -85, '#cdf3ff', 5);
        }
        p.pool(0, 40, '#1d1613', 0.6);
        const k = p.seg(p.t, 0.6, 1.25);
        p.erode(k, 'top', p.t < 0.12 ? 'white' : 'char');
        p.fill([[-34 * k, 3], [-14 * k, -14 * k], [8 * k, -17 * k], [36 * k, 3], [0, 9]], '#241d1a'); // prettier-ignore
        p.burst(0, 18, { c: ['#ffffff', '#7fe3ff'], y: -8, v: 230, s: 3 });
        p.rise(0.6, 1.3, 22, { c: ['#241d1a', '#4a4038'], h: 60, v: 20, drift: 26, s: 3.4 });
      },
    ],
    [
      'thrown back and left twitching',
      1.7,
      2.2,
      p => {
        const a = p.fly(p.t, 20, 130, 900),
          j = Math.floor(p.t * 20),
          live = a.k >= 1 && p.t < 1.25;
        p.body({ x: -30 + a.x, y: a.y - 12, r: 1.5 * p.out(a.k) + (live ? (p.rand(j) - 0.5) * 0.18 : 0), py: 0 });
        if (p.t < 0.3) p.arcs(4, '#7fe3ff');
        else if (live && j % 3) p.arc(-20 + 80 * p.rand(j, 3), -28, 20 + 60 * p.rand(j, 4), 0, '#aef0ff', 2.6);
        p.burst(0, 16, { c: ['#ffffff', '#7fe3ff'], v: 240, dir: Math.PI, spread: 2 });
        p.dust(0.3, 40);
      },
    ],
  ],

  earth: [
    [
      'swallowed by the ground',
      1.5,
      0,
      p => {
        const k = p.seg(p.t, 0.1, 0.95),
          open = Math.min(p.seg(p.t, 0, 0.15), 1 - p.seg(p.t, 1, 1.3));
        p.pool(0, 46 * open, '#2a1d12');
        p.body({ sink: 112 * p.inn(k), x: Math.sin(p.t * 34) * 2.5 });
        for (let i = 0; i < 7; i++) p.rock((i - 3) * 14, 6 + (i % 2) * 5 - 8 * open, 9 * open, i);
        p.burst(0.1, 14, { c: ['#8a7a63', '#5a4a38'], y: 0, v: 90, up: 130, s: 4, spin: 6 });
        p.burst(0.95, 14, { c: ['#8a7a63', '#a8997f'], y: 0, v: 110, up: 120, s: 4, spin: 6 });
        p.dust(0.95, 0, { r: 55 });
      },
    ],
    [
      'turns to stone and cracks to rubble',
      1.6,
      0,
      p => {
        if (p.t < 0.6) return p.body({ tint: 'stone', k: p.out(p.seg(p.t, 0, 0.3)), act: 'wind', n: 1 });
        p.cut(
          'shards',
          (i, b) => {
            const wait = 0.6 + p.rand(i) * 0.25,
              s = p.seg(p.t, wait, wait + 0.3);
            return { x: b.x * 0.5 * s + (p.rand(i, 1) - 0.5) * 40 * s, y: (-b.y - 4 - 10 * p.rand(i, 3)) * p.inn(s), r: s * (p.rand(i, 2) - 0.5) * 3 }; // prettier-ignore
          },
          'stone'
        );
        p.dust(0.85, 0, { r: 55, s: 11 });
        p.burst(0.65, 16, { c: ['#8f8778', '#6b6456'], v: 90, s: 4, spin: 6 });
      },
    ],
    [
      'run through by spires of rock',
      1.7,
      0,
      p => {
        const h = p.out(p.seg(p.t, 0, 0.14)) * (1 - p.inn(p.seg(p.t, 1, 1.35))),
          drop = p.seg(p.t, 1, 1.35);
        p.spike(-24, 88 * h, 13, '#8a7a63', 0.3);
        p.spike(26, 78 * h, 12, '#75664f', -0.3);
        p.body({ y: -44 * h, r: 0.3 + 1.2 * drop, act: 'hurt', py: -50 * (1 - drop), x: -20 * drop });
        p.spike(4, 82 * h, 11, '#a0917a', -0.08);
        p.spike(-34, 44 * h, 9, '#a0917a', -0.2);
        p.burst(0, 18, { c: ['#8a7a63', '#5a4a38'], y: 0, v: 130, up: 170, s: 4, spin: 7 });
        p.dust(1.32, 20);
      },
    ],
    [
      'buried under falling rocks',
      1.6,
      0,
      p => {
        const hit = p.seg(p.t, 0.15, 0.6);
        p.body({ ...heaped(p.inn(hit) * 0.95), x: Math.sin(p.t * 45) * 3 * (1 - hit) });
        for (let i = 0; i < 9; i++) {
          const at = 0.12 + i * 0.075,
            s = p.seg(p.t, at - 0.22, at + 0.05),
            rest = i < 5 ? -4 : i < 8 ? -20 : -34,
            x = i < 5 ? (i - 2) * 17 : i < 8 ? (i - 6) * 18 : 2;
          if (s > 0)
            p.rock(x, rest - 260 * (1 - p.inn(s)), 15 + 5 * p.rand(i), i, i % 2 ? '#8a7a63' : '#766852', s * 3);
        }
        p.dust(0.35, 0, { r: 50 });
        p.dust(0.75, 0, { r: 70, s: 12 });
      },
    ],
    [
      'flattened by one great boulder',
      1.6,
      0,
      p => {
        const s = p.inn(p.seg(p.t, 0.05, 0.32)),
          flat = p.seg(p.t, 0.27, 0.33),
          split = p.seg(p.t, 0.85, 1.15);
        p.disc(0, 0, 50 * p.seg(p.t, 0, 0.3), '#000000', 0.35);
        p.body({ sx: 1 + 0.6 * flat, sy: 1 - 0.9 * flat, sf: true });
        const y = -36 - 330 * (1 - s) + 16 * split;
        if (!split) p.rock(0, y, 42, 3, '#8a7a63');
        else for (const [i, x] of [[1, -1], [2, 1]]) p.rock(x * (16 + 24 * split), y + 6, 27 - 3 * split, i, '#8a7a63', x * split); // prettier-ignore
        p.dust(0.32, 0, { r: 85, s: 14, n: 9 });
        p.burst(0.32, 16, { c: ['#8a7a63', '#5a4a38'], y: 0, v: 150, up: 120, s: 4, spin: 7 });
        p.burst(0.85, 10, { c: ['#a0917a', '#6b5d48'], v: 100, up: 40, s: 4, spin: 7 });
      },
    ],
  ],

  holy: [
    [
      'drawn up into a shaft of light',
      1.7,
      0,
      p => {
        const k = p.seg(p.t, 0.2, 1.3);
        p.column(34 * p.out(p.seg(p.t, 0, 0.2)), '#ffe9a0', 0.55 * (1 - p.seg(p.t, 1.3, 1.65)));
        p.body({ act: 'idle', y: -130 * p.inn(k), tint: 'gold', k: 0.3 + 0.7 * k, a: 1 - p.inn(k) });
        p.ring(0, 0, 40, '#fff6c0', 3, 0.8);
        p.rise(0.1, 1.4, 26, { kind: 'cross', c: ['#fff6c0', '#ffffff'], w: 60, v: 130, s: 3 });
      },
    ],
    [
      'light breaks out through it',
      1.4,
      0,
      p => {
        const k = p.seg(p.t, 0, 0.55);
        if (k < 1) {
          p.body({ tint: 'gold', k: k * 0.8, x: Math.sin(p.t * 50) * 2 });
          for (let i = 0; i < 7; i++) {
            const at = i * 0.07;
            if (p.t < at) continue;
            const a = i * 2.4,
              L = 95 * p.out(p.seg(p.t, at, at + 0.15));
            p.fill([[0, -52], [Math.cos(a) * L, -52 + Math.sin(a) * L], [Math.cos(a + 0.16) * L, -52 + Math.sin(a + 0.16) * L]], '#fff6c0', 0, 0.8); // prettier-ignore
          }
          return;
        }
        p.cut('shards', (i, b) => ({ x: b.x * 5 * (p.t - 0.55), y: (b.y + 40) * 5 * (p.t - 0.55), s: 1 - p.u * 0.6, a: 1 - p.seg(p.t, 0.55, 1) }), 'gold'); // prettier-ignore
        p.ring(0, -50, 130 * p.out(p.seg(p.t, 0.55, 0.9)), '#fff6c0', 6, 1 - p.seg(p.t, 0.55, 0.9), 1);
        p.burst(0.55, 30, { kind: 'cross', c: ['#ffe9a0', '#ffffff'], v: 230, g: 60, s: 4, life: 0.8 });
      },
    ],
    [
      'kneels, bows and fades to motes',
      1.8,
      0,
      p => {
        const d = p.out(p.seg(p.t, 0.05, 0.45)),
          bow = p.out(p.seg(p.t, 0.4, 0.7)),
          k = p.seg(p.t, 0.8, 1.6);
        p.disc(0, 0, 44, '#ffe9a0', 0.4 * d);
        if (k) p.erode(k, 'feet', 'gold', { sink: 24, r: -0.42, py: 0 });
        else p.body({ act: 'idle', sink: 24 * d, r: -0.42 * bow, py: 0, tint: 'gold', k: 0.9 * bow });
        p.rise(0.7, 1.5, 36, { kind: 'cross', c: ['#ffe9a0', '#fff6c0', '#ffffff'], w: 50, h: 70, v: 80, s: 3 });
      },
    ],
    [
      'smitten flat by a hammer of light',
      1.4,
      0,
      p => {
        const s = p.inn(p.seg(p.t, 0, 0.2)),
          hit = p.seg(p.t, 0.18, 0.24),
          a = 1 - p.seg(p.t, 0.35, 0.75);
        p.body(hit ? heaped(1, { sy: 0.16, tint: 'gold', k: 0.8 * a }) : { tint: 'gold', k: s });
        const y = -22 - 220 * (1 - s);
        p.fill(
          [
            [-5, y - 150],
            [5, y - 150],
            [5, y - 30],
            [-5, y - 30],
          ],
          '#fff6c0',
          0,
          a
        );
        p.fill(
          [
            [-40, y - 34],
            [40, y - 34],
            [44, y + 14],
            [-44, y + 14],
          ],
          '#ffe27a',
          0,
          a
        );
        p.fill(
          [
            [-34, y - 28],
            [34, y - 28],
            [34, y - 14],
            [-34, y - 14],
          ],
          '#ffffff',
          0,
          a * 0.8
        );
        p.ring(0, 0, 105 * p.out(p.seg(p.t, 0.2, 0.6)), '#fff6c0', 5, 1 - p.seg(p.t, 0.2, 0.6));
        p.burst(0.2, 26, { kind: 'cross', c: ['#ffe9a0', '#ffffff'], y: -4, v: 220, up: 80, s: 3.4 });
        p.dust(0.2, 0, { c: '#efe2b8', r: 75 });
      },
    ],
    [
      'the body falls and the spirit rises',
      1.8,
      0,
      p => {
        const k = p.seg(p.t, 0.4, 1.6);
        p.body(fallen(p.topple(0.05, 0.45)));
        p.dust(0.45, 55);
        if (!k) return;
        const y = -100 * k;
        p.body({ act: 'idle', y, x: 10 + Math.sin(p.t * 5) * 5, tint: 'ghost', a: 0.65 * Math.sin(Math.min(1, k * 1.1) * Math.PI) ** 0.6 }); // prettier-ignore
        p.ring(12 + Math.sin(p.t * 5) * 5, y - 112, 17, '#ffe27a', 4, 1 - p.inn(k), 0.35);
        p.rise(0.5, 1.4, 14, { kind: 'cross', c: '#fff6c0', w: 60, v: 60, s: 2.6 });
      },
    ],
  ],

  dark: [
    [
      'dragged under by hands of shadow',
      1.6,
      0,
      p => {
        const open = Math.min(p.seg(p.t, 0, 0.2), 1 - p.seg(p.t, 1.15, 1.45)),
          k = p.inn(p.seg(p.t, 0.35, 1.1));
        p.pool(0, 56 * open, '#12081c', 0.95);
        p.body({ sink: 114 * k, x: Math.sin(p.t * 30) * 2, tint: 'shade', k: 0.7 * p.seg(p.t, 0.2, 0.9) });
        for (let i = 0; i < 5; i++) {
          const x = (i - 2) * 20,
            h = (46 + 26 * p.rand(i)) * p.out(p.seg(p.t, 0.05 * i, 0.3 + 0.05 * i)) * (1 - k),
            w = Math.sin(p.t * 9 + i * 2) * 7;
          p.fill([[x - 6, 2], [x - 4 + w * 0.5, -h * 0.6], [x - 9 + w, -h], [x - 3 + w, -h * 0.86], [x + w, -h * 1.12], [x + 3 + w, -h * 0.86], [x + 9 + w, -h], [x + 4 + w * 0.5, -h * 0.55], [x + 6, 2]], '#1d1029', 0, 0.95); // prettier-ignore
        }
        p.rise(0.1, 1.2, 14, { c: ['#a45cff', '#3a1d52'], v: 50 });
      },
    ],
    [
      'folds into a point and is gone',
      1.2,
      0,
      p => {
        const k = p.inn(p.seg(p.t, 0.1, 0.6)),
          out = p.seg(p.t, 0.6, 0.95);
        if (k < 1) p.body({ sx: 1 - k, sy: 1 - k, r: k * 9, tint: 'shade', k: k * 1.4 });
        const r = p.t < 0.6 ? 26 * p.seg(p.t, 0, 0.4) : 26 * (1 - out);
        p.ring(0, -50, r + 6, '#a45cff', 4, 0.9, 1);
        p.fill(Array.from({ length: 14 }, (_, i) => [Math.cos(i * 0.449) * r, -50 + Math.sin(i * 0.449) * r]), '#0c0512'); // prettier-ignore
        for (let i = 0; i < 12 && p.t < 0.6; i++) {
          const s = 1 - ((p.t * 2.2 + p.rand(i)) % 1),
            a = p.rand(i, 1) * 6.28 + p.t * 3;
          p.bit('spark', Math.cos(a) * 85 * s, -50 + Math.sin(a) * 85 * s, 3, '#a45cff', a, 1 - s);
        }
        p.ring(0, -50, 90 * p.out(out), '#c79bff', 5, out ? 1 - out : 0, 1);
      },
    ],
    [
      'withers to a husk and crumbles',
      1.6,
      0,
      p => {
        const k = p.seg(p.t, 0, 0.8),
          c = p.seg(p.t, 0.85, 1.4),
          o = { sx: 1 - 0.45 * k, sy: 1 - 0.18 * k, sf: true };
        if (c) p.erode(c, 'top', 'shade', o);
        else p.body({ ...o, tint: 'shade', k, r: -0.12 * k });
        p.rise(0, 0.8, 26, { c: ['#e14b4b', '#a45cff'], w: 60, h: 90, v: 50, drift: -130, s: 3, life: 0.5 });
        p.rise(0.85, 1.4, 16, { c: ['#2b1b38', '#4a3a57'], h: 60, v: 5, s: 3.4 });
        p.disc(0, 0, 34 * c, '#1d1029', 0.7);
      },
    ],
    [
      'the soul is torn out',
      1.6,
      0,
      p => {
        const k = p.out(p.seg(p.t, 0.1, 0.9));
        p.body(p.t < 0.6 ? { r: -0.2 * k, py: 0, tint: 'shade', k: k * 0.6 } : slumped(p.inn(p.seg(p.t, 0.6, 0.9)), { tint: 'shade', k: 0.6 })); // prettier-ignore
        if (p.t < 1.2) {
          const a = 0.8 * (1 - p.seg(p.t, 0.6, 1.2));
          for (let i = 0; i < 3; i++) p.body({ x: -k * (55 + i * 24), y: -k * 26 - i * 5, r: -0.3 * k, sx: 1 - k * 0.25, tint: 'violet', a: a * (1 - i * 0.3) }); // prettier-ignore
        }
        p.dust(0.9, 0, { c: '#4a3a57' });
        p.rise(0.1, 1, 16, { c: ['#c79bff', '#a45cff'], y: -30, v: 30, drift: -160, s: 3 });
      },
    ],
    [
      'breaks up into a flock of crows',
      1.6,
      0,
      p => {
        const k = p.seg(p.t, 0.15, 0.85);
        p.erode(k, 'top', p.t > 0.08 ? 'shade' : '');
        for (let i = 0; i < 16; i++) {
          const at = 0.15 + ((i % 8) / 8) * 0.6,
            s = p.t - at;
          if (s < 0) continue;
          const a = -0.5 - 2.1 * p.rand(i),
            v = 150 + 130 * p.rand(i, 1);
          p.bit('bird', (p.rand(i, 2) - 0.5) * 40 + Math.cos(a) * v * s, -95 + (i % 8) * 11 + Math.sin(a) * v * s, 6 + 4 * p.rand(i, 3), '#15101c', 0, 1 - p.seg(s, 0.4, 0.85)); // prettier-ignore
        }
        p.rise(0.15, 1, 14, { kind: 'page', c: '#1d1029', h: 80, v: -30, spin: 6, s: 2.6 });
      },
    ],
  ],

  arcane: [
    [
      'comes apart in rising cubes',
      1.4,
      0,
      p => {
        p.cut(
          'blocks',
          (i, b) => {
            const at = 0.1 + ((b.y + 110) / 110) * 0.55 + p.rand(i) * 0.15,
              s = p.seg(p.t, at, at + 0.5);
            return { y: -150 * p.inn(s), x: (p.rand(i, 1) - 0.5) * 60 * s, s: 1 - s * 0.7, r: s * 2, a: 1 - s };
          },
          p.t > 0.12 ? 'violet' : ''
        );
        p.ring(0, 0, 42, '#7fe3ff', 3, 0.8 * (1 - p.u));
        p.rise(0.1, 0.9, 18, { c: ['#7fe3ff', '#c79bff'], v: 120, s: 2.6 });
      },
    ],
    [
      'cut in three by turning runes',
      1.1,
      0,
      p => {
        const k = p.inn(p.seg(p.t, 0.25, 0.8));
        for (const [i, y] of [-66, -34].entries()) {
          const r = 60 * p.out(p.seg(p.t, i * 0.08, 0.2 + i * 0.08));
          p.ring(0, y, r, i ? '#c79bff' : '#7fe3ff', 3.5, 1 - p.seg(p.t, 0.5, 0.9), 0.3);
          for (let j = 0; j < 6; j++) p.bit('cross', Math.cos(p.t * 5 + j) * r, y + Math.sin(p.t * 5 + j) * r * 0.3, 4, '#f3e9ff', 0, 1 - p.seg(p.t, 0.5, 0.9)); // prettier-ignore
        }
        p.cut('thirds', i => ({ x: [70, -70, 70][i] * k, a: 1 - p.seg(p.t, 0.5, 0.95) }), p.t > 0.2 ? 'violet' : '');
        p.burst(0.25, 14, { c: ['#7fe3ff', '#c79bff'], v: 150, g: 0 });
      },
    ],
    [
      'drawn out into a thread of light',
      1.1,
      0,
      p => {
        const k = p.inn(p.seg(p.t, 0.08, 0.6));
        if (k < 1) p.body({ sx: Math.max(0.03, 1 - k), sy: 1 + 1.7 * k, sf: true, tint: 'violet', k: k * 2 });
        p.fill(
          [
            [-3 * k, 4],
            [0, -300 * k],
            [3 * k, 4],
          ],
          '#f3e9ff',
          0,
          1 - p.seg(p.t, 0.6, 0.85)
        );
        p.burst(0.6, 22, { kind: 'cross', c: ['#c79bff', '#7fe3ff'], y: -110, v: 150, g: 0, s: 3.5 });
        p.ring(0, 0, 60 * p.seg(p.t, 0.1, 0.6), '#c79bff', 3, 1 - p.seg(p.t, 0.4, 0.8));
      },
    ],
    [
      'flickers between places until none is left',
      1.3,
      0,
      p => {
        const j = Math.floor(p.t * 16),
          far = 12 + 70 * p.u;
        for (const [i, tint] of ['violet', 'water', ''].entries()) {
          if (p.rand(j, i) < p.u * 0.9) continue;
          const x = i < 2 ? (p.rand(j, i + 5) - 0.5) * 2 * far : 0;
          p.body({ x, tint: tint || undefined, a: i < 2 ? 0.55 : 1 - p.u * 0.6 });
        }
        p.rise(0, 1.1, 16, { c: ['#7fe3ff', '#c79bff'], w: 110, v: 15, s: 3, life: 0.3 });
      },
    ],
    [
      'drawn down into the seal beneath',
      1.5,
      0,
      p => {
        const k = p.seg(p.t, 0.2, 0.9),
          r = 54 * Math.min(p.out(p.seg(p.t, 0, 0.25)), 1 - p.seg(p.t, 1, 1.3));
        p.disc(0, 0, r, '#2a1a4a', 0.6);
        p.ring(0, 0, r, '#7fe3ff', 3.5);
        p.ring(0, 0, r * 0.7, '#c79bff', 2.5);
        for (let i = 0; i < 8; i++) {
          const a = p.t * 4 + (i / 8) * 6.283;
          p.bit('cross', Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.38, 4, '#f3e9ff');
        }
        if (k < 1)
          p.body({ sx: Math.cos(p.t * 22 * k) * (1 - 0.7 * k), sy: 1 - p.inn(k), sf: true, tint: 'violet', k });
        p.burst(0.9, 14, { kind: 'cross', c: '#c79bff', y: 0, v: 80, up: 160, s: 3 });
      },
    ],
  ],

  // ---------- weapons ----------
  sword: [
    [
      'cut through at the waist',
      1.5,
      0,
      p => {
        const k = p.inn(p.seg(p.t, 0.12, 0.5)),
          d = p.topple(0.7, 1);
        p.cut('waist', i => (i ? { r: d, x: d * 14, y: d * 14 } : { x: 48 * k, y: 58 * k, r: 1.35 * k }));
        p.slash(0, 0, -44, 0.07);
        p.dust(0.5, 50);
        p.dust(1, 25, { n: 4 });
      },
    ],
    [
      'cut from shoulder to hip; the top slides off',
      1.5,
      0,
      p => {
        const k = p.inn(p.seg(p.t, 0.25, 0.7)),
          d = p.topple(0.85, 1.15);
        p.cut('slant', i => (i ? { r: -d, x: -d * 14, y: d * 13 } : { x: 66 * k, y: 40 * k, r: 0.5 * k * k }));
        p.slash(0, 0, -46, 0.5, 90);
        p.dust(0.7, 60);
        p.dust(1.15, -25, { n: 4 });
      },
    ],
    [
      'loses its head; the body stands a moment longer',
      1.7,
      0,
      p => {
        const a = p.fly(p.t - 0.05, 75, 270, 850),
          kneel = p.out(p.seg(p.t, 0.5, 0.75)),
          d = p.topple(0.8, 1.12);
        p.cut('neck', i =>
          i
            ? { y: 14 * kneel + d * 10, r: -d, x: -d * 20 }
            : { x: a.x + 24 * p.seg(p.t, 0.7, 1.3), y: a.y + 68 * a.k, r: a.k * 5 + 4 * p.seg(p.t, 0.7, 1.3) }
        );
        p.slash(0, 0, -58, 0.05);
        p.dust(1.12, -30);
      },
    ],
    [
      'spun round by the cut and drops',
      1.3,
      0.5,
      p => {
        const k = p.out(p.seg(p.t, 0.05, 0.6)),
          d = p.topple(0.55, 0.88);
        p.body(fallen(d, { sx: k < 1 ? Math.cos(k * Math.PI * 4) : 1 }));
        p.slash(0, 0, -60, -0.35);
        p.slash(0.1, 0, -40, 0.3);
        p.dust(0.88, 55);
      },
    ],
    [
      'reels back, goes to its knees and falls on its face',
      1.7,
      0.4,
      p => {
        const kneel = p.out(p.seg(p.t, 0.5, 0.72)),
          d = p.topple(0.95, 1.25);
        if (p.t < 0.5) p.body({ act: 'walk', n: 5 - (Math.floor(p.t * 10) % 6), r: 0.22, py: 0 });
        else if (!d) p.body({ sink: 22 * kneel, r: 0.22 - 0.4 * kneel, py: 0 });
        else p.body(fallen(-Math.max(0.18, d), { sink: 22 * Math.max(0, 1 - d) }));
        p.slash(0, 0, -55, 0.8);
        p.dust(0.7, 0, { n: 3 });
        p.dust(1.25, -45);
      },
    ],
  ],

  dagger: [
    [
      'folds over the blade and tips forward',
      1.3,
      0,
      p => {
        const k = p.out(p.seg(p.t, 0, 0.2)),
          d = p.topple(0.5, 0.85);
        if (d < 0.38) p.body({ r: -0.38 * k, sy: 1 - 0.22 * k, py: 0 });
        else p.body(fallen(-d, { sy: 0.78 + 0.22 * p.seg(d, 0.38, 1.4) }));
        p.slash(0, -10, -45, 0, 36);
        p.dust(0.85, -45);
      },
    ],
    [
      'turns half round and sits down dead',
      1.5,
      0,
      p => {
        const k = p.seg(p.t, 0.05, 0.4),
          s = p.out(p.seg(p.t, 0.4, 0.7)),
          n = p.out(p.seg(p.t, 0.8, 1.1));
        p.body({ sx: k < 1 ? Math.cos(k * Math.PI * 2) : 1, sink: 34 * s, r: 0.12 * s + 0.35 * n, py: 0 });
        p.slash(0, 0, -60, 1.2, 40);
        p.slash(0.1, 6, -45, -0.9, 40);
        p.dust(0.68, 0, { n: 4 });
      },
    ],
    [
      'sways, then drops straight down',
      1.4,
      0,
      p => {
        const k = p.inn(p.seg(p.t, 0.65, 0.95));
        p.body(k ? slumped(k) : { act: 'idle', r: Math.sin(p.t * 9) * 0.2 * p.seg(p.t, 0.1, 0.5), py: 0 });
        p.slash(0, 0, -68, 0, 44);
        p.dust(0.95, 0);
      },
    ],
    [
      'left on its back with the dagger standing in it',
      1.6,
      0.3,
      p => {
        const d = p.topple(0, 0.32);
        p.body(fallen(d));
        // the dagger turns with the body, then stands up out of it
        const a = 1.5 - d,
          x = Math.sin(d) * 56,
          y = -Math.cos(d) * 56 - 16;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(-a);
        p.fill([[-3, 0], [-3, -15], [3, -15], [3, 0]], '#c9d0d6', 1.2); // prettier-ignore
        p.fill([[-9, -15], [9, -15], [9, -19], [-9, -19]], '#8a6a3a', 1.2); // prettier-ignore
        p.fill([[-3, -19], [3, -19], [3, -32], [-3, -32]], '#4a3022', 1.2); // prettier-ignore
        ctx.restore();
        p.dust(0.32, 55);
      },
    ],
    [
      'crossed by two quick cuts and falls in quarters',
      1.4,
      0,
      p => {
        const k = p.inn(p.seg(p.t, 0.3, 0.7));
        p.cut('thirds', i => ({ x: [44, -34, 6][i] * k, y: [62, 32, 6][i] * k, r: [1.6, -1.2, 0.3][i] * k }));
        p.slash(0, 0, -62, 0.75, 70);
        p.slash(0.12, 0, -40, -0.75, 70);
        p.dust(0.7, 10, { r: 55 });
      },
    ],
  ],

  bayonet: [
    [
      'hoisted on the bayonet and thrown over the shoulder',
      1.5,
      0,
      p => {
        const k = p.seg(p.t, 0, 0.6),
          e = k * k * (3 - 2 * k);
        if (k < 1) p.body({ x: -95 * e, y: -115 * Math.sin(e * Math.PI) + 38 * e, r: -4.6 * e });
        else p.body({ x: -95, y: 38 - 9 * Math.sin(p.seg(p.t, 0.6, 0.8) * Math.PI), r: -4.6 });
        p.dust(0.6, -95, { r: 50 });
        p.slash(0, 0, -50, 0, 50);
      },
    ],
    [
      'pushed back on the point, then slumps off it',
      1.5,
      1.3,
      p => {
        const s = p.inn(p.seg(p.t, 0.7, 1.05)),
          out = p.seg(p.t, 0.6, 0.75);
        if (out < 1) p.shaft(16 - 60 * out, -48, 0, 90, '#9aa3aa', 2, '#9aa3aa');
        p.body(s ? slumped(s) : { r: 0.24 + Math.sin(p.t * 30) * 0.03, py: 0 });
        for (const at of [0.05, 0.2, 0.4]) p.dust(at, 14, { n: 3, s: 6 });
        p.dust(1.05, 0);
      },
    ],
    [
      'doubles up and pitches forward',
      1.2,
      0.2,
      p => {
        const k = p.out(p.seg(p.t, 0, 0.14)),
          r = 4.35 * p.inn(p.seg(p.t, 0.3, 0.75));
        // forward over its own head, onto its back
        p.body({ r: -0.3 * k - r, y: -22 * Math.sin(p.seg(p.t, 0.3, 0.75) * Math.PI) + 36 * p.seg(p.t, 0.3, 0.75), sy: 1 - 0.25 * k }); // prettier-ignore
        p.slash(0, 0, -46, 0.1, 50);
        p.dust(0.75, -20, { r: 50 });
      },
    ],
    [
      'driven down and pinned, kicking',
      1.6,
      0,
      p => {
        const d = p.topple(0, 0.26),
          live = p.t > 0.3 && p.t < 0.95;
        p.body(fallen(d + (live ? Math.sin(p.t * 38) * 0.07 : 0)));
        const up = p.inn(p.seg(p.t, 1, 1.2));
        if (up < 1)
          p.shaft(Math.sin(d) * 50, -Math.cos(d) * 50 - 6 - 110 * up, 0.15 + d * 0.9, 85, '#9aa3aa', 2.2, '#6a4a30');
        p.dust(0.26, 50);
        if (live) p.dust(0.55, 90, { n: 2, s: 5 });
      },
    ],
    [
      'wrenched round on the blade, down on one knee, over',
      1.6,
      0.3,
      p => {
        const k = p.seg(p.t, 0.1, 0.45),
          kneel = p.out(p.seg(p.t, 0.45, 0.65)),
          d = p.topple(0.9, 1.2);
        const sx = k < 1 ? Math.cos(k * Math.PI) : -1;
        if (d) p.body(fallen(Math.max(0.14, d), { sx: -1, sink: 20 * Math.max(0, 1 - d) }));
        else p.body({ sx, sink: 20 * kneel, r: 0.14 * kneel, py: 0 });
        p.slash(0, 0, -52, -0.2, 55);
        p.dust(0.65, 0, { n: 3 });
        p.dust(1.2, 50);
      },
    ],
  ],

  axe: [
    [
      'split down the middle',
      1.5,
      0,
      p => {
        const k = p.seg(p.t, 0.18, 0.62),
          r = 1.45 * k * k;
        p.cut('split', (i, b) => {
          const s = i ? 1 : -1; // each half goes over its own boot
          return { r: s * r, x: s * Math.sin(r) * 50 - b.x * (1 - Math.cos(r)) * 0.4, y: (1 - Math.cos(r)) * 42 };
        });
        p.slash(0, 0, -55, 1.55, 90);
        p.dust(0.62, -45);
        p.dust(0.62, 45);
      },
    ],
    [
      'hewn in two, the top spinning away',
      1.5,
      0,
      p => {
        const a = p.fly(p.t - 0.04, 170, 190, 850),
          d = p.topple(0.55, 0.88);
        p.cut('waist', i => (i ? { r: -d, x: -d * 14, y: d * 14 } : { x: a.x, y: a.y + 56 * a.k, r: a.k * 7.8 }));
        p.slash(0, 0, -44, 0.15, 100);
        p.dust(0.5, 85);
        p.dust(0.88, -25, { n: 4 });
      },
    ],
    [
      'the head goes high; the body is knocked down with it',
      1.7,
      0.6,
      p => {
        const a = p.fly(p.t, 30, 420, 900),
          d = p.topple(0.08, 0.45);
        p.cut('neck', i => (i ? { r: d, x: d * 20, y: d * 11 } : { x: a.x, y: a.y + 68 * a.k, r: -a.k * 14 }));
        p.slash(0, 0, -60, -0.3, 95);
        p.dust(0.45, 45);
        p.dust(0.94, 30, { n: 3, s: 5 });
      },
    ],
    [
      'chopped down like a tree',
      1.6,
      0,
      p => {
        const d = p.topple(0.45, 1);
        const lean = 0.06 * Math.sin(p.t * 40) * (1 - p.seg(p.t, 0, 0.3));
        p.cut('waist', (i, b) => {
          if (i) return { r: lean };
          // the top hinges on the far side of the cut
          const hx = 26,
            hy = -40,
            dx = b.x - hx,
            dy = b.y - hy,
            C = Math.cos(d),
            S = Math.sin(d);
          return { r: d, x: hx + dx * C - dy * S - b.x, y: hy + dx * S + dy * C - b.y + 30 * p.inn(d / 1.5) };
        });
        p.slash(0, 0, -44, 0.05, 90);
        p.burst(0, 8, { c: ['#cfc6ae', '#8a7a63'], y: -42, v: 120, s: 3, spin: 8 });
        p.dust(1, 70, { r: 50 });
      },
    ],
    [
      'bowled over sideways, turning flat in the air',
      1.3,
      2,
      p => {
        const a = p.fly(p.t, 10, 170, 900);
        p.body({ x: a.x, y: a.y - 12 * a.k, r: 1.5 * p.out(Math.min(1, a.k * 2.5)), sx: a.k < 1 ? 0.75 + 0.3 * Math.cos(a.k * 13) : 1, py: -50 + 50 * a.k }); // prettier-ignore
        p.slash(0, 0, -50, 0.25, 100);
        p.dust(0.38, 40, { r: 55 });
        p.dust(0.6, 40, { n: 3 });
      },
    ],
  ],

  mace: [
    [
      'flattened where it stands',
      1.4,
      0,
      p => {
        const k = p.inn(p.seg(p.t, 0.03, 0.14)),
          b = Math.sin(p.seg(p.t, 0.14, 0.4) * Math.PI * 2) * (1 - p.seg(p.t, 0.14, 0.4)) * 0.12;
        p.body({ sx: 1 + 0.75 * k, sy: 1 - 0.78 * k + b, sf: true });
        p.ring(0, 0, 80 * p.out(p.seg(p.t, 0.12, 0.4)), '#e9e4d4', 4, 1 - p.seg(p.t, 0.12, 0.4));
        p.dust(0.14, 0, { r: 65, s: 11, n: 8 });
      },
    ],
    [
      'sent flying across the field',
      1.6,
      4,
      p => {
        const a = p.fly(p.t, 20, 330, 850);
        p.body({ x: a.x, y: a.y + 38 * a.k, r: a.k * 14.1 });
        p.burst(0, 8, { kind: 'cross', c: ['#fffdf0', '#ffe9a0'], v: 170, g: 0, s: 5, life: 0.3 });
        p.dust(0.78, 20, { r: 60 });
        p.dust(1.05, 20, { n: 4 });
      },
    ],
    [
      'hammered into the ground like a nail',
      1.5,
      0,
      p => {
        let sink = 0;
        for (const at of [0.04, 0.3, 0.56]) sink += 27 * p.out(p.seg(p.t, at, at + 0.07));
        p.pool(0, 34 * p.seg(p.t, 0, 0.1), '#2a1d12', 0.8);
        p.body({ sink, act: 'idle', sx: 1.05 });
        for (let i = 0; i < 6; i++) p.rock((i - 2.5) * 15, 7 + (i % 2) * 3, 6 * p.seg(sink, 0, 80), i);
        for (const at of [0.04, 0.3, 0.56]) {
          p.dust(at + 0.05, 0, { n: 5, r: 40 });
          p.burst(at + 0.05, 7, { c: ['#8a7a63', '#5a4a38'], y: 0, v: 80, up: 120, s: 3.5, spin: 6, life: 0.4 });
        }
      },
    ],
    [
      'hits the ground so hard it bounces',
      1.6,
      0.8,
      p => {
        const d = 1.5 * p.inn(p.seg(p.t, 0, 0.2)),
          b1 = Math.sin(p.seg(p.t, 0.2, 0.62) * Math.PI) * 62,
          b2 = Math.sin(p.seg(p.t, 0.62, 0.86) * Math.PI) * 20;
        p.body(fallen(d, { y: -10 - b1 - b2, r: d + 0.35 * Math.sin(p.seg(p.t, 0.2, 0.62) * Math.PI) }));
        p.dust(0.2, 50, { r: 65, s: 12 });
        p.dust(0.62, 50);
        p.dust(0.86, 50, { n: 3 });
      },
    ],
    [
      'broken apart like crockery',
      1.4,
      0,
      p => {
        if (p.t < 0.06) return p.body({ tint: 'white', k: 0.7 });
        p.cut('shards', (i, b) => {
          const a = p.fly(p.t - 0.06, 90 + b.x + 120 * p.rand(i), 60 - b.y * p.rand(i, 1) * 1.6, 1000);
          return { x: a.x, y: a.y - a.k * (b.y + 7), r: a.k * (p.rand(i, 2) - 0.3) * 8 };
        });
        p.burst(0, 10, { kind: 'cross', c: '#fffdf0', v: 160, g: 0, s: 5, life: 0.3 });
        p.dust(0.35, 60, { r: 60 });
      },
    ],
  ],

  staff: [
    [
      'legs swept away, flat on its back',
      1.3,
      0,
      p => {
        const a = p.seg(p.t, 0, 0.42),
          y = Math.sin(a * Math.PI) * 48;
        p.body({ y: -y + 13 * a, r: 1.5 * p.out(p.seg(p.t, 0, 0.24)), py: -50 + 25 * a, x: -14 * a });
        p.slash(0, 0, -10, 0, 80, '#e9e4d4');
        p.dust(0.42, 10, { r: 60 });
      },
    ],
    [
      'rapped on the head; sways, seeing stars',
      1.8,
      0,
      p => {
        const d = p.topple(1, 1.35);
        const w = Math.sin(p.t * 7) * 0.2 * (1 - p.seg(p.t, 0.9, 1));
        p.body(d ? fallen(-d) : { act: 'idle', r: w, py: 0 });
        if (p.t < 1.05)
          for (let i = 0; i < 4; i++) {
            const a = p.t * 7 + i * 1.57;
            p.bit('cross', Math.sin(w) * 105 + Math.cos(a) * 28, -112 + Math.sin(a) * 9, 5.5, '#ffe27a');
          }
        p.dust(1.35, -50);
      },
    ],
    [
      'shoved back stiffly, teeters, tips over',
      1.5,
      1.4,
      p => {
        const d = p.topple(0.8, 1.12);
        p.body(
          d ? fallen(Math.max(0.1, d), { act: 'idle' }) : { act: 'idle', r: 0.1 + 0.12 * Math.sin(p.t * 8), py: 0 }
        );
        for (const at of [0.02, 0.15, 0.32]) p.dust(at, 0, { n: 3, s: 6 });
        p.dust(1.12, 55);
      },
    ],
    [
      'spun like a top until it drops',
      1.5,
      0.4,
      p => {
        const k = p.out(p.seg(p.t, 0, 0.95)),
          s = p.inn(p.seg(p.t, 0.9, 1.15));
        p.body(s ? slumped(s) : { sx: Math.cos(k * Math.PI * 10), r: 0.14 * Math.sin(p.t * 11), py: 0 }); // prettier-ignore
        p.ring(0, 0, 38, '#e9e4d4', 2.5, 0.7 * (1 - k), 0.4);
        p.dust(1.15, 0);
      },
    ],
    [
      'flipped heels over head onto its face',
      1.3,
      0.8,
      p => {
        const a = p.seg(p.t, 0, 0.58);
        p.body({ y: -Math.sin(a * Math.PI) * 88 + 34 * a, r: 7.8 * a });
        p.slash(0, 0, -20, -1.1, 70, '#e9e4d4');
        p.dust(0.58, 0, { r: 60 });
      },
    ],
  ],

  book: [
    [
      'slapped down in a flurry of pages',
      1.5,
      0.4,
      p => {
        p.body(fallen(p.topple(0.05, 0.42)));
        p.burst(0, 20, { kind: 'page', c: ['#efe6cc', '#fffbe8', '#d8c9a4'], y: -80, v: 170, up: 60, g: 130, s: 6, spin: 8, life: 1.3 }); // prettier-ignore
        p.dust(0.42, 55);
      },
    ],
    [
      'lulled to sleep for good',
      1.8,
      0,
      p => {
        const s = p.out(p.seg(p.t, 0.05, 0.75)),
          d = p.topple(0.8, 1.25);
        p.body(
          d
            ? fallen(Math.max(0.2, d), { act: 'idle', sink: 26 * Math.max(0, 1 - d) })
            : { act: 'idle', sink: 26 * s, r: 0.2 * s, py: 0 }
        );
        p.rise(0, 1.2, 9, { kind: 'page', c: ['#efe6cc', '#fffbe8'], y: -90, w: 80, h: 30, v: -45, spin: 5, s: 5.5, life: 1 }); // prettier-ignore
      },
    ],
    [
      'turns to paper, is crumpled up and blown off',
      1.6,
      1.6,
      p => {
        const k = p.seg(p.t, 0.4, 0.75),
          a = p.fly(p.t - 0.8, 10, 90, 500);
        if (k < 1)
          p.body({ tint: 'paper', k: p.seg(p.t, 0, 0.3), sx: 1 - 0.7 * k, sy: 1 - 0.75 * k, r: k * 2, sf: true });
        else {
          p.rock(a.x, a.y - 14, 16, 4, '#efe6cc', p.t * 7);
          p.fill([[a.x - 7, a.y - 18], [a.x + 6, a.y - 12], [a.x + 1, a.y - 7]], '#cfc09a', 0.6); // prettier-ignore
        }
        p.burst(0.75, 6, { kind: 'page', c: '#efe6cc', y: -20, v: 90, s: 3.5, spin: 8 });
      },
    ],
    [
      'turns to ink and spills',
      1.5,
      0,
      p => {
        const k = p.seg(p.t, 0, 0.35),
          m = p.inn(p.seg(p.t, 0.35, 0.7));
        p.pool(0, 66 * p.out(m), '#14131c', 0.95);
        if (m < 1) p.body({ tint: 'ink', k, sy: 1 - 0.95 * m, sx: 1 + 0.4 * m, sf: true });
        p.burst(0.65, 22, { kind: 'drop', c: ['#14131c', '#2c2a3c'], y: 0, v: 130, up: 150, s: 4 });
        for (let i = 0; i < 5; i++) p.fill([[(i - 2) * 17 - 4, 3], [(i - 2) * 17 + 4, 1], [(i - 2) * 17 + 2, 6]], '#d8c9a4', 0, p.seg(p.t, 0.8, 1.1) * 0.7); // prettier-ignore
      },
    ],
    [
      'shut flat like a book and flutters down',
      1.5,
      0,
      p => {
        const k = p.inn(p.seg(p.t, 0.05, 0.3)),
          s = p.seg(p.t, 0.35, 1.05);
        if (s <= 0) p.body({ sx: Math.max(0.05, 1 - k), tint: 'paper', k: 0.5 * k });
        else p.body({ sx: 0.2 + 0.5 * Math.abs(Math.sin(s * 9)), r: 1.5 * s + Math.sin(s * 9) * 0.25 * (1 - s), x: Math.sin(s * 9) * 32 * (1 - s), y: -38 * Math.sin(Math.min(1, s * 1.4) * Math.PI) + 38 * s, tint: 'paper', k: 0.5 }); // prettier-ignore
        p.burst(0.3, 6, { kind: 'page', c: ['#efe6cc', '#fffbe8'], v: 120, g: 90, s: 5, spin: 8, life: 1 });
      },
    ],
  ],

  fists: [
    [
      'uppercut: up off its feet and over',
      1.4,
      0.9,
      p => {
        const a = p.fly(p.t, 10, 270, 900);
        p.body({ x: a.x - 20 * a.k, y: a.y - 12 * a.k, r: 1.5 * p.out(a.k), py: -50 + 50 * a.k });
        p.burst(0, 7, { kind: 'cross', c: ['#fffdf0', '#ffe9a0'], y: -90, v: 130, g: 0, s: 5, life: 0.28 });
        p.dust(0.6, 40, { r: 55 });
      },
    ],
    [
      'out cold, stiff as a board',
      1.2,
      0,
      p => {
        p.body(fallen(p.topple(0.12, 0.5), { act: 'idle' }));
        p.burst(0, 6, { kind: 'cross', c: '#fffdf0', y: -80, v: 120, g: 0, s: 5, life: 0.25 });
        p.dust(0.5, 55, { r: 55 });
      },
    ],
    [
      'winded, bends double and lies down',
      1.5,
      0,
      p => {
        const k = p.out(p.seg(p.t, 0, 0.15)),
          d = p.topple(0.7, 1.05);
        if (d < 0.45) p.body({ r: -0.45 * k, sy: 1 - (0.28 + 0.04 * Math.sin(p.t * 14)) * k, py: 0 });
        else p.body(fallen(-d, { sy: 0.72 + 0.28 * p.seg(d, 0.45, 1.4) }));
        p.dust(1.05, -45);
      },
    ],
    [
      'the head snaps round and the rest follows',
      1.3,
      0.3,
      p => {
        const d = p.topple(0.4, 0.72),
          turn = p.out(p.seg(p.t, 0, 0.1)) * (1 - p.seg(p.t, 0.22, 0.4));
        if (!d)
          p.cut('neck', i => (i ? { r: 0.12 * p.seg(p.t, 0.1, 0.4) } : { r: 0.7 * turn, x: 12 * turn, y: 3 * turn })); // prettier-ignore
        else p.body(fallen(d, { sx: Math.cos(Math.min(1, d / 1.5) * Math.PI * 2) }));
        p.burst(0, 6, { kind: 'cross', c: '#fffdf0', x: -14, y: -78, v: 120, g: 0, s: 5, life: 0.25 });
        p.dust(0.72, 50);
      },
    ],
    [
      'skids back on its heels, sits, keels over',
      1.6,
      1.5,
      p => {
        const s = p.out(p.seg(p.t, 0.55, 0.8)),
          d = p.topple(1, 1.3);
        p.body(
          d ? fallen(Math.max(0.35, d), { sink: 32 * Math.max(0, 1 - d) }) : { sink: 32 * s, r: 0.3 + 0.05 * s, py: 0 }
        );
        for (const at of [0.02, 0.15, 0.3, 0.48]) p.dust(at, 8, { n: 3, s: 6 });
        p.dust(1.3, 50);
      },
    ],
  ],

  bow: [
    [
      'falls back with the arrow in its chest',
      1.4,
      0.3,
      p => {
        const d = p.topple(0.1, 0.5);
        p.shaft(Math.sin(d) * 58 + 4, -Math.cos(d) * 58 - 12 * (d / 1.5), d, 44);
        p.body(fallen(d));
        if (d > 0.5) p.shaft(60, -24, 1.35, 40);
        p.dust(0.5, 55);
      },
    ],
    [
      'looks down at the arrow, then slumps',
      1.7,
      0,
      p => {
        const s = p.inn(p.seg(p.t, 0.8, 1.15));
        p.body(s ? slumped(s) : { act: 'idle', r: -0.12 * p.seg(p.t, 0.2, 0.4) + 0.03 * Math.sin(p.t * 12), py: 0 });
        const [x, y, r] = slumpSpot(s, 56);
        p.shaft(x + 2, y, r + 0.05, 46);
        p.dust(1.15, 0);
      },
    ],
    [
      'to its knees, then onto its face, arrow in the air',
      1.6,
      0,
      p => {
        const k = p.out(p.seg(p.t, 0.2, 0.45)),
          d = p.topple(0.75, 1.08);
        p.body(d ? fallen(-Math.max(0.1, d), { sink: 22 * Math.max(0, 1 - d) }) : { sink: 22 * k, r: -0.1 * k, py: 0 });
        // it went right through: the point stands out of the back
        const r = d || 0.1 * k;
        p.shaft(-Math.sin(r) * 56 + 20 * Math.cos(r), -Math.cos(r) * 56 + 22 * (d ? Math.max(0, 1 - d) : k) - 20 * Math.sin(r) - (d ? 8 : 0), -r, 26); // prettier-ignore
        p.dust(0.45, 0, { n: 3 });
        p.dust(1.08, -45);
      },
    ],
    [
      'turned about by the arrow and thrown down',
      1.3,
      0.7,
      p => {
        const k = p.seg(p.t, 0, 0.45),
          d = p.topple(0.35, 0.68),
          sx = k < 1 ? Math.cos(k * Math.PI * 2) : 1;
        p.body(fallen(d, { sx }));
        p.shaft(Math.sin(d) * 66 + 6 * sx, -Math.cos(d) * 66 - 14, d + (sx < 0 ? Math.PI : 0), 40);
        p.dust(0.68, 55);
      },
    ],
    [
      'stuck full of arrows, one after another',
      1.7,
      0.4,
      p => {
        const d = p.topple(0.8, 1.15),
          hits = [0, 0.22, 0.42, 0.58];
        let jolt = 0;
        for (const at of hits)
          jolt += 0.09 * Math.sin(p.seg(p.t, at, at + 0.16) * Math.PI) + 0.03 * p.seg(p.t, at, at + 0.1);
        const r = Math.max(jolt, d);
        p.body(fallen(r));
        for (const [i, at] of hits.entries()) {
          const s = p.seg(p.t, at - 0.08, at);
          if (!s) continue;
          const h = [58, 74, 44, 66][i],
            far = -160 * (1 - s);
          p.shaft(Math.sin(r) * h + far, -Math.cos(r) * h - 12 * (r / 1.5), r + [0.05, 0.3, -0.15, 0.12][i], 40);
        }
        p.dust(1.15, 55);
      },
    ],
  ],

  crossbow: [
    [
      'snatched off its feet by the bolt',
      1.4,
      3,
      p => {
        const k = p.seg(p.t, 0, 0.5);
        p.body({ r: 1.5 * p.out(p.seg(p.t, 0, 0.16)), y: -26 * (1 - k * k) - 10, py: -50 + 50 * p.seg(p.t, 0, 0.16) });
        p.shaft(58, -34 * (1 - k * k) - 14, 0, 34, '#5a4030', 2.4, '#8f4038');
        p.dust(0.5, 30, { r: 55 });
        for (const at of [0.62, 0.78]) p.dust(at, 0, { n: 3 });
      },
    ],
    [
      'shot clean through; stands, then drops',
      1.5,
      0,
      p => {
        const s = p.inn(p.seg(p.t, 0.6, 0.85));
        if (p.t < 0.12) p.shaft(20 + 1500 * p.t, -54, 0, 34, '#5a4030', 2.4, '#8f4038');
        p.body(s ? slumped(s) : { act: 'idle', x: 3 * Math.sin(p.t * 50) * (1 - p.seg(p.t, 0, 0.2)) });
        if (!s) p.disc(2, -54, 6, '#0c0908', p.seg(p.t, 0.03, 0.08));
        p.burst(0, 10, { c: ['#cfc6ae', '#8a7a63'], x: 16, y: -54, v: 190, dir: 0, spread: 0.7, s: 3, life: 0.4 });
        p.dust(0.85, 0);
      },
    ],
    [
      'nailed to the ground, leaning on the bolt',
      1.7,
      0.3,
      p => {
        const k = p.out(p.seg(p.t, 0, 0.16)),
          sag = p.inn(p.seg(p.t, 1, 1.3));
        p.shaft(60, 0, 0.95, 74, '#5a4030', 2.6, '#8f4038');
        p.body({
          r: 0.75 * k + 0.75 * sag + 0.05 * Math.sin(p.t * 34) * (1 - p.seg(p.t, 0.1, 0.6)),
          py: 0,
          y: -10 * sag,
        });
        p.burst(0.1, 8, { c: ['#8a7a63', '#5a4a38'], x: 60, y: 0, v: 80, up: 90, s: 3 });
        p.dust(1.3, 55);
      },
    ],
    [
      'struck in the head and flipped over backwards',
      1.4,
      1.2,
      p => {
        const a = p.seg(p.t, 0, 0.55);
        p.body({ y: -62 * Math.sin(a * Math.PI) + 34 * a, r: 4.65 * a });
        p.burst(0, 6, { kind: 'cross', c: '#fffdf0', y: -88, v: 120, g: 0, s: 4.5, life: 0.22 });
        p.dust(0.55, 0, { r: 60 });
      },
    ],
    [
      'rolls over backwards twice and stops',
      1.6,
      2.6,
      p => {
        const k = p.out(p.seg(p.t, 0, 1.05));
        p.body({ r: k * 14.05, y: 14 * p.seg(p.t, 0, 0.2) + 20 * k, sy: 1 - 0.3 * Math.sin(Math.min(1, k) * Math.PI) });
        for (const at of [0.06, 0.2, 0.42, 0.75]) p.dust(at, -10, { n: 3 });
      },
    ],
  ],

  musket: [
    [
      'blown off its feet in a cloud of smoke',
      1.5,
      2.2,
      p => {
        const a = p.fly(p.t, 10, 150, 850);
        p.body({ x: a.x - 20, y: a.y - 12, r: 1.5 * p.out(Math.min(1, a.k * 1.6)), py: 0 });
        p.dust(0, -10, { y: -50, c: '#8d8780', r: 40, s: 12, up: 30, life: 0.8 });
        p.burst(0, 12, { c: ['#ffd27a', '#2b2421'], y: -55, v: 230, dir: 0, spread: 1.4 });
        p.dust(0.36, 45, { r: 60 });
      },
    ],
    [
      'stands as if nothing happened, then falls flat',
      1.7,
      0,
      p => {
        const d = p.topple(0.85, 1.2);
        p.body(d ? fallen(-d, { act: 'idle' }) : { act: 'idle', x: p.t < 0.12 ? 4 * Math.sin(p.t * 90) : 0 });
        p.rise(0.05, 0.85, 10, { c: ['#b5aea4', '#8d8780'], x: 6, y: -54, w: 6, h: 4, v: 55, s: 4.5 });
        p.dust(1.2, -55, { r: 55 });
      },
    ],
    [
      'spun round by the ball and dropped',
      1.3,
      0.9,
      p => {
        const k = p.out(p.seg(p.t, 0, 0.5)),
          d = p.topple(0.4, 0.7);
        p.body(fallen(-d, { sx: k < 1 ? Math.cos(k * Math.PI * 5) : -1 }));
        p.burst(0, 10, { c: ['#cfc6ae', '#ffd27a'], y: -62, v: 190, dir: 0.4, spread: 1.6 });
        p.dust(0, 8, { y: -58, c: '#8d8780', n: 4, r: 24 });
        p.dust(0.7, -50);
      },
    ],
    [
      'the legs go from under it',
      1.3,
      0,
      p => {
        const a = p.seg(p.t, 0, 0.36);
        // feet flung back, chest down
        p.body({ r: -1.5 * p.inn(a), py: -62, y: 50 * p.inn(a), x: 12 * a });
        p.burst(0, 12, { c: ['#cfc6ae', '#8a7a63'], y: -14, v: 170, dir: 0, spread: 1.3 });
        p.dust(0, 6, { y: -12, c: '#8d8780', n: 4, r: 28 });
        p.dust(0.36, -20, { r: 60 });
      },
    ],
    [
      'blasted in two',
      1.5,
      0,
      p => {
        const a = p.fly(p.t, 230, 130, 800),
          d = p.topple(0.35, 0.7);
        p.cut('waist', i => (i ? { r: d, x: d * 14, y: d * 14 } : { x: a.x, y: a.y + 54 * a.k, r: 1.5 * a.k }));
        p.dust(0, 0, { y: -48, c: '#8d8780', r: 48, s: 13, up: 26, n: 8, life: 0.8 });
        p.burst(0, 18, { c: ['#ffd27a', '#cfc6ae', '#2b2421'], y: -46, v: 280, dir: 0, spread: 1.8 });
        p.dust(0.33, 90);
        p.dust(0.7, 25, { n: 3 });
      },
    ],
  ],

  torch: [
    [
      'burns down like a candle',
      1.7,
      0,
      p => {
        const k = p.seg(p.t, 0.45, 1.45);
        if (k) p.erode(k * 0.92, 'top', 'glow');
        else p.body({ tint: 'glow', k: p.seg(p.t, 0.05, 0.45) });
        for (let i = 0; i < 4; i++) p.flame((i - 1.5) * 13, -86 * (1 - k) + 2, 13 * (1 - k * 0.6), i);
        p.pool(0, 34 * k, '#3a2418', 0.8);
        p.rise(0.2, 1.4, 14, { c: ['#5b514a', '#ff8a3d'], y: -70 * (1 - k), h: 20, w: 30, v: 80 });
      },
    ],
    [
      'falls smouldering and glows out',
      1.8,
      0.3,
      p => {
        const d = p.topple(0.1, 0.48);
        p.body(fallen(d, { tint: 'char', k: p.seg(p.t, 0.2, 1.2) }));
        p.burst(0, 12, { c: ['#ff8a3d', '#ffd27a'], v: 150 });
        p.dust(0.48, 55, { c: '#4a4038' });
        for (let i = 0; i < 7 && p.t > 0.45; i++) p.disc(12 + i * 13, -12 - 9 * p.rand(i), 4, '#ff7a2e', (0.5 + 0.5 * Math.sin(p.t * 9 + i * 2)) * (1 - p.seg(p.t, 1, 1.6))); // prettier-ignore
        p.rise(0.5, 1.5, 14, { c: ['#5b514a', '#7a7068', '#ff8a3d'], x: 55, w: 90, h: 6, v: 55, s: 4 });
      },
    ],
    [
      'runs in circles with its head alight',
      1.8,
      0,
      p => {
        const k = p.seg(p.t, 0, 1.15),
          a = k * 11,
          r = 34 * Math.sin(Math.min(1, k * 1.2) * Math.PI * 0.8),
          d = p.topple(1.15, 1.45),
          x = Math.cos(a) * r,
          y = Math.sin(a) * r * 0.45;
        ctx.save();
        ctx.translate(x, y);
        if (d) p.body(fallen(d, { tint: 'char', k: 0.7 }));
        else
          p.body({ act: 'walk', n: Math.floor(p.t * 18) % 6, sx: Math.sin(a) > 0 ? -1 : 1, tint: 'char', k: k * 0.7 });
        ctx.restore();
        for (let i = 0; i < 4 && !d; i++) p.flame(x + (i - 1.5) * 10, y - 88, 13, i);
        p.rise(0, 1.2, 16, { c: ['#ff8a3d', '#5b514a'], y: -60, w: 70, h: 40, v: 80 });
        p.dust(1.45, x + 55);
      },
    ],
    [
      'knocked back in a shower of sparks',
      1.4,
      1.4,
      p => {
        const a = p.fly(p.t, 10, 170, 900);
        p.body({ x: a.x - 20, y: a.y - 12, r: 1.5 * p.out(a.k), py: 0, tint: 'char', k: 0.4 });
        p.burst(0, 34, { c: ['#ffe9a0', '#ff8a3d', '#ffd27a'], v: 290, y: -60, s: 3, life: 0.8 });
        p.burst(0.38, 14, { c: ['#ff8a3d', '#ffd27a'], x: 50, y: -4, v: 120, up: 80, s: 2.6 });
        p.dust(0.38, 45, { c: '#4a4038' });
      },
    ],
    [
      'glows through like a coal and falls to embers',
      1.6,
      0,
      p => {
        if (p.t < 0.6) {
          p.body({ tint: 'glow', k: p.seg(p.t, 0, 0.5), x: Math.sin(p.t * 44) * 1.6 });
          p.disc(0, 0, 44, '#ff8a3d', 0.35 * p.seg(p.t, 0, 0.5));
        } else
          for (const [tint, a] of [
            ['glow', 1],
            ['char', p.seg(p.t, 0.8, 1.35)],
          ])
            // prettier-ignore
            p.cut(
              'shards',
              (i, b) => {
                const s = p.seg(p.t, 0.6 + 0.15 * p.rand(i), 0.9 + 0.15 * p.rand(i));
                return { x: b.x * 0.35 * s + (p.rand(i, 1) - 0.5) * 34 * s, y: (-b.y - 4 - 8 * p.rand(i, 2)) * p.inn(s), r: s * (p.rand(i, 3) - 0.5) * 4, s: 1 - 0.35 * s, a }; // prettier-ignore
              },
              tint
            );
        p.rise(0.3, 1.4, 22, { c: ['#ff8a3d', '#ffd27a'], h: 40, v: 80, s: 2.6 });
      },
    ],
  ],

  // ballista bolts, field turrets, spiked barricades and traps
  impale: [
    [
      'carried off on the bolt',
      1.3,
      5,
      p => {
        const k = p.seg(p.t, 0, 0.7);
        p.shaft(74, -54 + 34 * p.inn(k), 0.06, 130, '#6a4a30', 3.4, '#8f4038');
        p.body({ r: 0.9 + 0.6 * k, y: 38 * k - 26 * (1 - k) });
        p.dust(0.05, 0, { n: 4 });
        p.dust(0.68, 30, { r: 55 });
      },
    ],
    [
      'lifted on spikes, and left there',
      1.7,
      0,
      p => {
        const h = p.out(p.seg(p.t, 0, 0.1)) * (1 - p.inn(p.seg(p.t, 1.15, 1.45)));
        for (const x of [-30, 0, 30]) p.spike(x, 66 * h, 6, '#7d858c');
        p.body({ y: -36 * h + 38 * p.seg(p.t, 1.15, 1.45), r: 0.5 + 0.9 * p.seg(p.t, 0.1, 0.5), x: 0 });
        for (const x of [-16, 16]) p.spike(x, 58 * h, 6, '#a9b2b9');
        p.dust(1.45, 0);
      },
    ],
    [
      'pinned upright, then slides down the shaft',
      1.7,
      0.4,
      p => {
        const s = p.inn(p.seg(p.t, 0.5, 1.2));
        p.shaft(52, 4, 0.7, 120, '#6a4a30', 3.2, '#8f4038');
        p.body({ sink: 30 * s, r: 0.18 + 0.6 * s, py: 0, sy: 1 - 0.2 * s, sf: true });
        p.burst(0, 10, { c: ['#8a7a63', '#5a4a38'], x: 50, y: 0, v: 90, up: 110, s: 3.4 });
        p.dust(1.2, 20, { n: 4 });
      },
    ],
    [
      'torn in two by the bolt',
      1.4,
      0,
      p => {
        const a = p.fly(p.t, 290, 110, 800),
          k = p.inn(p.seg(p.t, 0.15, 0.5));
        p.cut('slant', i => (i ? { r: -1.4 * k, x: -20 * k, y: 22 * k } : { x: a.x, y: a.y + 58 * a.k, r: a.k * 4.6 }));
        if (p.t < 0.3) p.shaft(40 + 900 * p.t, -52, 0, 110, '#6a4a30', 3.4, '#8f4038');
        p.burst(0, 14, { c: ['#cfc6ae', '#8a7a63'], v: 230, dir: 0, spread: 1.4, s: 3.4 });
        p.dust(0.28, 90);
        p.dust(0.5, -30, { n: 4 });
      },
    ],
    [
      'riddled with holes and falls to bits',
      1.6,
      0.3,
      p => {
        const j = Math.floor(p.t * 22);
        if (p.t < 0.7) {
          p.body({ x: (p.rand(j) - 0.4) * 9, r: 0.1 + (p.rand(j, 1) - 0.5) * 0.2, py: 0 });
          for (let i = 0; i < 7; i++) if (p.t > i * 0.09) p.disc((p.rand(i, 3) - 0.5) * 26, -28 - 56 * p.rand(i, 4), 5, '#0c0908', 0.95); // prettier-ignore
          for (let i = 0; i < 7; i++) p.shaft(-20 + 1300 * (p.t - i * 0.09), -28 - 56 * p.rand(i, 4), 0, 26, '#6a4a30', 1.8, '#8f4038'); // prettier-ignore
          return;
        }
        const k = p.inn(p.seg(p.t, 0.7, 1));
        p.cut('thirds', i => ({ x: [40, 10, -8][i] * k, y: [66, 36, 6][i] * k, r: [1.5, 0.8, -0.3][i] * k }));
        p.dust(1, 15, { r: 50 });
      },
    ],
  ],
};
