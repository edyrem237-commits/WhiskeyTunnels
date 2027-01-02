// Seeded Zombie Waves XP/level averages for party sizes 1-4 after waves 3, 6 and 10.
// Uses the live game: one-shot kills through damage() (last-hit XP today; share XP after the change).
const { chromium } = require('playwright');
const { serve } = require('./devlab-browser');

const SEEDS = [3, 7, 11, 19, 29];
const SIZES = [1, 2, 3, 4];
const MARKS = [3, 6, 10];

(async () => {
  const { server, base } = await serve();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 900, height: 640 } });
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && window.WT_DEFAULTS, null, { timeout: 30000 });
  const rows = await page.evaluate(
    ({ seeds, sizes, marks }) => {
      const lifeXp = m => {
        let n = m.xp;
        for (let l = 1; l < m.level; l++) n += xpNeed(l);
        return n;
      };
      const snap = () => {
        const xp = party.map(lifeXp);
        const lv = party.map(m => m.level);
        const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
        return {
          avgXp: +mean(xp).toFixed(1),
          avgLv: +mean(lv).toFixed(2),
          xp,
          lv,
        };
      };
      const run = (size, seed) => {
        window.__game.paused = true;
        window.WT_DEV.load('waves-1', {
          party: Array(size).fill('knight').join(','),
          seed,
          level: 1,
        });
        window.__game.paused = true;
        godmode = false;
        const out = {};
        for (let w = 1; w <= 10; w++) {
          wave = w;
          wphase = 'fight';
          waveTotal = waveSize(w, party.length);
          resetWaveShare();
          tickWaveShare(20);
          const px = party[0].x + 1,
            py = party[0].y;
          for (let i = 0; i < waveTotal; i++) {
            ents.length = 0;
            spawnEnemy('zombie', px, py, waveHp(w));
            const z = ents[0];
            z.dummy = false;
            damage(z, z.hp * 50, party[i % party.length]);
          }
          payWaveClear();
          if (marks.includes(w)) out[w] = snap();
        }
        return out;
      };
      const table = {};
      for (const n of sizes) {
        table[n] = {};
        for (const w of marks) table[n][w] = { xp: [], lv: [] };
        for (const seed of seeds) {
          const r = run(n, seed);
          for (const w of marks) {
            table[n][w].xp.push(r[w].avgXp);
            table[n][w].lv.push(r[w].avgLv);
          }
        }
        for (const w of marks) {
          const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
          table[n][w] = {
            avgXp: +mean(table[n][w].xp).toFixed(1),
            avgLv: +mean(table[n][w].lv).toFixed(2),
            seeds: seeds.length,
          };
        }
      }
      return { table, share: LV.teamXpShare, levelsPerRound: WTI.levelsPerRound, clearLevels: WTI.clearLevels };
    },
    { seeds: SEEDS, sizes: SIZES, marks: MARKS }
  );
  console.log(JSON.stringify(rows, null, 2));
  await browser.close();
  server.close();
})().catch(e => {
  console.error(e);
  process.exit(1);
});
