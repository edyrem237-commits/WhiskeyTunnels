// Enemy sprites drawn in code: one posed body, with floating hands and no drawn arms or legs like the party's, that every kind of enemy dresses in
// its own head, clothes and weapon. Each pose is painted once into a small canvas and stamped after that, so a horde
// costs one drawImage a body. An enemy type without an entry in LOOKS keeps the placeholder box (js/12-actors.js), and
// a sprite sheet from the editor still wins over both. Art space: feet at 0,0, up is negative, about 150 tall.
const FoeArt = (() => {
  const INK = '#17130f';
  /** @type {CanvasRenderingContext2D} */
  let g = null;
  /** Darker below 1, blended toward white above it. Takes #rrggbb or rgb(). */
  function tone(c, k) {
    const v = c[0] === '#' ? [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)) : c.match(/\d+/g).map(Number);
    return 'rgb(' + v.map(x => Math.round(clamp(k > 1 ? x + (255 - x) * (k - 1) : x * k, 0, 255))).join(',') + ')';
  }
  /** The same hue, just brighter: for skin, which goes grey when blended toward white. */
  const vivid = (c, k) => 'rgb(' + [1, 3, 5].map(i => Math.min(255, Math.round(parseInt(c.slice(i, i + 2), 16) * k))) + ')'; // prettier-ignore
  function trace(p) {
    g.beginPath();
    for (const [x, y] of p) g.lineTo(x, y);
    g.closePath();
  }
  function fill(p, c) {
    trace(p);
    g.fillStyle = c;
    g.fill();
  }
  function part(p, c, w = 5) {
    trace(p);
    g.lineJoin = 'round';
    g.strokeStyle = INK;
    g.lineWidth = w;
    g.stroke();
    g.fillStyle = c;
    g.fill();
  }
  const at = (q, p, k = 1) => p.map(([x, y]) => [q[0] + x * k, q[1] + y * k]);

  // ---------- limbs ----------
  /** A tapered limb with a lit and a shaded side; the light comes from the upper left. */
  function limb(a, b, wa, wb, c) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
      ux = (b[0] - a[0]) / L,
      uy = (b[1] - a[1]) / L,
      s = ux > uy ? -1 : 1, // the normal points at the light
      nx = -uy * s,
      ny = ux * s,
      m = Math.max(wa, wb) * 1.12;
    const P = (t, side) => {
      const w = t < 0.5 ? wa + (m - wa) * t * 2 : m + (wb - m) * (t * 2 - 1);
      return [a[0] + ux * L * t + nx * w * side, a[1] + uy * L * t + ny * w * side];
    };
    part([P(-0.12, 0.5), P(0, 1), P(0.45, 1), P(1, 1), P(1.08, 0), P(1, -1), P(0.45, -1), P(0, -1), P(-0.12, -0.5)], c);
    fill([P(0, -0.15), P(0.45, -0.35), P(1.05, -0.1), P(1, -1), P(0.45, -1), P(0, -1)], tone(c, 0.66)); // prettier-ignore
    fill([P(0.05, 0.9), P(0.42, 0.95), P(0.62, 0.45), P(0.3, 0.3)], tone(c, 1.22));
  }
  function bone(a, b, w, c) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
      nx = (-(b[1] - a[1]) / L) * w,
      ny = ((b[0] - a[0]) / L) * w;
    const knob = p => part(at(p, [[-1, -1.5], [1, -1.5], [1.6, 0], [1, 1.5], [-1, 1.5], [-1.6, 0]], w), c, 4); // prettier-ignore
    knob(a);
    knob(b);
    part([[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]], c, 4); // prettier-ignore
    fill(at(a, [[-1, -1.2], [1, -1.2], [1.2, 0.8], [-1.2, 0.8]], w), c); // prettier-ignore
    fill(at(b, [[-1, -0.8], [1, -0.8], [1, 1.2], [-1, 1.2]], w), tone(c, 0.8)); // prettier-ignore
  }
  const REACH = 44,
    HAND = 1.18;
  /** Hand position `b`, pulled in when it is further from shoulder `a` than an arm would go. */
  function reach(a, b, far = 1) {
    const k = Math.min(1, (REACH * far) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1));
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  }

  // ---------- poses ----------
  // [weapon hand x, y, weapon angle, lean, front foot step, crouch, other hand x, y]. The front view faces down-right,
  // the back view up-right; facing left mirrors them. Angles are chosen so the weapon travels past the chest.
  const ARMED = {
    front: {
      rest: [-36, -56, 2.53, 0.03, 0, 0, 39, -54],
      block: [6, -84, -1.15, -0.06, -3, 5, 34, -66],
      hurt: [-46, -70, 2.9, -0.24, -8, 6, 48, -74],
      over: [
        [-30, -142, 3.78, -0.2, -7, 3, 42, -66],
        [44, -52, 6.83, 0.32, 20, 11, 20, -54],
      ],
      left: [
        [22, -88, 0.1, -0.12, -5, 4, 40, -62],
        [-44, -64, 2.95, 0.16, 15, 8, 40, -62],
      ],
      right: [
        [-50, -86, 3.3, -0.16, -7, 4, 38, -66],
        [44, -66, 0.15, 0.24, 17, 9, 24, -50],
      ],
      thrust: [
        [-40, -70, 0.5, -0.14, -8, 5, 42, -70],
        [52, -60, 0.44, 0.28, 23, 11, 18, -56],
      ],
    },
    back: {
      rest: [38, -58, 0.55, 0.03, 0, 0, -34, -54],
      block: [26, -98, -1.9, -0.04, -3, 5, -30, -66],
      hurt: [50, -72, 0.2, -0.2, -8, 6, -46, -74],
      over: [
        [20, -146, -2.3, -0.16, -7, 3, -36, -66],
        [56, -88, -0.12, 0.26, 18, 8, -26, -58],
      ],
      left: [
        [6, -100, -2.5, -0.1, -5, 4, -34, -60],
        [54, -72, 0.4, 0.18, 15, 8, -34, -60],
      ],
      right: [
        [54, -78, 0.5, -0.12, -7, 4, -34, -62],
        [16, -104, -2.0, 0.2, 16, 8, -28, -56],
      ],
      thrust: [
        [24, -72, -0.35, -0.12, -8, 5, -36, -68],
        [62, -98, -0.46, 0.24, 21, 9, -26, -60],
      ],
    },
  };
  // Zombies reach with both arms, and every attack is the same grab.
  const CLAWS = {
    front: {
      rest: [8, -74, 0, 0.13, 0, 3, 60, -80],
      hurt: [-40, -76, 0, -0.2, -8, 6, 50, -96],
      fall: [[-52, -120, 0, -0.12, -6, -4, 46, -138], [-34, -142, 0, 0.1, 6, -4, 60, -112], [-14, -150, 0, 0.04, -8, -4, 26, -152], [18, -44, 0, 0.42, 8, 20, 44, -46], [-66, -84, 0, 0, 0, -2, 68, -90]], // prettier-ignore
      land: [-34, -26, 0, 0.34, 10, 26, 48, -28],
      over: [
        [-16, -126, 0, -0.16, -6, 3, 38, -128],
        [18, -56, 0, 0.36, 20, 12, 62, -58],
      ],
    },
    back: {
      rest: [58, -98, 0, 0.12, 0, 3, 8, -108],
      hurt: [54, -80, 0, -0.18, -8, 6, -46, -84],
      fall: [[52, -124, 0, -0.12, -6, -4, -44, -138], [34, -144, 0, 0.1, 6, -4, -58, -112], [24, -152, 0, 0.04, -8, -4, -14, -152], [40, -46, 0, 0.36, 8, 20, -8, -48], [66, -90, 0, 0, 0, -2, -66, -86]], // prettier-ignore
      land: [40, -30, 0, 0.3, 10, 26, -40, -34],
      over: [
        [36, -130, 0, -0.14, -6, 3, -16, -130],
        [66, -86, 0, 0.32, 18, 10, 18, -98],
      ],
    },
  };
  // Archers: the other hand holds the bow out along the shot while the weapon hand pulls the string.
  const ARCHER = {
    front: {
      rest: [-36, -56, 0, 0.03, 0, 0, 40, -56],
      hurt: [-46, -70, 0, -0.24, -8, 6, 48, -74],
      over: [
        [-6, -84, 0, -0.06, -7, 3, 60, -62],
        [-26, -88, 0, -0.1, -7, 3, 60, -62],
      ],
    },
    back: {
      rest: [38, -58, 0, 0.03, 0, 0, -36, -54],
      hurt: [50, -72, 0, -0.2, -8, 6, -46, -74],
      over: [
        [14, -72, 0, 0.02, -7, 3, 66, -100],
        [2, -64, 0, -0.02, -7, 3, 66, -100],
      ],
    },
  };
  // Casters lift the staff, then point it.
  const CASTER = {
    front: {
      rest: [-36, -58, -1.65, 0.03, 0, 0, 38, -54],
      hurt: [-46, -66, -2.1, -0.24, -8, 6, 48, -74],
      over: [
        [-34, -108, -1.75, -0.14, -6, 2, 46, -96],
        [16, -72, -0.35, 0.22, 14, 8, 40, -62],
      ],
    },
    back: {
      rest: [38, -58, -1.5, 0.03, 0, 0, -34, -54],
      hurt: [50, -68, -1.1, -0.2, -8, 6, -46, -74],
      over: [
        [32, -110, -1.4, -0.12, -6, 2, -42, -96],
        [54, -92, -0.6, 0.2, 14, 7, -30, -62],
      ],
    },
  };
  const blend = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  const WALK = 8,
    IDLE = 4,
    WIND = 4,
    STRIKE = 3,
    REC = 3;
  /** The body position for frame `n` of an action. */
  function poseFor(set, act, n, dir) {
    if (act === 'fall') return set.fall ? set.fall[n] : set.hurt || set.rest;
    if (act === 'block' || act === 'land' || act === 'hurt') return set[act] || set.rest;
    if (act === 'idle' || act === 'walk') return set.rest;
    const [up, hit] = set[dir] || set.over;
    if (act === 'wind') return blend(set.rest, up, ease((n + 1) / WIND));
    if (act === 'strike') return blend(up, hit, ((n + 1) / STRIKE) ** 1.5);
    return blend(hit, set.rest, ease((n + 0.5) / REC));
  }

  // ---------- weapons: grip at 0,0, pointing right ----------
  const grip = () => part([[-13, -3], [14, -3.5], [14, 3.5], [-13, 3]], '#5b3a24', 4); // prettier-ignore
  function straightBlade(len, w, c) {
    grip();
    part([[17, -w], [len - 11, -w * 0.85], [len, 0], [len - 11, w * 0.85], [17, w]], c, 4); // prettier-ignore
    fill([[17, 0], [len - 2, 0], [len - 11, w * 0.8], [17, w * 0.9]], tone(c, 1.5)); // prettier-ignore
    part([[12, -w - 6], [18, -w - 6], [18, w + 6], [12, w + 6]], '#7d7466', 3.5); // prettier-ignore
  }
  const WEAPONS = {
    cleaver() {
      grip();
      part([[12, -6], [17, -7], [17, 8], [12, 7]], '#7d7466', 4); // prettier-ignore
      part([[16, -6], [52, -13], [64, -4], [58, 12], [40, 14], [36, 9], [31, 13], [16, 7]], '#a9aaa6'); // prettier-ignore
      fill([[18, 4], [58, 3], [57, 11], [41, 13], [36, 8], [31, 12], [17, 6]], '#d9dad4'); // prettier-ignore
      fill([[18, -5], [51, -12], [60, -5], [40, -5], [18, -1]], '#73767a'); // prettier-ignore
    },
    dagger: () => straightBlade(48, 5.5, '#9a9c9b'),
    sword: () => straightBlade(76, 5.5, '#9da2a8'),
    rusty() {
      straightBlade(68, 5.5, '#8d7f70');
      fill([[34, -6], [40, -6], [38, -1]], INK); // prettier-ignore
      fill([[24, 1], [36, 2], [30, 5]], '#9a5c38'); // prettier-ignore
      fill([[44, 0], [53, 1], [48, 4]], '#9a5c38'); // prettier-ignore
    },
    greatsword: () => straightBlade(96, 8, '#7f868c'),
    mace() {
      part([[-20, -3.5], [52, -3.5], [52, 3.5], [-20, 3.5]], '#4f3a2a', 4); // prettier-ignore
      for (const p of [[[46, -14], [54, -28], [60, -14]], [[46, 14], [54, 28], [60, 14]], [[70, -7], [84, 0], [70, 7]]]) part(p, '#c9ccd0', 3.5); // prettier-ignore
      part([[42, -10], [50, -17], [64, -16], [73, -7], [73, 7], [64, 16], [50, 17], [42, 10]], '#6f757c'); // prettier-ignore
      fill([[45, 0], [72, 0], [71, 6], [63, 14], [51, 15], [44, 9]], '#4a4f55'); // prettier-ignore
      fill([[47, -9], [52, -14], [61, -13], [55, -6]], '#aeb4ba'); // prettier-ignore
    },
    club() {
      part([[-16, -5], [20, -6], [48, -13], [70, -13], [79, -4], [77, 9], [64, 15], [44, 11], [18, 6], [-16, 5]], '#6b4d31'); // prettier-ignore
      fill([[18, 1], [48, 1], [77, 1], [76, 8], [64, 13], [45, 9], [18, 5]], '#46301d'); // prettier-ignore
      fill([[24, -5], [48, -11], [64, -11], [46, -6]], '#8d6a45'); // prettier-ignore
      fill([[56, -4], [63, -6], [66, 0], [60, 3]], '#3a2717'); // prettier-ignore
      part([[36, -9], [41, -10], [42, 10], [37, 9]], '#8b8d8f', 3); // prettier-ignore
    },
    saber() {
      grip();
      part([[17, -5], [48, -9], [70, -16], [82, -26], [78, -8], [62, 5], [40, 8], [17, 6]], '#4a4650', 4); // prettier-ignore
      fill([[18, 1], [44, 1], [66, -5], [79, -20], [76, -8], [61, 3], [40, 6], [18, 5]], '#b9b4bf'); // prettier-ignore
      part([[12, -11], [18, -9], [18, 10], [12, 13]], '#a07a3c', 3.5); // prettier-ignore
    },
    voidRod() {
      part([[-48, -3], [44, -3.5], [44, 3.5], [-48, 3]], '#2f3340', 4); // prettier-ignore
      part([[40, -6], [50, -20], [70, -22], [59, -12], [55, 0], [59, 12], [70, 22], [50, 20], [40, 6]], '#8e96a6', 4); // prettier-ignore
      part([[58, 0], [68, -9], [80, 0], [68, 9]], '#a45cff', 3); // prettier-ignore
      fill([[61, 0], [68, -7], [71, -2], [66, 2]], '#e6ccff'); // prettier-ignore
    },
    princeblade() {
      part([[-13, -4], [18, -4.5], [18, 4.5], [-13, 4]], '#2a1a18', 4); // prettier-ignore
      part([[17, -12], [44, -14], [50, -22], [58, -14], [84, -13], [114, 0], [86, 13], [60, 14], [54, 22], [46, 14], [17, 12]], '#35303a'); // prettier-ignore
      fill([[18, 1], [111, 1], [86, 11], [60, 12], [54, 18], [47, 12], [18, 10]], '#5e5764'); // prettier-ignore
      fill([[22, -2.5], [40, -3.5], [48, -1], [66, -3.5], [90, -1.5], [98, 0], [66, 2.5], [48, 3], [36, 1], [22, 2.5]], '#a45cff'); // prettier-ignore
      part([[8, -20], [16, -15], [20, -5], [20, 5], [16, 15], [8, 20], [11, 0]], '#a07a3c', 4); // prettier-ignore
    },
    staff() {
      part([[-44, -3], [46, -3.5], [46, 3.5], [-44, 3]], '#5b4334', 4); // prettier-ignore
      part([[42, -5], [58, -15], [70, -9], [60, -7], [54, 0], [60, 7], [70, 9], [58, 15], [42, 5]], '#4a3a4c', 4); // prettier-ignore
      part([[57, 0], [64, -6], [72, 0], [64, 6]], '#e8743a', 3); // prettier-ignore
      fill([[59, 0], [64, -4], [66, -1], [62, 1]], '#ffd08a'); // prettier-ignore
    },
    axe() {
      part([[-16, -3], [56, -3], [56, 3], [-16, 3]], '#6b4a2e', 4); // prettier-ignore
      part([[36, 3], [52, 3], [60, 20], [46, 27], [30, 21]], '#999c9e'); // prettier-ignore
      fill([[31, 20], [59, 19], [46, 26]], '#dcddd9'); // prettier-ignore
      part([[38, -8], [51, -8], [52, 6], [37, 6]], '#74777b', 4); // prettier-ignore
    },
  };

  // ---------- looks ----------
  const eye = (p, c, pupil) => {
    fill(p, c);
    if (pupil) fill(pupil, INK);
  };
  /** A bare or clothed chest; `soft` keeps cloth from showing muscles. */
  function torso(c, back, soft) {
    part([[-31, -92], [-14, -101], [14, -101], [31, -92], [29, -74], [21, -50], [-21, -50], [-29, -74]], c); // prettier-ignore
    fill([[6, -100], [14, -100], [30, -91], [28, -74], [20, -51], [4, -51], [10, -72]], tone(c, 0.68)); // prettier-ignore
    if (soft) {
      fill([[-27, -90], [-12, -98], [-8, -80], [-17, -58], [-26, -74]], tone(c, 1.15)); // prettier-ignore
    } else if (back) {
      fill([[-2, -98], [2, -98], [3, -54], [-1, -54]], tone(c, 0.55)); // prettier-ignore
      fill([[-24, -90], [-8, -92], [-9, -78], [-20, -72]], tone(c, 1.18)); // prettier-ignore
    } else {
      fill([[-25, -91], [-4, -92], [0, -80], [-9, -74], [-23, -76]], tone(c, 1.2)); // prettier-ignore
      fill([[2, -80], [8, -92], [25, -90], [24, -77], [10, -73]], tone(c, 0.86)); // prettier-ignore
      fill([[-10, -71], [-1, -71], [-1, -55], [-8, -55]], tone(c, 1.1)); // prettier-ignore
      fill([[-0.5, -74], [2, -74], [2, -54], [0, -54]], tone(c, 0.5)); // prettier-ignore
    }
  }
  function strap(back, c, buckle) {
    if (back)
      part([[-28, -88], [-21, -94], [22, -58], [19, -50]], c, 3); // prettier-ignore
    else {
      part([[29, -88], [22, -94], [-22, -58], [-19, -50]], c, 3); // prettier-ignore
      if (buckle) part([[-5, -79], [3, -84], [8, -77], [0, -71]], buckle, 3); // prettier-ignore
    }
  }
  function belt(back, c, buckle) {
    part([[-23, -54], [23, -54], [22, -45], [-22, -45]], c, 4); // prettier-ignore
    if (!back && buckle) part([[-6, -56], [7, -56], [7, -43], [-6, -43]], buckle, 3); // prettier-ignore
  }
  /** Cloth hanging from the hips; `low` is how far it reaches and `sway` follows the stride. */
  function skirt(c, sway, low = -20) {
    part([[-20, -50], [20, -50], [24, -34], [13, low - 7], [8 + sway, low], [-6 + sway, low + 1], [-13, low - 8], [-24, -34]], c); // prettier-ignore
    fill([[4, -50], [20, -50], [23, -34], [13, low - 8], [8 + sway, low - 1], [2, -30]], tone(c, 0.65)); // prettier-ignore
  }
  function collar(c) {
    part([[-31, -93], [-25, -104], [-12, -107], [12, -107], [26, -103], [31, -93], [25, -88], [19, -94], [12, -87], [5, -94], [-3, -87], [-10, -94], [-18, -87], [-24, -93]], c); // prettier-ignore
    fill([[-28, -94], [-23, -102], [-11, -105], [-9, -97], [-18, -90], [-23, -95]], tone(c, 1.25)); // prettier-ignore
  }
  function plate(q, c, spike) {
    part(at(q, [[-15, 4], [-13, -10], [-1, -17], [12, -11], [15, 3], [0, 9]]), c); // prettier-ignore
    fill(at(q, [[-12, -9], [-1, -15], [2, -4], [-12, 1]]), tone(c, 1.4)); // prettier-ignore
    fill(at(q, [[3, -4], [13, 2], [0, 7], [-11, 3]]), tone(c, 0.6)); // prettier-ignore
    if (spike) part(at(q, [[-4, -13], [4, -13], [5 * spike, -27]]), '#d8cfb8', 3); // prettier-ignore
  }
  function skull(c, back, wide = 1) {
    const w = p => p.map(([x, y]) => [x * wide, y]);
    if (back) {
      part(w([[-22, -34], [-13, -46], [10, -47], [22, -35], [24, -16], [16, -1], [-15, -1], [-23, -15]]), c); // prettier-ignore
      fill(w([[4, -46], [10, -46], [21, -35], [23, -16], [15, -2], [3, -2], [11, -20]]), tone(c, 0.68)); // prettier-ignore
      fill(w([[-20, -33], [-12, -44], [-1, -45], [-7, -32]]), tone(c, 1.2)); // prettier-ignore
    } else {
      part(w([[-22, -34], [-12, -46], [11, -47], [22, -36], [24, -20], [25, -8], [15, 4], [-7, 4], [-20, -6], [-24, -18]]), c); // prettier-ignore
      fill(w([[10, -46], [21, -36], [23, -20], [24, -8], [15, 3], [4, 3], [14, -9], [15, -28]]), tone(c, 0.7)); // prettier-ignore
      fill(w([[-19, -34], [-11, -44], [4, -45], [0, -36], [-14, -29]]), tone(c, 1.22)); // prettier-ignore
    }
  }

  /** A bow gripped at 0,0 and pointing right; `nock` is where the string is held, or null when it is loose. */
  function bow(nock, arrow) {
    const s = nock || [-13, 0];
    for (const [c, w] of /** @type {[string, number][]} */ ([
      [INK, 4],
      ['#e6ddc8', 1.8],
    ])) {
      g.beginPath();
      g.moveTo(-13, -40);
      g.lineTo(s[0], s[1]);
      g.lineTo(-13, 40);
      g.strokeStyle = c;
      g.lineWidth = w;
      g.stroke();
    }
    part([[-15, -42], [-10, -43], [3, -24], [6, 0], [3, 24], [-10, 43], [-15, 42], [-4, 22], [-1, 0], [-4, -22]], '#8a5c34', 4); // prettier-ignore
    fill([[-10, -41], [2, -23], [5, 0], [2, 0], [-2, -22]], '#b98550'); // prettier-ignore
    if (!arrow) return;
    part([[s[0], s[1] - 1.5], [24, -1.5], [24, 1.5], [s[0], s[1] + 1.5]], '#d9c49a', 3); // prettier-ignore
    part([[22, -5], [35, 0], [22, 5]], '#b9bcc0', 3); // prettier-ignore
  }
  function quiver(back) {
    const fletch = (x, y) => part([[x - 4, y], [x - 5, y - 12], [x, y - 15], [x + 5, y - 12], [x + 4, y]], '#d8cfb8', 3); // prettier-ignore
    if (!back) {
      for (const [x, y] of [[-32, -98], [-24, -102]]) fletch(x, y); // prettier-ignore
      return part([[-40, -94], [-22, -102], [-14, -84], [-30, -78]], '#6b4128', 4); // prettier-ignore
    }
    for (const [x, y] of [[-20, -92], [-11, -97], [-3, -98]]) fletch(x, y); // prettier-ignore
    part([[-26, -88], [-2, -98], [20, -58], [4, -50]], '#6b4128', 4); // prettier-ignore
    fill([[-6, -95], [-2, -97], [18, -59], [11, -56]], '#472a1a'); // prettier-ignore
  }

  /** A demon close to a person: a slim face with small horns, pointed ears and hair swept back or worn long. */
  function demonHead(c, back, open, o) {
    const long = o.style === 'long';
    if (long && !back) part([[-25, -34], [-12, -48], [12, -48], [26, -34], [31, 6], [25, 21], [17, 6], [-17, 6], [-26, 21], [-31, 4]], tone(o.hair, 0.72), 4.5); // prettier-ignore
    const ear = (m, k) => part([[m * 18, -24], [m * 38, -33], [m * 29, -17], [m * 19, -11]], tone(c, k), 4); // prettier-ignore
    ear(-1, 0.95);
    ear(1, 0.72);
    const horns = () => {
      for (const [m, k] of [
        [-1, 1],
        [1, 0.74],
      ])
        // prettier-ignore
        part(
          long
            ? [[m * 9, -44], [m * 19, -40], [m * 31, -48], [m * 38, -61], [m * 28, -57], [m * 18, -53]] // swept sideways
            : [[m * 7, -44], [m * 17, -40], [m * 22, -54], [m * 17, -70], [m * 13, -56]], // straight up
          tone(o.horns, k),
          4
        );
    };
    skull(back ? o.hair : c, back, 0.88);
    if (back) {
      if (long) {
        part([[-20, -32], [20, -33], [27, -4], [21, 24], [11, 15], [3, 30], [-7, 16], [-17, 25], [-26, -2]], o.hair, 4.5); // prettier-ignore
        fill([[5, -32], [19, -32], [26, -4], [20, 20], [12, 12], [5, 24], [9, -8]], tone(o.hair, 0.72)); // prettier-ignore
      } else part([[-16, -14], [-8, 4], [-2, -6], [5, 6], [9, -6], [16, -12]], o.hair, 3.5); // prettier-ignore
      return horns();
    }
    eye([[-12, -22], [1, -19], [0, -14.5], [-9, -15.5]], o.eye, [[-5, -20.4], [-2.4, -19.8], [-3, -15], [-5, -15.2]]); // prettier-ignore
    eye([[9, -19], [20, -22], [18, -15.5], [10, -14.5]], o.eye, [[12, -19.8], [14.6, -20.4], [14.4, -15.2], [12.2, -15]]); // prettier-ignore
    fill([[-14, -26], [2, -21], [2, -18.5], [-13, -22.5]], INK); // prettier-ignore
    fill([[8, -21], [21, -26], [21, -22.5], [8, -18.5]], INK); // prettier-ignore
    fill([[4, -17], [7, -17], [9, -9], [3, -9]], tone(c, 1.2)); // prettier-ignore
    if (open) {
      fill([[-5, -6], [14, -7], [11, 1], [-2, 1]], '#2c0a10'); // prettier-ignore
      for (const x of [-3, 8]) fill([[x, -6.2], [x + 4, -6.4], [x + 2, -1.5]], '#f0e4c8'); // prettier-ignore
    } else fill([[-3, -4.5], [6, -3.5], [14, -6.5], [13, -4], [6, -1.5], [-2, -2.5]], '#2c0a10'); // prettier-ignore
    if (long) {
      part([[-23, -20], [-21, -38], [-9, -50], [9, -50], [21, -38], [24, -20], [17, -31], [5, -39], [-6, -33], [-17, -26]], o.hair, 4); // prettier-ignore
      fill([[8, -48], [20, -37], [22, -25], [16, -34], [6, -41]], tone(o.hair, 0.75)); // prettier-ignore
    } else {
      part([[-21, -24], [-23, -42], [-9, -54], [10, -53], [23, -41], [22, -25], [16, -36], [7, -31], [2, -39], [-8, -31], [-14, -36]], o.hair, 4); // prettier-ignore
      fill([[-18, -38], [-8, -50], [4, -50], [-6, -40]], tone(o.hair, 1.2)); // prettier-ignore
    }
    horns();
  }

  // Each look: size on screen, joint widths, colours (from the enemy's own colour `c`), and what to paint on the frame.
  // `open` is true while attacking, `sway` follows the stride.
  const LOOKS = {
    orc: {
      size: 0.52,
      weapon: 'cleaver',
      colors: c => ({ cuff: '#6b4128', hand: vivid(c, 1.18), leg: '#5a4632' }),
      body(c, back, sway) {
        skirt('#6a2b26', sway);
        torso(vivid(c, 1.18), back);
        strap(back, '#6b4128', '#8b8d8f');
        belt(back, '#6b4128', '#b08a4a');
        collar('#4a3b2f');
      },
      shoulder: (q, back) => plate(q, '#8b8d8f', back ? 1 : -1),
      head(c, back, open) {
        const skin = vivid(c, 1.18);
        const ear = (m, k) => part([[m * 21, -24], [m * 42, -35], [m * 36, -19], [m * 22, -11]], tone(skin, k), 4); // prettier-ignore
        ear(-1, 0.93);
        if (back) {
          ear(1, 0.72);
          skull(skin, true);
          part([[-6, -44], [5, -45], [7, -30], [11, -12], [2, 3], [-6, -10], [-8, -28]], '#241c1a', 4); // prettier-ignore
          fill([[-4, -42], [0, -42], [1, -12], [-3, -14]], '#4a3a34'); // prettier-ignore
          part([[-7, -37], [7, -38], [7, -31], [-7, -30]], '#b08a4a', 3); // prettier-ignore
          return;
        }
        part([[-6, -46], [2, -60], [-16, -64], [-32, -52], [-36, -34], [-27, -40], [-17, -45]], '#241c1a', 4); // prettier-ignore
        fill([[-8, -50], [-4, -58], [-16, -61], [-28, -51], [-18, -53]], '#4a3a34'); // prettier-ignore
        skull(skin, false);
        part([[-10, -49], [0, -51], [1, -43], [-9, -41]], '#b08a4a', 3); // prettier-ignore
        ear(1, 0.72);
        fill([[-13, -25], [3, -21], [2, -15], [-10, -16]], INK); // prettier-ignore
        fill([[9, -21], [22, -25], [20, -16], [10, -15]], INK); // prettier-ignore
        eye([[-7, -21], [1, -19], [0, -16], [-6, -17]], '#f2c94c', [[-3, -20.5], [0, -19.5], [-1, -16.5], [-3, -17]]); // prettier-ignore
        eye([[11, -19], [18, -22], [17, -17], [11, -16]], '#f2c94c', [[13, -20], [15.5, -21], [15, -17], [13, -16.5]]); // prettier-ignore
        part([[-16, -30], [4, -25], [8, -25], [23, -30], [23, -25], [9, -20], [3, -20], [-15, -25]], tone(skin, 0.85), 2.5); // prettier-ignore
        fill([[4, -21], [9, -21], [13, -11], [8, -9], [1, -11]], tone(skin, 1.15)); // prettier-ignore
        const m = open ? 5 : 0;
        fill([[-9, -5], [6, -6], [20, -6], [18, -1 + m * 0.6], [5, m * 0.8], [-8, -1 + m * 0.6]], '#2c0f10'); // prettier-ignore
        part([[-9, -2], [-3, -2], [-6, -13]], '#efe6cc', 2.5); // prettier-ignore
        part([[14, -2], [20, -3], [19, -14]], '#efe6cc', 2.5); // prettier-ignore
      },
    },
    goblin: {
      size: 0.4,
      thin: 0.78,
      headSize: 1.08,
      weapon: 'dagger',
      colors: c => ({ cuff: c, hand: c, leg: tone(c, 0.92) }),
      body(c, back, sway) {
        g.save();
        g.translate(0, -8);
        g.scale(0.84, 0.86);
        skirt('#54432f', sway, -18);
        torso('#8a6a42', back, true);
        strap(back, '#3f2d20');
        belt(back, '#3f2d20', '#8b8d8f');
        g.restore();
      },
      head(c, back, open) {
        const ear = (m, k) => {
          part([[m * 18, -28], [m * 40, -40], [m * 58, -38], [m * 44, -24], [m * 20, -12]], tone(c, k), 4); // prettier-ignore
          if (!back) fill([[m * 23, -25], [m * 40, -35], [m * 49, -35], [m * 38, -26], [m * 24, -17]], '#a8604a'); // prettier-ignore
        };
        ear(-1, 0.95);
        if (back) ear(1, 0.74);
        skull(c, back, 0.96);
        if (back) {
          part([[-5, -46], [0, -56], [5, -47], [4, -34], [-3, -34]], '#2d231c', 3); // prettier-ignore
          return;
        }
        ear(1, 0.74);
        part([[-3, -46], [-8, -58], [2, -52], [6, -60], [8, -46]], '#2d231c', 3); // prettier-ignore
        part([[-16, -26], [-6, -30], [3, -23], [-3, -15], [-13, -16]], '#efe3a0', 3); // prettier-ignore
        part([[10, -23], [17, -29], [23, -25], [21, -16], [13, -15]], '#efe3a0', 3); // prettier-ignore
        fill([[-6, -25], [-1, -23], [-3, -17], [-7, -18]], INK); // prettier-ignore
        fill([[14, -24], [18, -25], [17, -18], [14, -18]], INK); // prettier-ignore
        part([[-18, -31], [4, -24], [3, -21], [-17, -26]], tone(c, 0.8), 2); // prettier-ignore
        part([[10, -24], [23, -32], [23, -27], [11, -21]], tone(c, 0.8), 2); // prettier-ignore
        const m = open ? 4 : 0;
        fill([[-10, -8], [2, -5], [20, -8], [16, m - 1], [3, m + 1], [-6, m - 2]], '#2c0f10'); // prettier-ignore
        for (const x of [-6, 1, 14]) fill([[x, -6.5], [x + 5, -6], [x + 2.5, -1]], '#efe6cc'); // prettier-ignore
        part([[3, -23], [10, -23], [20, -9], [16, -5], [5, -10]], tone(c, 1.12), 3); // prettier-ignore
      },
    },
    grunt: {
      size: 0.47,
      weapon: 'axe',
      thin: 0.92,
      colors: () => ({ cuff: '#6b4a30', hand: '#3c2d23', leg: '#4a4038' }),
      body(c, back, sway) {
        const coat = tone(c, 0.46);
        skirt(coat, sway, -17);
        torso(coat, back, true);
        if (!back) {
          part([[-13, -99], [13, -99], [16, -52], [-14, -52]], '#6b4a30', 4); // prettier-ignore
          fill([[3, -98], [12, -98], [15, -53], [5, -53]], '#49301f'); // prettier-ignore
          for (const y of [-86, -74, -62]) fill([[-3, y], [3, y], [3, y + 4], [-3, y + 4]], '#a5a29a'); // prettier-ignore
        } else strap(true, '#6b4a30');
        belt(back, '#33251c', '#8b8d8f');
      },
      head(c, back) {
        const cloth = tone(c, 0.72);
        if (back) {
          part([[-27, -30], [-14, -50], [6, -54], [22, -42], [29, -16], [30, 8], [4, 15], [-28, 8]], cloth); // prettier-ignore
          fill([[4, -52], [21, -41], [28, -16], [29, 7], [6, 13], [12, -20]], tone(cloth, 0.68)); // prettier-ignore
          fill([[-24, -29], [-13, -47], [0, -50], [-10, -26]], tone(cloth, 1.18)); // prettier-ignore
          return;
        }
        part([[-28, -26], [-17, -48], [0, -58], [18, -48], [29, -26], [31, 6], [6, 16], [-29, 6]], cloth); // prettier-ignore
        fill([[2, -56], [17, -47], [28, -26], [30, 5], [8, 14], [22, -14]], tone(cloth, 0.66)); // prettier-ignore
        fill([[-26, -25], [-16, -46], [-3, -54], [-12, -36], [-19, -16]], tone(cloth, 1.18)); // prettier-ignore
        part([[-15, -28], [-4, -39], [13, -39], [21, -27], [21, -6], [8, 5], [-9, 1], [-16, -11]], '#c08f6c', 4); // prettier-ignore
        fill([[-15, -28], [-4, -39], [13, -39], [21, -27], [20, -23], [3, -26], [-14, -23]], '#5e4433'); // prettier-ignore
        eye([[-9, -22], [1, -20], [0, -16], [-8, -17]], '#f3ead6', [[-4, -21.5], [-0.5, -20.5], [-1, -16], [-4, -16.5]]); // prettier-ignore
        eye([[9, -20], [17, -22], [16, -17], [9, -16]], '#f3ead6', [[11, -20.5], [14, -21.5], [14, -16.5], [11, -16]]); // prettier-ignore
        fill([[-11, -26], [3, -21], [2, -19], [-11, -22]], INK); // prettier-ignore
        fill([[8, -21], [18, -26], [18, -22], [9, -18]], INK); // prettier-ignore
        part([[-17, -14], [6, -11], [22, -14], [22, -4], [9, 8], [-9, 4], [-17, -6]], '#3a2f2a', 3.5); // prettier-ignore
        fill([[-14, -12], [5, -9], [4, -3], [-13, -6]], '#5a4a41'); // prettier-ignore
      },
    },
    mercenary: {
      size: 0.49,
      weapon: 'sword',
      thin: 0.95,
      colors: c => ({ cuff: '#7c8084', hand: '#4a3527', leg: '#4b4541' }),
      body(c, back, sway) {
        skirt(tone(c, 0.9), sway, -18);
        torso('#85898e', back, true);
        fill([[-27, -78], [27, -78], [26, -74], [-27, -74]], '#4d5055'); // prettier-ignore
        fill([[-24, -65], [24, -65], [23, -61], [-23, -61]], '#4d5055'); // prettier-ignore
        belt(back, '#4a3527', '#b08a4a');
        part([[-28, -92], [-14, -106], [14, -106], [28, -92], [12, -86], [-12, -86]], c, 4); // prettier-ignore
        fill([[4, -105], [13, -105], [26, -92], [12, -87], [5, -87]], tone(c, 0.66)); // prettier-ignore
      },
      shoulder: q => plate(q, '#85898e'),
      cap: '#8f949a',
      head(c, back, open) {
        const steel = this.cap,
          hair = '#3d2a20';
        if (back) {
          skull(hair, true, 0.94);
          part([[-25, -24], [-20, -44], [-4, -55], [12, -53], [23, -40], [26, -22], [0, -18]], steel); // prettier-ignore
          fill([[3, -53], [12, -52], [22, -39], [25, -23], [6, -19], [12, -34]], tone(steel, 0.62)); // prettier-ignore
          fill([[-20, -27], [-16, -43], [-4, -52], [-8, -34]], tone(steel, 1.35)); // prettier-ignore
          return;
        }
        skull('#c99a76', false, 0.92);
        part([[-19, -10], [-10, -8], [2, -10], [12, -9], [23, -12], [22, -4], [14, 6], [-7, 6], [-18, -4]], hair, 3); // prettier-ignore
        fill([[-14, -8], [-2, -7], [-6, 1], [-12, -3]], tone(hair, 1.2)); // prettier-ignore
        fill([[-3, -5], [12, -5.5], [10, open ? 1 : -2.5], [0, open ? 1 : -2.5]], '#3a1212'); // prettier-ignore
        eye([[-10, -21], [1, -20], [0, -15], [-8, -16]], '#f3ead6', [[-4, -21], [-0.5, -20], [-1, -15], [-4, -15.5]]); // prettier-ignore
        eye([[9, -20], [18, -21], [16, -16], [9, -15]], '#f3ead6', [[11, -20], [14.5, -20.5], [14, -15.5], [11, -15]]); // prettier-ignore
        fill([[4, -20], [8, -20], [11, -11], [2, -11]], '#e0b48f'); // prettier-ignore
        part([[-25, -23], [-20, -43], [-4, -55], [12, -53], [23, -40], [27, -23], [6, -27]], steel); // prettier-ignore
        fill([[4, -53], [12, -52], [22, -39], [26, -24], [10, -27], [14, -38]], tone(steel, 0.62)); // prettier-ignore
        fill([[-21, -28], [-17, -42], [-5, -51], [-7, -34]], tone(steel, 1.35)); // prettier-ignore
        part([[2, -52], [8, -52], [9, -17], [4, -17]], tone(steel, 0.9), 3); // prettier-ignore
      },
    },
    skeleton: {
      size: 0.47,
      weapon: 'rusty',
      bones: true,
      colors: c => ({ cuff: c, hand: c, leg: c }),
      body(c, back, sway) {
        const dark = '#2a2320';
        part([[-4, -100], [5, -100], [5, -46], [-4, -46]], tone(c, 0.75), 4); // prettier-ignore
        part([[-20, -56], [-8, -51], [8, -51], [20, -56], [16, -42], [5, -37], [-5, -37], [-16, -42]], c, 4); // prettier-ignore
        fill([[-11, -48], [-4, -47], [-5, -41], [-10, -43]], dark); // prettier-ignore
        fill([[4, -47], [11, -48], [10, -43], [5, -41]], dark); // prettier-ignore
        part([[-24, -95], [-9, -101], [9, -101], [24, -95], [22, -77], [13, -64], [-13, -64], [-22, -77]], dark, 4); // prettier-ignore
        for (const [y, w] of /** @type {[number, number][]} */ ([
          [-93, 23],
          [-83, 22],
          [-73, 17],
        ])) {
          fill([[-w, y - 3], [-3, y], [-3, y + 5], [-w, y + 3]], c); // prettier-ignore
          fill([[4, y], [w, y - 3], [w, y + 3], [4, y + 5]], tone(c, 0.72)); // prettier-ignore
        }
        fill([[-4, -99], [5, -99], [4, -66], [-3, -66]], tone(c, back ? 0.85 : 1.1)); // prettier-ignore
        // a strip of what it was buried in
        part([[-20, -53], [20, -53], [21, -45], [9, -42], [6 + sway, -24], [-3 + sway, -29], [-8, -22], [-12, -43], [-21, -45]], '#5b4a52', 4); // prettier-ignore
      },
      head(c, back, open) {
        if (back) {
          skull(c, true, 0.92);
          fill([[-9, -30], [-3, -36], [-4, -27], [1, -22], [-6, -24]], tone(c, 0.5)); // prettier-ignore
          return;
        }
        const drop = open ? 5 : 0;
        part([[-9, -5 + drop], [17, -5 + drop], [16, 4 + drop], [10, 7 + drop], [-4, 7 + drop], [-9, 2 + drop]], tone(c, 0.82), 4); // prettier-ignore
        part([[-22, -30], [-13, -45], [8, -48], [21, -37], [24, -20], [18, -11], [17, -3], [-9, -3], [-11, -11], [-22, -17]], c); // prettier-ignore
        fill([[9, -47], [20, -36], [23, -20], [17, -11], [16, -4], [9, -4], [15, -30]], tone(c, 0.7)); // prettier-ignore
        fill([[-19, -31], [-12, -43], [3, -45], [-3, -35]], tone(c, 1.5)); // prettier-ignore
        fill([[-13, -27], [-4, -29], [1, -22], [-3, -15], [-11, -16]], INK); // prettier-ignore
        fill([[9, -23], [15, -29], [21, -26], [20, -17], [12, -15]], INK); // prettier-ignore
        fill([[-7, -23], [-4, -24], [-3, -20], [-6, -19]], '#d8674a'); // prettier-ignore
        fill([[14, -24], [17, -24], [17, -20], [14, -19]], '#d8674a'); // prettier-ignore
        fill([[4, -17], [8, -17], [10, -11], [3, -11]], INK); // prettier-ignore
        for (let x = -5; x < 16; x += 5) fill([[x, -7], [x + 1.4, -7], [x + 1.4, 2 + drop], [x, 2 + drop]], INK); // prettier-ignore
      },
    },
    zombie: {
      size: 0.45,
      thin: 0.88,
      claws: true,
      variants: 3, // clothes, so a horde is not one person many times
      colors: (c, v) => ({ cuff: c, hand: c, leg: ['#4b4a55', '#574836', '#3f4a45'][v] }),
      body(c, back, sway, v) {
        const shirt = ['#75584a', '#59636e', '#7d7458'][v];
        torso(shirt, back, true);
        if (!back) {
          part([[-20, -80], [-8, -86], [0, -76], [-5, -62], [-16, -64]], tone(c, 0.85), 3); // prettier-ignore
          fill([[-16, -77], [-4, -79], [-4, -76], [-16, -74]], '#6b2a28'); // prettier-ignore
          fill([[-14, -70], [-5, -71], [-6, -68], [-14, -67]], '#6b2a28'); // prettier-ignore
        } else part([[4, -84], [16, -88], [18, -72], [9, -66]], tone(c, 0.7), 3); // prettier-ignore
        const e = -40 + sway * 0.5;
        part([[-22, -56], [22, -56], [24, -40], [16, e - 2], [11, e + 8], [4, e - 1], [-3, e + 6], [-9, e - 2], [-16, e + 7], [-24, -42]], shirt); // prettier-ignore
        fill([[4, -56], [21, -56], [23, -40], [16, e - 3], [11, e + 5], [5, e - 3]], tone(shirt, 0.66)); // prettier-ignore
      },
      head(c, back, open, v) {
        const hair = ['#2f2722', '#54402c', '#6b675f'][v];
        g.rotate(v === 1 ? -0.12 : 0.1);
        skull(c, back, 0.94);
        if (back) {
          part([[-22, -32], [-13, -48], [11, -49], [22, -36], [20, -20], [12, -26], [6, -12], [-2, -22], [-10, -10], [-21, -20]], hair, 4); // prettier-ignore
          fill([[-18, -32], [-11, -45], [0, -46], [-8, -30]], tone(hair, 1.2)); // prettier-ignore
          return;
        }
        part([[-23, -30], [-14, -48], [10, -50], [21, -38], [13, -38], [8, -33], [1, -39], [-7, -31], [-12, -36], [-18, -22]], hair, 4); // prettier-ignore
        fill([[-15, -25], [-1, -26], [1, -16], [-12, -14]], tone(c, 0.5)); // prettier-ignore
        fill([[8, -25], [21, -25], [19, -14], [9, -15]], tone(c, 0.42)); // prettier-ignore
        eye([[-9, -23], [-2, -23], [-2, -18], [-8, -18]], '#e8e4c4', [[-5, -21.5], [-3, -21.5], [-3, -19.5], [-5, -19.5]]); // prettier-ignore
        eye([[10, -23], [16, -23], [15, -18], [10, -18]], '#e8e4c4', [[12, -21.5], [14, -21.5], [14, -19.5], [12, -19.5]]); // prettier-ignore
        fill([[4, -16], [8, -16], [9, -11], [3, -11]], tone(c, 0.45)); // prettier-ignore
        const m = open ? 5 : 1;
        fill([[-8, -8], [5, -9], [17, -7], [15, m], [3, m + 2], [-6, m - 1]], '#33110f'); // prettier-ignore
        for (const x of [-4, 3, 10]) fill([[x, -8], [x + 4, -8], [x + 2, -4.5]], '#d9cfa4'); // prettier-ignore
        fill([[9, m], [13, m], [12, m + 6], [10, m + 5]], '#6b2a28'); // prettier-ignore
      },
    },
  };

  // The special zombies of the waves: the same dead, told apart by shape first and colour second.
  const Z = LOOKS.zombie;
  Object.assign(LOOKS, {
    // lean and stripped to the waist, with burning eyes
    zombie_runner: {
      ...Z,
      size: 0.43,
      thin: 0.72,
      colors: c => ({ cuff: '#7a2a26', hand: c, leg: '#3a3436' }),
      body(c, back, sway) {
        g.save();
        g.translate(0, -8);
        g.scale(0.84, 0.88);
        skirt('#3a3436', sway * 1.6, -26);
        torso(c, back);
        if (!back) for (const y of [-84, -76, -68]) fill([[-20, y], [-3, y + 3], [-3, y + 5], [-19, y + 2]], tone(c, 0.55)); // prettier-ignore
        part([[-31, -92], [-20, -100], [24, -60], [17, -52]], '#7a2a26', 3); // prettier-ignore
        g.restore();
      },
      head(c, back, open) {
        g.rotate(0.16);
        skull(c, back, 0.86);
        if (back) return part([[-8, -47], [6, -47], [8, -30], [0, -16], [-9, -30]], '#2f2722', 4); // prettier-ignore
        part([[-18, -36], [-10, -50], [8, -50], [16, -40], [4, -42], [-4, -36]], '#2f2722', 4); // prettier-ignore
        fill([[-15, -27], [0, -25], [1, -14], [-12, -13]], INK); // prettier-ignore
        fill([[7, -25], [20, -28], [18, -13], [8, -13]], INK); // prettier-ignore
        eye([[-10, -23], [-2, -21], [-2, -16], [-9, -16]], '#ff4a2e', [[-7, -20.5], [-5, -20], [-5, -17.5], [-7, -17.5]]); // prettier-ignore
        eye([[9, -21], [16, -23], [15, -16], [9, -16]], '#ff4a2e', [[11, -20], [13, -20.5], [13, -17.5], [11, -17.5]]); // prettier-ignore
        const m = open ? 8 : 4;
        fill([[-9, -9], [5, -10], [17, -8], [14, m], [3, m + 2], [-6, m - 1]], '#33110f'); // prettier-ignore
        for (const x of [-5, 1, 7, 12]) fill([[x, -9], [x + 4, -9], [x + 2, -4]], '#e6dcb4'); // prettier-ignore
      },
    },
    // hugs a powder keg with a lit fuse
    zombie_bomber: {
      ...Z,
      size: 0.47,
      wide: 1.1,
      colors: c => ({ cuff: '#5a2a24', hand: c, leg: '#40352e' }),
      body(c, back, sway) {
        skirt('#5a2a24', sway, -22);
        torso('#7a3a30', back, true);
        const top = back ? -96 : -92,
          x = back ? 0 : 6;
        part([[x - 25, top], [x + 25, top], [x + 30, top + 26], [x + 25, top + 52], [x - 25, top + 52], [x - 30, top + 26]], '#8a5c34'); // prettier-ignore
        fill([[x + 6, top + 1], [x + 24, top + 1], [x + 29, top + 26], [x + 24, top + 51], [x + 6, top + 51], [x + 11, top + 26]], '#5b3a22'); // prettier-ignore
        fill([[x - 22, top + 2], [x - 12, top + 2], [x - 15, top + 26], [x - 26, top + 26]], '#b98550'); // prettier-ignore
        for (const y of [top + 9, top + 39]) part([[x - 28, y], [x + 28, y], [x + 28, y + 6], [x - 28, y + 6]], '#55585c', 3); // prettier-ignore
        part([[x + 12, top], [x + 16, top], [x + 24, top - 16], [x + 20, top - 18]], '#d8cfb8', 3); // prettier-ignore
        part([[x + 14, top - 20], [x + 20, top - 34], [x + 25, top - 26], [x + 33, top - 26], [x + 27, top - 14], [x + 19, top - 12]], '#ff8a2a', 3); // prettier-ignore
        fill([[x + 19, top - 19], [x + 22, top - 27], [x + 26, top - 20], [x + 22, top - 15]], '#ffe08a'); // prettier-ignore
      },
    },
    // a dead man-at-arms: breastplate and a closed helm in front, bare back
    zombie_armored: {
      ...Z,
      size: 0.54,
      thin: 1.05,
      wide: 1.16,
      colors: c => ({ cuff: '#7c8086', hand: c, leg: '#565b62' }),
      body(c, back, sway, v) {
        skirt('#4a3f3a', sway, -18);
        if (back) {
          Z.body(c, true, sway, v);
          strap(true, '#4a3527');
          return belt(true, '#4a3527');
        }
        torso('#8b9097', false, true);
        part([[-24, -90], [0, -96], [24, -90], [22, -66], [2, -54], [-20, -66]], '#9aa0a7', 4); // prettier-ignore
        fill([[2, -95], [23, -89], [21, -66], [2, -56]], '#646a72'); // prettier-ignore
        fill([[-20, -87], [-6, -91], [-8, -76], [-18, -72]], '#cfd4d9'); // prettier-ignore
        fill([[8, -84], [17, -80], [12, -72]], '#7a4a30'); // prettier-ignore
        belt(false, '#4a3527', '#7d7466');
      },
      shoulder: q => plate(q, '#8b9097'),
      head(c, back) {
        const steel = '#8b9097';
        if (back) {
          skull(c, true, 0.96);
          part([[-24, -30], [-14, -50], [10, -51], [24, -34], [24, -26], [0, -30], [-23, -24]], steel, 4); // prettier-ignore
          return;
        }
        part([[-25, -30], [-14, -51], [11, -52], [25, -36], [27, -10], [14, 7], [-6, 7], [-24, -6]], steel); // prettier-ignore
        fill([[8, -51], [24, -35], [26, -11], [13, 6], [5, 6], [9, -20]], tone(steel, 0.62)); // prettier-ignore
        fill([[-21, -31], [-13, -48], [2, -49], [-6, -32]], tone(steel, 1.35)); // prettier-ignore
        fill([[-19, -26], [3, -22], [23, -27], [22, -19], [3, -14], [-18, -18]], INK); // prettier-ignore
        fill([[-10, -21], [-4, -20], [-4, -17], [-10, -18]], '#d9e07a'); // prettier-ignore
        fill([[10, -20], [16, -21], [16, -18], [10, -17]], '#d9e07a'); // prettier-ignore
        for (const x of [-9, -2, 5, 12]) fill([[x, -8], [x + 2.5, -8], [x + 2.5, 1], [x, 1]], INK); // prettier-ignore
      },
    },
  });

  // The ranged ones share a head with the kind they fight beside.
  /** @param {any} base @param {any} own */
  const archerOf = (base, own = {}) => ({
    ...base,
    weapon: null,
    shoulder: null,
    bow: true,
    body(c, back, sway, v) {
      if (!back) quiver(false);
      (own.dress || base.body).call(this, c, back, sway, v);
      if (back) quiver(true);
    },
    ...own,
  });
  Object.assign(LOOKS, {
    archer: archerOf(LOOKS.grunt),
    orc_archer: archerOf(LOOKS.orc, { size: 0.48 }),
    skeleton_archer: archerOf(LOOKS.skeleton),
    mercenary_archer: archerOf(LOOKS.mercenary, {
      cap: '#7a5a40',
      colors: () => ({ cuff: '#6b4128', hand: '#4a3527', leg: '#4b4541' }),
      dress(c, back, sway) {
        skirt(tone(c, 0.8), sway, -18);
        torso('#5f4a3a', back, true);
        strap(back, '#33251c', '#8b8d8f');
        belt(back, '#33251c', '#b08a4a');
        part([[-28, -92], [-14, -106], [14, -106], [28, -92], [12, -86], [-12, -86]], c, 4); // prettier-ignore
        fill([[4, -105], [13, -105], [26, -92], [12, -87], [5, -87]], tone(c, 0.66)); // prettier-ignore
      },
    }),
    skeleton_mage: {
      ...LOOKS.skeleton,
      weapon: 'staff',
      caster: true,
      body(c, back, sway) {
        const robe = '#4a3f63';
        torso(robe, back, true);
        part([[-22, -56], [22, -56], [29, -30], [22 + sway, -17], [10 + sway, -21], [0, -15], [-11 + sway, -21], [-23 + sway, -16], [-29, -30]], robe); // prettier-ignore
        fill([[5, -56], [21, -56], [28, -30], [21 + sway, -19], [10 + sway, -23], [4, -18]], tone(robe, 0.62)); // prettier-ignore
        if (!back) {
          part([[-8, -99], [9, -99], [7, -56], [-5, -56]], '#2a2320', 3); // prettier-ignore
          for (const y of [-92, -82, -72]) fill([[-6, y], [7, y], [6, y + 5], [-5, y + 5]], tone(c, 0.85)); // prettier-ignore
        }
        belt(back, '#2e2740', '#b08a4a');
      },
      head(c, back, open) {
        const hood = '#5a4d78';
        if (!back) {
          part([[-27, -20], [-22, -44], [-4, -60], [15, -50], [28, -28], [28, 2], [8, 12], [-24, 4]], tone(hood, 0.55)); // prettier-ignore
          LOOKS.skeleton.head(c, false, open);
          part([[-30, 4], [-29, -26], [-20, -48], [-2, -62], [17, -51], [29, -29], [31, 2], [24, 4], [22, -26], [11, -42], [-3, -47], [-15, -38], [-22, -20], [-22, 4]], hood, 4); // prettier-ignore
          fill([[0, -60], [16, -50], [28, -29], [30, 1], [25, 2], [23, -27], [12, -43]], tone(hood, 0.66)); // prettier-ignore
          return;
        }
        part([[-28, 6], [-28, -26], [-17, -48], [2, -62], [20, -46], [29, -20], [30, 6], [4, 14]], hood); // prettier-ignore
        fill([[4, -60], [19, -45], [28, -20], [29, 5], [6, 12], [12, -22]], tone(hood, 0.66)); // prettier-ignore
        fill([[-25, -25], [-15, -46], [-1, -57], [-11, -26]], tone(hood, 1.18)); // prettier-ignore
      },
    },
  });

  Object.assign(LOOKS, {
    demon_red: {
      size: 0.52,
      thin: 0.9,
      weapon: 'saber',
      colors: c => ({ cuff: '#2b262c', hand: c, leg: '#2b262c', boot: '#241d20' }),
      body(c, back, sway) {
        const coat = '#332b33',
          trim = '#a07a3c';
        // split coat tails
        part([[-21, -52], [21, -52], [30, -20], [17, -15], [5 + sway, -30], [-7 + sway, -30], [-17, -14], [-30, -20]], coat); // prettier-ignore
        fill([[6, -50], [21, -50], [28, -21], [17, -17], [7 + sway, -31]], tone(coat, 0.6)); // prettier-ignore
        torso(coat, back, true);
        if (back) {
          fill([[-1.5, -98], [1.5, -98], [1.5, -54], [-1.5, -54]], tone(coat, 0.5)); // prettier-ignore
        } else {
          part([[-11, -101], [13, -101], [4, -66]], c, 3.5); // prettier-ignore
          fill([[4, -100], [12, -100], [4, -70]], tone(c, 0.7)); // prettier-ignore
          for (const y of [-64, -57]) fill([[-3, y - 1], [6, y - 1], [6, y + 2], [-3, y + 2]], trim); // prettier-ignore
        }
        belt(back, '#5a2320', trim);
        // tall open collar
        part([[-30, -93], [-31, -112], [-14, -100], [-8, -92]], coat, 4); // prettier-ignore
        part([[30, -93], [31, -112], [16, -100], [10, -92]], tone(coat, 0.75), 4); // prettier-ignore
      },
      head(c, back, open) {
        demonHead(c, back, open, { hair: '#1f181c', eye: '#ffc83d', horns: '#d9c9a8', style: 'swept' });
      },
    },
    demon_blue: {
      size: 0.52,
      thin: 0.86,
      weapon: 'voidRod',
      caster: true,
      colors: c => ({ cuff: '#454c60', hand: c, leg: '#2c3040', boot: '#22242f' }),
      body(c, back, sway) {
        const robe = '#3b4256',
          trim = '#aeb8cc';
        part([[-21, -54], [21, -54], [31, -14], [12 + sway, -9], [-12 + sway, -9], [-31, -14]], robe); // prettier-ignore
        fill([[7, -52], [20, -52], [30, -15], [12 + sway, -11], [4 + sway, -11]], tone(robe, 0.62)); // prettier-ignore
        if (!back) fill([[-4, -50], [3, -50], [6 + sway, -11], [-7 + sway, -11]], trim); // prettier-ignore
        torso(robe, back, true);
        if (!back) {
          part([[-9, -101], [11, -101], [2, -76]], c, 3.5); // prettier-ignore
          fill([[3, -100], [10, -100], [2, -80]], tone(c, 0.7)); // prettier-ignore
        }
        belt(back, '#22242f', trim);
        part([[-34, -88], [-26, -101], [-10, -104], [-13, -90], [-24, -80]], trim, 4); // prettier-ignore
        part([[34, -88], [26, -101], [12, -104], [15, -90], [24, -80]], tone(trim, 0.72), 4); // prettier-ignore
      },
      head(c, back, open) {
        demonHead(c, back, open, { hair: '#dfe4ee', eye: '#e6fbff', horns: '#2f3340', style: 'long' });
      },
    },
    demon_prince: {
      size: 1.12,
      thin: 1.22,
      wide: 1.3,
      headSize: 0.84,
      tall: 172,
      weapon: 'princeblade',
      colors: c => ({ cuff: '#3a3036', hand: c, leg: tone(c, 0.8), boot: '#2a2024' }),
      body(c, back, sway) {
        const cape = '#2c2026',
          gold = '#a07a3c',
          glow = '#a45cff';
        if (!back) part([[-29, -96], [29, -96], [37, -34], [29, -20], [20, -31], [-20, -31], [-28, -19], [-37, -34]], tone(cape, 0.8)); // prettier-ignore
        skirt('#3a2228', sway, -15);
        torso(c, back);
        if (back) {
          part([[-29, -97], [29, -97], [38, -36], [30, -16], [19, -28], [8 + sway, -13], [-4, -27], [-16 + sway, -13], [-25, -27], [-38, -34]], cape); // prettier-ignore
          fill([[5, -95], [28, -95], [36, -36], [29, -19], [19, -31], [9, -19]], tone(cape, 0.6)); // prettier-ignore
          fill([[-22, -92], [-10, -92], [-16, -40], [-28, -36]], tone(cape, 1.12)); // prettier-ignore
        } else {
          // the void in him shows through the skin
          for (const p of [[[-2, -92], [2, -86], [-1, -79], [4, -71], [0, -58], [-1, -70], [-5, -78], [-2, -86]], [[4, -80], [15, -86], [22, -82], [14, -83], [5, -77]], [[-5, -76], [-15, -79], [-21, -72], [-14, -76], [-5, -73]], [[4, -68], [13, -64], [15, -57], [10, -62], [3, -65]]]) fill(p, glow); // prettier-ignore
          fill([[-1, -86], [1, -85], [0, -79], [2, -72], [0, -66], [-2, -78]], '#e6ccff'); // prettier-ignore
        }
        if (!back) belt(false, '#2a2024', gold);
        if (!back) part([[-8, -58], [0, -63], [9, -58], [8, -44], [0, -38], [-7, -44]], gold, 3.5); // prettier-ignore
        // spiked mantle
        for (const [x, k] of [
          [-1, 1],
          [1, 0.7],
        ]) {
          // prettier-ignore
          const m = '#4b434c';
          part([[x * 8, -106], [x * 26, -108], [x * 38, -96], [x * 35, -84], [x * 22, -86], [x * 9, -96]], tone(m, k), 4.5); // prettier-ignore
          part([[x * 21, -106], [x * 30, -103], [x * 36, -124]], tone('#d9c9a8', k), 3.5); // prettier-ignore
          part([[x * 32, -100], [x * 38, -93], [x * 50, -106]], tone('#d9c9a8', k), 3.5); // prettier-ignore
        }
      },
      head(c, back, open) {
        const horn = '#3b3036';
        // great horns: out, then up and in
        const horns = () => {
          for (const [m, k] of [
            [-1, 1.15],
            [1, 0.8],
          ]) {
            // prettier-ignore
            part([[m * 15, -36], [m * 33, -42], [m * 46, -57], [m * 47, -78], [m * 35, -94], [m * 36, -76], [m * 31, -62], [m * 21, -53], [m * 11, -48]], tone(horn, k), 4.5); // prettier-ignore
            fill([[m * 36, -46], [m * 44, -58], [m * 45, -75], [m * 40, -84], [m * 41, -68], [m * 35, -54]], tone(horn, k * 1.35)); // prettier-ignore
            for (const [x, y] of [[26, -47], [35, -56], [40, -68]]) fill([[m * x, y], [m * (x + 3), y - 2], [m * (x - 4), y - 9], [m * (x - 6), y - 6]], INK); // prettier-ignore
          }
        };
        horns();
        const ear = (m, k) => part([[m * 20, -26], [m * 40, -31], [m * 33, -17], [m * 21, -12]], tone(c, k), 4); // prettier-ignore
        ear(-1, 0.95);
        ear(1, 0.7);
        skull(c, back, 1.04);
        const crown = [[-15, 12], [-3, 20], [10, 13]]; // prettier-ignore
        for (const [x, h] of crown) part([[x - 6, -44], [x, -45 - h], [x + 6, -44]], tone(horn, 1.1), 3.5); // prettier-ignore
        if (back) return;
        fill([[-14, -25], [2, -21], [0, -14], [-12, -16]], INK); // prettier-ignore
        fill([[8, -21], [23, -25], [20, -16], [10, -14]], INK); // prettier-ignore
        fill([[-10, -22], [0, -19.5], [-1, -16], [-9, -17.5]], '#b884ff'); // prettier-ignore
        fill([[10, -19.5], [20, -22], [18, -17.5], [11, -16]], '#b884ff'); // prettier-ignore
        fill([[-7, -20.5], [-3, -19.5], [-4, -17.5], [-7, -18.5]], '#f4e8ff'); // prettier-ignore
        fill([[13, -19.8], [17, -20.8], [16, -18.2], [13, -17.6]], '#f4e8ff'); // prettier-ignore
        part([[-19, -33], [4, -25], [8, -25], [25, -33], [24, -26], [9, -19], [3, -19], [-17, -25]], tone(c, 0.68), 2.5); // prettier-ignore
        fill([[3, -18], [8, -18], [11, -10], [1, -10]], tone(c, 1.2)); // prettier-ignore
        const m = open ? 6 : 0;
        fill([[-10, -7], [5, -6], [20, -8], [18, m], [5, 2 + m], [-8, m]], '#2c0a08'); // prettier-ignore
        if (open) fill([[-4, 0], [5, -2], [14, 0], [12, 4], [5, 6], [-2, 4]], '#a45cff'); // prettier-ignore
        for (const x of [-8, -1, 7, 14]) fill([[x, -7], [x + 5, -7], [x + 2.5, -0.5]], '#f0e4c8'); // prettier-ignore
        part([[-3, 3 + m], [5, 5 + m], [12, 3 + m], [5, 17 + m]], tone(horn, 1.1), 3.5); // prettier-ignore
      },
    },
    undead: {
      size: 0.52,
      weapon: 'greatsword',
      colors: () => ({ cuff: '#6d757c', hand: '#4c5258', leg: '#4c5258' }),
      body(c, back, sway) {
        const plateC = '#6d757c',
          cloak = '#4a2c33';
        if (!back) part([[-30, -92], [30, -92], [36, -36], [26, -26], [18, -34], [-18, -34], [-27, -25], [-36, -36]], tone(cloak, 0.75)); // prettier-ignore
        skirt('#39343c', sway, -17);
        torso(plateC, back, true);
        fill([[-3, -99], [3, -99], [4, -56], [-2, -56]], tone(plateC, 0.5)); // prettier-ignore
        fill([[8, -84], [18, -80], [12, -72], [20, -66], [10, -68]], INK); // prettier-ignore
        fill([[-22, -70], [-12, -74], [-14, -66]], '#8a5a3c'); // prettier-ignore
        belt(back, '#33251c', '#9a8f78');
        if (back) {
          part([[-28, -96], [28, -96], [35, -40], [27, -24], [18, -35], [8 + sway, -20], [-4, -34], [-15 + sway, -22], [-24, -34], [-35, -38]], cloak); // prettier-ignore
          fill([[4, -95], [27, -95], [34, -40], [27, -27], [18, -38], [10, -30]], tone(cloak, 0.65)); // prettier-ignore
        } else collar(tone(cloak, 1.1));
      },
      shoulder: q => plate(q, '#6d757c'),
      head(c, back, open) {
        const steel = '#7b838a';
        if (back) {
          skull(steel, true);
          part([[-24, -14], [23, -14], [20, 0], [-20, 0]], tone(steel, 0.7), 4); // prettier-ignore
        } else {
          skull(c, false, 0.92);
          const m = open ? 4 : 0;
          fill([[-9, -7], [16, -8], [15, m], [-7, m]], INK); // prettier-ignore
          for (let x = -7; x < 15; x += 5) fill([[x, -8], [x + 3.6, -8], [x + 3.4, -4], [x + 0.4, -4]], tone(c, 1.3)); // prettier-ignore
          part([[-25, -12], [-24, -34], [-13, -49], [11, -50], [23, -38], [26, -14], [20, -9], [18, -17], [8, -20], [6, -8], [2, -8], [0, -20], [-13, -17], [-15, -5]], steel); // prettier-ignore
          fill([[8, -48], [22, -37], [25, -15], [20, -11], [19, -22], [12, -30]], tone(steel, 0.62)); // prettier-ignore
          fill([[-20, -32], [-11, -46], [2, -47], [-6, -32]], tone(steel, 1.35)); // prettier-ignore
          fill([[-14, -25], [0, -23], [-1, -17], [-12, -18]], INK); // prettier-ignore
          fill([[8, -23], [21, -25], [19, -18], [9, -17]], INK); // prettier-ignore
          fill([[-7, -22.5], [-2, -22], [-3, -18.5], [-7, -19]], '#9fd8e8'); // prettier-ignore
          fill([[11, -22], [16, -22.5], [15, -18.5], [11, -18.5]], '#9fd8e8'); // prettier-ignore
        }
        // what is left of a crown of spikes
        for (const [x, y, h] of [[-15, -44, 10], [-1, -49, 15], [12, -46, 7]]) part([[x - 5, y], [x, y - h], [x + 5, y - 1]], tone(steel, 0.85), 3.5); // prettier-ignore
      },
    },
    brute: {
      size: 0.62,
      thin: 1.22,
      wide: 1.24,
      headSize: 0.84,
      weapon: 'mace',
      colors: c => ({ cuff: tone(c, 0.62), hand: '#4a3527', leg: '#4a4038' }),
      body(c, back, sway) {
        skirt('#4f3b34', sway, -18);
        torso('#b98a68', back);
        part([[-29, -76], [27, -76], [23, -50], [-23, -50]], tone(c, 0.78), 4); // prettier-ignore
        fill([[4, -75], [26, -75], [22, -51], [4, -51]], tone(c, 0.5)); // prettier-ignore
        fill([[-26, -66], [25, -66], [24, -63], [-25, -63]], tone(c, 0.42)); // prettier-ignore
        strap(back, '#4a3022', '#a5a29a');
        belt(back, '#33251c', '#b08a4a');
      },
      shoulder(q, back) {
        plate(q, '#8fa3b8', back ? 1 : -1);
      },
      head(c, back) {
        const iron = tone(c, 0.86);
        part([[-23, -40], [-10, -49], [12, -50], [23, -41], [25, -6], [14, 5], [-8, 5], [-22, -5]], iron); // prettier-ignore
        fill([[8, -48], [22, -40], [24, -7], [14, 3], [5, 3], [11, -20]], tone(iron, 0.62)); // prettier-ignore
        fill([[-20, -38], [-9, -46], [2, -47], [-6, -34], [-19, -28]], tone(iron, 1.35)); // prettier-ignore
        if (back) return part([[-24, -18], [25, -19], [25, -12], [-23, -11]], tone(iron, 0.7), 3); // prettier-ignore
        part([[-22, -28], [24, -29], [24, -13], [-21, -12]], tone(iron, 0.75), 3); // prettier-ignore
        fill([[-15, -23], [1, -23], [1, -17], [-14, -17]], INK); // prettier-ignore
        fill([[8, -23], [21, -24], [21, -18], [8, -17]], INK); // prettier-ignore
        fill([[-6, -21.5], [-2, -21.5], [-2, -18.5], [-6, -18.5]], '#f3ead6'); // prettier-ignore
        fill([[12, -21.5], [16, -21.5], [16, -18.5], [12, -18.5]], '#f3ead6'); // prettier-ignore
        for (const x of [-9, -2, 6, 13]) fill([[x, -8], [x + 3, -8], [x + 3, 0], [x, 0]], INK); // prettier-ignore
      },
    },
    troll: {
      size: 0.84,
      thin: 1.25,
      wide: 1.22,
      headSize: 0.86,
      weapon: 'club',
      colors: c => ({ cuff: vivid(c, 1.1), hand: vivid(c, 1.1), leg: vivid(c, 0.95), boot: tone(c, 0.8) }),
      body(c, back, sway) {
        const skin = vivid(c, 1.1);
        skirt('#5a4430', sway, -16);
        torso(skin, back);
        if (!back) {
          part([[-17, -78], [12, -80], [20, -62], [12, -50], [-12, -50], [-20, -62]], tone(skin, 1.16), 3); // prettier-ignore
          fill([[2, -78], [12, -79], [19, -62], [11, -51], [2, -51]], tone(skin, 0.92)); // prettier-ignore
          fill([[-2, -62], [2, -62], [2, -58], [-2, -58]], tone(skin, 0.5)); // prettier-ignore
        } else for (const [x, y] of [[-12, -84], [8, -76], [-4, -66]]) fill([[x, y], [x + 7, y - 3], [x + 10, y + 4], [x + 3, y + 7]], '#4f6a3a'); // prettier-ignore
        belt(back, '#4a3527', '#cfc6ae');
        collar('#4c5f38');
      },
      head(c, back, open) {
        const skin = vivid(c, 1.1),
          moss = '#4c5f38';
        const ear = (m, k) => part([[m * 20, -26], [m * 34, -31], [m * 38, -20], [m * 31, -10], [m * 21, -13]], tone(skin, k), 4); // prettier-ignore
        ear(-1, 0.93);
        ear(1, 0.74);
        skull(skin, back, 1.04);
        if (back) {
          part([[-22, -34], [-12, -52], [0, -47], [11, -54], [23, -36], [20, -14], [12, -20], [5, -4], [-3, -18], [-11, -6], [-19, -18]], moss, 4); // prettier-ignore
          fill([[-17, -34], [-10, -48], [0, -44], [-7, -28]], tone(moss, 1.2)); // prettier-ignore
          return;
        }
        part([[-23, -32], [-20, -50], [-9, -46], [-2, -58], [6, -47], [17, -52], [23, -34], [12, -40], [3, -36], [-9, -41]], moss, 4); // prettier-ignore
        fill([[-12, -24], [0, -22], [-1, -16], [-11, -17]], INK); // prettier-ignore
        fill([[10, -22], [21, -24], [19, -17], [11, -16]], INK); // prettier-ignore
        fill([[-6, -21.5], [-2, -21], [-3, -17.5], [-6, -18]], '#f0a63c'); // prettier-ignore
        fill([[13, -21], [17, -21.5], [16, -17.5], [13, -17.5]], '#f0a63c'); // prettier-ignore
        part([[-17, -30], [4, -26], [9, -26], [23, -31], [23, -24], [9, -20], [3, -20], [-16, -23]], tone(skin, 0.82), 2.5); // prettier-ignore
        const m = open ? 6 : 0;
        fill([[-11, -5], [6, -3], [21, -6], [18, 1 + m], [5, 3 + m], [-8, 1 + m]], '#2c0f10'); // prettier-ignore
        for (const [x, y] of [[-7, -4], [1, -3], [13, -4]]) fill([[x, y], [x + 5, y], [x + 2.5, y + 5]], '#e4d9b8'); // prettier-ignore
        part([[3, -23], [10, -23], [18, -8], [15, 0], [6, 1], [1, -7]], tone(skin, 1.14), 3.5); // prettier-ignore
        fill([[10, -21], [17, -8], [14, -1], [9, -1], [11, -9]], tone(skin, 0.85)); // prettier-ignore
        part([[-10, -1], [-4, 0], [-9, -13]], '#e4d9b8', 2.5); // prettier-ignore
      },
    },
    bear: { size: 0.66, tall: 118, beast: true },
    // not an enemy: the figure behind a trader's goods (js/12-actors.js)
    trader: {
      size: 0.5,
      person: true,
      colors: c => ({ cuff: tone(c, 0.8), hand: '#c99a76', leg: '#4a4038' }),
      body(c, back, sway) {
        part([[-37, -104], [-20, -114], [20, -114], [37, -104], [38, -56], [-38, -56]], '#7b5a38'); // prettier-ignore
        part([[-34, -122], [34, -122], [38, -113], [34, -105], [-34, -105], [-38, -113]], '#8f4038', 4); // prettier-ignore
        skirt(tone(c, 1.1), sway, -15);
        torso(tone(c, 1.1), back, true);
        if (!back) {
          part([[-9, -99], [10, -99], [12, -52], [-10, -52]], '#d8c9a4', 4); // prettier-ignore
          part([[-27, -92], [-20, -97], [-16, -54], [-23, -54]], '#4a3022', 3); // prettier-ignore
          part([[20, -97], [27, -92], [23, -54], [16, -54]], '#4a3022', 3); // prettier-ignore
          part([[8, -52], [22, -52], [24, -36], [15, -31], [7, -37]], '#8a6a3a', 4); // prettier-ignore
        }
        belt(back, '#33251c', '#c9a24a');
        part([[-25, -96], [-14, -106], [14, -106], [25, -96], [14, -88], [-12, -88]], '#3f6a63', 4); // prettier-ignore
      },
      head(c, back) {
        const hat = '#4a3b2c',
          beard = '#8d8375';
        skull(back ? beard : '#c99a76', back, 0.92);
        if (!back) {
          eye([[-10, -21], [0, -21], [-1, -16], [-8, -16]], '#f3ead6', [[-5, -21], [-2, -21], [-2, -16], [-5, -16]]); // prettier-ignore
          eye([[9, -21], [18, -21], [16, -16], [9, -16]], '#f3ead6', [[11, -21], [14, -21], [14, -16], [11, -16]]); // prettier-ignore
          part([[-19, -12], [-8, -10], [3, -11], [13, -10], [22, -13], [20, 2], [6, 12], [-9, 6], [-18, -2]], beard, 3.5); // prettier-ignore
          fill([[-15, -9], [-3, -8], [-2, 4], [-10, 3]], tone(beard, 1.25)); // prettier-ignore
          fill([[-1, -5], [10, -5], [8, -2], [1, -2]], '#5a2a24'); // prettier-ignore
          part([[3, -20], [8, -20], [12, -10], [3, -9]], '#d8ab86', 2.5); // prettier-ignore
        }
        part([[-19, -30], [-14, -52], [-2, -58], [12, -54], [19, -32]], hat); // prettier-ignore
        fill([[4, -56], [11, -53], [18, -33], [6, -33]], tone(hat, 0.66)); // prettier-ignore
        part([[-19, -38], [19, -39], [19, -32], [-19, -31]], '#8f4038', 3); // prettier-ignore
        part([[-37, -29], [-18, -35], [20, -36], [38, -30], [24, -24], [-20, -23]], hat); // prettier-ignore
        fill([[-32, -29], [-17, -33], [4, -34], [-6, -28]], tone(hat, 1.25)); // prettier-ignore
      },
    },
  });

  // ---------- one figure ----------
  function foot(p, back, c) {
    if (back) return part(at(p, [[-9, -13], [9, -13], [12, -3], [9, 0], [-10, 0], [-11, -5]]), c); // prettier-ignore
    part(at(p, [[-9, -13], [8, -13], [20, -3], [18, 4], [-8, 3], [-11, -3]]), c); // prettier-ignore
    fill(at(p, [[-8, -1], [19, -1], [17, 3], [-7, 2]]), tone(c, 0.55)); // prettier-ignore
    fill(at(p, [[-6, -12], [5, -12], [10, -7], [-4, -6]]), tone(c, 1.2)); // prettier-ignore
  }
  function fist(p, c) {
    part(at(p, [[-8, -7], [7, -7], [9, 2], [4, 9], [-7, 8]]), c); // prettier-ignore
    fill(at(p, [[0, -1], [8, 0], [4, 8], [-4, 7]]), tone(c, 0.68)); // prettier-ignore
  }
  function claw(p, c, back) {
    const up = back ? -1 : 1;
    part(at(p, [[-6, -7], [6, -7], [16, -3 * up], [9, 1], [15, 6 * up], [5, 8], [-6, 6]]), c, 4); // prettier-ignore
  }
  // the party's proportions: a large head on a small body, close over the feet
  const SQUAT = 9,
    BODY = 0.82,
    HEAD = 1.28;
  /** The bear walks on four paws; it rears up to strike and comes down on what is in front of it. */
  function paintBear(c, back, act, n) {
    const coat = vivid(c, 1.25),
      walking = act === 'walk',
      phase = (n / WALK) * 2 * Math.PI,
      k = act === 'wind' ? ease((n + 1) / WIND) : act === 'strike' ? 1 - ((n + 1) / STRIKE) ** 1.5 : 0,
      hit = act === 'strike' ? (n + 1) / STRIKE : act === 'rec' ? 1 - (n + 0.5) / REC : 0,
      open = act === 'wind' || act === 'strike',
      way = back ? -1 : 1, // down the screen in the front view, up it in the back view
      breath = act === 'idle' ? Math.sin((n / IDLE) * 2 * Math.PI) * 1.2 : walking ? Math.abs(Math.cos(phase)) * 3 : 0;
    const paw = (x, y, beat, dark, up = 0) => {
      const s = walking ? Math.sin(phase + beat) : 0,
        lift = up + (walking ? Math.max(0, Math.cos(phase + beat)) * 9 : 0),
        p = [x + s * 12, y + s * 6 * way - lift];
      limb([p[0] - 2, p[1] - 28], [p[0], p[1] - 10], 13, 12, tone(coat, dark * 0.86));
      part(at(p, [[-13, -13], [12, -13], [20, -4], [17, 4], [-12, 4], [-15, -4]]), tone(coat, dark * 0.7)); // prettier-ignore
      if (!back) for (const q of [6, 12, 17]) fill(at(p, [[q, -1], [q + 3.5, -1], [q + 4, 5]]), '#e4d9b8'); // prettier-ignore
    };
    const rear = back ? [-28, 9] : [-30, -10],
      fore = back ? [28, -14] : [30, 12];
    const head = () => {
      g.save();
      g.translate(back ? 44 : 48, (back ? -70 : -52) + breath * 0.6);
      g.rotate(k * 0.12 * way);
      const ear = (x, y, s) => {
        part(at([x, y], [[-9, 3], [-8, -8], [0, -13], [8, -8], [9, 3]]), tone(coat, s), 4); // prettier-ignore
        if (!back) fill(at([x, y], [[-4, 2], [-3, -5], [1, -8], [4, -4], [4, 2]]), '#8a5f45'); // prettier-ignore
      };
      ear(-20, -24, 1);
      ear(18, -26, 0.75);
      part([[-29, -10], [-22, -27], [-4, -35], [15, -31], [28, -15], [29, 4], [18, 19], [-10, 20], [-26, 8]], coat); // prettier-ignore
      fill([[8, -32], [15, -30], [27, -14], [28, 4], [17, 17], [6, 18], [15, -4]], tone(coat, 0.68)); // prettier-ignore
      fill([[-25, -10], [-19, -25], [-3, -32], [-6, -20], [-18, -6]], tone(coat, 1.18)); // prettier-ignore
      if (!back) {
        const m = open ? 9 : 0;
        if (m) part([[-6, 10], [22, 9], [18, 17 + m], [0, 18 + m]], '#4a1614', 4); // prettier-ignore
        part([[-9, -2], [2, -9], [17, -9], [27, 0], [25, 12], [8, 17], [-7, 11]], '#a87c55', 4); // prettier-ignore
        fill([[14, -8], [26, 0], [24, 11], [10, 15], [17, 4]], '#7d573a'); // prettier-ignore
        part([[7, -9], [21, -9], [22, -2], [15, 3], [8, -2]], '#1f1916', 3); // prettier-ignore
        fill([[9, -7.5], [14, -7.5], [12, -5], [9, -5]], '#6a5f58'); // prettier-ignore
        if (m) for (const x of [-1, 16]) fill([[x, 13], [x + 5, 13], [x + 2.5, 22]], '#efe6cc'); // prettier-ignore
        for (const x of [-9, 19]) {
          fill([[x - 4, -15], [x + 4, -15], [x + 4, -9], [x - 3, -9]], INK); // prettier-ignore
          fill([[x, -14], [x + 2.5, -14], [x + 2.5, -11.5], [x, -11.5]], '#f0dca0'); // prettier-ignore
        }
        fill([[-17, -21], [-4, -17], [-4, -14], [-16, -17]], tone(coat, 0.5)); // prettier-ignore
        fill([[14, -17], [25, -20], [25, -16], [14, -14]], tone(coat, 0.45)); // prettier-ignore
      }
      g.restore();
    };
    const trunk = () => {
      const p = back
        ? [[-54, -34], [-46, -62], [-20, -80], [12, -92], [40, -86], [50, -62], [40, -40], [8, -20], [-24, -10], [-48, -16]] // prettier-ignore
        : [[-54, -46], [-44, -72], [-16, -84], [14, -86], [42, -72], [54, -46], [46, -20], [20, -10], [-18, -18], [-46, -26]]; // prettier-ignore
      part(p, coat);
      if (back) {
        fill([[4, -88], [38, -84], [48, -62], [39, -42], [8, -22], [-20, -13], [-2, -40]], tone(coat, 0.68)); // prettier-ignore
        fill([[-50, -36], [-43, -60], [-20, -76], [2, -84], [-14, -58], [-34, -36]], tone(coat, 1.16)); // prettier-ignore
        part([[-40, -44], [-31, -50], [-23, -43], [-27, -34], [-37, -34]], tone(coat, 0.9), 4); // prettier-ignore
      } else {
        fill([[-50, -44], [-18, -40], [18, -34], [50, -44], [45, -21], [20, -12], [-18, -20], [-45, -28]], tone(coat, 0.66)); // prettier-ignore
        fill([[-41, -68], [-15, -81], [13, -83], [30, -76], [4, -68], [-26, -60]], tone(coat, 1.16)); // prettier-ignore
      }
    };
    g.save();
    if (act === 'hurt') g.translate(-8, 0);
    paw(rear[0] + 14 * (back ? -1 : 1), rear[1] - 8 * way, Math.PI, back ? 1 : 0.8);
    g.save();
    // the forequarters turn on the hips: up for the wind-up, down and forward for the blow
    g.translate(hit * 10, hit * 5 * way);
    g.translate(rear[0], -34);
    g.rotate(-k * 0.42 + hit * 0.08 + (act === 'hurt' ? -0.14 : 0));
    g.translate(-rear[0], 34 - breath);
    if (back) {
      head();
      paw(fore[0] - 16, fore[1] - 2, 0, 0.85, k * 10);
      paw(fore[0] + 14, fore[1] + 8, Math.PI, 0.85, k * 16);
      trunk();
    } else {
      paw(fore[0] + 16, fore[1] - 8, 0, 0.8, k * 10);
      trunk();
      paw(fore[0] - 14 + hit * 16, fore[1] + 6, Math.PI, 1, k * 20);
      head();
    }
    g.restore();
    paw(rear[0] + (back ? 16 : -10), rear[1] + 6, 0, back ? 0.85 : 1);
    g.restore();
  }
  function paint(L, c, back, act, n, dir, v) {
    if (L.beast) return paintBear(c, back, act, n);
    const set = (L.claws ? CLAWS : L.bow ? ARCHER : L.caster ? CASTER : ARMED)[back ? 'back' : 'front'],
      P = poseFor(set, act, n, dir),
      col = L.colors(c, v),
      thin = L.thin || 1,
      wide = L.wide || 1,
      walking = act === 'walk',
      kicking = act === 'fall' && n < 2,
      phase = walking ? (n / WALK) * 2 * Math.PI : kicking ? (n + 0.5) * Math.PI : 0,
      s = Math.sin(phase),
      open = act === 'wind' || act === 'strike',
      lean = P[3],
      drop = SQUAT + P[5] + (walking ? Math.abs(Math.cos(phase)) * 4 : act === 'idle' ? 1 + Math.sin((n / IDLE) * 2 * Math.PI) * 1.3 : 0); // prettier-ignore
    // no legs beyond a short stub in the boot, like the party: the far foot first
    const slope = back ? -0.45 : 0.45;
    for (const [x, side, step, dark] of [
      [(back ? -15 : 15) * wide, -1, P[4], 0.72],
      [(back ? 15 : -14) * wide, 1, -P[4] * 0.45, 1],
    ]) {
      const dx = s * side * 13 + step,
        lift = walking ? Math.max(0, Math.cos(phase) * side) * 10 : kicking ? 5 + s * side * 5 : 0,
        ankle = [x + dx - 1, -12 + dx * slope - lift];
      if (L.bones) {
        bone([ankle[0] * 0.85, ankle[1] - 12], ankle, 4.4, tone(col.leg, dark));
        part(at(ankle, back ? [[-7, 1], [8, 1], [9, 11], [-8, 11]] : [[-8, 1], [6, 1], [20, 10], [18, 15], [-9, 13]]), tone(col.leg, dark), 4); // prettier-ignore
      } else {
        limb([ankle[0] * 0.85, ankle[1] - 15], ankle, 10 * thin, 9 * thin, tone(col.leg, dark));
        foot([ankle[0] + 1, ankle[1] + 11], back, tone(col.boot || '#4a2f20', dark < 1 ? 0.78 : 1));
      }
    }
    // everything above the hips leans together
    g.save();
    g.translate(0, -47 + drop);
    g.rotate(lean);
    g.translate(0, 47);
    const local = (x, y) => {
      const dy = y + 47 - drop,
        C = Math.cos(lean),
        S = Math.sin(lean);
      return [x * C + dy * S, -x * S + dy * C - 47];
    };
    const near = back ? [24 * thin, -80] : [-24 * thin, -78],
      far = back ? [-23 * thin, -81] : [24 * thin, -81],
      swing = walking ? s * (L.claws ? 4 : 12) : 0,
      // hands float free of the body; the turn follows the arm that is not drawn
      hand = (from, p, k, dark) => {
        g.save();
        g.translate(p[0], p[1]);
        g.scale(HAND * Math.sqrt(wide), HAND * Math.sqrt(wide));
        if (!L.bones) {
          g.save();
          g.rotate(Math.atan2(p[1] - from[1], p[0] - from[0]));
          part([[-13, -7], [-5, -8], [-5, 8], [-13, 7]], tone(col.cuff, dark), 4); // prettier-ignore
          g.restore();
        }
        (L.claws ? claw : fist)([0, 0], k, back);
        g.restore();
      };
    // seen from behind, a drawn bow is held out past the shoulder so the shot can be read
    const farHand = reach(
      L.bow && back && act !== 'hurt' && P[6] > 0 ? near : far,
      local(P[6] * wide + swing, P[7] - Math.abs(swing) * 0.3),
      wide
    );
    const h = reach(near, local(P[0] * wide - swing * 0.6, P[1]), wide);
    const otherHand = () => {
      if (L.bow) {
        const shot = Math.atan2(back ? -0.5 : 0.5, 1),
          a = (open ? shot : shot * 0.4) - lean,
          dx = h[0] - farHand[0],
          dy = h[1] - farHand[1],
          pulled = act === 'wind';
        g.save();
        g.translate(farHand[0], farHand[1]);
        g.rotate(a);
        bow(pulled ? [dx * Math.cos(a) + dy * Math.sin(a), dy * Math.cos(a) - dx * Math.sin(a)] : null, pulled);
        g.restore();
      }
      hand(far, farHand, tone(col.hand, 0.85), 0.8);
    };
    // a bow aimed at the viewer is in front of the chest, one aimed away behind it
    const over = L.bow && open && !back;
    if (!over) otherHand();
    g.save();
    g.translate(0, -47);
    g.scale(BODY * wide, BODY);
    g.translate(0, 47);
    L.body(c, back, walking ? -s * 4 : 0, v);
    g.restore();
    g.save();
    g.translate(back ? 3 : 5, L.bones ? -89 : -91);
    g.rotate(-lean * 0.55);
    g.scale(HEAD * (L.headSize || 1), HEAD * (L.headSize || 1));
    L.head(c, back, open, v);
    g.restore();
    if (over) otherHand();
    if (L.weapon) {
      g.save();
      g.translate(h[0], h[1]);
      g.rotate(P[2] - lean);
      WEAPONS[L.weapon]();
      g.restore();
    }
    hand(near, h, col.hand, 1);
    if (L.shoulder) L.shoulder(near, back);
    g.restore();
  }

  // ---------- frames ----------
  const frames = new Map();
  const LEFT = 176,
    TOP = 240,
    BOTTOM = 34; // room around the feet, in art units
  const scratch = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  /** One painted frame, cut to its visible pixels (a horde pays for every empty one); ox, oy is where the feet are. */
  function frame(type, c, back, act, n, dir, v, flip) {
    const key = type + c + (back ? 'b' : 'f') + (flip ? 'l' : 'r') + act + n + dir + v + (LOOKS[type] && LOOKS[type].scratchPad ? 'p' + LOOKS[type].scratchPad : '');
    let f = frames.get(key);
    if (f) return f;
    const L = LOOKS[type],
      pad = L.scratchPad || 1,
      w = 2 * Math.ceil(LEFT * L.size * pad),
      h = Math.ceil((TOP + BOTTOM) * L.size * pad),
      feet = Math.round(TOP * L.size * pad);
    g = scratch;
    g.canvas.width = w; // setting the size also clears it
    g.canvas.height = h;
    g.translate(w / 2, feet);
    g.scale(flip ? -L.size : L.size, L.size);
    if (L.claws && act !== 'hurt' && act !== 'fall' && act !== 'land') {
      // zombies carry their shadow in the frame; the others stand on the one drawEnt draws
      g.fillStyle = 'rgba(0,0,0,.4)';
      g.beginPath();
      g.ellipse(0, -5, 34, 15, 0, 0, 2 * Math.PI);
      g.fill();
    }
    paint(L, c, back, act, n, dir, v);
    const px = g.getImageData(0, 0, w, h).data;
    let x0 = w,
      y0 = h,
      x1 = 0,
      y1 = 0;
    for (let y = 0, i = 3; y < h; y++)
      for (let x = 0; x < w; x++, i += 4)
        if (px[i]) {
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
          y0 = Math.min(y0, y);
          y1 = y;
        }
    const image = document.createElement('canvas');
    image.width = x1 - x0 + 1;
    image.height = y1 - y0 + 1;
    image.getContext('2d').drawImage(scratch.canvas, -x0, -y0);
    image.keep = true;
    f = { image, ox: w / 2 - x0, oy: feet - y0 };
    frames.set(key, f);
    return f;
  }
  const looksOf = new WeakMap(); // drawing state per enemy: last spot, stride, which way it faces, last frame
  function stateOf(o) {
    let s = looksOf.get(o);
    if (!s) {
      const seed = o.look || 0;
      s = { x: o.x, y: o.y, walk: seed % 7, still: 9, back: false, flip: false, seed, frame: null };
      looksOf.set(o, s);
    }
    return s;
  }
  const count = (k, n) => clamp(Math.floor(k * n), 0, n - 1);
  function pick(o, s) {
    const L = LOOKS[o.type],
      ownPace = L.claws || L.bow || L.caster;
    const moved = Math.hypot(o.x - s.x, o.y - s.y);
    s.x = o.x;
    s.y = o.y;
    if (moved > 0.0008 && moved < 1) {
      s.still = 0;
      s.walk += (moved * 2.7) / L.size / 2;
    } else s.still++;
    // keep the last side near a boundary, so a body walking along it does not flicker
    const across = Math.cos(o.face) - Math.sin(o.face),
      down = Math.cos(o.face) + Math.sin(o.face);
    s.flip = across < (s.flip ? 0.15 : -0.15);
    s.back = down < (s.back ? 0.05 : -0.25);
    let act = 'idle',
      n = Math.floor(time * 2 + s.seed) % IDLE,
      dir = '';
    const a = o.anim;
    const leaving = o.drop && dropPose(o.drop);
    if (leaving && leaving.act) [act, n] = [leaving.act, leaving.n];
    else if (o.st === 'stun' || o.stunT > 0) {
      act = 'hurt';
      n = 0;
    } else if (a || o.st === 'wind') {
      const t = a ? a.t : (o.special ? o.windT : o.b.windup) - o.t,
        wind = a ? a.wind : o.special ? o.windT : o.b.windup;
      dir = ownPace ? '' : (a && a.dir) || o.dir || 'over';
      if (t < wind || !a) [act, n] = ['wind', count(t / wind, WIND)];
      else if (t < wind + a.strike) [act, n] = ['strike', count((t - wind) / a.strike, STRIKE)];
      else [act, n] = ['rec', count((t - wind - a.strike) / a.rec, REC)];
    } else if (ownPace && o.st === 'rec' && o.b.recover - o.t < 0.4) {
      // these have no weapon animation of their own: the grab, shot or cast plays out over the start of their recovery
      const t = o.b.recover - o.t;
      if (t < 0.15) [act, n] = ['strike', count(t / 0.15, STRIKE)];
      else [act, n] = ['rec', count((t - 0.15) / 0.25, REC)];
    } else if (o.blocking && !ownPace) [act, n] = ['block', 0];
    else if (o.hurtT > 0) [act, n] = ['hurt', 0];
    else if (s.still < 5) [act, n] = ['walk', Math.floor(s.walk * WALK) % WALK];
    return frame(o.type, o.b.color, s.back, act, n, dir, L.variants ? s.seed % L.variants : 0, s.flip);
  }
  /** `big` is for a foe larger than its kind, such as a boss (js/62-delve.js). */
  const stampFrame = (f, x, y, big = 1) =>
    big === 1
      ? ctx.drawImage(f.image, Math.round(x) - f.ox, Math.round(y) + 3 - f.oy)
      : ctx.drawImage(f.image, Math.round(x - f.ox * big), Math.round(y + 3 - f.oy * big), f.image.width * big, f.image.height * big); // prettier-ignore
  return {
    looks: LOOKS,
    frame,
    has: type => Object.hasOwn(LOOKS, type) && !LOOKS[type].person,
    /** How tall the figure stands on screen, for the marks above its head. */
    height: type => LOOKS[type].size * (LOOKS[type].tall || 156),
    /** Someone who only stands there, facing the viewer: a trader. */
    stand(type, c, x, y) {
      const p = toScreen(x, y);
      stampFrame(frame(type, c, false, 'idle', Math.floor(time * 2) % IDLE, '', 0, false), p.x, p.y);
    },
    /** Draws an enemy at its feet; false when its type has no look yet. */
    draw(o) {
      const L = Object.hasOwn(LOOKS, o.type) && LOOKS[o.type];
      if (!L) return false;
      const s = stateOf(o),
        p = toScreen(o.x, o.y);
      s.frame = pick(o, s);
      stampFrame(s.frame, p.x, p.y, o.b.big);
      if (o.flash > 0) {
        // brighten by adding the body to itself, like the party's hurt flash
        ctx.globalCompositeOperation = 'lighter';
        stampFrame(s.frame, p.x, p.y, o.b.big);
        ctx.globalCompositeOperation = 'source-over';
      }
      return true;
    },
    /** A dead enemy topples over and fades. The effect belongs to the run, so it holds plain data and no picture. */
    fall(o) {
      if (!Object.hasOwn(LOOKS, o.type)) return;
      const flip = Math.cos(o.face) < Math.sin(o.face),
        back = Math.cos(o.face) + Math.sin(o.face) < -0.1;
      fx.push({ kind: 'foefall', x: o.x, y: o.y, z: o.z || 0, t: 0.6, dur: 0.6, type: o.type, c: o.b.color, back, flip, look: o.look || 0 }); // prettier-ignore
    },
    drawFall(f) {
      const p = toScreenZ(f.x, f.y, f.z),
        u = 1 - Math.max(0, f.t) / f.dur;
      ctx.save();
      ctx.globalAlpha = Math.min(1, (1 - u) * 2.5);
      ctx.translate(p.x, p.y);
      ctx.rotate((f.flip ? 1 : -1) * 1.5 * Math.min(1, u * 1.8) ** 2);
      stampFrame(frame(f.type, f.c, f.back, 'hurt', 0, '', f.look % (LOOKS[f.type].variants || 1), f.flip), 0, 0);
      ctx.restore();
    },
  };
})();
