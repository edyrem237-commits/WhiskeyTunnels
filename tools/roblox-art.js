// Exports the sprites of the Roblox horde test from the game's own art code into roblox/horde-test/src/shared/ArtData.luau:
//   node tools/roblox-art.js
// Playwright is needed: npm i --no-save playwright
//
// One sheet of equal cells, every figure standing on the same point of its cell. Pixels are palette numbers in runs
// (colour, length), as base64, so the test needs no image uploaded to Roblox. roblox/horde-test/src/shared/Art.luau reads it.
const fs = require('fs');
const path = require('path');
const { open } = require('./devlab-browser.js');

const OUT = path.join(__dirname, '../roblox/horde-test/src/shared/ArtData.luau');
const COLOURS = 120;

(async () => {
  const lab = await open();
  const sheet = await lab.page.evaluate(async () => {
    const CELL = { w: 88, h: 96, x: 44, feet: 86 };
    const strides = [0, 2, 4, 6];
    const colour = WT_DEFAULTS.enemies.zombie.color;
    const canvas = document.createElement('canvas');
    canvas.width = CELL.w * strides.length * 2;
    canvas.height = CELL.h * 5;
    const pen = canvas.getContext('2d');
    // rows: clothes 1 front, clothes 1 back, clothes 2 front, clothes 2 back; columns: four strides facing right, four facing left
    for (let row = 0; row < 4; row++)
      for (let col = 0; col < strides.length * 2; col++) {
        const f = FoeArt.frame('zombie', colour, row % 2 === 1, 'walk', strides[col % 4], '', row >> 1, col >= 4);
        pen.drawImage(f.image, col * CELL.w + CELL.x - f.ox, row * CELL.h + CELL.feet - f.oy);
      }
    // last row: the knight, facing right in every column of the first half and left in the second
    const art = new Image();
    art.src = 'art/characters/knight.webp';
    await art.decode();
    const part = art.width / 4, // four figures side by side; the last one is turned a little to the right
      tall = 84,
      wide = (part / art.height) * tall;
    pen.imageSmoothingQuality = 'high';
    for (let col = 0; col < strides.length * 2; col++) {
      pen.save();
      pen.translate(col * CELL.w + CELL.x, 4 * CELL.h + CELL.feet);
      if (col >= 4) pen.scale(-1, 1);
      pen.beginPath();
      pen.rect(-CELL.x, -CELL.feet, CELL.w, CELL.h);
      pen.clip();
      pen.drawImage(art, part * 3, 0, part, art.height, -wide / 2, -tall, wide, tall);
      pen.restore();
    }
    const px = pen.getImageData(0, 0, canvas.width, canvas.height).data;
    return { w: canvas.width, h: canvas.height, cell: CELL, px: Array.from(px), png: canvas.toDataURL('image/png') };
  });
  await lab.close();

  // the most common colours, coarsely rounded, become the palette; every other one takes its nearest
  const near = v => Math.min(255, Math.round(v / 12) * 12);
  const alphaOf = a => (a < 40 ? 0 : a < 180 ? 102 : 255);
  const tally = new Map();
  const seen = [];
  for (let i = 0; i < sheet.px.length; i += 4) {
    const a = alphaOf(sheet.px[i + 3]);
    const key = a ? [near(sheet.px[i]), near(sheet.px[i + 1]), near(sheet.px[i + 2]), a].join() : '0,0,0,0';
    seen.push(key);
    tally.set(key, (tally.get(key) || 0) + 1);
  }
  const palette = [...tally].sort((a, b) => b[1] - a[1]).slice(0, COLOURS).map(e => e[0].split(',').map(Number)); // prettier-ignore
  const nearest = new Map();
  const indexOf = key => {
    if (!nearest.has(key)) {
      const c = key.split(',').map(Number);
      const off = palette.map(p => p.reduce((sum, v, k) => sum + (v - c[k]) ** 2 * (k === 3 ? 9 : 1), 0));
      nearest.set(key, off.indexOf(Math.min(...off)));
    }
    return nearest.get(key);
  };
  const runs = [];
  for (const key of seen) {
    const c = indexOf(key);
    if (runs.length && runs.at(-2) === c && runs.at(-1) < 255) runs[runs.length - 1]++;
    else runs.push(c, 1);
  }
  const lines = Buffer.from(runs)
    .toString('base64')
    .match(/.{1,4000}/g);
  const { w, h, cell } = sheet;
  fs.writeFileSync(
    OUT,
    `--!strict
-- Written by tools/roblox-art.js from the game's own art. Don't edit by hand.
return {
	width = ${w},
	height = ${h},
	cellWidth = ${cell.w},
	cellHeight = ${cell.h},
	-- where the feet stand inside a cell
	feetX = ${cell.x},
	feetY = ${cell.feet},
	-- red, green, blue, alpha of each colour
	palette = { ${palette.flat().join(', ')} },
	runs = table.concat({
${lines.map(l => `\t\t"${l}",`).join('\n')}
	}),
}
`
  );
  if (process.argv[2]) fs.writeFileSync(process.argv[2], Buffer.from(sheet.png.split(',')[1], 'base64'));
  console.log(
    `${path.relative(process.cwd(), OUT)}: ${w}x${h}, ${palette.length} colours, ${Math.round(fs.statSync(OUT).size / 1024)} KB`
  );
})();
