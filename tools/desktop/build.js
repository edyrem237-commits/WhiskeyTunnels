// Builds WhiskeyTunnels.exe (a portable Windows program, nothing to install):
//   cd tools/desktop && npm ci && npm run dist
// The result is written to tools/desktop/dist/. Works on Windows and Linux.
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const repo = path.join(__dirname, '..', '..'),
  game = path.join(__dirname, 'game');
const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo }).toString().slice(0, 8);

fs.rmSync(game, { recursive: true, force: true });
fs.mkdirSync(game);
for (const name of [
  'index.html',
  'editor.html',
  'creator.html',
  'export.html',
  'art',
  'css',
  'data',
  'js',
  'sounds',
  'ui',
])
  fs.cpSync(path.join(repo, name), path.join(game, name), { recursive: true });
// the same build stamp the Pages deploy applies
for (const name of ['index.html', 'editor.html', 'creator.html', 'js/boot.js']) {
  const file = path.join(game, name);
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replaceAll('__BUILD__', commit));
}
execFileSync(process.execPath, [require.resolve('electron-builder/cli.js'), '--win', '--x64', '--publish', 'never'], {
  cwd: __dirname,
  stdio: 'inherit',
});
