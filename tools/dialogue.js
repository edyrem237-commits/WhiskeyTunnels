// The versions of every line of dialogue: what each scene said before, why it changed and what is true when it plays.
//   npm run dialogue                         scenes changed since their last version was written down
//   npm run dialogue -- record <slug> --title "..." --asked "..." --why "..." --context "..."
//                                            write those down as one change, in data/dialogue/<date>-<slug>.json
//                                            (again with the same slug: brings that file up to date)
//   npm run dialogue -- show <words>         every version of the scenes whose name or lines hold those words
// One file per piece of work, so two branches never edit the same one. npm run data fails on a change nobody recorded.
//   title    what the change was, in a few words
//   asked    who wanted it, in their words when there are any, or "Claude's own call"
//   why      what was wrong with the lines before, or why new ones were needed
//   context  what is true when these lines play: who is there, what has been seen, what nobody may mention yet
//   scenes   each scene changed: `was` its lines before, `now` a hash of its lines after (null: the scene is gone).
//            A scene may carry its own `why` and `context` where the shared ones don't say enough.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const ts = require('typescript');
const { root, loadData } = require('./load-data');

const FORMAT = 'whiskeytunnels-dialogue-change-v1';
const FIELDS = ['title', 'asked', 'why', 'context'];
const DIR = 'data/dialogue';
const LIST = DIR + '/files.txt'; // the browser can't list a folder
const dir = path.join(root, DIR);
const { WT_hash } = loadData();
const hash = lines => WT_hash(lines.join('\n'));

// ---------- every scene there is ----------
/** Scenes in data/story.json, keyed by their path there (list items by id): "events/dock_first/lines". */
function storyScenes(story, out = {}) {
  const plain = /^(residents\/.*\/talk|ventureTalk\/people\/.*\/talk(After)?|town\/newcomerTalk|quips\/speakers\/.*)$/;
  const walk = (o, at) => {
    const key = at.join('/');
    if (typeof o === 'string') {
      if (/^search\/.*\/hint$/.test(key)) out[key] = ['nun: ' + o];
      return;
    }
    if (!o || typeof o !== 'object' || key === 'ventureTalk/about') return;
    if (Array.isArray(o) && o.length) {
      if (o.every(l => typeof l?.text === 'string' && 'speaker' in l))
        return void (out[key] = o.map(l => l.speaker + ': ' + l.text));
      if (plain.test(key) && o.every(l => typeof l === 'string')) return void (out[key] = o.slice());
    }
    for (const [k, v] of Object.entries(o)) walk(v, at.concat(Array.isArray(o) && v?.id ? v.id : k));
  };
  for (const part of ['events', 'residents', 'town', 'ventureTalk', 'quips', 'search'])
    if (story[part]) walk(story[part], [part]);
  return out;
}
/** Files with lines written in code. Their scenes are keyed by the top-level name holding them: "code/CHURCH_LESSONS". */
const speaks = (file, text) =>
  !/^js\/(21-story|35-editmode)\.js$/.test(file) && /\b(openingLine|openDialogue)\(/.test(text);
function codeScenes(file, text, out = {}) {
  if (!speaks(file, text)) return out;
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  for (const st of sf.statements) {
    const name = ts.isFunctionDeclaration(st)
        ? st.name.text
        : ts.isVariableStatement(st) && st.declarationList.declarations[0].name.getText(),
      lines = [];
    const walk = n => {
      if (ts.isStringLiteralLike(n) || ts.isTemplateExpression(n)) {
        const t = ts.isTemplateExpression(n) ? n.getText().slice(1, -1) : n.text;
        // a sentence, not an id or a label
        if (/\s/.test(t) && /^[\p{Lu}…“.]/u.test(t) && /[.?!…”]$/.test(t)) lines.push(t);
      }
      ts.forEachChild(n, walk);
    };
    walk(st);
    if (name && lines.length) out['code/' + name] = lines;
  }
  return out;
}
/** Every scene in the working copy, or in a commit. */
function scenesAt(commit) {
  const git = (...a) =>
    execFileSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
  const read = f => (commit ? git('show', commit + ':' + f) : fs.readFileSync(path.join(root, f), 'utf8'));
  // in a commit, ask git which files speak: reading all of them one by one is slow
  const files = commit
    ? git('grep', '-lE', '(openingLine|openDialogue)\\(', commit, '--', 'js/*.js')
        .trim()
        .split('\n')
        .map(f => f.slice(f.indexOf(':') + 1))
    : fs.readdirSync(path.join(root, 'js')).map(f => 'js/' + f);
  const out = storyScenes(JSON.parse(read('data/story.json')));
  for (const f of files) if (f.endsWith('.js')) codeScenes(f, read(f), out);
  return out;
}
function codeScenesIn(from) {
  const out = {},
    jsDir = path.join(from, 'js');
  for (const f of fs.readdirSync(jsDir).sort())
    if (f.endsWith('.js')) codeScenes('js/' + f, fs.readFileSync(path.join(jsDir, f), 'utf8'), out);
  return out;
}

// ---------- the changes written down ----------
const readChange = f => ({ file: f, ...JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) });
/** Every change, oldest first. */
const changes = () =>
  (fs.existsSync(dir) ? fs.readdirSync(dir) : [])
    .filter(f => f.endsWith('.json'))
    .map(readChange)
    .sort((a, b) => a.at.localeCompare(b.at) || a.file.localeCompare(b.file));
/** Each scene's versions, oldest first: { change, was, now, why, context }. */
function versions(list = changes()) {
  const out = {};
  for (const change of list)
    for (const [key, s] of Object.entries(change.scenes))
      (out[key] ||= []).push({ change, why: change.why, context: change.context, ...s });
  return out;
}
/** Scenes whose lines are not those of their last version. */
function unrecorded(now = scenesAt(), all = versions()) {
  const last = key => all[key]?.at(-1).now ?? null;
  return [...new Set([...Object.keys(now), ...Object.keys(all)])].filter(
    key => last(key) !== (now[key] ? hash(now[key]) : null)
  );
}
/** What is wrong with the records, in the form tools/check-data.js prints. */
function checkDialogue() {
  const out = [],
    error = (at, msg) => out.push({ level: 'error', path: at, msg }),
    list = changes();
  for (const c of list) {
    if (c.format !== FORMAT || !c.scenes || Number.isNaN(Date.parse(c.at)))
      error(DIR + '/' + c.file, 'not a change file');
    for (const f of FIELDS) if (!String(c[f] || '').trim()) error(DIR + '/' + c.file, 'no "' + f + '"');
  }
  const listed = fs.existsSync(path.join(root, LIST))
    ? fs.readFileSync(path.join(root, LIST), 'utf8').split('\n').filter(Boolean)
    : [];
  if (
    listed.sort().join() !==
    list
      .map(c => c.file)
      .sort()
      .join()
  )
    error(LIST, 'is out of date: run "npm run dialogue -- list"');
  const missing = unrecorded();
  for (const key of missing.slice(0, 10)) error('dialogue ' + key, 'changed, but why was not written down');
  if (missing.length)
    error(
      'dialogue',
      missing.length + ' scene(s) to write down: npm run dialogue -- record <slug> (tools/dialogue.js)'
    );
  return out;
}

// ---------- writing one down ----------
const writeList = () =>
  fs.writeFileSync(
    path.join(root, LIST),
    fs
      .readdirSync(dir)
      .filter(f => f.endsWith('.json'))
      .sort()
      .join('\n') + '\n'
  );
/** The last recorded lines of these scenes, found in the newest commits that touched the story: { key: lines }. */
function linesBefore(keys, all) {
  const out = {},
    want = keys.filter(k => all[k]?.at(-1).now);
  let commits = [];
  try {
    const args = ['rev-list', '-40', 'HEAD', '--', 'data/story.json', 'js'];
    commits = execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      .split('\n')
      .filter(Boolean);
  } catch (e) {
    // not a git copy: the old words are left out
  }
  for (const commit of commits) {
    const left = want.filter(k => !out[k]);
    if (!left.length) break;
    const then = scenesAt(commit);
    for (const k of left) if (then[k] && hash(then[k]) === all[k].at(-1).now) out[k] = then[k];
  }
  for (const k of want) if (!out[k]) console.log('the old words of ' + k + ' were not found');
  return out;
}
/**
 * Write every unrecorded scene into one change file. Returns its name, or null when there was nothing to write.
 * `before` is every scene as it was; without it, git knows.
 */
function record(slug, fields = {}, before = null) {
  const at = new Date().toISOString().slice(0, 16) + 'Z';
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug || '')) throw new Error('the slug is lower-case words with dashes');
  fs.mkdirSync(dir, { recursive: true });
  const list = changes(),
    old = list.find(c => c.file.slice(11) === slug + '.json'),
    now = scenesAt(),
    keys = unrecorded(now),
    file = old ? old.file : at.slice(0, 10) + '-' + slug + '.json';
  if (!keys.length && !old) return null;
  const c = { format: FORMAT, title: '', at, asked: '', why: '', context: '', scenes: {}, ...old };
  delete c.file;
  for (const f of FIELDS) if (fields[f]) c[f] = fields[f];
  if (keys.length) c.at = at; // the newest words win
  before ||= linesBefore(keys, versions(list));
  for (const key of keys) {
    const s = c.scenes[key] || (before[key] ? { was: before[key] } : {});
    c.scenes[key] = { ...s, now: now[key] ? hash(now[key]) : null };
  }
  fs.writeFileSync(path.join(dir, file), JSON.stringify(c, null, 2) + '\n');
  try {
    execFileSync(process.execPath, [require.resolve('prettier/bin/prettier.cjs'), '--write', path.join(dir, file)], {
      cwd: root,
      stdio: 'ignore',
    });
  } catch (e) {
    console.log('could not run Prettier (npm ci first?); run npm run fix before committing');
  }
  writeList();
  return file;
}

function show(words) {
  const now = scenesAt(),
    all = versions(),
    need = words.toLowerCase().split(/\s+/);
  const hits = Object.keys(now).filter(k => {
    const text = (k + ' ' + now[k].join(' ')).toLowerCase();
    return need.every(w => text.includes(w));
  });
  for (const key of hits.slice(0, 12)) {
    const list = all[key] || [];
    console.log('\n=== ' + key);
    list.forEach((v, i) => {
      const said = i + 1 < list.length ? list[i + 1].was : now[key];
      console.log('\nVersion ' + (i + 1) + ', ' + v.change.at.slice(0, 10) + ': ' + v.change.title);
      console.log('  asked:   ' + v.change.asked + '\n  why:     ' + v.why + '\n  context: ' + v.context);
      for (const l of said || ['(not kept)']) console.log('    ' + l);
    });
  }
  console.log('\n' + hits.length + ' scene(s)' + (hits.length > 12 ? ', the first 12 shown: add words' : ''));
}

module.exports = {
  scenesAt,
  codeScenesIn,
  changes,
  versions,
  unrecorded,
  checkDialogue,
  record,
  writeList,
  hash,
  FORMAT,
  dir,
};

if (require.main === module) {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === 'show') show(rest.join(' '));
  else if (cmd === 'list') writeList();
  else if (cmd === 'record') {
    const fields = {};
    for (let i = 1; i < rest.length; i += 2) {
      const f = rest[i].replace(/^--/, '');
      if (!FIELDS.includes(f)) throw new Error('unknown option ' + rest[i]);
      fields[f] = rest[i + 1];
    }
    const file = record(rest[0], fields);
    if (!file) console.log('nothing to write down: every scene is as last recorded');
    else {
      const c = readChange(file),
        empty = FIELDS.filter(f => !c[f]);
      console.log(DIR + '/' + file + ': ' + Object.keys(c.scenes).length + ' scene(s)');
      if (empty.length) console.log('still to fill in: ' + empty.join(', '));
    }
  } else {
    const now = scenesAt(),
      keys = unrecorded(now);
    for (const key of keys) console.log(key + '\n    ' + (now[key] || ['(gone)']).join('\n    '));
    console.log(keys.length + ' of ' + Object.keys(now).length + ' scenes changed and not written down');
  }
}
