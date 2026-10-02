// 产物合成器：node generate.mjs <batchId，如 132>
// 读取 ../batches/batch-<id>.json 与 ./decisions-<id>.json，
// 把判定中的路径锚点（@ROOT / p:前缀 / 根相对路径）解析为 treeText 原样行（去行首缩进），
// 写出 ../identified/batch-<id>.review.json，并做覆盖与锚点命中校验。
import fs from 'node:fs';
import path from 'node:path';

const batchId = process.argv[2];
if (!batchId) { console.error('用法: node generate.mjs <batchId>'); process.exit(1); }
const BASE = path.resolve(import.meta.dirname, '..');
const batch = JSON.parse(fs.readFileSync(path.join(BASE, 'batches', `batch-${batchId}.json`), 'utf8'));
const decisions = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, `decisions-${batchId}.json`), 'utf8'));
const decById = new Map(decisions.decisions.map((d) => [d.id, d]));

const norm = (s) => s.replace(/\/+$/, '');
const dedentLines = (treeText) => String(treeText).split('\n').map((l) => l.replace(/[\r\s]+$/, '').replace(/^[\t ]+/, '')).filter((l) => l.length);

function resolvePath(r, anchor) {
  const lines = dedentLines(r.treeText);
  const rootFull = lines[0] || '';
  const root = norm(rootFull);
  if (anchor === '@ROOT') return rootFull;
  if (anchor.startsWith('p:')) {
    const rest = anchor.slice(2);
    const hit = lines.slice(1).find((l) => l.includes(rest));
    if (!hit) throw new Error(`[${r.id}] 前缀锚点未命中: ${anchor}`);
    return hit;
  }
  const target = norm(root + '/' + anchor);
  const hit = lines.slice(1).find((l) => norm(l) === target);
  if (!hit) throw new Error(`[${r.id}] 精确锚点未命中: ${anchor}`);
  return hit;
}

function rootName(r) {
  return norm(dedentLines(r.treeText)[0] || '').trim();
}

const results = [];
const missing = [];
for (const r of batch.resources) {
  const d = decById.get(r.id);
  if (!d) { missing.push(r.id); continue; }
  const works = (d.works || []).map((w) => {
    const paths = (w.p || []).map((a) => resolvePath(r, a));
    let title;
    if (w.t === '@ROOT') title = rootName(r);
    else if (w.t.startsWith('@FILE:')) title = resolvePath(r, w.t.slice(6)).split('/').pop();
    else title = w.t;
    return {
      title,
      kind: w.k,
      seasonNumber: Number.isFinite(w.s) && w.s >= 1 ? Math.floor(w.s) : 0,
      confidence: w.c,
      paths,
    };
  });
  results.push({
    shareId: r.id,
    review: {
      kind: d.kind,
      match: 'not_applicable',
      matchConfidence: 0,
      matchEvidence: [],
      suggestedTitle: null,
      legal: d.legal,
      legalConfidence: d.lc,
      legalCategory: d.lcat ?? null,
      legalEvidence: (d.le || []).map((a) => resolvePath(r, a)),
    },
    works,
    suspectTree: d.suspect ?? null,
  });
}
if (missing.length) { console.error(`缺少判定的资源: ${missing.join(', ')}`); process.exit(1); }
const dup = results.map((x) => x.shareId).find((v, i, a) => a.indexOf(v) !== i);
if (dup) { console.error(`shareId 重复: ${dup}`); process.exit(1); }

const out = { batchId: batch.batchId, results };
const outPath = path.join(BASE, 'identified', `batch-${batchId}.review.json`);
fs.writeFileSync(outPath, JSON.stringify(out, null, 1), 'utf-8');

// 统计
const dist = (arr) => arr.reduce((m, v) => ((m[v] = (m[v] || 0) + 1), m), {});
const md = dist(results.map((x) => x.review.match));
const ld = dist(results.map((x) => x.review.legal));
const kd = dist(results.map((x) => x.review.kind));
const worksN = results.reduce((s, x) => s + x.works.length, 0);
const suspectN = results.filter((x) => x.suspectTree).length;
console.log(
  `batch-${batchId}: ${results.length}条 | match ${JSON.stringify(md)} | legal ${JSON.stringify(ld)} | works共${worksN}项 | 疑树${suspectN}条 | kind ${JSON.stringify(kd)}`,
);
console.log(`已写出 ${outPath}`);
