// The three steampunk airships as models, only used by bake.js to draw their 2D sprites. 1 unit = 1 game tile, +x is the bow, y is up.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z),
  PI = Math.PI;
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ---------- painted textures ----------
function tex(w, h, draw, rx = 1, ry = 1) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const shade = (c, k) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();
const planks =
  (base, rows = 5) =>
  (g, w, h) => {
    const H = h / rows;
    for (let r = 0; r < rows; r++) {
      const off = rnd() * w;
      for (let k = -2; k < 3; k++) {
        g.fillStyle = shade(base, 0.86 + rnd() * 0.28);
        g.fillRect(off + (k * w) / 2, r * H, w / 2, H);
        g.fillStyle = shade(base, 0.45);
        g.fillRect(off + (k * w) / 2, r * H, w / 90, H);
      }
      g.fillStyle = shade(base, 0.45);
      g.fillRect(0, r * H, w, h / 60);
    }
  };
const plates = base => (g, w, h) => {
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  g.fillStyle = shade(base, 0.5);
  g.fillRect(0, 0, w, h / 40);
  g.fillRect(0, 0, w / 40, h);
  g.fillStyle = shade(base, 1.5);
  for (let i = 0; i < 4; i++) g.fillRect(w * (0.12 + i / 4), h * 0.08, w / 22, h / 22);
};
// cloth: u runs round the bag, v along it. Stripes, seams and patches
const cloth =
  (a, b, gores, patches = 0) =>
  (g, w, h) => {
    const s = w / gores;
    for (let i = 0; i < gores; i++) {
      g.fillStyle = i % 2 ? b : a;
      g.fillRect(i * s, 0, s + 1, h);
      g.fillStyle = shade(i % 2 ? b : a, 0.62);
      g.fillRect(i * s, 0, w / 340, h);
    }
    for (let i = 0; i < patches; i++) {
      const x = rnd() * w * 0.9,
        y = h * (0.15 + rnd() * 0.7),
        c = ['#6b4a2c', '#54312a', '#7d6a48', '#4a4543'][i % 4];
      g.fillStyle = shade(c, 0.5);
      g.fillRect(x, y, 62, 74);
      g.fillStyle = c;
      g.fillRect(x + 5, y + 5, 52, 64);
    }
  };

// ---------- the burnt village's look: flat faces, thin dark joints, muted colours, soot and patches ----------
let village = false;
export const useVillageLook = on => (village = on);
/** Boards 0.26 of a tile high with staggered ends, every one its own shade, worn and stained. `k` tiles to a side. */
const oldBoards = (base, k) => (g, w, h) => {
  const T = w / k,
    n = Math.round(k / 0.26),
    H = h / n,
    J = Math.max(2, T * 0.032);
  for (let r = 0; r < n; r++) {
    for (let a = -rnd() * T; a < w;) {
      const L = T * (0.9 + rnd() * 1.1);
      g.fillStyle = shade(base, 0.68 + rnd() * 0.6);
      g.fillRect(a, r * H, L, H);
      g.fillStyle = shade(base, 0.62);
      for (let q = 0; q < 3; q++)
        g.fillRect(a + rnd() * L * 0.7, (r + 0.2 + rnd() * 0.6) * H, L * (0.1 + rnd() * 0.25), 2);
      g.fillStyle = shade(base, 0.22);
      g.fillRect(a, r * H, J, H);
      a += L;
    }
    g.fillStyle = shade(base, 0.22);
    g.fillRect(0, r * H, w, J);
  }
};
/** Riveted sheets with thin dark joints; `age` is the colour of the weathering that runs down from the joints. */
const oldPlates =
  (base, age, k = 2) =>
  (g, w, h) => {
    const n = k * 2,
      S = w / n;
    for (let r = 0; r < n; r++)
      for (let q = -1; q < n; q++) {
        const x = (q + (r % 2) / 2) * S,
          y = r * S;
        g.fillStyle = shade(base, 0.74 + rnd() * 0.5);
        g.fillRect(x, y, S, S);
        g.fillStyle = age;
        g.globalAlpha = 0.45;
        for (let j = 0; j < 2; j++)
          g.fillRect(x + rnd() * S * 0.8, y, S * (0.06 + rnd() * 0.14), S * (0.25 + rnd() * 0.6));
        g.globalAlpha = 1;
        g.fillStyle = shade(base, 0.25);
        g.fillRect(x, y, S, S * 0.07);
        g.fillRect(x, y, S * 0.07, S);
        g.fillStyle = shade(base, 1.9);
        for (const d of [0.25, 0.55, 0.85]) g.fillRect(x + S * d, y + S * 0.14, S * 0.07, S * 0.07);
      }
  };
/** Sewn sheets of sailcloth: `gores` strips round the bag, `rows` along it, with patches, and soot rising from below. */
const oldCloth = (a, b, gores, rows, patches, soot) => (g, w, h) => {
  const S = w / gores,
    R = h / rows,
    J = Math.max(2, S * 0.035);
  for (let i = 0; i < gores; i++)
    for (let r = 0; r < rows; r++) {
      const c = i % 2 ? b : a,
        x = i * S,
        y = r * R;
      g.fillStyle = shade(c, 0.76 + rnd() * 0.38);
      g.fillRect(x, y, S + 1, R + 1);
      g.fillStyle = shade(c, 0.62);
      g.globalAlpha = 0.5;
      for (let q = 0; q < 5; q++)
        g.fillRect(x + rnd() * S * 0.8, y + rnd() * R * 0.9, S * (0.08 + rnd() * 0.3), Math.max(2, R * 0.05));
      g.globalAlpha = 1;
      g.fillStyle = shade(c, 0.24);
      g.fillRect(x, y, S, Math.max(2, J * 0.7));
      g.fillRect(x, y, J, R);
    }
  for (let i = 0; i < patches; i++) {
    const x = Math.floor(rnd() * gores) * S + S * 0.2,
      y = h * (0.12 + rnd() * 0.74),
      c = ['#6a5238', '#59402f', '#75694f', '#4c4845'][i % 4];
    g.fillStyle = shade(c, 0.25);
    g.fillRect(x, y, S * 0.62, R * 0.8);
    g.fillStyle = c;
    g.fillRect(x + J, y + J, S * 0.62 - 2 * J, R * 0.8 - 2 * J);
    g.fillStyle = shade(c, 0.7);
    g.fillRect(x + S * 0.2, y + J, S * 0.12, R * 0.8 - 2 * J);
  }
  // the lowest line of the bag is a quarter of the way along the picture
  for (let i = 0; i < soot; i++) {
    const y = rnd() * h,
      d = R * (0.2 + rnd() * 0.5),
      up = w * (0.06 + rnd() * 0.16);
    g.fillStyle = 'rgba(16,12,9,' + (0.16 + rnd() * 0.24).toFixed(2) + ')';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(w * 0.25, y - d);
      g.lineTo(w * 0.25, y + d);
      g.lineTo(w * 0.25 + s * up, y + d * 0.3);
      g.lineTo(w * 0.25 + s * up * 0.8, y - d * 0.4);
      g.fill();
    }
  }
};
function villageMaterials(o) {
  const S = p => new THREE.MeshLambertMaterial({ flatShading: true, side: THREE.DoubleSide, ...p }),
    lit = c => new THREE.MeshBasicMaterial({ color: c });
  const v = o.village,
    m = {
      wood: S({ map: tex(1024, 1024, oldBoards(v.wood || '#6d5238', 3)) }),
      deck: S({ map: tex(1024, 1024, oldBoards(v.deck || '#857050', 2.4)) }),
      dark: S({ color: '#3b2a1c' }),
      brass: S({ color: '#8f7443' }),
      copper: S({ map: tex(512, 512, oldPlates('#80553d', '#5f7566')) }),
      iron: S({ map: tex(512, 512, oldPlates('#55524f', '#6b4a35')) }),
      black: S({ color: '#302d2c' }),
      rope: S({ color: '#74634a' }),
      bag: S({ map: tex(2048, 2048, oldCloth(v.a, v.b, v.sides, v.rows, v.patches, v.soot)) }),
      fin: S({ map: tex(512, 512, oldCloth(v.f, v.f, 4, 4, 1, 0)) }),
      glass: lit('#e0a552'),
      fire: lit('#e87a30'),
      ivory: S({ color: '#c9bea4' }),
    };
  for (const k in m) m[k].name = k;
  m.sides = v.sides;
  return m;
}

function materials(o) {
  if (village) return villageMaterials(o);
  const ramp = new THREE.DataTexture(new Uint8Array([128, 128, 188, 255]), 4, 1, THREE.RedFormat); // three flat tones
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
  ramp.needsUpdate = true;
  const S = p => new THREE.MeshToonMaterial({ gradientMap: ramp, side: THREE.DoubleSide, ...p }),
    lit = c => new THREE.MeshBasicMaterial({ color: c });
  const m = {
    wood: S({ map: tex(512, 512, planks(o.wood || '#6d4426')) }),
    deck: S({ map: tex(512, 512, planks(o.deck || '#9c7440', 6)) }),
    dark: S({ color: o.trim || '#3a251b' }),
    brass: S({ color: '#b98a3c' }),
    copper: S({ map: tex(256, 256, plates('#a55f3a')) }),
    iron: S({ map: tex(256, 256, plates(o.iron || '#4d4a4c')) }),
    black: S({ color: '#2a272a' }),
    rope: S({ color: '#8d744c' }),
    bag: S({ map: tex(1024, 1024, cloth(o.a, o.b, o.gores || 16, o.patches || 0)) }),
    fin: S({ map: tex(256, 256, cloth(o.f || o.a, o.f || o.a, 5)) }),
    glass: lit('#f0b45c'),
    fire: lit('#ff8a30'),
    ivory: S({ color: '#e6dcc2' }),
  };
  for (const k in m) m[k].name = k;
  return m;
}

// ---------- parts ----------
class Kit {
  constructor(mats) {
    this.m = mats;
    this.g = new THREE.Group();
    this.anchors = [];
  }
  add(geo, mat, p = [0, 0, 0], r = [0, 0, 0], to = this.g, s) {
    const o = new THREE.Mesh(geo, this.m[mat]);
    o.position.set(...p);
    o.rotation.set(...r);
    if (s) o.scale.set(...s);
    to.add(o);
    return o;
  }
  box(w, h, d, mat, p, r, to) {
    const g = new THREE.BoxGeometry(w, h, d),
      u = g.attributes.uv,
      n = g.attributes.normal,
      k = 0.5;
    for (let i = 0; i < u.count; i++) {
      const X = Math.abs(n.getX(i)) > 0.5,
        Y = Math.abs(n.getY(i)) > 0.5;
      u.setXY(i, u.getX(i) * (X ? d : w) * k, u.getY(i) * (Y ? d : h) * k);
    }
    return this.add(g, mat, p, r, to);
  }
  // a rod between two points
  rod(a, b, r, mat, to, r2 = r, seg = 7) {
    a = Array.isArray(a) ? V(...a) : a;
    b = Array.isArray(b) ? V(...b) : b;
    r = Math.max(r, 0.036);
    r2 = Math.max(r2, 0.03);
    const L = a.distanceTo(b),
      o = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, L, seg), this.m[mat]);
    o.position.copy(a).lerp(b, 0.5);
    o.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
    (to || this.g).add(o);
    return o;
  }
  pipe(pts, r, mat = 'brass', to) {
    return this.add(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p))), pts.length * 8, r, 9),
      mat,
      undefined,
      undefined,
      to
    );
  }
  cylX(x0, x1, r, mat, y, z, r2 = r, seg = 24, to) {
    return this.add(new THREE.CylinderGeometry(r2, r, x1 - x0, seg), mat, [(x0 + x1) / 2, y, z], [0, 0, -PI / 2], to);
  }
  ring(r, t, mat, p, r3 = [0, PI / 2, 0], to, seg = 40) {
    return this.add(new THREE.TorusGeometry(r, t, 8, seg), mat, p, r3, to);
  }
  spin(p, axis, speed, to = this.g, loop = (PI * 2) / 5) {
    const g = new THREE.Group();
    g.position.set(...p);
    g.userData.spin = [axis, speed, loop];
    to.add(g);
    return g;
  }
  gear(r, teeth, th, mat, to, p = [0, 0, 0]) {
    // lies in the xy plane
    const s = new THREE.Shape(),
      n = teeth * 4;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * PI * 2,
        q = i % 4 < 2 ? r : r * 0.84;
      s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q);
    }
    for (let k = 0; k < 5; k++) {
      const h = new THREE.Path(),
        a = (k / 5) * PI * 2;
      h.absarc(Math.cos(a) * r * 0.47, Math.sin(a) * r * 0.47, r * 0.19, 0, PI * 2, true);
      s.holes.push(h);
    }
    const g = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: false, curveSegments: 10 });
    g.translate(0, 0, -th / 2);
    this.add(g, mat, p, [0, 0, 0], to);
    this.add(new THREE.CylinderGeometry(r * 0.16, r * 0.16, th * 2.2, 12), 'black', p, [PI / 2, 0, 0], to);
  }
  prop(p, r, blades, speed, mat = 'brass', to) {
    // turns about x, faces -x
    const g = this.spin(p, 'x', speed, to, (PI * 2) / blades),
      s = new THREE.Shape();
    s.moveTo(-0.05 * r, 0.1 * r);
    s.bezierCurveTo(-0.3 * r, 0.45 * r, -0.26 * r, 0.95 * r, -0.02 * r, r);
    s.bezierCurveTo(0.17 * r, 0.95 * r, 0.16 * r, 0.4 * r, 0.05 * r, 0.1 * r);
    for (let i = 0; i < blades; i++) {
      const a = new THREE.Group();
      a.rotation.x = (i / blades) * PI * 2;
      g.add(a);
      this.add(
        new THREE.ExtrudeGeometry(s, { depth: 0.035 * r, bevelEnabled: false, curveSegments: 8 }),
        mat,
        [0, 0, 0],
        [0, PI / 2 - 0.5, 0],
        a
      );
    }
    this.add(new THREE.SphereGeometry(r * 0.17, 16, 12), 'copper', [0, 0, 0], [0, 0, 0], g, [1.7, 1, 1]);
    return g;
  }
  stack(p, h, r, mat = 'iron', puffs = 1) {
    const [x, y, z] = p;
    this.add(new THREE.CylinderGeometry(r * 0.88, r, h, 20, 1, true), mat, [x, y + h / 2, z]);
    this.add(new THREE.CylinderGeometry(r * 1.4, r * 0.88, r * 0.9, 20, 1, true), 'brass', [x, y + h + r * 0.4, z]);
    this.add(new THREE.CylinderGeometry(r * 1.25, r * 1.25, 0.02, 20), 'black', [x, y + h + r * 0.55, z]);
    for (const f of [0.02, 0.45, 0.85])
      this.ring(r * 1.02, r * 0.1, 'brass', [x, y + h * f, z], [PI / 2, 0, 0], undefined, 24);
    if (puffs) this.anchors.push([x, y + h + r, z, r]);
  }
  lantern(p, s = 1) {
    const [x, y, z] = p;
    this.add(new THREE.CylinderGeometry(0.09 * s, 0.07 * s, 0.2 * s, 8), 'glass', p);
    this.add(new THREE.ConeGeometry(0.14 * s, 0.12 * s, 8), 'brass', [x, y + 0.16 * s, z]);
    this.add(new THREE.CylinderGeometry(0.1 * s, 0.1 * s, 0.04 * s, 8), 'brass', [x, y - 0.12 * s, z]);
  }
  port(p, r, side) {
    this.add(new THREE.CylinderGeometry(r, r, 0.05, 18), 'glass', p, [PI / 2, 0, 0]);
    this.ring(r * 1.1, r * 0.24, 'brass', [p[0], p[1], p[2] + side * 0.03], [0, 0, 0], undefined, 20);
  }
  boiler(x0, x1, r, y, z, mat = 'copper') {
    this.cylX(x0, x1, r, mat, y, z);
    for (const x of [x0, x1])
      this.add(new THREE.SphereGeometry(r, 20, 14), 'brass', [x, y, z], [0, 0, 0], undefined, [0.45, 1, 1]);
    for (let i = 0; i <= 3; i++) this.ring(r * 1.01, r * 0.07, 'brass', [x0 + ((x1 - x0) * i) / 3, y, z]);
  }
  gauge(p, r, rot = [0, 0, 0]) {
    const g = new THREE.Group();
    g.position.set(...p);
    g.rotation.set(...rot);
    this.g.add(g);
    this.add(new THREE.CylinderGeometry(r, r, 0.05, 20), 'ivory', [0, 0, 0], [PI / 2, 0, 0], g);
    this.ring(r, r * 0.16, 'brass', [0, 0, 0.03], [0, 0, 0], g, 24);
    this.box(r * 0.1, r * 0.8, 0.02, 'black', [r * 0.2, r * 0.25, 0.035], [0, 0, -0.7], g);
  }
  // ship's hull: f.w(t) half width, f.top(t) gunwale height, f.keel(t) keel height, t = 0 stern .. 1 bow
  hull(L, f, deckDrop, mat = 'wood', full = 0.55) {
    const N = 48,
      M = 20,
      pos = [],
      uv = [],
      ix = [],
      X = t => (t - 0.5) * L;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      for (let j = 0; j <= M; j++) {
        const a = (j / M) * PI,
          c = Math.cos(a),
          s = Math.sin(a);
        pos.push(
          X(t),
          f.top(t) + (f.keel(t) - f.top(t)) * Math.pow(s, 0.75),
          f.w(t) * Math.sign(c) * Math.pow(Math.abs(c), full)
        );
        uv.push(t * L * 0.3, (j / M) * 2);
      }
    }
    for (let i = 0; i < N; i++)
      for (let j = 0; j < M; j++) {
        const a = i * (M + 1) + j,
          b = a + M + 1;
        ix.push(a, b, a + 1, b, b + 1, a + 1);
      }
    const G = (p, u, x) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
      g.setIndex(x);
      g.computeVertexNormals();
      return g;
    };
    this.add(G(pos, uv, ix), mat);
    const tp = [X(0), f.top(0), 0],
      tu = [0, 0],
      tx = []; // transom
    for (let j = 0; j <= M; j++) {
      tp.push(...pos.slice(j * 3, j * 3 + 3));
      tu.push(pos[j * 3 + 2] * 0.5, pos[j * 3 + 1] * 0.5);
      if (j) tx.push(0, j, j + 1);
    }
    this.add(G(tp, tu, tx), mat);
    const dp = [],
      du = [],
      dx = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      for (const s of [-1, 1]) {
        dp.push(X(t), f.top(t) - deckDrop, s * f.w(t) * 0.97);
        du.push(X(t) * 0.4, s * f.w(t) * 0.4);
      }
      if (i) {
        const a = i * 2 - 2;
        dx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    this.add(G(dp, du, dx), 'deck');
    for (const s of [-1, 1])
      for (const [dy, r, k, mt] of [
        [0, 0.055, 1, 'dark'],
        [-deckDrop * 0.9, 0.035, 1.0, 'brass'],
      ]) {
        const q = [];
        for (let i = 0; i <= 24; i++) {
          const t = i / 24;
          q.push([X(t), f.top(t) + dy, s * (f.w(t) * k + 0.01)]);
        }
        this.pipe(q, r, mt);
      }
    const kq = [];
    for (let i = 0; i <= 24; i++) kq.push([X(i / 24), f.keel(i / 24) - 0.02, 0]);
    this.pipe(kq, 0.08, 'dark');
    return X;
  }
  // gas bag along x. prof(s) = radius for s 0 (tail) .. 1 (nose)
  bag(L, R, c, prof, ribs, o = {}) {
    const g = new THREE.Group();
    g.position.set(...c);
    this.g.add(g);
    const pts = [];
    const M = this.m.sides ? 10 : 14; // the village look has fewer, larger faces
    for (let i = 0; i <= M; i++) pts.push(new THREE.Vector2(Math.max(0.001, prof(i / M) * R), (i / M - 0.5) * L));
    const geo = new THREE.LatheGeometry(pts, this.m.sides || o.sides || 16);
    this.add(geo, 'bag', [0, 0, 0], [0, 0, -PI / 2], g);
    for (const s of ribs)
      this.ring(prof(s) * R * 1.004, o.rib || 0.05, o.ribMat || 'brass', [(s - 0.5) * L, 0, 0], undefined, g, 56);
    for (let k = 0; k < (o.lines || 0); k++) {
      const a = ((k + 0.5) / o.lines) * PI * 2,
        q = [];
      for (let i = 1; i <= 23; i++) {
        const s = i / 24;
        q.push([(s - 0.5) * L, Math.cos(a) * prof(s) * R * 1.005, Math.sin(a) * prof(s) * R * 1.005]);
      }
      this.pipe(q, o.line || 0.03, o.lineMat || 'brass', g);
    }
    const cap = (s0, s1, mat) => {
      const q = [];
      for (let i = 0; i <= 12; i++) {
        const s = s0 + ((s1 - s0) * i) / 12;
        q.push(new THREE.Vector2(Math.max(0.001, prof(s) * R * 1.012), (s - 0.5) * L));
      }
      this.add(new THREE.LatheGeometry(q, this.m.sides || 40), mat, [0, 0, 0], [0, 0, -PI / 2], g);
    };
    if (o.nose) cap(1 - o.nose, 1, 'copper');
    if (o.tail) cap(0, o.tail, 'copper');
    return {
      g,
      at: (s, a) => V(c[0] + (s - 0.5) * L, c[1] + Math.cos(a) * prof(s) * R, c[2] + Math.sin(a) * prof(s) * R),
    };
  }
  // ribbed fin in the xy plane from a list of outline points
  fin(pts, p, rot, ribs = 4) {
    const g = new THREE.Group();
    g.position.set(...p);
    g.rotation.set(...rot);
    this.g.add(g);
    const s = new THREE.Shape(pts.map(q => new THREE.Vector2(...q))),
      e = new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: false });
    const u = e.attributes.uv;
    for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 0.4, u.getY(i) * 0.4);
    e.translate(0, 0, -0.02);
    this.add(e, 'fin', undefined, undefined, g);
    pts.forEach((q, i) => {
      const n = pts[(i + 1) % pts.length];
      this.rod([q[0], q[1], 0], [n[0], n[1], 0], 0.045, 'brass', g);
    });
    const [a, b, c, d] = [pts[0], pts[1], pts[pts.length - 2], pts[pts.length - 1]],
      L = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, 0];
    for (let i = 1; i < ribs; i++) this.rod(L(a, d, i / ribs), L(b, c, i / ribs), 0.03, 'brass', g);
    return g;
  }
  rail(pts, h = 0.45, step = 0.6, mat = 'brass') {
    for (let i = 1; i < pts.length; i++) {
      const a = V(...pts[i - 1]),
        b = V(...pts[i]),
        n = Math.max(1, Math.round(a.distanceTo(b) / step));
      const up = V(0, h, 0);
      this.rod(a.clone().add(up), b.clone().add(up), 0.035, mat);
      this.rod(a.clone().add(V(0, h / 2, 0)), b.clone().add(V(0, h / 2, 0)), 0.018, mat);
      for (let k = 0; k <= n; k++) {
        const q = a.clone().lerp(b, k / n);
        this.rod(q, q.clone().add(up), 0.025, mat);
      }
    }
  }
  cannon(p, side) {
    const [x, y, z] = p,
      g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.x = (side * PI) / 2;
    this.g.add(g);
    this.add(new THREE.CylinderGeometry(0.1, 0.15, 0.95, 14), 'black', [0, 0.3, 0], undefined, g);
    for (const q of [-0.1, 0.25, 0.75]) this.ring(0.13, 0.03, 'brass', [0, q, 0], [PI / 2, 0, 0], g, 16);
    this.box(0.36, 0.2, 0.4, 'dark', [x, y - 0.17, z - side * 0.12]);
  }
  wheel(p, r = 0.32) {
    const g = new THREE.Group();
    g.position.set(...p);
    g.rotation.y = PI / 2;
    this.g.add(g);
    this.ring(r, 0.035, 'dark', [0, 0, 0], [0, 0, 0], g, 24);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * PI;
      this.rod(
        [Math.cos(a) * r * 1.3, Math.sin(a) * r * 1.3, 0],
        [-Math.cos(a) * r * 1.3, -Math.sin(a) * r * 1.3, 0],
        0.02,
        'brass',
        g
      );
    }
    this.box(0.1, 0.8, 0.12, 'dark', [p[0] + 0.1, p[1] - 0.35, p[2]]);
  }
  crate(p, s = 0.45, r = 0.2) {
    this.box(s, s, s, 'dark', [p[0], p[1] + s / 2, p[2]], [0, r, 0]);
  }
  barrel(p) {
    this.add(new THREE.CylinderGeometry(0.19, 0.19, 0.5, 14), 'wood', [p[0], p[1] + 0.25, p[2]]);
    for (const y of [0.1, 0.4]) this.ring(0.195, 0.02, 'brass', [p[0], p[1] + y, p[2]], [PI / 2, 0, 0], undefined, 16);
  }
  done(name) {
    // join everything that doesn't turn, by material
    let parts = 0;
    const root = new THREE.Group();
    root.name = name;
    this.g.updateMatrixWorld(true);
    const bake = (src, dst, inv) => {
      const by = {};
      const walk = o => {
        for (const c of o.children) {
          if (c.userData.spin) {
            const g = new THREE.Group();
            g.name = 'turns';
            g.userData.spin = c.userData.spin;
            new THREE.Matrix4().multiplyMatrices(inv, c.matrixWorld).decompose(g.position, g.quaternion, g.scale);
            dst.add(g);
            bake(c, g, c.matrixWorld.clone().invert());
            continue;
          }
          if (c.isMesh) {
            let g = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone();
            g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, c.matrixWorld));
            if (c.material.name === 'bag') g.computeVertexNormals();
            g.setAttribute(
              'part',
              new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(++parts), 1)
            );
            (by[c.material.name] ||= []).push(g);
          }
          walk(c);
        }
      };
      walk(src);
      for (const k in by) {
        const q = new THREE.Mesh(mergeGeometries(by[k]), this.m[k]);
        q.name = k;
        q.castShadow = dst === root;
        q.receiveShadow = true; // moving parts throw no shadow, so only they change from frame to frame
        dst.add(q);
      }
    };
    bake(this.g, root, new THREE.Matrix4());
    root.userData.smoke = this.anchors;
    root.userData.mats = this.m;
    return root;
  }
}
const cigar =
  (nose = 0.5, tail = 0.8, mid = 0.55) =>
  s =>
    s > mid
      ? Math.pow(Math.max(0, 1 - Math.pow((s - mid) / (1 - mid), 2.3)), nose)
      : Math.pow(Math.max(0, 1 - Math.pow((mid - s) / mid, 2.1)), tail);

// ---------- 1. airship: a small steam launch under one striped bag ----------
export function small() {
  seed = 11;
  const k = new Kit(
    materials({
      a: '#cdbb93',
      b: '#3b625c',
      f: '#9a4a30',
      wood: '#6f4527',
      gores: 16,
      village: { a: '#a89c80', b: '#47605a', f: '#7a4a38', sides: 12, rows: 11, patches: 7, soot: 26 },
    })
  );
  const w = t => 1.0 * Math.pow(Math.min(1, 1.02 - Math.pow(t, 3.2)), 0.7) * (0.78 + 0.22 * Math.min(1, t * 3)) + 0.02;
  const f = {
    w,
    top: t => 1.25 + 0.5 * Math.pow(t, 3) + 0.25 * Math.pow(1 - t, 3),
    keel: t => 0.05 + 0.95 * Math.pow(t, 5) + 0.15 * (1 - t),
  };
  const L = 6.4,
    X = k.hull(L, f, 0.45);
  const bag = k.bag(8.6, 1.75, [0.1, 5.0, 0], cigar(0.55, 0.8), [0.16, 0.34, 0.55, 0.76, 0.9], {
    nose: 0.06,
    tail: 0.07,
    rib: 0.05,
  });
  for (const s of [-1, 1])
    for (const [t, q] of [
      [0.08, 0.2],
      [0.27, 0.34],
      [0.5, 0.55],
      [0.73, 0.76],
      [0.92, 0.88],
    ]) {
      const top = bag.at(q, s * 1.75);
      k.rod([X(t), f.top(t), s * w(t)], top, 0.028, 'rope');
      const n = bag.at(q, s * 1.35);
      k.rod([X(t), f.top(t), s * w(t)], n, 0.018, 'rope');
    }
  k.boiler(-1.5, 0.1, 0.44, 1.38, 0);
  k.box(1.7, 0.18, 0.8, 'iron', [-0.7, 0.92, 0]);
  k.box(0.1, 0.34, 0.36, 'black', [0.31, 1.36, 0]);
  k.box(0.04, 0.2, 0.24, 'fire', [0.37, 1.36, 0]);
  // the funnel goes out over the side so the smoke clears the bag
  k.pipe(
    [
      [-1.1, 1.75, 0],
      [-1.1, 2.15, 0.1],
      [-1.25, 2.3, 0.9],
      [-1.4, 2.35, 1.6],
      [-1.45, 2.6, 1.95],
    ],
    0.15,
    'iron'
  );
  k.stack([-1.45, 2.55, 1.95], 1.1, 0.17);
  k.rod([-1.4, 1.3, 0.95], [-1.45, 2.6, 1.9], 0.03, 'brass');
  k.pipe(
    [
      [-0.2, 1.8, 0],
      [-0.2, 2.1, 0],
      [-0.2, 2.5, 0],
      [-0.2, 3.4, 0],
    ],
    0.07,
    'brass'
  );
  k.pipe(
    [
      [-1.5, 1.2, 0.3],
      [-2.1, 1.25, 0.35],
      [-2.7, 1.2, 0.2],
      [-3.2, 0.85, 0],
    ],
    0.05,
    'copper'
  );
  k.cylX(-3.75, -3.1, 0.13, 'brass', 0.8, 0);
  k.prop([-3.85, 0.8, 0], 0.95, 4, 5);
  k.ring(1.06, 0.045, 'brass', [-3.85, 0.8, 0]);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * PI * 2 + 0.5;
    k.rod([-3.2, 0.8, 0], [-3.85, 0.8 + Math.sin(a) * 1.06, Math.cos(a) * 1.06], 0.025, 'brass');
  }
  for (const s of [-1, 1]) {
    // steering fans on arms
    k.rod([1.3, 1.45, s * 0.85], [1.3, 1.65, s * 1.75], 0.05, 'brass');
    k.rod([1.3, 0.8, s * 0.85], [1.3, 1.6, s * 1.7], 0.03, 'brass');
    k.cylX(1.0, 1.55, 0.13, 'copper', 1.65, s * 1.8);
    k.prop([0.92, 1.65, s * 1.8], 0.42, 3, 7 * s);
    const g = k.spin([-0.7, 1.35, s * 0.52], 'z', 1.2 * s);
    k.gear(0.34, 12, 0.06, 'brass', g);
    const h = k.spin([-0.17, 1.35, s * 0.52], 'z', -2 * s);
    k.gear(0.2, 8, 0.06, 'copper', h);
    k.port([1.0, 0.8, s * 0.93], 0.12, s);
    k.port([0, 0.75, s * 1.0], 0.12, s);
    k.port([-1.0, 0.75, s * 0.99], 0.12, s);
    k.fin(
      [
        [0, 0],
        [-1.5, 0.15],
        [-1.5, 1.15],
        [-0.7, 1.05],
      ].map(([a, b]) => [a, b]),
      [-2.4, 5, s * 0.9],
      [(s * PI) / 2, 0, 0]
    );
  }
  k.fin(
    [
      [0, 0],
      [-1.6, 0.1],
      [-1.6, 1.3],
      [-0.7, 1.15],
    ],
    [-2.4, 5.95, 0],
    [0, 0, 0]
  );
  k.fin(
    [
      [0, 0],
      [-1.5, -0.1],
      [-1.5, -1.05],
      [-0.7, -0.95],
    ],
    [-2.4, 4.1, 0],
    [0, 0, 0]
  );
  k.wheel([1.55, 1.75, 0]);
  k.gauge([1.35, 1.35, 0.4], 0.13, [0, -PI / 2, 0]);
  k.box(0.7, 0.1, 1.3, 'dark', [-2.3, 1.35, 0]);
  k.crate([2.1, 1.05, 0.25], 0.36);
  k.lantern([3.35, 2.05, 0], 1.3);
  k.rod([3.05, 1.7, 0], [3.35, 1.85, 0], 0.03, 'brass');
  k.lantern([-3.1, 1.85, 0.5]);
  k.rod([2.9, 1.35, 0], [4.2, 2.0, 0], 0.06, 'dark', undefined, 0.035);
  return k.done('airship');
}

// ---------- 2. pirate steamship: paddle wheels and guns between two patched bags ----------
export function pirate() {
  seed = 23;
  const k = new Kit(
    materials({
      village: {
        a: '#70332c',
        b: '#3f3a39',
        f: '#70332c',
        wood: '#5a4431',
        sides: 12,
        rows: 16,
        patches: 12,
        soot: 46,
      },
      a: '#7a2a26',
      b: '#383033',
      f: '#7a2a26',
      wood: '#4a2f20',
      deck: '#8a6844',
      trim: '#20150f',
      gores: 12,
      patches: 9,
      iron: '#3d3b3d',
    })
  );
  const w = t =>
    1.75 * Math.pow(Math.max(0, 1.01 - Math.pow(t, 3.4)), 0.62) * (0.8 + 0.2 * Math.min(1, t * 2.6)) + 0.03;
  const f = {
    w,
    top: t => 2.5 + 0.75 * Math.pow(t, 3) + 0.5 * Math.pow(1 - t, 4),
    keel: t => 0.1 + 1.5 * Math.pow(t, 5.5) + 0.7 * Math.pow(1 - t, 3),
  };
  const L = 12,
    X = k.hull(L, f, 0.55),
    dY = 1.98;
  const bags = [-1, 1].map(s =>
    k.bag(12.5, 1.35, [0, 6.6, s * 2.55], cigar(0.62, 0.7, 0.5), [0.12, 0.27, 0.42, 0.58, 0.73, 0.88], {
      rib: 0.055,
      ribMat: 'iron',
      nose: 0.09,
      tail: 0.05,
    })
  );
  bags.forEach((b, i) => {
    const s = i ? 1 : -1;
    // iron ram on each nose
    k.add(new THREE.ConeGeometry(0.28, 1.5, 12), 'black', [6.9, 6.6, s * 2.55], [0, 0, -PI / 2]);
    for (const q of [0.12, 0.27, 0.42, 0.58, 0.73, 0.88]) {
      const x = (q - 0.5) * 12.5,
        t = Math.min(0.94, Math.max(0.05, x / L + 0.5));
      k.rod([X(t), f.top(t), s * w(t)], b.at(q, s * 2.3), 0.035, 'rope');
      k.rod([X(t), f.top(t), s * w(t)], b.at(q, -s * 2.3), 0.025, 'rope');
      if (i) k.rod(bags[0].at(q, PI / 2), b.at(q, -PI / 2), 0.07, 'iron');
    }
    for (const q of [0.27, 0.58])
      k.rod([(q - 0.5) * 12.5, 6.6, s * 1.1], [(q + 0.15 - 0.5) * 12.5, 6.6, -s * 1.1], 0.035, 'brass');
    // batwing fins
    k.fin(
      [
        [0, 0],
        [-2.2, 0.1],
        [-2.7, 1.9],
        [-1.9, 1.35],
        [-1.35, 1.75],
        [-0.9, 1.0],
      ],
      [-3.6, 7.45, s * 2.6],
      [s * 0.45, 0, 0],
      3
    );
    k.fin(
      [
        [0, 0],
        [-2.2, 0.1],
        [-2.6, 1.8],
        [-1.9, 1.3],
        [-1.3, 1.6],
        [-0.8, 0.9],
      ],
      [-3.6, 6.5, s * 3.4],
      [s * 1.75, 0, 0],
      3
    );
    // paddle wheel in its iron box
    const g = k.spin([-0.6, 1.7, s * 2.45], 'z', -1.6, undefined, PI / 6);
    for (const z of [-0.35, 0.35]) {
      k.ring(1.25, 0.05, 'iron', [0, 0, z], [0, 0, 0], g);
      k.ring(0.75, 0.035, 'brass', [0, 0, z], [0, 0, 0], g);
    }
    for (let n = 0; n < 12; n++) {
      const a = (n / 12) * PI * 2;
      for (const z of [-0.35, 0.35]) k.rod([0, 0, z], [Math.cos(a) * 1.25, Math.sin(a) * 1.25, z], 0.03, 'iron', g);
      k.box(0.42, 0.05, 0.85, 'dark', [Math.cos(a) * 1.2, Math.sin(a) * 1.2, 0], [0, 0, a], g);
    }
    k.rod([-0.6, 1.7, s * 1.2], [-0.6, 1.7, s * 3.05], 0.12, 'brass');
    const gg = k.spin([-0.6, 1.7, s * 3.0], 'z', -1.6);
    k.gear(0.5, 14, 0.09, 'brass', gg);
    const g2 = k.spin([0.12, 1.7, s * 3.0], 'z', 2.9);
    k.gear(0.27, 8, 0.09, 'copper', g2);
    k.add(
      new THREE.CylinderGeometry(1.42, 1.42, 1.02, 28, 1, true, 0, PI),
      'copper',
      [-0.6, 1.7, s * 2.45],
      [PI / 2, PI / 2, 0]
    ).rotation.set(PI / 2, PI / 2, 0);
    for (const dx of [-1.42, 1.42]) k.box(0.12, 0.14, 1.15, 'brass', [-0.6 + dx, 1.68, s * 2.4]);
    k.box(2.96, 0.1, 0.1, 'brass', [-0.6, 1.7, s * 2.97]);
    for (const x of [-3.9, -2.75, 1.55, 2.55, 3.5]) {
      const t = x / L + 0.5;
      k.box(0.46, 0.42, 0.1, 'black', [x, 1.45, s * w(t) * 0.93]);
      k.cannon([x, 1.45, s * (w(t) * 0.82)], s);
      k.box(0.56, 0.07, 0.4, 'dark', [x, 1.76, s * (w(t) + 0.12)], [s * 0.3, 0, 0]);
    }
    for (const x of [-5.3, -4.8]) k.port([x, 2.35, s * (w(x / L + 0.5) + 0.0)], 0.15, s);
  });
  // two funnels rising between the bags
  k.boiler(-1.9, 0.9, 0.62, 2.55, 0, 'iron');
  k.box(2.9, 0.3, 1.1, 'iron', [-0.5, 2.0, 0]);
  k.box(0.1, 0.42, 0.5, 'black', [1.2, 2.5, 0]);
  k.box(0.04, 0.26, 0.36, 'fire', [1.27, 2.5, 0]);
  for (const x of [-1.5, 0.2]) k.stack([x, 2.9, 0], 5.6, 0.34);
  k.pipe(
    [
      [-1.9, 2.8, 0.2],
      [-2.5, 2.9, 0.35],
      [-2.8, 2.3, 0.4],
      [-2.8, 1.9, 0.4],
    ],
    0.09
  );
  k.pipe(
    [
      [0.6, 3.1, 0.2],
      [1.0, 3.6, 0.5],
      [0.6, 4.1, 0.6],
      [0.2, 4.3, 0.4],
    ],
    0.08
  );
  // stern castle
  k.box(2.3, 1.15, 2.55, 'wood', [-4.75, 2.85, 0]);
  k.box(2.55, 0.12, 2.8, 'deck', [-4.75, 3.48, 0]);
  k.rail(
    [
      [-3.5, 3.54, 1.35],
      [-3.5, 3.54, -1.35],
      [-6, 3.54, -1.35],
      [-6, 3.54, 1.35],
      [-3.5, 3.54, 1.35],
    ],
    0.5,
    0.5,
    'dark'
  );
  for (const z of [-0.8, 0, 0.8]) {
    k.box(0.06, 0.6, 0.5, 'glass', [-5.93, 2.9, z]);
    for (const d of [-0.27, 0, 0.27]) k.box(0.08, 0.66, 0.05, 'brass', [-5.95, 2.9, z + d]);
  }
  k.box(0.06, 0.85, 0.55, 'dark', [-3.58, 2.75, 0.5]);
  k.box(0.05, 0.35, 0.4, 'glass', [-3.58, 2.95, -0.6]);
  k.wheel([-4.2, 4.2, 0], 0.36);
  for (const z of [-1.1, 1.1]) k.lantern([-6.05, 4.25, z], 1.6);
  k.fin(
    [
      [0, 0],
      [-1.3, -0.1],
      [-1.5, 2.1],
      [0, 2.0],
    ],
    [-6.05, 0.75, 0],
    [0, 0, 0],
    3
  );
  for (const z of [-0.95, 0.95]) {
    k.cylX(-6.7, -5.4, 0.16, 'copper', 1.3, z);
    k.prop([-6.8, 1.3, z], 0.75, 4, 5 * Math.sign(z));
  }
  // ram, bowsprit, black flag, crow's nest
  k.add(new THREE.ConeGeometry(0.36, 2.1, 10), 'black', [6.5, 2.0, 0], [0, 0, -PI / 2 - 0.05]);
  k.ring(0.37, 0.06, 'brass', [5.55, 2.05, 0]);
  k.rod([5.2, 3.0, 0], [8.0, 4.1, 0], 0.11, 'dark', undefined, 0.05);
  k.rod([3.3, dY, 0], [3.3, 9.4, 0], 0.13, 'dark', undefined, 0.07);
  k.add(new THREE.CylinderGeometry(0.62, 0.46, 0.5, 16, 1, true), 'wood', [3.3, 8.1, 0]);
  k.add(new THREE.CylinderGeometry(0.46, 0.46, 0.05, 16), 'dark', [3.3, 7.88, 0]);
  k.ring(0.62, 0.04, 'brass', [3.3, 8.35, 0], [PI / 2, 0, 0]);
  k.m.flag = new THREE.MeshToonMaterial({
    name: 'flag',
    gradientMap: k.m.bag.gradientMap,
    side: THREE.DoubleSide,
    map: tex(256, 160, (g, W, H) => {
      g.fillStyle = '#17151a';
      g.fillRect(0, 0, W, H);
      g.strokeStyle = g.fillStyle = '#e8dfc8';
      g.lineWidth = 11;
      g.lineCap = 'round';
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(128 - 58 * s, 52);
        g.lineTo(128 + 58 * s, 128);
        g.stroke();
      }
      g.beginPath();
      g.arc(128, 68, 34, 0, 7);
      g.fill();
      g.fillRect(109, 88, 38, 28);
      g.fillStyle = '#17151a';
      for (const s of [-13, 13]) {
        g.beginPath();
        g.arc(128 + s, 70, 9, 0, 7);
        g.fill();
      }
      for (const x of [117, 127, 137]) g.fillRect(x, 102, 3, 14);
    }),
  });
  const fl = new THREE.PlaneGeometry(1.7, 1.05, 16, 4),
    fp = fl.attributes.position;
  for (let i = 0; i < fp.count; i++) fp.setZ(i, Math.sin((fp.getX(i) + 0.85) * 3.6) * 0.13 * (fp.getX(i) + 0.85));
  fl.computeVertexNormals();
  k.add(fl, 'flag', [2.42, 8.98, 0], [0, PI, 0]).scale.x = 1;
  k.crate([2.3, 1.98, 0.8]);
  k.crate([2.75, 1.98, 0.95], 0.35, 0.6);
  k.barrel([1.9, 1.98, -0.9]);
  k.barrel([2.35, 1.98, -1.0]);
  k.barrel([4.3, 2.2, 0.3]);
  return k.done('pirate-steamship');
}

// ---------- 3. large flying airship: plated bag, two-floor cabin, four engine pods ----------
export function large() {
  seed = 41;
  const k = new Kit(
    materials({
      village: {
        a: '#a89b7c',
        b: '#978a6e',
        f: '#6d3a32',
        wood: '#604a34',
        sides: 16,
        rows: 26,
        patches: 14,
        soot: 60,
      },
      a: '#cbb98f',
      b: '#bda97e',
      f: '#73352e',
      wood: '#5f3822',
      deck: '#a07a4c',
      gores: 20,
    })
  );
  const cy = 8.6,
    L = 24,
    R = 3.5,
    prof = cigar(0.5, 0.85, 0.58);
  const bag = k.bag(L, R, [0, cy, 0], prof, [0.1, 0.2, 0.31, 0.42, 0.53, 0.64, 0.75, 0.86], {
    rib: 0.1,
    lines: 10,
    line: 0.055,
    nose: 0.1,
    tail: 0.07,
  });
  // burgundy belt with a big clockwork on each side
  k.m.belt = village
    ? new THREE.MeshLambertMaterial({
        name: 'belt',
        flatShading: true,
        map: tex(2048, 512, oldCloth('#6d3a32', '#6d3a32', 16, 3, 3, 8)),
        side: THREE.DoubleSide,
      })
    : new THREE.MeshToonMaterial({
    name: 'belt',
    gradientMap: k.m.bag.gradientMap,
    map: tex(256, 256, cloth('#73352e', '#73352e', 4), 10, 1),
    side: THREE.DoubleSide,
  });
  for (const [a, b] of [
    [0.425, 0.525],
    [0.755, 0.855],
  ]) {
    const q = [];
    for (let i = 0; i <= 8; i++) {
      const s = a + ((b - a) * i) / 8;
      q.push(new THREE.Vector2(prof(s) * R * 1.006, (s - 0.5) * L));
    }
    k.add(new THREE.LatheGeometry(q, k.m.sides || 56), 'belt', [0, cy, 0], [0, 0, -PI / 2]);
  }
  // the hull-shaped cabin, two floors and an open promenade round the upper one
  const w = t => 2.1 * Math.pow(Math.max(0, 1.01 - Math.pow(t, 4)), 0.6) * (0.75 + 0.25 * Math.min(1, t * 3)) + 0.03;
  const f = {
    w,
    top: t => 2.5 + 0.35 * Math.pow(t, 4) + 0.3 * Math.pow(1 - t, 4),
    keel: t => 0.1 + 1.4 * Math.pow(t, 6) + 1.0 * Math.pow(1 - t, 3),
  };
  const HL = 14;
  k.hull(HL, f, 0.5);
  k.box(8.6, 2.0, 2.5, 'wood', [-0.4, 3.0, 0]);
  k.box(9.0, 0.16, 2.9, 'dark', [-0.4, 4.08, 0]);
  k.box(6.4, 1.2, 1.9, 'copper', [-0.6, 4.75, 0]);
  k.add(new THREE.CylinderGeometry(1.25, 1.25, 1.9, 8, 1, false, 0, PI), 'glass', [3.9, 3.05, 0]); // wheelhouse with glass front
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * PI;
    k.rod(
      [3.9 + Math.sin(a) * 1.27, 2.05, Math.cos(a) * 1.27],
      [3.9 + Math.sin(a) * 1.27, 4.0, Math.cos(a) * 1.27],
      0.05,
      'brass'
    );
  }
  for (const y of [2.1, 2.55, 3.1, 3.6, 4.0])
    k.add(new THREE.TorusGeometry(1.28, 0.05, 8, 24, PI), 'brass', [3.9, y, 0], [PI / 2, 0, -PI / 2]);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const x = -4.1 + i * 0.98;
      k.box(0.52, 0.85, 0.06, 'glass', [x, 3.15, s * 1.26]);
      k.add(
        new THREE.CylinderGeometry(0.26, 0.26, 0.06, 16, 1, false, 0, PI),
        'glass',
        [x, 3.57, s * 1.26],
        [PI / 2, PI / 2, 0]
      );
      for (const d of [-0.28, 0, 0.28]) k.box(0.045, d ? 0.9 : 1.1, 0.09, 'brass', [x + d, d ? 3.13 : 3.26, s * 1.27]);
      k.box(0.64, 0.07, 0.12, 'brass', [x, 2.7, s * 1.27]);
    }
    for (let i = 0; i < 6; i++) k.port([-3.2 + i * 1.05, 4.78, s * 0.97], 0.2, s);
    for (let i = 0; i < 9; i++) {
      const x = -5.2 + i * 1.15,
        t = x / HL + 0.5;
      k.port([x, 1.35, s * w(t) * 0.94], 0.17, s);
    }
    // struts into the bag
    for (const [x, q] of [
      [-5.8, 0.27],
      [-3.6, 0.36],
      [-1.2, 0.45],
      [1.2, 0.55],
      [3.4, 0.64],
      [5.3, 0.7],
    ]) {
      const t = x / HL + 0.5,
        e = bag.at(q, s * 2.45);
      k.rod([x, f.top(t), s * w(t)], e, 0.06, 'brass');
      k.rod([x, f.top(t), s * w(t)], bag.at(q + 0.06, s * 2.45), 0.025, 'rope');
    }
    // engine pods
    for (const x of [-3.7, 2.6]) {
      const z = s * 4.6,
        y = 3.6;
      k.boiler(x - 1.0, x + 0.9, 0.52, y, z);
      k.add(new THREE.ConeGeometry(0.5, 0.8, 20), 'brass', [x + 1.45, y, z], [0, 0, -PI / 2]);
      k.rod([x + 0.4, 2.3, s * 1.8], [x + 0.4, y - 0.3, z - s * 0.3], 0.1, 'iron');
      k.rod([x - 0.4, 2.3, s * 1.8], [x - 0.4, y - 0.3, z - s * 0.3], 0.1, 'iron');
      k.rod([x, y + 0.5, z], bag.at(x / L + 0.5, s * 1.9), 0.06, 'brass');
      k.pipe(
        [
          [x + 0.2, 2.6, s * 1.3],
          [x + 0.2, 3.3, s * 2.2],
          [x + 0.2, 3.9, s * 3.4],
          [x + 0.2, y + 0.3, z - s * 0.2],
        ],
        0.1,
        'copper'
      );
      k.prop([x - 1.4, y, z], 1.25, 4, 4.5 * s);
      k.ring(1.36, 0.06, 'brass', [x - 1.4, y, z]);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * PI * 2 + 0.78;
        k.rod(
          [x - 0.8, y + Math.sin(a) * 0.5, z + Math.cos(a) * 0.5],
          [x - 1.4, y + Math.sin(a) * 1.36, z + Math.cos(a) * 1.36],
          0.035,
          'brass'
        );
      }
      k.stack([x + 0.3, y + 0.45, z + s * 0.12], 0.9, 0.2, 'iron', 1);
    }
    const G = [-0.6, cy, s * (R + 0.08)];
    const a = k.spin(G, 'z', 0.35 * s);
    k.gear(1.15, 20, 0.14, 'brass', a);
    const b = k.spin([1.05, cy + 0.72, s * (R - 0.02)], 'z', -0.62 * s);
    k.gear(0.68, 12, 0.14, 'copper', b);
    k.ring(1.3, 0.05, 'iron', [G[0], G[1], s * (R + 0.0)], [0, 0, 0]);
    k.fin(
      [
        [0, 0],
        [-3.6, 0.2],
        [-4.2, 3.0],
        [-2.3, 2.7],
      ],
      [-7.2, cy, s * 2.1],
      [(s * PI) / 2, 0, 0],
      5
    );
  }
  k.fin(
    [
      [0, 0],
      [-3.6, 0.2],
      [-4.2, 3.2],
      [-2.3, 2.9],
    ],
    [-7.2, cy + 2.1, 0],
    [0, 0, 0],
    5
  );
  k.fin(
    [
      [0, 0],
      [-3.4, -0.2],
      [-3.9, -2.4],
      [-2.1, -2.2],
    ],
    [-7.2, cy - 2.1, 0],
    [0, 0, 0],
    5
  );
  // lookout deck on top, ladder down the nose side
  k.box(4.4, 0.14, 1.7, 'deck', [1.4, cy + R + 0.12, 0]);
  k.rail(
    [
      [-0.8, 12.28, 0.85],
      [3.6, 12.28, 0.85],
      [3.6, 12.28, -0.85],
      [-0.8, 12.28, -0.85],
      [-0.8, 12.28, 0.85],
    ],
    0.5,
    0.55
  );
  k.add(new THREE.CylinderGeometry(0.1, 0.17, 1.5, 12), 'brass', [3.2, 13.15, 0], [0, 0, -1.15]);
  k.rod([3.0, 12.2, 0], [3.0, 13.0, 0], 0.06, 'dark');
  k.rod([-0.6, 12.2, 0], [-0.6, 14.6, 0], 0.06, 'dark');
  {
    const g = new THREE.PlaneGeometry(1.9, 0.7, 14, 2),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 3.4) * 0.12);
    g.computeVertexNormals();
    k.add(g, 'fin', [-1.6, 14.2, 0]);
  }
  // open deck fore and aft, hoist under the keel
  k.crate([5.2, 2.05, 0.4]);
  k.crate([4.95, 2.05, -0.75], 0.5, 0.5);
  k.barrel([-5.6, 2.1, 0.8]);
  k.barrel([-5.9, 2.1, 0.35]);
  k.barrel([-5.4, 2.1, -0.9]);
  k.lantern([6.95, 3.25, 0], 2);
  k.lantern([-7.0, 3.2, 0.9], 1.7);
  k.lantern([-7.0, 3.2, -0.9], 1.7);
  k.boiler(-4.4, -2.9, 0.3, 5.0, 0);
  k.cylX(-8.2, -6.6, 0.24, 'copper', 1.9, 0);
  k.prop([-8.35, 1.9, 0], 1.45, 5, 3.5);
  return k.done('large-airship');
}
