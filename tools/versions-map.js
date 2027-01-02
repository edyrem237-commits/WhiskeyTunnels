// Walks main's history of js/17-menu.js and writes versions.json.
// Milestones: every Beta that is a multiple of 50, up to the public edition
// (release.json), plus that public build itself. Home-only notes are omitted
// so the Windows launcher never lists a version that is not public yet.
//   node tools/versions-map.js [--out versions.json]
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const MENU = 'js/17-menu.js';
const STEP = 50;

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 }).trim();
}

function repoSlug(cwd) {
  try {
    const url = git(cwd, 'remote', 'get-url', 'origin');
    const m = url.match(/github\.com[:/]([^/]+)\/([^/.]+)/i);
    if (m) return m[1] + '/' + m[2];
  } catch {}
  return 'edyrem237-commits/WhiskeyTunnels';
}

/** @param {string} code */
function parseNotes(code) {
  const start = code.search(/const versionNotes\s*=\s*\[/);
  if (start < 0) return null;
  const i = code.indexOf('[', start);
  let depth = 0,
    inStr = false,
    quote = '',
    esc = false;
  for (let j = i; j < code.length; j++) {
    const ch = code[j];
    if (inStr) {
      if (esc) {
        esc = false;
        continue;
      }
      if (ch === '\\') {
        esc = true;
        continue;
      }
      if (ch === quote) inStr = false;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      inStr = true;
      quote = ch;
      continue;
    }
    if (ch === '[') depth++;
    else if (ch === ']') {
      depth--;
      if (depth === 0) {
        try {
          return vm.runInNewContext(code.slice(i, j + 1), {}, { timeout: 1000 });
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function notesAt(cwd, sha) {
  let code;
  try {
    code = git(cwd, 'show', sha + ':' + MENU);
  } catch {
    return null;
  }
  return parseNotes(code);
}

function day(iso) {
  return (iso || '').slice(0, 10);
}

function titleOf(notes, beta) {
  const row = notes && notes[beta - 1];
  return row && row[0] ? String(row[0]) : '';
}

function buildMap(cwd) {
  const publicSha = JSON.parse(fs.readFileSync(path.join(cwd, 'release.json'), 'utf8')).public;
  if (!publicSha) throw new Error('release.json has no public SHA');
  const publicNotes = notesAt(cwd, publicSha);
  if (!publicNotes || !publicNotes.length) throw new Error('public commit has no versionNotes: ' + publicSha);
  const publicBeta = publicNotes.length;
  const publicDate = git(cwd, 'show', '-s', '--format=%cI', publicSha);

  const lines = git(cwd, 'log', '--reverse', '--format=%H %cI', '--', MENU).split('\n').filter(Boolean);
  const commits = lines.map(line => {
    const sha = line.slice(0, 40);
    return { sha, date: line.slice(41) };
  });
  if (!commits.length) throw new Error('no history for ' + MENU);

  const cache = new Map();
  const countOf = sha => {
    if (cache.has(sha)) return cache.get(sha);
    const notes = notesAt(cwd, sha);
    const n = notes ? notes.length : 0;
    cache.set(sha, n);
    return n;
  };

  const firstAtLeast = n => {
    let lo = 0,
      hi = commits.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (countOf(commits[mid].sha) >= n) hi = mid;
      else lo = mid + 1;
    }
    return lo < commits.length && countOf(commits[lo].sha) >= n ? commits[lo] : null;
  };

  const versions = [];
  const seen = new Set();
  const push = (beta, sha, date, title, isPublic) => {
    if (seen.has(sha) && !isPublic) return;
    if (seen.has(sha) && isPublic) {
      const prev = versions.find(v => v.sha === sha);
      if (prev) prev.public = true;
      return;
    }
    seen.add(sha);
    const row = { beta, sha, date: day(date), title };
    if (isPublic) row.public = true;
    versions.push(row);
  };

  for (let n = STEP; n <= publicBeta; n += STEP) {
    const hit = firstAtLeast(n);
    if (!hit) continue;
    const notes = notesAt(cwd, hit.sha);
    push(n, hit.sha, hit.date, titleOf(notes, n), n === publicBeta && hit.sha === publicSha);
  }
  push(publicBeta, publicSha, publicDate, titleOf(publicNotes, publicBeta), true);

  const slug = repoSlug(cwd);
  return {
    source: 'tools/versions-map.js',
    repo: slug,
    versionsUrl: 'https://' + slug.split('/')[0] + '.github.io/' + slug.split('/')[1] + '/versions.json',
    public: { sha: publicSha, beta: publicBeta, date: day(publicDate), title: titleOf(publicNotes, publicBeta) },
    versions,
  };
}

function writeMap(cwd, outFile) {
  const map = buildMap(cwd);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, JSON.stringify(map, null, 2) + '\n');
  return map;
}

module.exports = { buildMap, parseNotes, notesAt, writeMap, STEP };
if (require.main === module) {
  const args = process.argv.slice(2);
  const at = args.indexOf('--out');
  const out = path.resolve(at >= 0 ? args[at + 1] : path.join(root, 'versions.json'));
  const map = writeMap(root, out);
  const ui = path.join(root, 'tools', 'launcher', 'ui', 'versions.json');
  if (path.resolve(out) !== path.resolve(ui)) {
    fs.mkdirSync(path.dirname(ui), { recursive: true });
    fs.copyFileSync(out, ui);
  }
  console.log(
    'wrote ' +
      out +
      ' (' +
      map.versions.length +
      ' milestones, public Beta ' +
      map.public.beta +
      ', ' +
      map.public.sha.slice(0, 8) +
      ')'
  );
}
