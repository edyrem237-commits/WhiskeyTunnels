// Airships: 2D sprites in 16 headings (art/airships/, measured in js/66-airshipart.js, both made by npm run airships).
// Looks only: nothing collides with them, and nothing here changes the game's rules. A map puts them up with addAirship.
const AIRSHIP_KINDS = {
  small: { z: 2.5 }, // how high it hangs
  pirate: { z: 2.5 },
  afloat: { z: 0 }, // the pirate ship on the water
  large: { z: 5 },
};
const SHIP_UP = 44 * Math.SQRT2 * Math.cos(Math.PI / 6), // screen px per model unit of height (tools/airships/page.mjs)
  SHIP_WATER = 0.8, // how deep the floating one sits, in model units (the same number as there)
  SHIP_DIRS = 16;
const shipPics = {}; // 'large-3' -> its picture, loaded when a ship first faces that way

/**
 * Put an airship on this map; it stays there until the next map (optionally rotating in place with `turnSpeed` rad/s).
 * (x, y) is the ship's middle in tiles, `face` its starting heading.
 * @param {'small' | 'pirate' | 'afloat' | 'large'} kind
 * @param {{ face?: number, z?: number, drop?: boolean, turnSpeed?: number, partsSpeed?: number }} [o] `drop`: zombies leave it down six planks (js/68-shipdrop.js)
 */
function addAirship(kind, x, y, o = {}) {
  const s = {
    kind,
    x,
    y,
    face: 0,
    fade: 1,
    pic: null,
    picDir: 0,
    baseFace: 0,
    turnSpeed: 0,
    partsSpeed: 0,
    born: airships.length * 1.7,
    ...AIRSHIP_KINDS[kind],
    ...o,
  };
  s.baseFace = s.face;
  if (s.turnSpeed) preloadShipKind(s.kind);
  airships.push(s);
  return s;
}
function preloadShipKind(kind) {
  for (let d = 0; d < SHIP_DIRS; d++) {
    const id = kind + '-' + d;
    if (shipPics[id]) continue;
    const im = (shipPics[id] = new Image());
    im.src = 'art/airships/' + id + '.webp?v=' + WT_V;
  }
}
const shipFace = (s, atTime = time) =>
  s && s.turnSpeed ? s.baseFace + (Number.isFinite(atTime) ? atTime : 0) * s.turnSpeed : (s && s.face) || 0;
function syncAirships(atTime = time) {
  for (const s of airships) if (s.turnSpeed) s.face = shipFace(s, atTime);
}
const shipDir = face => {
  const f = Number.isFinite(face) ? face : 0;
  return ((Math.round((f / (Math.PI * 2)) * SHIP_DIRS) % SHIP_DIRS) + SHIP_DIRS) % SHIP_DIRS;
};
/** The ground or water a ship hangs over. */
const shipGround = s => elevAt(Math.floor(s.x), Math.floor(s.y));
/** How clearly a ship shows through the fog of war: not at all over unexplored ground, dimmed out of sight. */
function shipSeen(s) {
  const tx = clamp(Math.floor(s.x), 0, MW - 1),
    ty = clamp(Math.floor(s.y), 0, MH - 1);
  return seen[ty * MW + tx] ? fogA(fogVisTile(tx, ty)) : 0;
}
/** The ship's outline on the ground, from half widths along its length (`w`), scaled by `k`. */
function shipOutline(s, A, w, k) {
  const c = Math.cos(s.face),
    n = Math.sin(s.face),
    z = shipGround(s),
    N = w.length - 1;
  let first = true;
  ctx.beginPath();
  for (let i = 0; i <= N * 2 + 1; i++) {
    const back = i > N,
      j = back ? N * 2 + 1 - i : i;
    if (!w[j]) continue; // the hull is shorter than the gas bags
    const a = (A.from + ((A.to - A.from) * j) / N) * k,
      b = (back ? -1 : 1) * w[j] * k,
      p = toScreenZ(s.x + a * c - b * n, s.y + a * n + b * c, z);
    if (first) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
    first = false;
  }
  ctx.closePath();
}
/** Under everything that stands: shadows, and the pale water round a floating hull. */
function drawShipShadows() {
  syncAirships();
  for (const s of airships) {
    const A = AIRSHIP_ART[s.kind],
      v = shipSeen(s);
    if (!v) continue;
    ctx.globalAlpha = v * 0.3 * (0.4 + 0.6 * s.fade);
    ctx.fillStyle = '#05070c';
    shipOutline(s, A, A.shadow, 1);
    ctx.fill();
    if (A.water) {
      ctx.globalAlpha = v * 0.55;
      ctx.strokeStyle = '#a9d3ea';
      ctx.lineJoin = 'round';
      const lap = Math.sin(time * 1.6 + s.born);
      ctx.lineWidth = 7 + lap * 2;
      shipOutline(s, A, A.water, 1);
      ctx.stroke();
      ctx.globalAlpha = v * 0.2;
      ctx.lineWidth = 3;
      shipOutline(s, A, A.water, 1.09 + lap * 0.015);
      ctx.stroke();
    }
  }
  ctx.lineWidth = 1;
  ctx.globalAlpha = 1;
  drawDropShadows();
}
/** Smoke from the funnels on the near or the far side of the ship. */
function drawShipSmoke(s, A, at, alpha, near) {
  const c = Math.cos(s.face),
    n = Math.sin(s.face);
  for (const [fx0, fy, fz, r] of A.smoke) {
    if (fz * c + fx0 * n + fx0 * c - fz * n >= 0 !== near) continue;
    for (let i = 0; i < 6; i++) {
      const a = (time * 0.28 + i / 6 + s.born) % 1,
        x = fx0 - a * a * 3.4,
        z = fz + Math.sin(a * 5 + i * 2) * 0.15,
        gx = x * c - z * n,
        gy = x * n + z * c,
        px = at.x + (gx - gy) * HW,
        py = at.y + (gx + gy) * HH - (fy + a * 1.8) * SHIP_UP,
        R = r * (0.9 + a * 2) * 56;
      ctx.globalAlpha = alpha * 0.62 * (1 - a);
      ctx.fillStyle = '#6f6a68';
      ctx.beginPath();
      ctx.arc(px, py, R, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#98918b';
      ctx.beginPath();
      ctx.arc(px - R * 0.2, py - R * 0.24, R * 0.68, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
function drawAirship(s) {
  const A = AIRSHIP_ART[s.kind],
    dir = shipDir(s.face),
    id = s.kind + '-' + dir;
  let im = shipPics[id];
  if (!im) {
    im = shipPics[id] = new Image();
    im.src = 'art/airships/' + id + '.webp?v=' + WT_V;
  }
  // until the picture of a new heading has loaded, the last one stays
  if (im.complete && im.naturalWidth) {
    s.pic = im;
    s.picDir = dir;
  }
  const v = shipSeen(s);
  if (!s.pic || !v) return;
  const D = A.dirs[s.picDir],
    at = toScreenZ(s.x, s.y, shipGround(s) + s.z),
    [ox, oy, w, h] = D.at;
  if (A.water) at.y += SHIP_WATER * SHIP_UP;
  if (at.x + ox > VW || at.x + ox + w < 0 || at.y + oy > VH || at.y + oy + h < 0) return;
  // see through it while it hides the member you control
  const me = toScreenZ(ctrl.x, ctrl.y, ctrl.z || 0),
    dx = (me.x - at.x - ox - w / 2) / (w * 0.52),
    dy = (me.y - 40 - at.y - oy - h / 2) / (h * 0.55),
    hides = dx * dx + dy * dy < 1 && (s.z || ctrl.x + ctrl.y < s.x + s.y);
  s.fade += ((hides ? 0.3 : 1) - s.fade) * 0.12;
  const alpha = v * s.fade;
  drawShipSmoke(s, A, at, alpha, false);
  ctx.globalAlpha = alpha;
  const X = Math.round(at.x + ox),
    Y = Math.round(at.y + oy);
  ctx.drawImage(s.pic, 0, 0, w, h, X, Y, w, h);
  // Cycle baked 4-frame moving parts when partsSpeed or turnSpeed is set; static ships keep frame 0
  const speed = s.partsSpeed || (s.turnSpeed ? 8 : 0);
  const frame = speed ? ((Math.floor(time * speed + s.born) % 4) + 4) % 4 : 0;
  const fi = 4 + frame * 2;
  for (const p of D.parts) ctx.drawImage(s.pic, p[fi], p[fi + 1], p[2], p[3], X + p[0] - ox, Y + p[1] - oy, p[2], p[3]);
  drawShipSmoke(s, A, at, alpha, true);
  ctx.globalAlpha = 1;
}
/** The ones in the air, over everything that stands on the ground; those on the water sort with the rest (render). */
function drawFlyingAirships() {
  if (!airships.length) return;
  for (const s of airships.filter(q => q.z > 0).sort((a, b) => a.x + a.y - b.x - b.y)) {
    drawShipPlanks(s, false);
    drawAirship(s);
    drawShipPlanks(s, true);
    if (s.drop) for (const e of ents) if (overShip(e) && airships[e.drop.ship] === s) drawLeaving(e);
  }
}
