// Validate all .scss files in file-manager
const fs = require('fs');
const path = require('path');
const sass = require('Z:/frontAndBehind/frontApps/apps/file-manager/node_modules/sass');

const ROOT = 'Z:/frontAndBehind/frontApps/apps/file-manager/src';

function walk(dir) {
  const result = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) result.push(...walk(p));
    else if (e.isFile() && (e.name.endsWith('.scss') || e.name.endsWith('.css'))) result.push(p);
    else if (e.isFile() && e.name.endsWith('.vue')) {
      const c = fs.readFileSync(p, 'utf-8');
      const matches = [...c.matchAll(/<style[^>]*lang=["']scss["'][^>]*>([\s\S]*?)<\/style>/g)];
      matches.forEach((m, i) => result.push({ path: p, scss: m[1], idx: i }));
    }
  }
  return result;
}

const files = walk(ROOT);
let ok = 0, err = 0;
for (const f of files) {
  const content = typeof f === 'string' ? fs.readFileSync(f, 'utf-8') : f.scss;
  const pathName = typeof f === 'string' ? f : `${f.path}#${f.idx}`;
  try {
    sass.compileString(content, { loadPaths: [ROOT + '/styles', ROOT] });
    ok++;
  } catch (e) {
    err++;
    console.log(`ERROR ${pathName}: ${e.message.split('\n')[0]}`);
  }
}
console.log(`\n=== ${ok} ok / ${err} errors / ${files.length} total ===`);