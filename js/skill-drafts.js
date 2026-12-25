// The editor and a Godmode tab can write independently. Each board and each note set has its own key.
// Saved repo defaults from data/skills.json load automatically when no browser draft overrides them.
const skillDrafts = (() => {
  const key = (cid, part) => 'wt-skill-design-v1:' + cid + ':' + part;
  const pending = new Map();
  const clone = v => JSON.parse(JSON.stringify(v));
  function basePart(cid, part) {
    const saved = window.WT_SKILLS_DEFAULT && WT_SKILLS_DEFAULT.classes && WT_SKILLS_DEFAULT.classes[cid];
    if (saved && saved[part]) return clone(saved[part]);
    return part === 'notes' ? { levels: {}, floors: {} } : { nodes: [], links: [] };
  }
  function read(cid, part) {
    const k = key(cid, part);
    const stored = pending.get(k) ?? WT_stored(k);
    return (stored && fit(stored, part)) || basePart(cid, part);
  }
  /** A board or a set of notes with broken dots and links left out, or null when it isn't one. */
  function fit(v, part) {
    if (!v || typeof v !== 'object') return null;
    v = clone(v);
    if (part === 'notes') {
      const texts = o => Object.fromEntries(Object.entries(o || {}).filter(([k, t]) => /^\d+$/.test(k) && typeof t === 'string')); // prettier-ignore
      return { ...v, levels: texts(v.levels), floors: texts(v.floors) };
    }
    if (!Array.isArray(v.nodes) || !Array.isArray(v.links)) return null;
    const ids = new Set(),
      within = x => typeof x === 'number' && x >= 0 && x <= 100;
    v.nodes = v.nodes.filter(
      n => n && Number.isInteger(n.id) && within(n.x) && within(n.y) && !ids.has(n.id) && ids.add(n.id)
    );
    for (const n of v.nodes) {
      n.name = String(n.name ?? '');
      n.entry = String(n.entry ?? '');
      if (!(n.level >= 1)) n.level = 1;
    }
    v.links = v.links.filter(e => e && e.from !== e.to && ids.has(e.from) && ids.has(e.to));
    v.nextId = Math.max(Number.isInteger(v.nextId) ? v.nextId : 1, 1 + Math.max(0, ...ids));
    return v;
  }
  function save(cid, part, value, status) {
    const k = key(cid, part);
    const copy = clone(value);
    try {
      localStorage.setItem(k, JSON.stringify(copy));
      pending.delete(k);
      if (status) status.textContent = 'Saved in this browser';
    } catch {
      pending.set(k, copy);
      if (status) status.textContent = 'Storage unavailable. Export before leaving this page.';
    }
  }
  function collect(classes) {
    const drafts = {};
    for (const [cid, c] of Object.entries(classes)) {
      const tree = read(cid, 'tree'),
        skills = read(cid, 'skills'),
        notes = read(cid, 'notes');
      if (
        tree.nodes.length ||
        skills.nodes.length ||
        Object.keys(notes.levels).length ||
        Object.keys(notes.floors).length
      )
        drafts[cid] = { className: c.name, tree, skills, notes };
    }
    return {
      format: 'whiskeytunnels-skill-drafts-v1',
      coordinates: 'Percent from top left',
      links: 'from unlocks to',
      floorZero: 'Surface',
      classes: drafts,
    };
  }
  function download(classes) {
    const payload = collect(classes);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
    a.download = 'whiskeytunnels-skills.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return { read, save, download, fit, key, collect, base: basePart };
})();
