// 摘要生成器：batch-132~135.json -> digest-<batch>.txt
// 把 treeText 压缩为目录结构 + 文件名模板（数字折叠为 #），供审查 agent 阅读判定。
import fs from 'node:fs';
import path from 'node:path';

const BASE = path.resolve(import.meta.dirname, '..');
const BATCHES = [132, 133, 134, 135];
const MAX_PER_DIR = 14;      // 每目录最多展示的条目（子目录+文件模板）
const MAX_RES_CHARS = 3800;  // 每资源摘要字符上限

function digestTree(treeText) {
  const lines = String(treeText).split('\n').map((s) => s.replace(/[\r\s]+$/, '')).filter(Boolean);
  if (!lines.length) return { text: '(treeText 空)', dirsN: 0, filesN: 0 };
  const indents = lines.map((l) => l.match(/^ */)[0].length);
  const min = Math.min(...indents);
  const ded = lines.map((l) => l.replace(/^[\t ]+/, '')); // 树格式：根顶格、子行带缩进但重复完整路径，逐行去行首空白即可
  const rootFull = ded[0];
  const root = rootFull.replace(/\/+$/, '');
  const dirs = new Map(); // fullPath -> { files: [], subdirs: [] }
  const get = (p) => {
    let d = dirs.get(p);
    if (!d) { d = { files: [], subdirs: [] }; dirs.set(p, d); }
    return d;
  };
  get(root);
  let filesN = 0, weird = 0;
  const globalExt = {};
  for (let i = 1; i < ded.length; i++) {
    const L = ded[i];
    if (L === root) continue;
    let rel;
    if (L.startsWith(root + '/')) rel = L.slice(root.length + 1);
    else { weird++; continue; }
    const isDir = rel.endsWith('/');
    const clean = isDir ? rel.slice(0, -1) : rel;
    const segs = clean.split('/');
    const parent = segs.length > 1 ? root + '/' + segs.slice(0, -1).join('/') : root;
    const name = segs[segs.length - 1] + (isDir ? '/' : '');
    const pd = get(parent);
    if (isDir) pd.subdirs.push(name);
    else {
      pd.files.push(name);
      filesN++;
      const m = name.match(/(\.[A-Za-z0-9]{1,6})$/);
      const ext = m ? m[1].toLowerCase() : '(无扩展名)';
      globalExt[ext] = (globalExt[ext] || 0) + 1;
    }
  }
  const out = [];
  out.push(`ROOT: ${root}`);
  out.push(`ext: ${Object.entries(globalExt).map(([k, v]) => `${k}×${v}`).join(' ') || '(无文件)'}`);
  if (weird) out.push(`(有 ${weird} 行不在根目录下!)`);
  // DFS 打印
  let chars = 0;
  let cut = false;
  const emit = (s) => {
    if (cut) return;
    if (chars + s.length > MAX_RES_CHARS) { out.push('…(摘要截断)'); cut = true; return; }
    chars += s.length;
    out.push(s);
  };
  const tpl = (name) => name.replace(/\d+/g, '#');
  const walk = (dirPath, depth, relPrefix) => {
    if (cut) return;
    const d = dirs.get(dirPath);
    if (!d) return;
    const rel = dirPath === root ? '' : dirPath.slice(root.length + 1);
    if (dirPath !== root) {
      const direct = d.files.length, sub = d.subdirs.length;
      const exts = {};
      d.files.forEach((f) => { const m = f.match(/(\.[A-Za-z0-9]{1,6})$/); const e = m ? m[1].toLowerCase() : '(?)'; exts[e] = (exts[e] || 0) + 1; });
      emit(`${'  '.repeat(depth)}[D] ${rel}/ (文件${direct},子目录${sub})${Object.keys(exts).length ? ' ' + Object.entries(exts).map(([k, v]) => `${k}×${v}`).join(' ') : ''}`);
    }
    const entries = [];
    for (const s of d.subdirs) entries.push({ t: 'd', name: s });
    const groups = new Map(); // template -> {count, sample}
    for (const f of d.files) {
      const t = tpl(f);
      const g = groups.get(t);
      if (g) g.count++;
      else groups.set(t, { count: 1, sample: f });
    }
    for (const [t, g] of groups) entries.push({ t: 'f', name: g.count === 1 ? g.sample : `${t} ×${g.count}` });
    const shown = entries.slice(0, MAX_PER_DIR);
    for (const e of shown) {
      emit(`${'  '.repeat(depth)}  ${e.t === 'd' ? '子:' : 'f:'} ${e.name}`);
      if (e.t === 'd') walk(dirPath + '/' + e.name.slice(0, -1), depth + 1, relPrefix + e.name);
    }
    if (entries.length > MAX_PER_DIR) emit(`${'  '.repeat(depth)}  …另有 ${entries.length - MAX_PER_DIR} 项未列出`);
  };
  walk(root, 0, '');
  return { text: out.join('\n'), dirsN: dirs.size, filesN };
}

const report = [];
for (const n of BATCHES) {
  const j = JSON.parse(fs.readFileSync(path.join(BASE, 'batches', `batch-${n}.json`), 'utf8'));
  const parts = [`##### batch-${n} | ${j.resources.length} 条 #####`];
  j.resources.forEach((r, i) => {
    const gb = (r.totalSize / 1024 ** 3).toFixed(1);
    const head = [
      `=== #${i + 1} ${r.id} ===`,
      `title: ${r.title}`,
      `platform=${r.platform} linkStatus=${r.linkStatus} treeKind=${r.treeKind} realFileCount=${r.realFileCount} totalSize=${gb}GB truncated=${r.truncated} suspectProbe=${r.suspectProbe}`,
      `tmdbMeta: ${r.tmdbMeta ? JSON.stringify(r.tmdbMeta) : 'null'}`,
    ];
    const d = digestTree(r.treeText);
    parts.push([...head, `tree: 目录${d.dirsN} 文件${d.filesN}`, d.text].join('\n'));
  });
  const txt = parts.join('\n\n');
  fs.writeFileSync(path.join(import.meta.dirname, `digest-${n}.txt`), txt, 'utf-8');
  report.push(`batch-${n}: digest ${(txt.length / 1024).toFixed(1)}KB`);
}
console.log(report.join('\n'));
