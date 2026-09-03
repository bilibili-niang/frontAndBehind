// 校验 category-mapping.json 覆盖率：每个 scan-result.json 中的文件都必须出现在映射里
const fs = require('fs');
const path = require('path');

const scan = JSON.parse(fs.readFileSync(path.join(__dirname, 'scan-result.json'), 'utf-8'));
const map = JSON.parse(fs.readFileSync(path.join(__dirname, 'category-mapping.json'), 'utf-8'));

const mapped = new Set();
for (const files of Object.values(map)) {
  for (const f of files) mapped.add(f);
}

const scanTop = scan.filter(e => e.depth === 0);
// depth 0 的文件夹按整体处理（其内容随文件夹移动）
const scanFiles = scan.filter(e => e.type === 'file' && e.depth === 0).map(e => e.name);
const scanFolders = scan.filter(e => e.type === 'folder' && e.depth === 0).map(e => e.name);

const missing = [...scanFiles, ...scanFolders].filter(n => !mapped.has(n));

// 映射里写了但磁盘上不存在的（笔误）
const diskNames = new Set([...scanFiles, ...scanFolders]);
const extra = [...mapped].filter(n => !diskNames.has(n));

// 检查重复归属（同一文件出现在两个目录）
const seen = new Map();
const dup = [];
for (const [dir, files] of Object.entries(map)) {
  for (const f of files) {
    if (seen.has(f)) dup.push(`${f} -> ${seen.get(f)} & ${dir}`);
    else seen.set(f, dir);
  }
}

// 排除 _tmp 空目录的干扰
const cleanDirs = Object.entries(map).filter(([d, files]) => files.length > 0 || !d.includes('_tmp'));

console.log(`磁盘顶层: ${scanFiles.length} 文件 + ${scanFolders.length} 文件夹 = ${scanFiles.length + scanFolders.length}`);
console.log(`映射已覆盖: ${mapped.size}`);
console.log(`映射目录数(含未分类): ${cleanDirs.length}`);
console.log(`\n未覆盖 (missing): ${missing.length}`);
missing.forEach(n => console.log(`  - ${n}`));
console.log(`\n映射笔误 (映射里有但磁盘没有): ${extra.length}`);
extra.forEach(n => console.log(`  - ${n}`));
console.log(`\n重复归属: ${dup.length}`);
dup.forEach(n => console.log(`  - ${n}`));
