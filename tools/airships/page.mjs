// Runs in the browser for bake.js: draws one airship heading as flat, outlined 2D art at the game's own camera and size.
import * as THREE from 'three';
import * as SHIPS from './ships.mjs';
const PXU = 44 * Math.SQRT2, // screen px per tile, as in js/models.js
  UP = PXU * Math.cos(Math.PI / 6), // screen px per tile of height
  SS = 2, // drawn this much larger, then shrunk
  WATER = 0.8; // how deep the floating pirate ship sits
const DIRS = 16,
  FRAMES = 4;

const canvas = document.createElement('canvas');
const gl = new THREE.WebGLRenderer({ canvas, alpha: true, preserveDrawingBuffer: true });
gl.shadowMap.enabled = true;
gl.outputColorSpace = THREE.LinearSRGBColorSpace; // the last pass writes sRGB itself
const scene = new THREE.Scene();
const sky = new THREE.AmbientLight('#cdd3e6', 1.15);
scene.add(sky);
const sun = new THREE.DirectionalLight('#fff0d8', 2.5); // from the upper left of the screen, like the buildings' light side
sun.position.set(-4, 40, 22);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.normalBias = 0.08;
sun.shadow.bias = -0.001;
Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, far: 90 });
scene.add(sun);
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 200);
cam.position
  .set(1, Math.SQRT2 * Math.tan(Math.PI / 6), 1)
  .normalize()
  .multiplyScalar(100);
cam.lookAt(0, 0, 0);
cam.updateMatrixWorld();

const partMat = new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  clipping: true,
  vertexShader: `attribute float part; varying float vPart; varying float vZ;
    #include <clipping_planes_pars_vertex>
    void main(){ vPart = part; vec4 mvPosition = modelViewMatrix * vec4(position, 1.); vZ = -mvPosition.z; gl_Position = projectionMatrix * mvPosition;
    #include <clipping_planes_vertex>
    }`,
  fragmentShader: `varying float vPart; varying float vZ;
    #include <clipping_planes_pars_fragment>
    void main(){
    #include <clipping_planes_fragment>
    gl_FragColor = vec4(floor(vPart + .5), vZ, 0., 1.); }`,
});
const quad = new THREE.Mesh(
  new THREE.PlaneGeometry(2, 2),
  new THREE.ShaderMaterial({
    uniforms: { col: { value: null }, part: { value: null }, px: { value: new THREE.Vector2() }, ink: { value: 1 } },
    vertexShader: `varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
    // a 2 px dark edge round the ship, and a 1 px one where a part stands clear in front of another (drawn on the far part)
    fragmentShader: `varying vec2 u; uniform sampler2D col, part; uniform vec2 px; uniform float ink;
      void main(){ vec4 c = texture2D(col, u), p = texture2D(part, u); float line = 0., rim = 0.;
        for (int i = 0; i < 12; i++) { float a = float(i) * .5236; vec2 d = vec2(cos(a), sin(a));
          if (p.a < .5) { rim = max(rim, texture2D(part, u + d * px * 3.2).a); }
          else { vec4 q = texture2D(part, u + d * px * 1.9); if (q.a > .5 && q.r != p.r && p.g - q.g > .1) line = 1.; } }
        vec3 s = mix(c.rgb * 12.92, 1.055 * pow(max(c.rgb, vec3(0.)), vec3(1. / 2.4)) - .055, step(.0031308, c.rgb));
        vec3 dark = vec3(.105, .066, .055);
        gl_FragColor = p.a < .5 ? vec4(dark, rim) * (ink > .5 ? vec4(1.) : vec4(0.)) : vec4(mix(s, dark, line * mix(.45, .8, ink)), 1.); }`,
    transparent: false,
    depthTest: false,
  })
);
quad.frustumCulled = false;
const flat = new THREE.Scene();
flat.add(quad);
const colRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }),
  partRT = new THREE.WebGLRenderTarget(4, 4, {
    type: THREE.FloatType,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
  });

let ship = null,
  turning = [];
/** The burnt village's look: its materials, its light (top, then right, then left faces) and no drawn outlines. */
export function villageLook() {
  SHIPS.useVillageLook(true);
  sky.color.set('#ffffff');
  sky.intensity = 0.3 * Math.PI;
  sun.color.set('#ffffff');
  sun.intensity = 1.12 * Math.PI;
  sun.position.set(18, 40, 5);
  quad.material.uniforms.ink.value = 0;
}
/** Load a ship; `floating` cuts it at the waterline. Returns what the game needs to know about its shape. */
export function load(kind, floating) {
  if (ship) scene.remove(ship);
  ship = SHIPS[kind]();
  scene.add(ship);
  gl.clippingPlanes = floating ? [new THREE.Plane(new THREE.Vector3(0, 1, 0), -WATER)] : [];
  turning = [];
  ship.traverse(o => {
    if (!o.userData.spin) return;
    const [axis, speed, loop] = o.userData.spin;
    turning.push({ o, axis, step: (loop / FRAMES) * Math.sign(speed) });
  });
  for (const t of turning) {
    const box = new THREE.Box3().setFromObject(t.o);
    t.r = box.getSize(new THREE.Vector3()).length() / 2;
    t.c = box.getCenter(new THREE.Vector3());
  }
  // half widths from stern to bow: of everything overhead for the shadow, and of the hull at the waterline
  const N = 28,
    box = new THREE.Box3().setFromObject(ship),
    x0 = box.min.x,
    x1 = box.max.x;
  const outline = (names, lo, hi) => {
    const w = new Array(N + 1).fill(0);
    ship.traverse(o => {
      if (!o.isMesh || !names.includes(o.name)) return;
      const p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i += 3) {
        // walk along the triangle's edges, so long triangles fill every station they cross
        for (let e = 0; e < 3; e++)
          for (let k = 0; k <= 6; k++) {
            const a = i + e,
              b = i + ((e + 1) % 3),
              f = k / 6,
              at = q => p[q](a) + (p[q](b) - p[q](a)) * f,
              y = at('getY');
            if (y < lo || y > hi) continue;
            const s = Math.round(((at('getX') - x0) / (x1 - x0)) * N);
            w[s] = Math.max(w[s], Math.abs(at('getZ')));
          }
      }
    });
    return w.map(v => +v.toFixed(2));
  };
  return {
    from: +x0.toFixed(2),
    to: +x1.toFixed(2),
    shadow: outline(['bag', 'wood', 'fin'], -9, 99),
    water: floating ? outline(['wood'], WATER - 0.2, WATER + 0.2) : undefined,
    smoke: ship.userData.smoke.map(p => p.map(v => +v.toFixed(2))),
  };
}
function shoot(w, h, frame) {
  for (const t of turning) {
    t.o.visible = frame >= 0;
    t.o.rotation[t.axis] = t.step * frame;
  }
  for (const [rt, m] of [
    [colRT, null],
    [partRT, partMat],
  ]) {
    scene.overrideMaterial = m;
    gl.setRenderTarget(rt);
    gl.setClearColor(0, 0);
    gl.clear();
    gl.render(scene, cam);
  }
  scene.overrideMaterial = null;
  gl.setRenderTarget(null);
  const cut = gl.clippingPlanes;
  gl.clippingPlanes = [];
  gl.render(flat, cam);
  gl.clippingPlanes = cut;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.drawImage(canvas, 0, 0, w, h);
  return g;
}
/** One heading: the ship at the top of a picture, and under it the moving parts of each frame, cut out. */
export function bake(dir) {
  ship.rotation.y = -(dir / DIRS) * Math.PI * 2;
  ship.updateMatrixWorld(true);
  const to = v => ({ x: (v.x - v.z) * 44, y: (v.x + v.z) * 22 - v.y * UP });
  let [l, t, r, b] = [1e9, 1e9, -1e9, -1e9];
  const v = new THREE.Vector3();
  ship.traverse(o => {
    if (!o.isMesh) return;
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i += 2) {
      const q = to(v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld));
      l = Math.min(l, q.x);
      r = Math.max(r, q.x);
      t = Math.min(t, q.y);
      b = Math.max(b, q.y);
    }
  });
  l = Math.floor(l) - 8;
  t = Math.floor(t) - 8;
  const w = Math.ceil(r) + 8 - l,
    h = Math.ceil(b) + 8 - t;
  gl.setSize(w * SS, h * SS, false);
  colRT.setSize(w * SS, h * SS);
  partRT.setSize(w * SS, h * SS);
  Object.assign(cam, { left: l / PXU, right: (l + w) / PXU, top: -t / PXU, bottom: -(t + h) / PXU });
  cam.updateProjectionMatrix();
  Object.assign(quad.material.uniforms, { col: { value: colRT.texture }, part: { value: partRT.texture } });
  quad.material.uniforms.px.value.set(1 / (w * SS), 1 / (h * SS));

  const still = shoot(w, h, -1),
    S = still.getImageData(0, 0, w, h).data;
  // boxes round the moving parts, joined where they touch
  const m = ship.matrixWorld;
  let boxes = turning.map(q => {
    const c = to(q.c.clone().applyMatrix4(m)),
      R = q.r * PXU * 0.95 + 5;
    return [Math.max(0, Math.floor(c.x - l - R)), Math.max(0, Math.floor(c.y - t - R)), Math.min(w, Math.ceil(c.x - l + R)), Math.min(h, Math.ceil(c.y - t + R))]; // prettier-ignore
  });
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const [A, B] = [boxes[i], boxes[j]];
      if (A[0] < B[2] && B[0] < A[2] && A[1] < B[3] && B[1] < A[3]) {
        boxes[i] = [Math.min(A[0], B[0]), Math.min(A[1], B[1]), Math.max(A[2], B[2]), Math.max(A[3], B[3])];
        boxes.splice(j, 1);
        i = -1;
        break;
      }
    }
  const frames = [];
  for (let f = 0; f < FRAMES; f++) {
    const g = shoot(w, h, f),
      im = g.getImageData(0, 0, w, h),
      d = im.data;
    for (let i = 0; i < d.length; i += 4)
      if (Math.abs(d[i] - S[i]) + Math.abs(d[i + 1] - S[i + 1]) + Math.abs(d[i + 2] - S[i + 2]) + Math.abs(d[i + 3] - S[i + 3]) < 14) d[i + 3] = 0; // prettier-ignore
    g.putImageData(im, 0, 0);
    frames.push({ g, d });
  }
  // tighten each box to what really changes, then lay the frames out in rows under the ship
  boxes = boxes
    .map(([x0, y0, x1, y1]) => {
      let [a, c, e, k] = [w, h, 0, 0];
      for (const { d } of frames)
        for (let y = y0; y < y1; y++)
          for (let x = x0; x < x1; x++)
            if (d[(y * w + x) * 4 + 3] > 8) {
              a = Math.min(a, x);
              c = Math.min(c, y);
              e = Math.max(e, x + 1);
              k = Math.max(k, y + 1);
            }
      return [a, c, e, k];
    })
    .filter(q => q[2] > q[0]);
  let X = 0,
    Y = h,
    row = 0;
  const parts = [],
    wide = Math.max(w, ...boxes.map(q => q[2] - q[0])),
    puts = [];
  for (const [x0, y0, x1, y1] of boxes) {
    const [bw, bh] = [x1 - x0, y1 - y0],
      at = [];
    for (let f = 0; f < FRAMES; f++) {
      if (X + bw > wide) {
        X = 0;
        Y += row;
        row = 0;
      }
      at.push(X, Y);
      puts.push([f, x0, y0, bw, bh, X, Y]);
      X += bw;
      row = Math.max(row, bh);
    }
    parts.push([x0 + l, y0 + t, bw, bh, ...at]);
  }
  const out = document.createElement('canvas');
  out.width = wide;
  out.height = Y + row;
  const g = out.getContext('2d');
  g.drawImage(still.canvas, 0, 0);
  for (const [f, x, y, bw, bh, X, Y] of puts) g.drawImage(frames[f].g.canvas, x, y, bw, bh, X, Y, bw, bh);
  return { url: out.toDataURL('image/webp', 0.8), at: [l, t, w, h], parts };
}
Object.assign(globalThis, { AIRSHIP: { load, bake, villageLook, DIRS } });
