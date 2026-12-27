# Public and home editions

Part of [HANDOFF.md](../../HANDOFF.md), which has the rules and the list of topics.

One code base, two links:

- **Public** (`/WhiskeyTunnels/`): open to everyone. It is built from the commit in `release.json`, so merging to `main` doesn't change it.
- **Home** (`/WhiskeyTunnels/lalulelilo/`): the designer's. Every merge to `main` goes there at once. The menu says "Home" under the title.

`tools/build-site.js` makes both in the deploy and stamps `WT_EDITION` into `js/edition.js`. Served locally the edition is `local`: no lock, nothing left out.

**Releasing.** Only when the designer says so. Look at the public edition of the commit first (`npm test -- editions`, and play it: `node tools/build-site.js public . <folder>`, then serve that folder). Then put the full commit id, one that is on `main` and passed its checks, in `release.json` and merge that. To release only some updates, use the last commit on `main` that has them and nothing else; when others are in between, make a branch from the released commit with just the picked ones. Going back to an older release is the same with the older id.

**Home only.** `WT_HOME_ONLY` in `js/edition.js`: menu modes, test links and parts of the page that the public edition leaves out. The editor and character creator pages aren't copied to it (`tools/offline-files.js` lists what is). To hold back something else, check `WT_EDITION === 'public'` where it is offered. The campaign is home only at the designer’s ask (2026-12-26). A change to the list reaches the public with the next release.

**The list on the home menu.** The button under Credits says how many updates aren't public yet and opens a list of them, with what stays at home above it. They are numbered from the oldest, so a number keeps its update until the next release and the designer can pick by number. It keeps itself up to date: the deploy writes the released game's version note titles to `public.json`, and home shows every note of its own that isn't there. So an update without a version note doesn't show, and rewording an old title makes it look new. What stays at home comes from `WT_HOME_ONLY.names`: change it together with the rest of `WT_HOME_ONLY`.

**The lock.** The home edition's pages show one empty field and load no scripts or data until the designer's word is typed; the browser remembers it. Only the word's fingerprint is in the code: never write the word in the repository. It is a light lock, since the code and link are public. `export.html` stays open so saves can always be rescued.

**Saves.** Both links share one browser storage. The public edition uses the plain names; at home `js/edition.js` puts `home:` in front of every localStorage key and database name, so nothing else has to know. The first time it opens, home copies what the main link has, and after that they are separate. A new IndexedDB database goes in `WT_HOME_DBS`. Offline copies are separate too (`COPIES` in `sw.js`), and so are the Home Screen apps.
