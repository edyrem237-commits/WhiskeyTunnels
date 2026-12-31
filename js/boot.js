// Loads the data files, then the page's scripts in order. Each HTML page calls WT_boot([...scripts]).
// WT_BUILD is stamped with the commit id by the deploy workflow, so browsers fetch fresh copies after every deploy
// without anyone bumping version numbers by hand. Served locally it keeps the placeholder, and then nothing is cached.
var WT_BUILD = '__BUILD__';
var WT_V = WT_BUILD.indexOf('__') === 0 ? String(Date.now()) : WT_BUILD;

// Remember recent errors in this browser, so the export (js/51-report.js) can show what broke.
function WT_noteError(err) {
  try {
    const text = String((err && err.stack) || (err && err.message) || err).slice(0, 1200);
    const list = JSON.parse(localStorage.getItem('wt-errors-v1') || '[]');
    const old = list.find(e => e.error === text);
    if (old) {
      old.times++;
      old.last = new Date().toISOString();
    } else list.push({ error: text, times: 1, last: new Date().toISOString(), build: WT_BUILD });
    localStorage.setItem('wt-errors-v1', JSON.stringify(list.slice(-15)));
  } catch (e) {}
}
addEventListener('error', e => WT_noteError(e.error || e.message));
addEventListener('unhandledrejection', e => WT_noteError(e.reason));

/** @param {string[]} scripts */
async function WT_boot(scripts) {
  await WT_ready(); // js/edition.js
  const get = f =>
    fetch(f + '?v=' + WT_V).then(r => {
      if (!r.ok) throw new Error(f + ': HTTP ' + r.status);
      return r.json();
    });
  // start downloading the scripts alongside the data, so the live site doesn't wait for one before asking for the other
  for (const src of scripts) {
    const l = document.createElement('link');
    l.rel = 'preload';
    l.as = 'script';
    l.href = src + '?v=' + WT_V;
    document.head.append(l);
  }
  const loadCutscenes = get('data/cutscenes/index.json')
    .then(idx => {
      const ids = idx && Array.isArray(idx.scenes) ? idx.scenes : [];
      return Promise.all(ids.map(id => get('data/cutscenes/' + id + '.json').then(j => [id, j]))).then(parts => {
        const scenes = {};
        for (const [id, j] of parts) scenes[id] = j;
        return scenes;
      });
    })
    .catch(() => ({}));
  Promise.all([
    get('data/defaults.json'),
    get('data/schema.json'),
    get('data/maps.json'),
    get('data/anims.json'),
    get('data/sounds.json'),
    get('data/skills.json'),
    get('data/prefabs.json'),
    get('data/story.json'),
    get('data/village.json'),
    get('data/origins.json'),
    get('data/attack-data.json').catch(() => null),
    loadCutscenes,
  ])
    .then(
      ([defaults, schema, maps, anims, sounds, skills, prefabs, story, village, origins, attackData, cutscenes]) => {
        window.WT_ORIGINS_DEFAULT = origins;
        window.WT_ATTACK_DATA = attackData;
        window.WT_CUTSCENES_DEFAULT = cutscenes || {};
        window.WT_VILLAGE_DEFAULT = village || {};
        window.WT_STORY_DEFAULT = story || {};
        window.WT_SOUNDS_DEFAULT = sounds;
        window.WT_SKILLS_DEFAULT = skills;
        window.WT_PREFABS_DEFAULT = (prefabs && prefabs.prefabs) || {};
        window.WT_DEFAULTS = defaults;
        window.WT_SCHEMA = schema;
        window.WT_LEGEND = maps.legend;
        window.WT_MAPS_DEFAULT = maps.maps;
        window.WT_ANIMS_SAVED = anims.actions || {};
        for (const src of scripts) {
          const s = document.createElement('script');
          s.src = src + '?v=' + WT_V;
          s.async = false; // run in the listed order
          document.body.append(s);
        }
      }
    )
    .catch(err => {
      const p = document.createElement('pre');
      p.style.cssText =
        'position:fixed;inset:0;margin:0;padding:24px;background:#111;color:#e14b4b;font:16px monospace;z-index:99';
      p.textContent =
        'Could not load the game data.\n\n' +
        err +
        '\n\nIf you opened the file directly (file://), serve the folder instead, for example:\n  python3 -m http.server\nthen open http://localhost:8000/\n\nTo save your game anyway, open export.html.';
      document.body.append(p);
    });
}
