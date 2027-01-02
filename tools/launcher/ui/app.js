const statusEl = document.getElementById('status');
const listEl = document.getElementById('list');
const progressEl = document.getElementById('progress');
const barEl = document.getElementById('bar');
const progressLabel = document.getElementById('progressLabel');

function tauri() {
  return window.__TAURI__;
}

function say(text) {
  statusEl.textContent = text;
}

function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? iso + 'T00:00:00' : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

async function bundledMap() {
  const r = await fetch('versions.json');
  if (!r.ok) throw new Error('missing bundled versions.json');
  return r.json();
}

async function loadMap() {
  const api = tauri();
  if (api && api.core && api.core.invoke) {
    try {
      return await api.core.invoke('load_versions');
    } catch (err) {
      say('Live list failed, using the list built into this program. ' + err);
    }
  }
  return bundledMap();
}

function render(map) {
  listEl.replaceChildren();
  for (const v of map.versions || []) {
    const row = document.createElement('li');
    if (v.public) row.className = 'public';
    const text = document.createElement('div');
    const h = document.createElement('h2');
    h.textContent = 'Beta ' + v.beta + (v.public ? ' · public' : '');
    const p = document.createElement('p');
    p.textContent = fmtDate(v.date) + (v.title ? ' · ' + v.title : '');
    text.append(h, p);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Play';
    btn.onclick = () => play(v, btn);
    row.append(text, btn);
    listEl.append(row);
  }
  const n = (map.versions || []).length;
  say(n ? n + ' published builds. Each version has its own saves.' : 'No published milestones yet.');
}

function setBusy(on) {
  for (const b of listEl.querySelectorAll('button')) b.disabled = on;
  progressEl.hidden = !on;
  if (!on) barEl.style.width = '0';
}

async function play(v, btn) {
  const api = tauri();
  if (!api || !api.core) {
    say('Open this from the Windows launcher.');
    return;
  }
  setBusy(true);
  btn.textContent = 'Opening…';
  say('Preparing Beta ' + v.beta + '…');
  try {
    await api.core.invoke('play_version', { sha: v.sha, beta: v.beta, title: v.title || '' });
    say('Beta ' + v.beta + ' is running in its own window. Close that window to return here.');
  } catch (err) {
    say(String(err));
  } finally {
    setBusy(false);
    btn.textContent = 'Play';
  }
}

(async () => {
  const api = tauri();
  if (api && api.event) {
    await api.event.listen('milestone-progress', ev => {
      const p = ev.payload || {};
      progressEl.hidden = false;
      const total = Number(p.total) || 0;
      const received = Number(p.received) || 0;
      const pct = total ? Math.min(100, Math.round((100 * received) / total)) : p.stage === 'extract' ? 100 : 8;
      barEl.style.width = pct + '%';
      const stage = p.stage === 'extract' ? 'Unpacking' : p.stage === 'done' ? 'Starting' : 'Downloading';
      progressLabel.textContent = total ? stage + ' Beta files… ' + pct + '%' : stage + ' Beta files…';
    });
  }
  try {
    render(await loadMap());
  } catch (err) {
    say('Could not load the version list. ' + err);
  }
})();
