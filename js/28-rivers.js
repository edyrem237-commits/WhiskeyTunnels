// Campaign: rivers. They rise inland (in the mountains where there are any) and run to the sea. They are worked out
// from the world map itself, so a save needs nothing new. The world map (js/28-worldart.js) and each hex's own map
// (js/28-campaign.js) read the same curves, and both sides of a hex edge agree where the water crosses it.

/** @type {{ key: string, hexes: Map<string, number[]> }} */
const rivers = { key: '', hexes: new Map() };

/** The hex across edge i (0 = lower right, going clockwise), water included; undefined off the map. */
function hexAcross(h, i) {
  const k = h.c % 2,
    [dc, dr] = [
      [1, k],
      [0, 1],
      [-1, k],
      [-1, k - 1],
      [0, -1],
      [1, k - 1],
    ][i];
  return HEXES.get(h.c + dc + ',' + (h.r + dr));
}
/** A number both hexes of an edge agree on, from where its middle lies. */
function hexEdgeSeed(h, i) {
  const a = (i * Math.PI) / 3 + Math.PI / 6,
    p = hexCenter(h),
    u = Math.round(p.x * 4 + Math.cos(a) * 3),
    v = Math.round((p.y * 4) / Math.sqrt(3) + Math.sin(a) * 2);
  return (u * 73856093) ^ (v * 19349663);
}

/** Every river hex of this map, by id: the edges its water crosses. */
function worldRivers() {
  const all = [...HEXES.values()],
    text = all.map(h => h.id + h.t).join(),
    // home, the other villages, the weapon hexes and the lair have hand-made maps, so rivers go round them
    weapons = story ? relicHexes() : {},
    closed = h => h.t === 'H' || h.t === 'L' || !!weapons[h.id] || !!(story && siteAt(h.id)),
    key = text + '|' + all.filter(closed).map(h => h.id);
  if (rivers.key === key) return rivers.hexes;
  const out = /** @type {Map<string, number[]>} */ (new Map()),
    link = (h, i) => out.set(h.id, [...(out.get(h.id) || []), i]),
    rng = mulberry32([...text].reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) | 0, 7)),
    mouth = h => [0, 1, 2, 3, 4, 5].filter(i => hexAcross(h, i)?.t === '~');
  // steps to the sea from every hex a river may cross
  const dist = new Map(),
    queue = all.filter(h => h.t !== '~' && !closed(h) && mouth(h).length);
  for (const h of queue) dist.set(h.id, 0);
  for (const h of queue)
    for (let i = 0; i < 6; i++) {
      const n = hexAcross(h, i);
      if (!n || n.t === '~' || closed(n) || dist.has(n.id)) continue;
      dist.set(n.id, dist.get(h.id) + 1);
      queue.push(n);
    }
  const sources = queue
    .filter(h => dist.get(h.id) >= 3)
    .map(h => ({ h, order: rng() + (h.t === 'm' ? 0 : 1) }))
    .sort((a, b) => a.order - b.order);
  let made = 0;
  for (const { h: source } of sources) {
    if (made === 3) break;
    const beside = [0, 1, 2, 3, 4, 5].map(i => hexAcross(source, i));
    if ([source, ...beside].some(n => n && out.has(n.id))) continue;
    let h = source;
    made++;
    for (;;) {
      if (dist.get(h.id) === 0) {
        const sea = mouth(h);
        link(h, sea[Math.floor(rng() * sea.length)]);
        break;
      }
      const down = [0, 1, 2, 3, 4, 5].filter(i => {
          const n = hexAcross(h, i);
          return n && dist.get(n.id) < dist.get(h.id);
        }),
        i = down[Math.floor(rng() * down.length)],
        n = hexAcross(h, i),
        joins = out.has(n.id);
      link(h, i);
      link(n, (i + 3) % 6);
      if (joins) break;
      h = n;
    }
  }
  rivers.key = key;
  rivers.hexes = out;
  return out;
}

/** The river through hex h as lines of [x, y] points, in hex radii from its centre. Each starts on an edge. */
function riverLines(h) {
  const edges = worldRivers().get(h.id);
  if (!edges) return [];
  const rng = mulberry32((h.c * 2654435761) ^ (h.r * 40503) ^ 0x71),
    hub = [(rng() - 0.5) * 0.4, (rng() - 0.5) * 0.4];
  // where the water crosses an edge, and the point that pulls it straight across
  const ends = edges.map(i => {
    const a = (i * Math.PI) / 3 + Math.PI / 6,
      slide = (mulberry32(hexEdgeSeed(h, i))() - 0.5) * 0.4 * (i % 6 < 3 ? 1 : -1),
      at = [
        Math.cos(a) * (Math.sqrt(3) / 2) - Math.sin(a) * slide,
        Math.sin(a) * (Math.sqrt(3) / 2) + Math.cos(a) * slide,
      ];
    return { at, pull: [at[0] - Math.cos(a) * 0.45, at[1] - Math.sin(a) * 0.45] };
  });
  const curve = (p, a, b, q) =>
    Array.from({ length: 17 }, (_, k) => {
      const t = k / 16,
        u = 1 - t;
      return [0, 1].map(j => u * u * u * p[j] + 3 * u * u * t * a[j] + 3 * u * t * t * b[j] + t * t * t * q[j]);
    });
  if (ends.length === 2) return [curve(ends[0].at, ends[0].pull, ends[1].pull, ends[1].at)];
  return ends.map(e => curve(e.at, e.pull, hub, hub));
}
