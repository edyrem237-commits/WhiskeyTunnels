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
    return stored ? clone(stored) : basePart(cid, part);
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
  function download(classes) {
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
    const payload = {
      format: 'whiskeytunnels-skill-drafts-v1',
      coordinates: 'Percent from top left',
      links: 'from unlocks to',
      floorZero: 'Surface',
      classes: drafts,
    };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
    a.download = 'whiskeytunnels-skills.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return { read, save, download };
})();
