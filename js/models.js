// Shared by the game and the editor: the designer's 3D weapon models (.glb), drawn into the 2D canvas.
// three.js (js/vendor/three-gltf.min.js, built from tools/three-entry.mjs) is loaded only once some weapon has a model.
// One small WebGL canvas renders one model at a time with an orthographic camera that matches the game's isometric
// projection exactly (2:1, 44 px per half tile), and the result is stamped onto the game canvas at the hand.
//
//   WT_MODELS.draw(ctx, A, sx, sy, vx, vy, zpx, alpha)  draw model action A with its grip at screen point (sx, sy),
//       pointing along the world vector (vx, vy) tiles on the ground and zpx pixels up. False while it isn't ready.
//   WT_MODELS.icon(A)   a canvas with the model standing upright (for inventory boxes), or null
//   WT_MODELS.info(A)   { state: 'none' | 'loading' | 'ready' | 'error', msg }
var WT_MODELS = (function () {
  const HWp = 44,
    PXU = HWp * Math.SQRT2, // screen px per world unit on the ground
    UPX = PXU * Math.cos(Math.PI / 6), // screen px per world unit of height
    R = 320; // render size in px
  /** @type {any} */
  let L = null,
    libState = 'none',
    gl = null;
  const cache = {},
    icons = {};

  function lib() {
    const W = /** @type {any} */ (window);
    if (W.WT_THREE) L = W.WT_THREE;
    if (L || libState !== 'none') return L;
    libState = 'loading';
    const s = document.createElement('script');
    s.src = 'js/vendor/three-gltf.min.js?v=' + (W.WT_V || '1');
    s.onload = () => {
      L = W.WT_THREE;
      libState = L ? 'ready' : 'error';
    };
    s.onerror = () => (libState = 'error');
    document.head.append(s);
    return null;
  }

  function setup() {
    if (gl) return gl.ok ? gl : null;
    gl = { ok: false };
    try {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = R;
      const renderer = new L.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
      renderer.setPixelRatio(1);
      renderer.setSize(R, R, false);
      renderer.setClearColor(0x000000, 0);
      const scene = new L.Scene();
      scene.add(new L.AmbientLight(0xffffff, 1.1));
      const sun = new L.DirectionalLight(0xffffff, 2.2);
      sun.position.set(-2, 4, 1);
      scene.add(sun);
      // the game's view: from the +x +y corner, 30 degrees above the ground. Three's y is up, so game (x, y, up) = three (x, up, y)
      const h = R / 2 / PXU;
      const cam = new L.OrthographicCamera(-h, h, h, -h, 0.1, 400);
      const back = new L.Vector3(1, Math.SQRT2 * Math.tan(Math.PI / 6), 1).normalize();
      cam.position.copy(back).multiplyScalar(100);
      cam.up.set(0, 1, 0);
      cam.lookAt(0, 0, 0);
      cam.updateMatrixWorld();
      gl = { ok: true, renderer, scene, cam, back, canvas };
      return gl;
    } catch (e) {
      console.warn('3D weapon models are off: WebGL could not start.', e);
      return null;
    }
  }

  const keyOf = A => [A.file.length, A.file.slice(-64), A.axis, A.flip, A.grip].join('|');

  function entry(A) {
    if (!A || A.kind !== 'model' || !A.file || !lib()) return null;
    const k = keyOf(A);
    let c = cache[k];
    if (c) return c;
    c = cache[k] = { state: 'loading', msg: 'Loading model…' };
    fetch(A.file)
      .then(r => {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.arrayBuffer();
      })
      .then(
        buf =>
          new Promise((ok, bad) => {
            new L.GLTFLoader().parse(buf, '', ok, bad);
          })
      )
      .then(g => {
        const obj = g.scene;
        obj.updateMatrixWorld(true);
        const box = new L.Box3().setFromObject(obj),
          size = box.getSize(new L.Vector3()),
          mid = box.getCenter(new L.Vector3());
        let ax = A.axis;
        if (ax !== 'x' && ax !== 'y' && ax !== 'z')
          ax = size.x >= size.y && size.x >= size.z ? 'x' : size.y >= size.z ? 'y' : 'z';
        const len = size[ax];
        if (!(len > 0)) throw new Error('the model is empty');
        // the grip point: on the length axis, `grip` of the way from the butt to the tip, centred across
        const g0 = mid.clone(),
          dirV = new L.Vector3();
        dirV[ax] = A.flip ? -1 : 1;
        g0[ax] = A.flip ? box.max[ax] - A.grip * len : box.min[ax] + A.grip * len;
        obj.position.sub(g0);
        const inner = new L.Group();
        inner.add(obj);
        inner.quaternion.setFromUnitVectors(dirV, new L.Vector3(1, 0, 0));
        const pivot = new L.Group();
        pivot.add(inner);
        let tris = 0;
        obj.traverse(o => {
          if (o.isMesh && o.geometry)
            tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
        });
        Object.assign(c, {
          state: 'ready',
          msg: Math.round(tris) + ' triangles, length axis ' + ax,
          pivot,
          reach: len * Math.max(0.05, 1 - A.grip),
        });
      })
      .catch(e => {
        c.state = 'error';
        c.msg = 'Could not read the model: ' + (e && e.message ? e.message : e);
        console.warn(c.msg);
      });
    return c;
  }

  const qa = { q: null, r: null, v: null, x: null };
  // pose the model so +X points along (vx, vy, zpx) and render it with the grip at the centre, (ox, oy) px off
  function render(c, A, vx, vy, zpx, ox, oy) {
    const G = setup();
    if (!G) return null;
    if (!qa.q) {
      qa.q = new L.Quaternion();
      qa.r = new L.Quaternion();
      qa.v = new L.Vector3();
      qa.x = new L.Vector3(1, 0, 0);
    }
    const v = qa.v.set(vx, zpx / UPX, vy),
      n = v.length() || 1;
    v.multiplyScalar(1 / n);
    qa.q.setFromUnitVectors(qa.x, v);
    qa.r.setFromAxisAngle(qa.x, ((A.roll || 0) * Math.PI) / 180);
    c.pivot.quaternion.copy(qa.q).multiply(qa.r);
    c.pivot.scale.setScalar((n * (A.scale || 1)) / c.reach);
    G.cam.position.copy(G.back).multiplyScalar(100);
    G.cam.setViewOffset(R, R, -ox, -oy, R, R);
    G.scene.add(c.pivot);
    G.renderer.render(G.scene, G.cam);
    G.scene.remove(c.pivot);
    return G.canvas;
  }

  return {
    PXU,
    UPX,
    info(A) {
      if (!A || !A.file) return { state: 'none', msg: 'No model: the game keeps the placeholder shape.' };
      if (libState === 'error') return { state: 'error', msg: 'Could not load the 3D library.' };
      const c = entry(A);
      if (gl && !gl.ok) return { state: 'error', msg: 'WebGL is off in this browser, so models cannot be drawn.' };
      return c || { state: 'loading', msg: 'Loading the 3D library…' };
    },
    draw(g, A, sx, sy, vx, vy, zpx, alpha) {
      const c = entry(A);
      if (!c || c.state !== 'ready') return false;
      const cv = render(c, A, vx, vy, zpx, 0, 0);
      if (!cv) return false;
      if (alpha !== undefined) g.globalAlpha = alpha;
      g.drawImage(cv, Math.round(sx - R / 2), Math.round(sy - R / 2));
      g.globalAlpha = 1;
      return true;
    },
    icon(A) {
      const c = entry(A);
      if (!c || c.state !== 'ready') return null;
      const k = keyOf(A) + '|' + A.roll + '|' + A.scale;
      if (icons[k]) return icons[k];
      // straight up the screen, 80% of the render tall, centred
      const g = Math.min(0.9, Math.max(0, A.grip)),
        full = R * 0.8,
        len = full * (1 - g); // grip to tip, so the whole weapon is `full` px and sits in the middle
      const cv = render(c, A, 0, 0, len / (A.scale || 1), 0, len - full / 2);
      if (!cv) return null;
      const out = document.createElement('canvas');
      out.width = out.height = R;
      out.getContext('2d').drawImage(cv, 0, 0);
      return (icons[k] = out);
    },
  };
})();
