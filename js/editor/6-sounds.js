// Editor: Sounds tab. Every sound in the game, grouped, with a Play button, your own files (wav / mp3 / ogg) and the
// mixing settings. Files are kept in this browser (IndexedDB) as soon as they are added, and the game uses them
// right away. Settings are kept on Save. Export puts the audio in its file, and `npm run import` turns that into files under sounds/
// and entries in data/sounds.json.
/** @type {any} */
let sdata = WT_loadSounds();
WT_SND.init(sdata);
/** @type {Record<string, {name: string, type: string, data: ArrayBuffer}[]>} */
let myFiles = {};
const SCATS = [
  ['combat', 'Combat'],
  ['magic', 'Magic'],
  ['enemy', 'Enemies and the zombie horde'],
  ['world', 'World, building and waves'],
  ['ui', 'Interface'],
  ['ambience', 'Ambience'],
  ['music', 'Music (empty slots for your tracks)'],
];
// the settings a designer tunes per sound (the rest of an entry is fixed: label, category, files, synth recipe)
/** @type {[string, string, number, string][]} */
const SKEYS = [
  ['volume', 'Volume', 0.05, 'How loud, 0 to 2'],
  ['pitchVar', 'Pitch variation', 0.01, 'Random pitch change per play, 0.1 = up to 10% higher or lower'],
  ['volVar', 'Volume variation', 0.01, 'Random volume change per play'],
  ['pitch', 'Pitch', 0.01, 'Base pitch and speed: 1 = as recorded, 0.5 = an octave down, 2 = an octave up'],
  ['lowpass', 'Low-pass Hz', 100, 'Cuts the highs above this frequency (muffled). 0 = off'],
  ['highpass', 'High-pass Hz', 10, 'Cuts the lows below this frequency (thinner). 0 = off'],
  ['reverb', 'Reverb', 0.05, 'How much goes to the shared reverb, 0 to 1'],
  ['maxVoices', 'Max at once', 1, 'How many of this sound can play at the same time'],
  ['cooldown', 'Cooldown s', 0.01, 'It cannot start again sooner than this'],
  ['priority', 'Priority', 1, 'Higher wins when too many sounds play (1-10)'],
];
/** @type {[string, string, number][]} */
const MKEYS = [
  ['master', 'Master', 0.05],
  ['sfx', 'Effects bus', 0.05],
  ['ui', 'Interface bus', 0.05],
  ['ambience', 'Ambience bus', 0.05],
  ['music', 'Music bus', 0.05],
  ['musicFade', 'Music crossfade (s)', 0.1],
  ['reverb', 'Reverb level', 0.05],
  ['reverbSeconds', 'Reverb length (s)', 0.1],
  ['maxVoices', 'Max sounds at once', 1],
  ['refDistance', 'Full volume within (tiles)', 0.5],
  ['maxDistance', 'Silent beyond (tiles)', 1],
];
const sStatus = t => ($('sndStatus').textContent = t);
let sndHist;
const sDirty = () => {
  setTabDirty('sounds', true);
  if (sndHist) sndHist.mark();
};
registerSaver('sounds', () => keep(WT_SOUNDS_KEY, WT_soundDiff()));

/** The settings that differ from the game's, or undefined. */
function WT_soundDiff() {
  const base = tunables(WT_SOUNDS_DEFAULT);
  return WT_diff(base, tunables());
}
function tunables(sdataOf = sdata) {
  const out = { mix: Object.assign({}, sdataOf.mix), sounds: {} };
  for (const [id, d] of Object.entries(sdataOf.sounds)) {
    /** @type {any} */
    const o = (out.sounds[id] = {});
    for (const [k] of SKEYS) o[k] = d[k];
    o.positional = d.positional;
  }
  return out;
}
async function audioOn() {
  await WT_SND.start();
  if (WT_SND.ctx && WT_SND.ctx.state !== 'running') await WT_SND.ctx.resume();
}
function numInput(obj, k, step, onchange) {
  const [lo, hi] = (obj === sdata.mix ? WT_MIX_RANGE : WT_SOUND_RANGE)[k];
  const i = document.createElement('input');
  i.type = 'number';
  i.step = String(step);
  i.value = String(obj[k]);
  i.min = String(lo);
  i.max = String(hi);
  i.onblur = () => (i.value = String(obj[k]));
  i.oninput = () => {
    if (i.value === '' || !isFinite(+i.value)) return;
    obj[k] = Math.max(lo, Math.min(hi, +i.value));
    if (onchange) onchange();
    sDirty();
  };
  return i;
}
function sndUI() {
  const box = $('sndList');
  box.innerHTML = '';
  // mix
  const mx = document.createElement('section'),
    mh = document.createElement('h2'),
    mg = document.createElement('div');
  mh.textContent = 'Mix';
  mg.className = 'grid';
  for (const [k, l, st] of MKEYS) {
    const row = document.createElement('label'),
      sp = document.createElement('span');
    row.className = 'f';
    sp.textContent = l;
    row.append(
      sp,
      numInput(sdata.mix, k, st, () => WT_SND.applyVolumes())
    );
    mg.append(row);
  }
  mx.append(mh, mg);
  box.append(mx);
  const filt = /** @type {HTMLInputElement} */ ($('sndFilter')).value.toLowerCase();
  for (const [cat, title] of SCATS) {
    const ids = Object.keys(sdata.sounds).filter(
      id =>
        sdata.sounds[id].cat === cat &&
        (!filt || id.includes(filt) || sdata.sounds[id].label.toLowerCase().includes(filt))
    );
    if (!ids.length) continue;
    const sec = document.createElement('section'),
      h = document.createElement('h2');
    h.textContent = title;
    sec.append(h);
    for (const id of ids) sec.append(sndRow(id));
    box.append(sec);
  }
}
function sndRow(id) {
  const d = sdata.sounds[id],
    row = document.createElement('div');
  row.className = 'snd';
  const head = document.createElement('div');
  head.className = 'sndHead';
  const name = document.createElement('b');
  name.textContent = d.label;
  const sid = document.createElement('small');
  sid.textContent = id + (d.loop ? ' (loop)' : '') + (d.positional ? '' : ' (not positional)');
  const tag = document.createElement('span');
  const mine = myFiles[id] && myFiles[id].length,
    isMusic = d.bus === 'music';
  tag.className = 'tag' + (mine ? ' mine' : d.files.length ? ' repo' : '');
  tag.textContent = mine
    ? 'YOUR FILE' + (mine > 1 ? 'S x' + mine : '') + ': ' + myFiles[id].map(f => f.name).join(', ')
    : d.files.length
      ? 'BUILT IN: ' + d.files.join(', ')
      : isMusic || !d.synth
        ? 'EMPTY SLOT: add your track (several tracks = picked at random)'
        : 'PLACEHOLDER';
  const play = document.createElement('button');
  play.className = 'go';
  play.textContent = isMusic
    ? WT_SND.music.id === id
      ? 'Stop'
      : 'Play'
    : d.loop
      ? WT_SND.loops[id] && !WT_SND.loops[id].dying
        ? 'Stop'
        : 'Play loop'
      : 'Play';
  play.onclick = async () => {
    await audioOn();
    if (!isMusic && !(WT_SND.buffers[id] || []).length) return sStatus('That slot is empty. Add a track first.');
    if (isMusic) {
      if (!WT_SND.hasMusic(id)) return sStatus('That music slot is empty. Add a track first.');
      WT_SND.setMusic(WT_SND.music.id === id ? null : id);
      sndUI();
    } else if (d.loop) {
      const on = WT_SND.loops[id] && !WT_SND.loops[id].dying;
      WT_SND.setLoop(id, on ? 0 : 1);
      play.textContent = on ? 'Play loop' : 'Stop';
    } else {
      WT_SND.last[id] = undefined; // previews ignore the cooldown
      WT_SND.play(id);
    }
  };
  const add = document.createElement('label');
  add.className = 'btn';
  add.textContent = mine ? 'Add variation' : 'Use my file';
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.multiple = true;
  inp.hidden = true;
  inp.accept = '.wav,.mp3,.ogg,audio/wav,audio/mpeg,audio/ogg';
  inp.onchange = async () => {
    const list = (myFiles[id] || []).slice();
    for (const f of Array.from(inp.files)) {
      if (f.size > 20e6) toast(f.name + ' is over 20 MB. Make it smaller first.', true);
      else if (!(await playable(await f.arrayBuffer()))) toast(f.name + ' is not a sound this browser can play.', true);
      else list.push({ name: f.name, type: f.type, data: await f.arrayBuffer() });
    }
    await saveFiles(id, list);
  };
  add.append(inp);
  head.append(play);
  if (!d.loop) {
    // hear the random pitch and volume changes
    const five = document.createElement('button');
    five.textContent = 'Play x5';
    five.title = 'Plays it five times in a row so you can hear the variation';
    five.onclick = async () => {
      await audioOn();
      for (let i = 0; i < 5; i++)
        setTimeout(() => {
          WT_SND.last[id] = undefined;
          WT_SND.play(id);
        }, i * 380);
    };
    head.append(five);
  }
  head.append(name, sid, add);
  if (mine) {
    const clr = document.createElement('button');
    clr.className = 'warn';
    clr.textContent = 'Back to placeholder';
    clr.onclick = () => saveFiles(id, []);
    head.append(clr);
  }
  const g = document.createElement('div');
  g.className = 'grid';
  for (const [k, l, st, tip] of SKEYS) {
    if (isMusic && !['volume', 'pitch', 'lowpass', 'highpass'].includes(k)) continue;
    const f = document.createElement('label'),
      sp = document.createElement('span');
    f.className = 'f';
    f.title = tip;
    sp.textContent = l;
    f.append(sp, numInput(d, k, st));
    g.append(f);
  }
  row.append(head, tag, g);
  return row;
}
async function saveFiles(id, list) {
  try {
    if (list.length) await WT_SND_DB.put(id, list);
    else await WT_SND_DB.del(id);
  } catch (err) {
    toast('Could not keep that file in this browser: ' + err, true);
    return;
  }
  if (list.length) myFiles[id] = list;
  else delete myFiles[id];
  sStatus(
    list.length
      ? 'Kept ' + list.length + ' file(s) for ' + id + '. The game uses them now.'
      : id + ' is back to its placeholder.'
  );
  if (WT_SND.ctx) await WT_SND.reload();
  sndUI();
}
// ---- export / import: one JSON file with the settings and the audio as data URLs ----
const toDataUrl = f =>
  new Promise(ok => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.readAsDataURL(new Blob([f.data], { type: f.type || 'application/octet-stream' }));
  });
/** The files and changed settings for an export, or undefined for none. */
async function soundPart() {
  const files = {};
  for (const [id, list] of Object.entries(myFiles))
    files[id] = await Promise.all(list.map(async f => ({ name: f.name, data: await toDataUrl(f) })));
  const d = WT_soundDiff();
  if (!d && !Object.keys(files).length) return undefined;
  return { type: 'whiskeytunnels-sounds', mix: d?.mix || {}, sounds: d?.sounds || {}, files };
}
/** Put settings on top of the game's and show them. */
function laySounds(over) {
  const next = WT_fitSounds(over);
  sdata.mix = next.mix;
  sdata.sounds = next.sounds;
  WT_SND.applyVolumes();
  sndUI();
}
async function playable(buf) {
  try {
    return (await new OfflineAudioContext(1, 1, 44100).decodeAudioData(buf)).length > 0;
  } catch {
    return false;
  }
}
/** Take over imported sounds. Files must be in the export itself: a link to a website is never fetched. */
async function importSounds(j) {
  let left = 0;
  laySounds(j);
  sDirty();
  for (const [id, list] of Object.entries(j.files || {})) {
    const files = [];
    if (Object.hasOwn(sdata.sounds, id) && Array.isArray(list))
      for (const f of list.slice(0, 20)) {
        const m = /^data:([\w/.+-]*)[^,]*;base64,/.exec(String(f?.data));
        const buf = m ? await (await fetch(f.data)).arrayBuffer() : null;
        if (buf && (await playable(buf.slice(0))))
          files.push({ name: String(f.name).slice(0, 80), type: m[1], data: buf });
        else left++;
      }
    else left++;
    if (files.length) await saveFiles(id, files);
  }
  return left;
}
// a quick check of the crowd rules: 300 zombies groaning and getting hit around you within 2 seconds
async function crowdTest() {
  await audioOn();
  const S = WT_SND,
    before = Object.assign({}, S.stats);
  S.setListener(0, 0);
  let n = 0;
  const tick = setInterval(() => {
    for (let k = 0; k < 10; k++) {
      const a = Math.random() * Math.PI * 2,
        r = 1 + Math.random() * 20;
      S.play(Math.random() < 0.5 ? 'zombie_groan' : 'hit_flesh', Math.cos(a) * r, Math.sin(a) * r);
    }
    if (++n >= 30) {
      clearInterval(tick);
      const st = S.stats;
      sStatus(
        '300 requests: ' +
          (st.played - before.played) +
          ' played, ' +
          (st.cooled - before.cooled) +
          ' held back by cooldowns, ' +
          (st.skipped - before.skipped) +
          ' skipped by voice limits, ' +
          (st.stolen - before.stolen) +
          ' replaced a farther sound, ' +
          (st.far - before.far) +
          ' too far away.'
      );
    }
  }, 66);
}
$('sndReset').onclick = () => {
  if (!confirm('Reset every sound setting to the defaults? Your files stay.')) return;
  const fresh = WT_fitSounds(null);
  sdata.mix = fresh.mix;
  sdata.sounds = fresh.sounds;
  WT_SND.applyVolumes();
  sndUI();
  sDirty();
};
$('sndClearFiles').onclick = async () => {
  if (!confirm('Remove all of your sound files from this browser? Export first if you want to keep them.')) return;
  await WT_SND_DB.clear();
  myFiles = {};
  if (WT_SND.ctx) await WT_SND.reload();
  sndUI();
  sStatus('All your files removed; every sound is back to its placeholder or built-in file.');
};
$('sndCrowd').onclick = crowdTest;
$('sndFilter').oninput = sndUI;
sndHist = makeSnapHist(
  () => tunables(),
  next => {
    laySounds(next);
    setTabDirty('sounds', true);
  }
);
registerTabHist('sounds', sndHist);
WT_SND_DB.all().then(f => {
  myFiles = f;
  sndUI();
});
