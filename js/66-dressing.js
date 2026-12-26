// Set dressing for the quarantine station on the Islands (data/maps.json `dressing`: [kind, x, y] in tiles). Looks
// only: nothing collides with it, so hordes and fights flow as on bare boards. Flat colors and no outlines, as in the burnt village.

/** A face of flat color, through points [x, y, z] in tiles. */
function dressFace(pts, color) {
  ctx.beginPath();
  pts.forEach(([x, y, z], k) => {
    const s = toScreenZ(x, y, z);
    if (k) ctx.lineTo(s.x, s.y);
    else ctx.moveTo(s.x, s.y);
  });
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}
/** A box of half widths a (along x) and b (along y), from height z up h. */
function dressBox(x, y, z, a, b, h, color) {
  const t = z + h;
  dressFace(
    [
      [x - a, y + b, z],
      [x + a, y + b, z],
      [x + a, y + b, t],
      [x - a, y + b, t],
    ],
    shade(color, 0.72)
  );
  dressFace(
    [
      [x + a, y - b, z],
      [x + a, y + b, z],
      [x + a, y + b, t],
      [x + a, y - b, t],
    ],
    shade(color, 0.88)
  );
  dressFace(
    [
      [x - a, y - b, t],
      [x + a, y - b, t],
      [x + a, y + b, t],
      [x - a, y + b, t],
    ],
    color
  );
}
/** A thick line between two points [x, y, z]: posts, spars, ropes. */
function dressPole(p, q, width, color) {
  const s = toScreenZ(p[0], p[1], p[2]),
    e = toScreenZ(q[0], q[1], q[2]);
  ctx.beginPath();
  ctx.moveTo(s.x, s.y);
  ctx.lineTo(e.x, e.y);
  ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.lineCap = 'butt';
}
/** A barrel: staves, two iron hoops and a lid. */
function dressBarrel(x, y, z, color) {
  const s = toScreenZ(x, y, z),
    w = 9,
    h = 22;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(s.x - w, s.y - h);
  ctx.quadraticCurveTo(s.x - w - 3, s.y - h / 2, s.x - w, s.y);
  ctx.quadraticCurveTo(s.x, s.y + 6, s.x + w, s.y);
  ctx.quadraticCurveTo(s.x + w + 3, s.y - h / 2, s.x + w, s.y - h);
  ctx.fill();
  ctx.fillStyle = shade(color, 1.2);
  ctx.beginPath();
  ctx.ellipse(s.x, s.y - h, w, 4.5, 0, 0, 6.29);
  ctx.fill();
  ctx.strokeStyle = '#55524f';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const k of [0.25, 0.75]) {
    ctx.moveTo(s.x - w - 1, s.y - h * k);
    ctx.quadraticCurveTo(s.x, s.y - h * k + 5, s.x + w + 1, s.y - h * k);
  }
  ctx.stroke();
}
const DRESS = {
  post(x, y, z) {
    dressPole([x, y, z - 0.3], [x, y, z + 0.75], 8, '#3b2a1c');
    dressPole([x, y, z + 0.5], [x, y, z + 0.6], 10, '#8a7655'); // the line wound round it
  },
  crane(x, y, z) {
    dressBox(x, y, z, 0.45, 0.45, 0.3, '#6d5a42');
    dressPole([x, y, z], [x, y, z + 2.4], 8, '#3b2a1c');
    dressPole([x, y, z + 2.4], [x + 1.4, y - 0.2, z + 2.1], 6, '#6d5a42');
    dressPole([x, y, z + 1.2], [x + 0.8, y - 0.1, z + 2.2], 4, '#6d5a42');
    dressPole([x + 1.4, y - 0.2, z + 2.1], [x + 1.4, y - 0.2, z + 1], 1.5, '#8a7655');
    dressBox(x + 1.4, y - 0.2, z + 0.6, 0.25, 0.25, 0.4, '#75603f');
  },
  crates(x, y, z) {
    dressBox(x - 0.2, y, z, 0.32, 0.32, 0.55, '#75603f');
    dressBox(x + 0.45, y + 0.15, z, 0.25, 0.25, 0.4, '#6d5a42');
    dressBox(x - 0.15, y, z + 0.55, 0.22, 0.22, 0.35, '#75603f');
  },
  desk(x, y, z) {
    dressBox(x, y, z, 0.7, 0.3, 0.55, '#6d5a42');
    dressBox(x - 0.2, y, z + 0.55, 0.22, 0.17, 0.06, '#a89c80'); // the register
    dressBox(x + 0.35, y, z + 0.55, 0.06, 0.06, 0.2, '#3b2a1c');
  },
  gate(x, y, z) {
    // one gatepost with its barred half swung open along the walk
    dressPole([x, y, z], [x, y, z + 1.7], 9, '#3b2a1c');
    for (const h of [0.35, 0.95]) dressPole([x, y, z + h], [x + 1.3, y, z + h], 4, '#6d5a42');
    for (let k = 1; k <= 4; k++) dressPole([x + k * 0.3, y, z + 0.1], [x + k * 0.3, y, z + 1.15], 3, '#6d5a42');
  },
  flag(x, y, z) {
    dressPole([x, y, z], [x, y, z + 2.2], 4, '#3b2a1c');
    const sway = 0.06 * Math.sin(time * 2 + x);
    dressFace([[x, y, z + 2.15], [x + 0.9, y - 0.3 + sway, z + 2], [x + 0.85, y - 0.3 + sway, z + 1.5], [x, y, z + 1.55]], '#b0923a'); // prettier-ignore
  },
  lantern(x, y, z) {
    dressPole([x, y, z], [x, y, z + 1.3], 4, '#55524f');
    dressBox(x, y, z + 1.3, 0.12, 0.12, 0.25, '#ffc766');
    dressBox(x, y, z + 1.55, 0.17, 0.17, 0.06, '#55524f');
  },
  wash(x, y, z) {
    dressBox(x, y, z, 0.6, 0.35, 0.4, '#6d5a42');
    dressBox(x, y, z + 0.4, 0.48, 0.24, 0.02, '#4fa8c8'); // water in the trough
    dressBarrel(x + 1, y, z, '#6d5a42');
  },
  casks(x, y, z) {
    dressBarrel(x, y, z, '#80553d');
    dressBarrel(x + 0.6, y, z, '#80553d');
    dressBarrel(x + 0.3, y + 0.45, z, '#80553d');
  },
  winch(x, y, z) {
    dressBox(x, y, z, 0.55, 0.4, 0.2, '#3b2a1c');
    dressPole([x - 0.35, y, z + 0.55], [x + 0.35, y, z + 0.55], 14, '#80553d'); // the rusted drum
    dressPole([x + 0.4, y, z + 0.55], [x + 0.55, y + 0.2, z + 0.95], 4, '#55524f');
  },
  mast(x, y, z) {
    // the old airship mooring mast: a braced iron tower gone to rust
    const top = z + 5;
    for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) dressPole([x + a, y + b, z], [x, y, top], 4, '#80553d'); // prettier-ignore
    for (const k of [0.3, 0.6]) {
      const r = 0.5 * (1 - k);
      dressPole([x - r, y + r, z + 5 * k], [x + r, y + r, z + 5 * k], 3, '#80553d');
      dressPole([x + r, y - r, z + 5 * k], [x + r, y + r, z + 5 * k], 3, '#80553d');
    }
    dressPole([x, y, top], [x, y, top + 0.6], 7, '#8f7443');
  },
  barricade(x, y, z) {
    for (const k of [-0.6, 0.6]) dressPole([x + k, y, z], [x + k, y, z + 0.9], 6, '#3b2a1c');
    dressPole([x - 0.8, y, z + 0.25], [x + 0.8, y, z + 0.75], 6, '#6d5a42');
    dressPole([x - 0.8, y, z + 0.75], [x + 0.8, y, z + 0.3], 6, '#75603f');
  },
  luggage(x, y, z) {
    dressBox(x, y, z, 0.3, 0.2, 0.25, '#70332c');
    dressBox(x + 0.05, y, z + 0.25, 0.22, 0.15, 0.18, '#3f5a4a');
    dressBox(x + 0.55, y + 0.25, z, 0.16, 0.24, 0.14, '#75603f'); // one dropped on its side
  },
  cutRope(x, y, z) {
    dressPole([x, y, z], [x, y, z + 1], 8, '#3b2a1c');
    dressPole([x, y, z + 0.85], [x + 0.35, y + 0.2, z + 0.35], 3, '#8a7655');
    dressPole([x + 0.35, y + 0.2, z + 0.35], [x + 0.8, y + 0.3, z + 0.02], 3, '#8a7655');
    dressPole([x + 0.8, y + 0.3, z + 0.02], [x + 0.95, y + 0.15, z + 0.02], 2, '#8a7655'); // frayed end
  },
  body(x, y, z) {
    dressBox(x, y, z, 0.6, 0.25, 0.16, '#a89c80'); // under a sheet
    dressBox(x - 0.42, y, z + 0.16, 0.16, 0.17, 0.08, '#a89c80');
  },
};
/** Draw one piece, standing on whatever floor is there. */
function drawDressing([kind, x, y]) {
  const tx = Math.floor(x),
    ty = Math.floor(y),
    dk = deckAt(tx, ty);
  const z = dk ? dk.z : elevAt(tx, ty),
    foot = toScreenZ(x, y, z);
  ctx.save();
  // drawn a size up, so each piece reads at the camera's distance
  ctx.translate(foot.x, foot.y);
  ctx.scale(1.4, 1.4);
  ctx.translate(-foot.x, -foot.y);
  DRESS[kind](x, y, z);
  ctx.restore();
}
