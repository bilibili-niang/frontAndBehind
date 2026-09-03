// 按 category-mapping.json 把 Z:\...\zip 下的文件移动到 x-<名字> 目录
// 用法:
//   node move-by-mapping.js           → dry-run 预览（不移动）
//   node move-by-mapping.js --apply   → 实际执行移动
const fs = require('fs');
const path = require('path');

const APPLY = process.argv.includes('--apply');
const ROOT = 'Z:\\nvme16-18672148720\\nnnn\\zip';
const map = JSON.parse(fs.readFileSync(path.join(__dirname, 'category-mapping.json'), 'utf-8'));

let ok = 0, fail = 0, skipped = 0;

for (const [dir, files] of Object.entries(map)) {
  const targetDir = path.join(ROOT, dir);
  if (APPLY && !fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }
  for (const name of files) {
    const src = path.join(ROOT, name);
    const dst = path.join(targetDir, name);
    try {
      if (!fs.existsSync(src)) {
        console.warn(`[跳过-源不存在] ${name}`);
        skipped++;
        continue;
      }
      if (fs.existsSync(dst)) {
        console.warn(`[跳过-目标已存在] ${dir}/${name}`);
        skipped++;
        continue;
      }
      if (APPLY) {
        fs.renameSync(src, dst);
      }
      ok++;
    } catch (err) {
      console.error(`[失败] ${name}: ${err.message}`);
      fail++;
    }
  }
}

console.log(`\n===== ${APPLY ? '已执行' : 'DRY-RUN 预览'} =====`);
console.log(`成功: ${ok}  跳过: ${skipped}  失败: ${fail}`);
console.log(`目标目录数: ${Object.keys(map).length}`);
if (!APPLY) console.log('确认无误后执行: node move-by-mapping.js --apply');
