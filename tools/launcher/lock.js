// Injected by the version launcher (and by tools/milestone-files.js) so every
// served build, including ones from before the public edition lock, cannot
// open the Dev lab: no F4 panel, no window.WT_DEV, no ?dev= / ?moment= links.
(function () {
  var DROP = ['dev', 'moment', 'watch', 'stage', 'godmode', 'characterPreview', 'cutscenePreview'];
  try {
    var u = new URL(location.href);
    var changed = false;
    for (var i = 0; i < DROP.length; i++) {
      if (u.searchParams.has(DROP[i])) {
        u.searchParams.delete(DROP[i]);
        changed = true;
      }
    }
    if (changed) history.replaceState(null, '', u);
  } catch (e) {}

  try {
    window.WT_EDITION = 'public';
  } catch (e) {}

  addEventListener(
    'keydown',
    function (e) {
      if (e.altKey) return;
      if (e.key === 'F4' || e.code === 'F4') {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true
  );

  function hideLab() {
    try {
      if (typeof WT_EDITION !== 'undefined') WT_EDITION = 'public';
    } catch (e) {}
    try {
      delete window.WT_DEV;
    } catch (e) {}
    try {
      window.WT_DEV = undefined;
    } catch (e) {}
    var ids = ['devlab', 'devTab', 'devPanel'];
    for (var k = 0; k < ids.length; k++) {
      var el = document.getElementById(ids[k]);
      if (el) el.remove();
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hideLab);
  else hideLab();
  setInterval(hideLab, 400);
})();
