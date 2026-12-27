// Two editions of the game come from this code (docs/handoff/editions.md). The deploy stamps which one this is:
//   public  the main link: open to everyone, changes only with a release, without what WT_HOME_ONLY lists
//   home    the designer's link: every change at once. Nothing loads until the word is typed, once per browser.
// Served locally the placeholder stays, and then there is no lock and nothing is left out.
// Every page loads this first, before anything reads a save.
var WT_EDITION = '__EDITION__';
if (WT_EDITION.startsWith('__')) WT_EDITION = 'local';

/** What the public edition leaves out. The deploy leaves out the editor and character creator pages too. */
var WT_HOME_ONLY = {
  modes: ['story', 'devtest'], // data-mode of the menu's buttons: story, dungeon, waves, devtest
  links: ['dev', 'moment', 'watch', 'stage', 'godmode', 'characterPreview'], // test links (?dev=gym)
  // the same in words, for the list on the home menu. Keep it in step with what the public edition leaves out
  names: ['Campaign', 'Dev Test and test links', 'editor and edit mode', 'character creator', 'full version notes'],
  parts: [
    '.menu-editor',
    '#ventureSceneCount',
    '[data-search^="edit mode"]',
    '#versionPhrase',
    '[for="versionPhrase"]',
  ],
};

// The word is kept as a fingerprint because the repository is public. This is a light lock, not real security.
var WT_WORD = '7617714048f5bba49b074731de247024b5d13a5bc2ddc764c8673748f4ee9c3f';
/** @param {string} text */
async function WT_fingerprint(text) {
  const bytes = new TextEncoder().encode('whiskey tunnels: ' + text.trim().toLowerCase());
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), b =>
    b.toString(16).padStart(2, '0')
  ).join('');
}
/** @param {string} text */
var WT_isWord = async text => (await WT_fingerprint(text)) === WT_WORD;

// ---------- the home edition's own saves ----------
// Both links share one browser storage. The public edition uses the plain names, the home edition adds this in front.
var WT_HOME_PREFIX = 'home:';
var WT_HOME_DBS = { 'wt-sounds': 'files', 'wt-edit-pictures': 'pics' }; // js/sound.js, js/36-editlook.js: name -> store

function WT_homeStorage() {
  const real = window.localStorage,
    pre = WT_HOME_PREFIX,
    mine = () => Object.keys(real).filter(k => k.startsWith(pre));
  const own = {
    getItem: k => real.getItem(pre + k),
    setItem: (k, v) => real.setItem(pre + k, v),
    removeItem: k => real.removeItem(pre + k),
    key: i => (i < mine().length ? mine()[i].slice(pre.length) : null),
    clear: () => mine().forEach(k => real.removeItem(k)),
    get length() {
      return mine().length;
    },
  };
  Object.defineProperty(window, 'localStorage', { value: own, configurable: true });
  const open = IDBFactory.prototype.open;
  IDBFactory.prototype.open = function (name, version) {
    return open.call(this, pre + name, version);
  };

  /** Everything in one database, or put into it. */
  const db = (name, store, mode, run) =>
    new Promise((ok, no) => {
      const r = open.call(indexedDB, name, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(store);
      r.onerror = () => no(r.error);
      r.onsuccess = () => {
        const t = r.result.transaction(store, mode),
          out = run(t.objectStore(store));
        t.oncomplete = () => (r.result.close(), ok(out));
        t.onabort = t.onerror = () => (r.result.close(), no(t.error));
      };
    });
  /** The first time, bring over what was played and made on the main link. Never replaces anything at home. */
  return async function bringSaves() {
    if (own.getItem('wt-brought')) return;
    for (const k of Object.keys(real))
      if (!k.startsWith(pre) && own.getItem(k) === null) own.setItem(k, real.getItem(k));
    for (const [name, store] of Object.entries(WT_HOME_DBS)) {
      const all = new Map();
      await db(name, store, 'readonly', st => {
        st.openCursor().onsuccess = e => {
          const cur = e.target.result;
          if (!cur) return;
          all.set(cur.key, cur.value);
          cur.continue();
        };
      });
      await db(pre + name, store, 'readwrite', st => all.forEach((v, k) => st.put(v, k)));
    }
    own.setItem('wt-brought', '1');
  };
}

// ---------- the lock ----------
/** Resolves once the word has been typed in this browser. */
function WT_askWord() {
  const gate = document.createElement('div'),
    field = document.createElement('input');
  gate.id = 'wtGate';
  field.setAttribute('aria-label', 'Word');
  field.autocomplete = 'off';
  field.autocapitalize = 'none';
  field.spellcheck = false;
  gate.append(field);
  document.body.append(gate);
  field.focus();
  return new Promise(ok => {
    field.oninput = async () => {
      if (!(await WT_isWord(field.value)) || !gate.isConnected) return;
      gate.remove();
      ok(null);
    };
  });
}

/** WT_boot waits for this before it loads anything. */
var WT_ready = async () => {};
{
  const style = css => {
    const s = document.createElement('style');
    s.textContent = css;
    document.head.append(s);
  };
  if (WT_EDITION === 'home') {
    const bringSaves = WT_homeStorage();
    document.title = 'Whiskey Tunnels Home';
    const appName = document.querySelector('meta[name="apple-mobile-web-app-title"]');
    if (appName) appName.setAttribute('content', 'Tunnels Home');
    style(
      'html.wt-locked, html.wt-locked body { background: #0a0908 !important; }' +
        'html.wt-locked body > :not(#wtGate) { display: none !important; }' +
        '#wtGate { position: fixed; inset: 0; display: grid; place-items: center; background: #0a0908; }' +
        '#wtGate input { width: 220px; padding: 12px; background: #17100d; color: #eee6d8; border: 1px solid #4a443c;' +
        ' border-radius: 0; font: 18px system-ui, sans-serif; text-align: center; outline-color: #8a8274; }' +
        '#menu .menu-title::after { content: "Home"; display: block; font: 14px system-ui, sans-serif; color: #b8b0a0; }'
    );
    document.documentElement.classList.add('wt-locked');
    WT_ready = async () => {
      if (!localStorage.getItem('wt-word-said')) {
        await WT_askWord();
        localStorage.setItem('wt-word-said', '1');
      }
      await bringSaves().catch(err => console.warn('saves from the main link not copied:', err));
      document.documentElement.classList.remove('wt-locked');
    };
  } else if (WT_EDITION === 'public') {
    const url = new URL(location.href);
    for (const q of WT_HOME_ONLY.links) url.searchParams.delete(q);
    if (url.href !== location.href) history.replaceState(null, '', url);
    style(WT_HOME_ONLY.parts.join() + ' { display: none !important; }');
    WT_ready = async () => {
      for (const m of WT_HOME_ONLY.modes) document.querySelector(`[data-mode="${m}"]`)?.remove();
    };
  }
}
