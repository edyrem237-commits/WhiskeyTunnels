// Sound manager, shared by the game and the editor (Web Audio API).
// The sound list is data/sounds.json (WT_SOUNDS_DEFAULT, loaded by js/boot.js) with the editor's saved overrides on top.
// Where a sound's audio comes from, first match wins:
//   1. files the designer added in the editor (kept in this browser's IndexedDB, see WT_SND_DB)
//   2. files in the repo, data/sounds.json "files": ["sounds/<id>-1.mp3", ...] (several = random variations)
//   3. a placeholder made from the sound's "synth" recipe (3 slightly different variations)
// Rules that keep crowds cheap and clean (the zombie waves can have thousands of sources):
//   voice limit   at most mix.maxVoices one-shot sounds at once, and each sound at most its own maxVoices
//   priority      a sound's score is priority x loudness where the listener is. When a limit is hit, the new sound
//                 replaces the lowest scoring voice if it beats it; otherwise it is skipped
//   cooldown      the same sound can't start again within its cooldown (seconds)
//   variation     random pitch (pitchVar) and volume (volVar) per play, and a random pick of the variations
//   fx            per sound: pitch (1 = as recorded), lowpass / highpass (Hz, 0 = off) and reverb (send 0..1 to one
//                 shared reverb; mix.reverb is its level, mix.reverbSeconds its length)
//   distance      positional sounds get quieter and duller (low-pass) with distance and are panned left/right from
//                 where they are on screen. Past mix.maxDistance tiles they are skipped before any audio work
//   loops         setLoop(id, volume, pan) keeps one looping voice per sound and fades it (horde beds, ambience)
//   music         sounds on the "music" bus are slots for the designer's tracks, empty until they add files (no
//                 placeholder). They stream through <audio> elements instead of being decoded, so long tracks cost
//                 little memory. setMusic(id) crossfades to a slot over mix.musicFade seconds; an empty slot fades out
// Prepare audio without opening the output device. The live AudioContext starts on the first user gesture.
// Global musket muffle tuning (seconds, Hz): see WT_SND.muffle().
var WT_MUFFLE = { open: 20000, dip: 1000, delay: 0.035, attack: 0.025, hold: 0.2, release: 0.85 };
var WT_SOUNDS_KEY = 'wt-sounds-v1';
/** Random numbers for sound only. What plays depends on the speakers, so it must not use up the game's own randomness. */
var WT_noise = Math.random.bind(Math);

/** The sound list: data/sounds.json with the editor's saved settings on top. */
function WT_loadSounds() {
  return WT_fitSounds(WT_stored(WT_SOUNDS_KEY));
}
/** What a designer may set, and how far it goes. */
var WT_SOUND_RANGE = {
  pitch: [0.25, 4],
  lowpass: [0, 20000],
  highpass: [0, 20000],
  reverb: [0, 1],
  volume: [0, 2],
  pitchVar: [0, 0.9],
  volVar: [0, 1],
  maxVoices: [1, 64],
  cooldown: [0, 10],
  priority: [0, 100],
};
var WT_MIX_RANGE = {
  master: [0, 2],
  sfx: [0, 2],
  ui: [0, 2],
  ambience: [0, 2],
  music: [0, 2],
  musicFade: [0, 30],
  reverb: [0, 2],
  reverbSeconds: [0.1, 10],
  maxVoices: [1, 256],
  refDistance: [0.1, 100],
  maxDistance: [1, 500],
};
/** Saved or imported sound settings over the game's own. Only the settings above, within range: never file names or recipes. */
function WT_fitSounds(over, base = WT_G.WT_SOUNDS_DEFAULT) {
  const out = JSON.parse(JSON.stringify(base));
  const lay = (to, from, range) => {
    for (const [k, [lo, hi]] of Object.entries(range))
      if (from && typeof from[k] === 'number' && isFinite(from[k])) to[k] = Math.max(lo, Math.min(hi, from[k]));
  };
  if (!over || typeof over !== 'object') return out;
  lay(out.mix, over.mix, WT_MIX_RANGE);
  for (const [id, d] of Object.entries(out.sounds)) {
    const o = over.sounds && Object.hasOwn(over.sounds, id) ? over.sounds[id] : null;
    lay(d, o, WT_SOUND_RANGE);
    if (o && typeof o.positional === 'boolean') d.positional = o.positional;
  }
  return out;
}

// ---------- IndexedDB: the designer's uploaded files, by sound id -> [{ name, type, data: ArrayBuffer }] ----------
var WT_SND_DB = {
  _db: null,
  open() {
    if (this._db) return this._db;
    this._db = new Promise((ok, no) => {
      if (typeof indexedDB === 'undefined') return no(new Error('no IndexedDB'));
      const r = indexedDB.open('wt-sounds', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('files');
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    });
    return this._db;
  },
  _tx(mode, fn) {
    return this.open().then(
      db =>
        new Promise((ok, no) => {
          const t = db.transaction('files', mode),
            st = t.objectStore('files'),
            out = fn(st);
          t.oncomplete = () => ok(out && 'result' in out ? out.result : undefined);
          t.onerror = () => no(t.error);
        })
    );
  },
  /** @returns {Promise<Record<string, {name: string, type: string, data: ArrayBuffer}[]>>} */
  all() {
    return this.open()
      .then(
        db =>
          new Promise((ok, no) => {
            const out = {},
              t = db.transaction('files', 'readonly'),
              c = t.objectStore('files').openCursor();
            c.onsuccess = () => {
              const cur = c.result;
              if (!cur) return;
              out[String(cur.key)] = cur.value;
              cur.continue();
            };
            t.oncomplete = () => ok(out);
            t.onerror = () => no(t.error);
          })
      )
      .catch(() => ({}));
  },
  put(id, files) {
    return this._tx('readwrite', st => st.put(files, id));
  },
  del(id) {
    return this._tx('readwrite', st => st.delete(id));
  },
  clear() {
    return this._tx('readwrite', st => st.clear());
  },
};

// ---------- placeholder synth ----------
// recipe: { dur, layers: [{ wave: sine|square|saw|tri|noise, f: [start, end] Hz (noise: low-pass cutoff),
//           hp: high-pass Hz, a: attack s, d: decay time constant s, gain, delay: s, am: [rate Hz, depth 0..1] }] }
// Loops get their ends crossfaded so they repeat without a click.
function WT_synth(recipe, rate, seed, loop) {
  let s = seed * 9301 + 49297;
  const rand = () => ((s = (s * 9301 + 49297) % 233280) / 233280) * 2 - 1;
  const dur = recipe.dur || 0.3,
    n = Math.max(1, Math.floor(dur * rate)),
    out = new Float32Array(n),
    detune = 1 + rand() * 0.06;
  for (const L of recipe.layers || []) {
    const f0 = (L.f ? L.f[0] : 440) * detune,
      f1 = (L.f ? L.f[1] : f0) * detune,
      a = Math.max(0.0005, L.a || 0.003),
      d = Math.max(0.005, L.d || 0.1),
      g = L.gain ?? 1,
      start = Math.floor((L.delay || 0) * rate),
      hpK = L.hp ? Math.exp((-2 * Math.PI * L.hp) / rate) : 0,
      am = L.am;
    let ph = 0,
      lp = 0,
      hpPrev = 0,
      hpOut = 0;
    for (let i = start; i < n; i++) {
      const t = (i - start) / rate,
        k = Math.min(1, t / Math.max(0.001, dur - (L.delay || 0))),
        f = f0 * Math.pow(f1 / f0, k);
      let v;
      if (L.wave === 'noise') {
        const c = 1 - Math.exp((-2 * Math.PI * Math.min(f, rate * 0.45)) / rate);
        lp += c * (rand() - lp);
        v = lp * 2.2;
      } else {
        ph += f / rate;
        ph -= Math.floor(ph);
        v =
          L.wave === 'square'
            ? ph < 0.5
              ? 1
              : -1
            : L.wave === 'saw'
              ? 2 * ph - 1
              : L.wave === 'tri'
                ? 1 - 4 * Math.abs(ph - 0.5)
                : Math.sin(2 * Math.PI * ph);
      }
      if (hpK) {
        hpOut = hpK * (hpOut + v - hpPrev);
        hpPrev = v;
        v = hpOut;
      }
      let env = t < a ? t / a : Math.exp(-(t - a) / d);
      if (!loop && i > n - 200) env *= (n - i) / 200; // no click at the end
      if (am) env *= 1 - am[1] * (0.5 + 0.5 * Math.sin(2 * Math.PI * am[0] * t));
      out[i] += v * env * g;
    }
  }
  if (loop) {
    // crossfade the last half second into the start
    const x = Math.min(Math.floor(rate * 0.5), Math.floor(n / 3));
    for (let i = 0; i < x; i++) {
      const w = i / x;
      out[i] = out[i] * w + out[n - x + i] * (1 - w);
    }
    return out.slice(0, n - x);
  }
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]));
  if (peak > 1) for (let i = 0; i < n; i++) out[i] /= peak;
  return out;
}

// ---------- the manager ----------
var WT_SND = {
  defs: null, // the sound list (WT_loadSounds())
  mix: null,
  user: { master: 1, sfx: 1, ui: 1, ambience: 1, music: 1 }, // the player's own volume settings (game settings screen)
  ctx: null,
  assetCtx: null, // silent OfflineAudioContext for preparing buffers before any user gesture
  buses: null,
  master: null,
  noMuffle: false, // set while the main menu's fight runs, so its muskets leave the menu music alone
  globalLowpass: null, // master lowpass, open unless a musket shot muffles everything for a moment
  muffles: 0, // how many musket muffles were triggered (tests)
  buffers: {}, // id -> AudioBuffer[]
  source: {}, // id -> 'file' | 'repo' | 'synth'
  voices: [],
  loops: {}, // id -> { src, gain, pan, vol }
  last: {}, // id -> ctx time of the last play (cooldowns)
  lastPick: {}, // id -> variation played last
  lx: 0,
  ly: 0, // listener, in world tiles
  stats: { played: 0, skipped: 0, stolen: 0, cooled: 0, far: 0 },
  ready: false,
  loading: null,
  clickReady: null,
  clickPending: false,
  synthWorker: null,
  synthRequests: new Map(),
  synthSerial: 0,
  synthWorkerFailed: false,

  init(defs) {
    this.defs = defs || WT_loadSounds();
    this.mix = this.defs.mix;
    if (typeof window === 'undefined') return;
    // Decoding and synthesis do not need a running output context. Prefetch while the menu is idle.
    try {
      if (typeof OfflineAudioContext !== 'undefined') this.assetCtx = new OfflineAudioContext(1, 1, 44100);
    } catch (e) {}
    if (this.assetCtx) this.reload();
    const unlock = () => this.unlock();
    addEventListener('pointerdown', unlock, true);
    addEventListener('touchend', unlock, true); // phones only count a finished tap
    addEventListener('keydown', unlock, true);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) this._ensureMusicPlaying(false);
    });
  },
  /** Make just the live audio graph on the first gesture; asset preparation is independent. */
  start() {
    if (this.ctx || typeof AudioContext === 'undefined') return this.loading;
    const ctx = (this.ctx = new AudioContext());
    this.master = ctx.createGain();
    // Global muffling filter: every bus and the reverb reach master, then pass through this lowpass to the output.
    // Idle it sits wide open (transparent); a musket shot dips it for a moment (muffle()).
    if (typeof ctx.createBiquadFilter === 'function') {
      this.globalLowpass = ctx.createBiquadFilter();
      this.globalLowpass.type = 'lowpass';
      this.globalLowpass.frequency.value = WT_MUFFLE.open;
      this.globalLowpass.Q.value = 0.7;
      this.master.connect(this.globalLowpass);
      this.globalLowpass.connect(ctx.destination);
    } else this.master.connect(ctx.destination);
    this.buses = {};
    for (const b of ['sfx', 'ui', 'ambience', 'music']) {
      this.buses[b] = ctx.createGain();
      this.buses[b].connect(this.master);
    }
    this.applyVolumes();
    if (!this.loading) this.reload();
    // Building the reverb impulse is not needed to respond to the first button press.
    setTimeout(() => {
      this.makeReverb();
      this.applyVolumes();
    }, 0);
    return this.loading;
  },
  /** Resume the output during a trusted user gesture, without waiting for asset loading. */
  unlock() {
    this.start();
    if (!this.ctx) return Promise.resolve(false);
    if (this.ctx.state === 'running') {
      this._ensureMusicPlaying(true);
      return Promise.resolve(true);
    }
    return this.ctx.resume().then(
      () => {
        this._ensureMusicPlaying(true);
        return true;
      },
      () => false
    );
  },
  /** A cold menu click may beat decoding or the browser's audio resume. Play it once both are ready. */
  click() {
    const unlocked = this.unlock();
    if (this.ctx && this.ctx.state === 'running' && this.buffers.ui_click) return this.play('ui_click');
    if (this.clickPending || !this.ctx) return;
    this.clickPending = true;
    Promise.all([unlocked, this.clickReady]).then(([running]) => {
      this.clickPending = false;
      if (running) this.play('ui_click');
    });
  },
  /** One shared reverb: a convolver with a made-up decaying noise impulse. */
  makeReverb() {
    const ctx = this.ctx,
      secs = Math.max(0.1, this.mix.reverbSeconds || 1.6),
      n = Math.floor(ctx.sampleRate * secs),
      ir = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const ch = ir.getChannelData(c);
      for (let i = 0; i < n; i++) ch[i] = (WT_noise() * 2 - 1) * Math.pow(1 - i / n, 3);
    }
    if (!this.reverb) {
      this.reverb = ctx.createConvolver();
      this.reverbOut = ctx.createGain();
      this.reverb.connect(this.reverbOut);
      this.reverbOut.connect(this.master);
    }
    this.reverb.buffer = ir;
    this.reverbSecs = secs;
  },
  /** The sound's own filters and reverb send: src -> highpass -> lowpass -> (input of the rest). Returns the last node. */
  _fx(d, src, extraLowpass) {
    const ctx = this.ctx;
    let node = src;
    if (d.highpass > 0) {
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = d.highpass;
      node.connect(hp);
      node = hp;
    }
    const lpf = Math.min(d.lowpass > 0 ? d.lowpass : 22000, extraLowpass || 22000);
    if (lpf < 20000) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = lpf;
      node.connect(lp);
      node = lp;
    }
    return node;
  },
  _send(d, gain) {
    if (d.reverb > 0 && this.reverb) {
      const s = this.ctx.createGain();
      s.gain.value = d.reverb;
      gain.connect(s);
      s.connect(this.reverb);
    }
  },
  applyVolumes() {
    if (!this.ctx) return;
    const M = this.mix,
      U = this.user;
    this.master.gain.value = (M.master ?? 1) * (U.master ?? 1);
    for (const b of Object.keys(this.buses)) this.buses[b].gain.value = (M[b] ?? 1) * (U[b] ?? 1);
    if (this.reverbOut) this.reverbOut.gain.value = M.reverb ?? 1;
    if (this.reverb && Math.abs((M.reverbSeconds || 1.6) - this.reverbSecs) > 0.01) this.makeReverb();
  },
  /**
   * Global musket muffle: dip the master lowpass for a short, noticeable (not heavy) moment, then ease it back open.
   * The shot's own crack plays first for `delay` seconds; then the cutoff falls to `dip` Hz over `attack`, holds for
   * `hold`, and rises back to `open` Hz over `release`. Firing again mid-recovery restarts cleanly from the current
   * cutoff (cancelScheduledValues + setValueAtTime), so there are no jumps or clicks.
   * Does nothing (and never throws) without a live context or filter.
   */
  muffle(o) {
    const f = this.globalLowpass,
      ctx = this.ctx;
    if (!f || !ctx || !f.frequency) return false;
    if (this.noMuffle) return false; // the silent fight on the main menu is taking a step
    const p = Object.assign({}, WT_MUFFLE, o || {}),
      q = f.frequency;
    try {
      const now = ctx.currentTime,
        t0 = now + p.delay,
        tDip = t0 + p.attack,
        tUp = tDip + p.hold,
        tEnd = tUp + p.release;
      // a cutoff part-way through a ramp has no readable .value history; fall back to the last scheduled target
      let cur = Number.isFinite(q.value) && q.value > 0 ? q.value : p.open;
      cur = Math.max(10, cur);
      if (typeof q.cancelScheduledValues === 'function') q.cancelScheduledValues(now);
      q.setValueAtTime(cur, now);
      // if a previous shot still has the sound muffled, reopen quickly so this shot's crack punches through too
      if (cur < p.open * 0.95) q.exponentialRampToValueAtTime(p.open, t0);
      else q.setValueAtTime(p.open, t0);
      q.exponentialRampToValueAtTime(p.dip, tDip);
      q.setValueAtTime(p.dip, tUp);
      q.exponentialRampToValueAtTime(p.open, tEnd);
      this.muffles++;
      this.muffleEnd = tEnd;
      return true;
    } catch (e) {
      return false;
    }
  },
  /** Current cutoff of the global lowpass in Hz (null without a live filter). */
  muffleCutoff() {
    return this.globalLowpass && this.globalLowpass.frequency ? this.globalLowpass.frequency.value : null;
  },
  /** (Re)build every sound's buffers: uploaded files, then repo files, then synth placeholders. */
  reload() {
    const ctx = this.assetCtx || this.ctx;
    if (!ctx) return Promise.resolve();
    // Editor file changes can arrive while the initial preload is running. Serialize reloads so an older
    // synthesis or decode job can never overwrite a more recent upload.
    if (this.loading && !this.ready) return this.loading.then(() => this.reload());
    this.ready = false;
    const uploads = WT_SND_DB.all();
    // Give UI click its own promise; never put first-click playback behind all the synthesized sounds.
    this.clickReady = uploads.then(up => this._loadSound('ui_click', this.defs.sounds.ui_click, up, ctx));
    const rest = uploads.then(up => {
      const jobs = [];
      for (const u of Object.values(this.musicUrls))
        for (const x of u) if (x.startsWith('blob:')) URL.revokeObjectURL(x);
      this.musicUrls = {};
      for (const [id, d] of Object.entries(this.defs.sounds)) {
        const mine = up[id] && up[id].length ? up[id] : null;
        if (d.bus === 'music') {
          // streamed, not decoded: remember where each track is
          this.musicUrls[id] = mine
            ? mine.map(f => URL.createObjectURL(new Blob([f.data], { type: f.type || 'audio/mpeg' })))
            : (d.files || []).slice();
          this.source[id] = mine ? 'file' : d.files && d.files.length ? 'repo' : 'empty';
          if (this.ctx && (this.music.id === id || this.music.want === id)) {
            this.music.id = id;
            this._restartMusic();
          }
          continue;
        }
        if (id !== 'ui_click') jobs.push(this._loadSound(id, d, up, ctx));
      }
      return Promise.all(jobs);
    });
    this.loading = Promise.all([this.clickReady, rest]).then(() => {
      this.ready = true;
    });
    return this.loading;
  },
  async _loadSound(id, d, up, ctx) {
    if (!d) return;
    const mine = up[id] && up[id].length ? up[id] : null;
    try {
      if (mine)
        return await this._decodeAll(
          id,
          mine.map(f => f.data.slice(0)),
          'file',
          ctx
        );
      if (d.files && d.files.length) {
        const buffers = await Promise.all(
          d.files.map(async f => {
            const r = await fetch(f + '?v=' + (WT_G.WT_V || ''));
            if (!r.ok) throw new Error(f + ': HTTP ' + r.status);
            return r.arrayBuffer();
          })
        );
        return await this._decodeAll(id, buffers, 'repo', ctx);
      }
    } catch (err) {
      console.warn('sound ' + id + ': ' + err.message + ', using the placeholder');
    }
    if (d.synth === null) {
      // an empty slot for the designer's audio (the bard's tunes): silent until it has a file
      this.buffers[id] = [];
      this.source[id] = 'empty';
      return;
    }
    return this.synthOne(id, ctx);
  },
  _decodeAll(id, arrayBuffers, src, ctx) {
    return Promise.all(arrayBuffers.map(b => ctx.decodeAudioData(b))).then(
      list => {
        this.buffers[id] = list;
        this.source[id] = src;
      },
      err => {
        console.warn('sound ' + id + ': could not decode (' + err + '), using the placeholder');
        return this.synthOne(id, ctx);
      }
    );
  },
  /** Generate PCM on a worker; a timed fallback remains for browsers without workers. */
  _synthSamples(recipe, rate, n, loop) {
    if (this.synthWorkerFailed || typeof Worker === 'undefined') return Promise.reject(new Error('no worker'));
    if (!this.synthWorker) {
      try {
        const w = (this.synthWorker = new Worker('js/sound-worker.js?v=' + (WT_G.WT_V || '')));
        w.onmessage = e => {
          const job = this.synthRequests.get(e.data.job);
          if (!job) return;
          this.synthRequests.delete(e.data.job);
          if (e.data.error) job.reject(new Error(e.data.error));
          else job.resolve(e.data.samples);
        };
        w.onerror = e => {
          e.preventDefault();
          this.synthWorkerFailed = true;
          for (const job of this.synthRequests.values()) job.reject(new Error('sound worker failed'));
          this.synthRequests.clear();
          w.terminate();
          this.synthWorker = null;
        };
      } catch (e) {
        this.synthWorkerFailed = true;
        return Promise.reject(e);
      }
    }
    return new Promise((resolve, reject) => {
      const job = ++this.synthSerial;
      this.synthRequests.set(job, { resolve, reject });
      try {
        this.synthWorker.postMessage({ job, recipe, rate, n, loop });
      } catch (e) {
        this.synthRequests.delete(job);
        reject(e);
      }
    });
  },
  async synthOne(id, ctx) {
    const d = this.defs.sounds[id],
      rate = ctx.sampleRate,
      list = [];
    const n = d.loop ? 1 : 3;
    const recipe = d.synth || { dur: 0.1, layers: [{ wave: 'sine', f: [880, 880], d: 0.03 }] };
    let samples;
    try {
      // The short click placeholder has priority even if the worker is busy with long ambience loops.
      if (id === 'ui_click') samples = Array.from({ length: n }, (_, v) => WT_synth(recipe, rate, v + 1, d.loop));
      else samples = await this._synthSamples(recipe, rate, n, d.loop);
    } catch (e) {
      samples = [];
      for (let v = 0; v < n; v++) {
        await new Promise(resolve => setTimeout(resolve, 0));
        samples.push(WT_synth(recipe, rate, v + 1, d.loop));
      }
    }
    for (const data of samples) {
      const b = ctx.createBuffer(1, data.length, rate);
      b.copyToChannel(data, 0);
      list.push(b);
    }
    this.buffers[id] = list;
    this.source[id] = 'synth';
  },
  musicUrls: {}, // music slot id -> track urls (blob: for the designer's uploads, repo paths otherwise)
  music: { id: null, want: null, cur: null, played: new Set() },
  /** True when a music slot has a track. */
  hasMusic(id) {
    return !!(this.musicUrls[id] && this.musicUrls[id].length);
  },
  /** Crossfade to music slot id (null or an empty slot fades the music out). */
  setMusic(id) {
    this.music.want = id;
    if (!this.ctx) return;
    if (id === this.music.id) {
      this._ensureMusicPlaying(false);
      return;
    }
    this.music.id = id;
    this._restartMusic();
  },
  _playMusicEl(cur) {
    cur.starting = true;
    cur.blocked = false;
    cur.el.play().then(
      () => {
        cur.starting = false;
        cur.blocked = false;
        if (this.music.cur === cur && !cur.el.paused && !cur.faded) cur.fadeUp();
      },
      err => {
        cur.starting = false;
        cur.blocked = true;
        console.warn('music ' + cur.id + ': ' + err.message);
      }
    );
  },
  _ensureMusicPlaying(fromGesture = false) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (this.music.want !== null && this.music.want !== this.music.id) {
      this.setMusic(this.music.want);
      return;
    }
    const id = this.music.id;
    if (!id || !this.hasMusic(id)) return;
    const cur = this.music.cur;
    if (!cur || cur.id !== id || cur.el.ended || cur.el.error) {
      this._restartMusic();
      return;
    }
    if (cur.el.paused && !cur.starting && (fromGesture || !cur.blocked)) {
      this._playMusicEl(cur);
    }
  },
  _restartMusic() {
    const ctx = this.ctx,
      M = this.music,
      fade = Math.max(0.05, this.mix.musicFade ?? 2.5),
      now = ctx.currentTime;
    if (M.cur) {
      const old = M.cur;
      old.gain.gain.cancelScheduledValues(now);
      old.gain.gain.setValueAtTime(old.gain.gain.value, now);
      old.gain.gain.linearRampToValueAtTime(0, now + fade);
      setTimeout(
        () => {
          old.el.pause();
          old.el.removeAttribute('src');
          old.src.disconnect();
        },
        fade * 1000 + 100
      );
      M.cur = null;
    }
    const id = M.id,
      d = id && this.defs.sounds[id],
      urls = id && this.musicUrls[id];
    if (!d || !urls || !urls.length) return;
    const el = new Audio();
    el.src = urls[Math.floor(WT_noise() * urls.length)];
    el.loop = d.loop !== false;
    el.preload = 'auto';
    el.playbackRate = d.pitch || 1;
    const src = ctx.createMediaElementSource(el),
      g = ctx.createGain();
    g.gain.value = 0;
    this._fx(d, src, 0).connect(g);
    g.connect(this.buses.music);
    this._send(d, g);
    const cur = {
      el,
      src,
      gain: g,
      id,
      faded: false,
      starting: false,
      blocked: false,
      fadeUp: () => {
        if (M.cur !== cur || cur.faded) return;
        cur.faded = true;
        const t = ctx.currentTime;
        g.gain.cancelScheduledValues(t);
        g.gain.setValueAtTime(0, t);
        // a slot's own `fadeIn` eases in its first play only; loops never fade, later switches use the usual fade
        const first = !M.played.has(id);
        M.played.add(id);
        g.gain.linearRampToValueAtTime(d.volume ?? 1, t + (first && d.fadeIn ? d.fadeIn : fade));
      },
    };
    // the fade starts when the track does, not while it is still downloading
    el.addEventListener('playing', cur.fadeUp, { once: true });
    M.cur = cur;
    // a playlist: with several tracks and loop off, the next one starts when this one ends
    el.onended = () => {
      if (M.cur && M.cur.el === el) {
        M.cur = null;
        this._restartMusic();
      }
    };
    this._playMusicEl(cur);
  },
  setListener(x, y) {
    this.lx = x;
    this.ly = y;
  },
  /** Loudness 0..1 at the listener for a sound at x, y (tiles). */
  atten(x, y) {
    const M = this.mix,
      d = Math.hypot(x - this.lx, y - this.ly),
      ref = M.refDistance || 3,
      far = M.maxDistance || 24;
    if (d >= far) return 0;
    const inv = d <= ref ? 1 : ref / d;
    return inv * (1 - (d / far) ** 2);
  },
  /**
   * Play a one-shot sound. x, y (tiles) make it positional; leave them out for UI and the player's own sounds.
   * o.volume scales it, o.priority overrides its priority. Returns true when it plays.
   */
  play(id, x, y, o) {
    const d = this.defs && this.defs.sounds[id];
    if (!d || !this.ctx || this.ctx.state !== 'running') return false;
    const ctx = this.ctx,
      now = ctx.currentTime;
    if (this.last[id] !== undefined && now - this.last[id] < (d.cooldown || 0)) {
      this.stats.cooled++;
      return false;
    }
    const pos = d.positional && x !== undefined;
    const att = pos ? this.atten(x, y) : 1;
    if (att <= 0.001) {
      this.stats.far++;
      return false;
    }
    const bufs = this.buffers[id];
    if (!bufs || !bufs.length) return false;
    const vol =
      (d.volume ?? 1) * (o && o.volume !== undefined ? o.volume : 1) * (1 + (WT_noise() * 2 - 1) * (d.volVar || 0));
    const score = (o && o.priority !== undefined ? o.priority : (d.priority ?? 5)) * att * Math.max(0.05, vol);
    // limits: this sound's own cap, then the global cap
    this._prune(now);
    let same = 0,
      lowSame = null,
      low = null;
    for (const v of this.voices) {
      if (v.id === id) {
        same++;
        if (!lowSame || v.score < lowSame.score) lowSame = v;
      }
      if (!low || v.score < low.score) low = v;
    }
    let victim = null;
    if (same >= (d.maxVoices || 4)) victim = lowSame;
    else if (this.voices.length >= (this.mix.maxVoices || 32)) victim = low;
    if (victim) {
      if (victim.score >= score) {
        this.stats.skipped++;
        return false;
      }
      this._stop(victim);
      this.stats.stolen++;
    }
    const src = ctx.createBufferSource();
    // never the same variation twice in a row, when there are enough of them
    let pick = Math.floor(WT_noise() * bufs.length);
    if (bufs.length > 2 && pick === this.lastPick[id]) pick = (pick + 1) % bufs.length;
    this.lastPick[id] = pick;
    src.buffer = bufs[pick];
    src.playbackRate.value = Math.max(0.05, (d.pitch || 1) * (1 + (WT_noise() * 2 - 1) * (d.pitchVar || 0)));
    const gain = ctx.createGain();
    gain.gain.value = vol * att;
    let node;
    if (pos) {
      // farther = duller, and panned to where it is on screen
      const dd = Math.hypot(x - this.lx, y - this.ly),
        k = Math.min(1, dd / (this.mix.maxDistance || 24));
      node = this._fx(d, src, 600 + 17000 * (1 - k) ** 2);
      const pan = ctx.createStereoPanner();
      pan.pan.value = this.panOf(x, y);
      node.connect(pan);
      node = pan;
    } else node = this._fx(d, src, 0);
    node.connect(gain);
    gain.connect(this.buses[d.bus] || this.buses.sfx);
    this._send(d, gain);
    const v = { id, src, gain, score, end: now + src.buffer.duration / src.playbackRate.value };
    src.onended = () => {
      const i = this.voices.indexOf(v);
      if (i >= 0) this.voices.splice(i, 1);
    };
    src.start();
    this.voices.push(v);
    this.last[id] = now;
    this.stats.played++;
    return true;
  },
  /** Left/right from where the point is on the isometric screen, relative to the listener. */
  panOf(x, y) {
    const sx = (x - this.lx - (y - this.ly)) * 0.7071;
    return Math.max(-0.85, Math.min(0.85, sx / 9));
  },
  _prune(now) {
    for (let i = this.voices.length - 1; i >= 0; i--) if (this.voices[i].end < now) this.voices.splice(i, 1);
  },
  _stop(v) {
    const t = this.ctx.currentTime,
      f = this.mix.stealFade || 0.04;
    v.gain.gain.setTargetAtTime(0, t, f / 3);
    try {
      v.src.stop(t + f);
    } catch (e) {}
    const i = this.voices.indexOf(v);
    if (i >= 0) this.voices.splice(i, 1);
  },
  /**
   * A started, looping source for sound id (its buffer must be loaded), from a random point. MP3 adds a little silence
   * at the ends, which would be heard on every round, so a repo file that loops carries spare sound on both sides and
   * `loopSeconds` says how long one round is.
   */
  loopSource(id) {
    const d = this.defs.sounds[id],
      src = this.ctx.createBufferSource(),
      buf = this.buffers[id][0],
      round = this.source[id] === 'repo' && d.loopSeconds;
    src.buffer = buf;
    src.loop = true;
    src.playbackRate.value = d.pitch || 1;
    if (round && round < buf.duration) {
      src.loopStart = (buf.duration - round) / 2;
      src.loopEnd = src.loopStart + round;
    }
    src.start(0, src.loopStart + WT_noise() * (round || buf.duration));
    return src;
  },
  /** A looping sound at volume vol (0 fades it out and stops it) and pan -1..1. Call it every frame or so. */
  setLoop(id, vol, pan) {
    const d = this.defs && this.defs.sounds[id];
    if (!d || !this.ctx || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    let L = this.loops[id];
    if (vol <= 0.001) {
      if (L && !L.dying) {
        L.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
        L.dying = true;
        L.src.stop(ctx.currentTime + 1.5);
        L.src.onended = () => {
          if (this.loops[id] === L) delete this.loops[id];
        };
      }
      return;
    }
    if (L && L.dying) {
      L.src.onended = null;
      delete this.loops[id];
      L = null;
    }
    if (!L) {
      const bufs = this.buffers[id];
      if (!bufs || !bufs.length) return;
      const src = this.loopSource(id),
        p = ctx.createStereoPanner(),
        g = ctx.createGain();
      g.gain.value = 0;
      this._fx(d, src, 0).connect(p);
      p.connect(g);
      g.connect(this.buses[d.bus] || this.buses.ambience);
      this._send(d, g);
      L = this.loops[id] = { src, gain: g, pan: p, dying: false };
    }
    L.gain.gain.setTargetAtTime(vol * (d.volume ?? 1), ctx.currentTime, 0.3);
    L.pan.pan.setTargetAtTime(pan || 0, ctx.currentTime, 0.3);
  },
  /** Fade out every loop (leaving the game, changing floors). */
  stopLoops() {
    for (const id of Object.keys(this.loops)) this.setLoop(id, 0);
  },
  summary() {
    const loops = Object.keys(this.loops).filter(k => !this.loops[k].dying);
    return Object.assign(
      { loopIds: loops, music: this.music.cur ? this.music.cur.id : null, musicSlot: this.music.id },
      {
        voices: this.voices.length,
        loops: Object.keys(this.loops).length,
        ready: this.ready,
        running: !!this.ctx && this.ctx.state === 'running',
      },
      this.stats
    );
  },
};

/** Checks the sound list (data/sounds.json plus overrides). Same problem format as WT_check. */
function WT_checkSounds(S) {
  const out = [];
  if (!S || !S.mix || !S.sounds) return [{ level: 'error', path: 'sounds', msg: 'needs mix and sounds' }];
  for (const [k, v] of Object.entries(S.mix))
    if (typeof v !== 'number' || !isFinite(v) || v < 0)
      out.push({ level: 'error', path: 'sounds.mix.' + k, msg: 'should be a number of 0 or more' });
  for (const [id, d] of Object.entries(S.sounds)) {
    const p = 'sounds.' + id;
    if (!/^[a-z0-9_]+$/.test(id))
      out.push({ level: 'error', path: p, msg: 'ids are lower case letters, digits and _' });
    for (const [k, [lo, hi]] of Object.entries(WT_SOUND_RANGE)) {
      const v = d[k];
      if (typeof v !== 'number' || !isFinite(v))
        out.push({ level: 'error', path: p + '.' + k, msg: 'should be a number' });
      else if (v < lo || v > hi)
        out.push({ level: 'warn', path: p + '.' + k, msg: v + ' is outside ' + lo + '..' + hi });
    }
    if (!['sfx', 'ui', 'ambience', 'music'].includes(d.bus))
      out.push({ level: 'error', path: p + '.bus', msg: 'should be sfx, ui, ambience or music' });
    if (!Array.isArray(d.files)) out.push({ level: 'error', path: p + '.files', msg: 'should be a list' });
    else
      for (const f of d.files)
        if (typeof f !== 'string' || !/^sounds\/[\w.-]+\.(wav|mp3|ogg)$/i.test(f))
          out.push({
            level: 'error',
            path: p + '.files',
            msg: JSON.stringify(f) + ' should be sounds/<name>.wav, .mp3 or .ogg',
          });
    if (d.bus !== 'music' && d.synth !== null && (!d.synth || !Array.isArray(d.synth.layers)))
      out.push({ level: 'warn', path: p + '.synth', msg: 'has no placeholder recipe' });
  }
  return out;
}

globalThis.WT_checkSounds = WT_checkSounds;
globalThis.WT_fitSounds = WT_fitSounds;
globalThis.WT_synth = WT_synth;
