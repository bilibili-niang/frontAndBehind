const fs = require('fs');
const [input, output] = process.argv.slice(2);
const j = JSON.parse(fs.readFileSync(input, 'utf8'));
const out = [];
out.push('BATCH ' + j.batchId + ' resources=' + j.resources.length);
for (const r of j.resources) {
  out.push('===');
  out.push('id: ' + r.id);
  out.push('title: ' + r.title);
  out.push('kind: ' + r.treeKind + ' | fileCount: ' + r.realFileCount + ' | truncated: ' + r.truncated + ' | size: ' + r.totalSize + ' | link: ' + r.linkStatus + ' | suspectProbe: ' + r.suspectProbe);
  out.push('tmdb: ' + JSON.stringify(r.tmdbMeta));
  if (r.treeText) {
    const lines = r.treeText.split('\n');
    const shapes = new Map();
    for (const ln of lines) {
      const t = ln.replace(/^[\s]+/, '').replace(/[\s]+$/, '');
      const shape = t.replace(/[0-9]+/g, '#');
      if (!shapes.has(shape)) shapes.set(shape, { first: t, count: 0 });
      shapes.get(shape).count++;
    }
    out.push('treeLines: ' + lines.length + ' unique: ' + shapes.size);
    for (const [, info] of shapes) out.push((info.count > 1 ? '[x' + info.count + '] ' : '') + info.first);
  } else {
    out.push('treeText: null');
  }
}
fs.writeFileSync(output, out.join('\n'), 'utf8');
console.log('OK ' + j.batchId);
