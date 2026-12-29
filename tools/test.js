// Runs the game's tests in parts, several at a time, and prints only what failed.
//   npm test                       everything
//   npm test -- campaign editor    only the parts whose name contains one of these words
//   npm test -- --failed           only the parts that failed last time
//   npm test -- --list             the names of the parts
//   npm test -- wave --verbose     every check as it runs
//   --jobs <n>                     how many at a time (default: one per processor core, at most 4)
// The full output of every part is kept in the OS temp folder whiskeytunnels-test/<part>.log.
// Parts: tools/smoke/*.js (a feature each, played in the page), tools/test-matrix.js (game rules, in shards),
// tools/test-devlab.js (every scene and tool of the Dev lab, in shards) and one per playthrough in js/59-devplays.js.
// A new smoke part is a new file in tools/smoke that exports async ({ browser, base, check, watch, ... }) => {}.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const root = path.join(__dirname, '..');
const logs = path.join(os.tmpdir(), 'whiskeytunnels-test');
const lastFile = path.join(logs, 'failed.json');
const SHARDS = { matrix: 3, devlab: 3 };

function parts() {
  const plays = [...fs.readFileSync(path.join(root, 'js/59-devplays.js'), 'utf8').matchAll(/^ {2}'?([\w-]+)'?: \{$/gm)];
  return [
    ...fs
      .readdirSync(path.join(__dirname, 'smoke'))
      .filter(f => f.endsWith('.js'))
      .map(f => 'smoke/' + f.slice(0, -3)),
    ...plays.map(m => 'play/' + m[1]),
    ...Object.entries(SHARDS).flatMap(([name, n]) => Array.from({ length: n }, (_, i) => `${name}/${i + 1}of${n}`)),
    'roblox-parity',
  ];
}
/** Slowest first (by last time's clock), so the last part to finish isn't one that started late. */
function ordered(list) {
  const size = name => {
    try {
      return Number(/took ([\d.]+)/.exec(fs.readFileSync(logOf(name), 'utf8').slice(-40))[1]);
    } catch {
      return name === 'smoke/campaign' ? 1e3 : 1e2;
    }
  };
  return list
    .map(name => ({ name, t: size(name) }))
    .sort((a, b) => b.t - a.t)
    .map(o => o.name);
}
const logOf = name => path.join(logs, name.replace(/\//g, '-') + '.log');

function command(name) {
  if (name === 'roblox-parity') return ['roblox-parity.js'];
  const [kind, rest] = name.split('/');
  if (kind === 'smoke') return ['smoke-part.js', rest];
  if (kind === 'play') return ['test-plays.js', rest];
  return [`test-${kind}.js`, '--shard', rest.replace('of', '/')];
}
function run(name, verbose) {
  return new Promise(done => {
    const from = Date.now(),
      [file, ...args] = command(name),
      child = spawn(process.execPath, [path.join(__dirname, file), ...args], { cwd: root });
    let out = '';
    const take = d => {
      out += d;
      if (verbose) process.stdout.write(d);
    };
    child.stdout.on('data', take);
    child.stderr.on('data', take);
    child.on('close', code => {
      const seconds = (Date.now() - from) / 1000;
      fs.writeFileSync(logOf(name), out + '\ntook ' + seconds.toFixed(1) + ' s\n');
      done({ name, code, out, seconds });
    });
  });
}

(async () => {
  const args = process.argv.slice(2),
    flag = f => args.includes(f) && !!args.splice(args.indexOf(f), 1),
    all = parts(),
    list = flag('--list'),
    verbose = flag('--verbose'),
    failed = flag('--failed');
  let jobs = Math.min(4, os.availableParallelism());
  const j = args.indexOf('--jobs');
  if (j >= 0) jobs = Math.max(1, Number(args.splice(j, 2)[1]) || 1);
  if (list) return console.log(all.join('\n'));
  fs.mkdirSync(logs, { recursive: true });
  let want = args.length ? all.filter(n => args.some(a => n.includes(a))) : all;
  if (failed) {
    const last = fs.existsSync(lastFile) ? JSON.parse(fs.readFileSync(lastFile, 'utf8')) : [];
    want = want.filter(n => last.includes(n));
    if (!want.length) return console.log('nothing failed last time');
  }
  if (!want.length) throw new Error('no part matches ' + args.join(' ') + '. There is:\n' + all.join('\n'));
  const from = Date.now(),
    queue = ordered(want),
    results = [];
  await Promise.all(
    Array.from({ length: Math.min(jobs, queue.length) }, async () => {
      while (queue.length) {
        const r = await run(queue.shift(), verbose);
        results.push(r);
        if (!r.code) continue;
        const out = r.out.trim().split('\n'),
          lines = r.name.startsWith('play/')
            ? out.slice(-14, -1)
            : [...new Set(out.filter(l => /^\s*FAIL|Error:/.test(l)))];
        console.log(`\nFAIL ${r.name} (${r.seconds.toFixed(0)} s, all of it in ${logOf(r.name)})`);
        console.log((lines.length ? lines : out.slice(-12)).slice(0, 13).map(l => '  ' + l.trim().slice(0, 400)).join('\n')); // prettier-ignore
      }
    })
  );
  const bad = results.filter(r => r.code).map(r => r.name),
    checks = results.reduce((n, r) => n + (Number((/checks: (\d+)/.exec(r.out) || [])[1]) || 0), 0),
    // parts that failed before and weren't run now are still to be fixed
    before = fs.existsSync(lastFile) ? JSON.parse(fs.readFileSync(lastFile, 'utf8')) : [];
  fs.writeFileSync(lastFile, JSON.stringify([...before.filter(n => !want.includes(n) && all.includes(n)), ...bad]));
  console.log(
    (bad.length ? `\n${bad.length} of ${want.length} parts failed. Again with: npm test -- --failed` : `${want.length} parts passed`) + // prettier-ignore
      `, ${checks} checks, ${Math.round((Date.now() - from) / 1000)} s`
  );
  process.exit(bad.length ? 1 : 0);
})().catch(e => {
  console.error(e.message || e);
  process.exit(1);
});
