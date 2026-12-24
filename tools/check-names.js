// Finds two scripts on one page declaring the same top-level name: npm run names
// The scripts share one global scope, so the later one silently replaces the earlier function or var.
const fs = require('fs');
const path = require('path');
const ts = require('typescript');

const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
let failed = 0;

for (const page of fs.readdirSync(root).filter(f => f.endsWith('.html'))) {
  const html = read(page);
  const listed = [...html.matchAll(/WT_boot\(\[([\s\S]*?)\]/g)].flatMap(m => [...m[1].matchAll(/'([^']+\.js)'/g)]);
  const tagged = [...html.matchAll(/<script src="([^"?]+\.js)/g)];
  const seen = new Map();
  for (const file of new Set([...tagged, ...listed].map(m => m[1]))) {
    for (const st of ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true).statements) {
      let names = [];
      if (ts.isFunctionDeclaration(st) || ts.isClassDeclaration(st)) names = [st.name.text];
      else if (ts.isVariableStatement(st))
        names = st.declarationList.declarations.filter(d => ts.isIdentifier(d.name)).map(d => d.name.text);
      for (const name of names) {
        if (seen.has(name)) {
          console.error(`${page}: "${name}" is declared in both ${seen.get(name)} and ${file}`);
          failed++;
        } else seen.set(name, file);
      }
    }
  }
}
if (failed) process.exit(1);
console.log('names: no clashes');
