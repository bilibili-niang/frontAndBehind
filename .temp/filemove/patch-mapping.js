// 修补 category-mapping.json：把校验发现的 missing 补进去
// 大部分 missing 是 NFC/NFD 归一化差异，先做 normalize 匹配，实在没有的按规则手工归类
const fs = require('fs');
const path = require('path');

const scan = JSON.parse(fs.readFileSync(path.join(__dirname, 'scan-result.json'), 'utf-8'));
const mapPath = path.join(__dirname, 'category-mapping.json');
const map = JSON.parse(fs.readFileSync(mapPath, 'utf-8'));

const norm = s => s.normalize('NFC');

// 已映射集合（归一化后）
const mappedNorm = new Set();
for (const files of Object.values(map)) for (const f of files) mappedNorm.add(norm(f));

const diskNames = [
  ...scan.filter(e => e.type === 'file' && e.depth === 0).map(e => e.name),
  ...scan.filter(e => e.type === 'folder' && e.depth === 0).map(e => e.name),
];

// NFC 归一化后仍未覆盖的
const missing = diskNames.filter(n => !mappedNorm.has(norm(n)));

// 真遗漏的手工归属
const manual = {
  '[果咩酱] - Saber Alter (30p).zip': '果-果咩酱',
  '20 - Sayo Momo - Sweet Maid Special Christmas.zip': 's-sayo momo',
  '51酱 - NO.023 2023年03月真爱粉合集 [58P+5V-259M].7z.001': '5-51酱',
  '黄金二逼王 制衣.7z': 'x-未分类',
  '女僕教育。_1080p.zip': 'x-未分类',
  '晴宝.zip': 'x-未分类',
};

// NFD 差异项按“归一化后能对上映射里谁”自动归
const byNorm = new Map(); // norm(name) -> 目录（映射中归一化键）
for (const [dir, files] of Object.entries(map)) {
  for (const f of files) {
    const k = norm(f);
    if (!byNorm.has(k)) byNorm.set(k, dir);
  }
}

let autoFixed = 0;
for (const name of missing) {
  const target = manual[name] || byNorm.get(norm(name));
  if (!target) {
    console.error(`!! 无法归类: ${name}`);
    continue;
  }
  if (!map[target]) map[target] = [];
  map[target].push(name);
  autoFixed++;
  if (manual[name]) console.log(`手工归类: ${name} -> ${target}`);
}

// 清掉归一化后对不上磁盘名的旧条目（NFD 写法），避免重复归属
const diskNorm = new Set(diskNames.map(norm));
for (const [dir, files] of Object.entries(map)) {
  map[dir] = files.filter(f => diskNorm.has(norm(f)));
}
for (const dir of Object.keys(map)) {
  if (map[dir].length === 0 && dir !== 'x-未分类') delete map[dir];
}

fs.writeFileSync(mapPath, JSON.stringify(map, null, 2), 'utf-8');
console.log(`\n自动修补 ${autoFixed} 条，已写回 ${mapPath}`);
