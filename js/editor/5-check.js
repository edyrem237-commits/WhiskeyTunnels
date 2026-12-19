// Editor: the Check button. Runs the same data check as CI (WT_check in js/data.js) over what is being edited,
// so mistakes show up before the designer exports a file. It also runs after every Save.
function runCheck() {
  const out = WT_check(data, maps, anEdits()).concat(
    WT_checkSounds(sdata),
    typeof prefabs !== 'undefined' ? WT_checkPrefabs(prefabs) : []
  );
  const box = $('problems');
  box.innerHTML = '';
  box.hidden = false;
  box.className = out.some(p => p.level === 'error') ? '' : out.length ? 'warned' : 'clean';
  const errors = out.filter(p => p.level === 'error').length;
  const head = document.createElement('b');
  head.textContent = out.length
    ? errors + ' errors, ' + (out.length - errors) + ' warnings'
    : 'No problems found. The data is ready to export.';
  box.append(head);
  for (const p of out.slice(0, 60)) {
    const row = document.createElement('div');
    row.className = p.level;
    row.textContent = (p.level === 'error' ? 'ERROR ' : 'warn ') + p.path + ' ' + p.msg;
    box.append(row);
  }
  if (out.length > 60) box.append('... and ' + (out.length - 60) + ' more');
  const close = document.createElement('button');
  close.textContent = 'Close';
  close.onclick = () => (box.hidden = true);
  box.append(close);
  return out;
}
$('check').onclick = runCheck;
$('save').addEventListener('click', () => {
  if (runCheck().length === 0) $('problems').hidden = true;
});
