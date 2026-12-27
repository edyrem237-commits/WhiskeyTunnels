/** Game index URL for smoke tests: keeps attract off unless a test loads the bare site on purpose. */
function smokeIndexUrl(base, search = '') {
  const p = new URLSearchParams(search.replace(/^\?/, ''));
  if (!p.has('stage')) p.set('noattract', '1');
  const q = p.toString();
  return base + 'index.html' + (q ? '?' + q : '');
}

module.exports = { smokeIndexUrl };
