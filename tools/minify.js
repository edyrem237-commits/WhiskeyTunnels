// Shrinks the game's scripts in a built site (tools/build-site.js), so that there is less to download and read at the
// start. The files in the repository stay as they are. The scripts share one global scope, and esbuild leaves top-level
// names alone when it shrinks a file on its own, so they still find each other.
// A build shrinks a source tree only if it has this file: the public edition changes with its next release.
const fs = require('fs');
const path = require('path');
const { transformSync } = require('esbuild');

/** Shrink every script under `dir`, except the libraries, which already are. */
function minifyScripts(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name !== 'vendor') minifyScripts(file);
    } else if (e.name.endsWith('.js'))
      fs.writeFileSync(
        file,
        transformSync(fs.readFileSync(file, 'utf8'), { minify: true, charset: 'utf8', legalComments: 'none' }).code
      );
  }
}
module.exports = { minifyScripts };
