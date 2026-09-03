const fs = require('fs');
const path = require('path');

const TARGET_ROOT = 'Z:\\nvme16-18672148720\\nnnn\\zip';

if (!fs.existsSync(TARGET_ROOT)) {
  console.error(`目标路径不存在: ${TARGET_ROOT}`);
  process.exit(1);
}

const stats = fs.statSync(TARGET_ROOT);
if (!stats.isDirectory()) {
  console.error(`目标路径不是目录: ${TARGET_ROOT}`);
  process.exit(1);
}

let folderCount = 0;
let fileCount = 0;
const results = [];

function scan(dir, depth = 0) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (err) {
    console.error(`读取目录失败 [${dir}]: ${err.message}`);
    return;
  }

  // 排序：文件夹在前，文件在后，每组内按名称排序
  entries.sort((a, b) => {
    if (a.isDirectory() && !b.isDirectory()) return -1;
    if (!a.isDirectory() && b.isDirectory()) return 1;
    return a.name.localeCompare(b.name);
  });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    const indent = '  '.repeat(depth);
    if (entry.isDirectory()) {
      folderCount++;
      console.log(`${indent}[文件夹] ${entry.name}`);
      results.push({ type: 'folder', name: entry.name, path: fullPath, depth });
      scan(fullPath, depth + 1);
    } else if (entry.isFile()) {
      let fileStats;
      try {
        fileStats = fs.statSync(fullPath);
      } catch (err) {
        console.warn(`${indent}[跳过] ${entry.name} — ${err.message}`);
        continue;
      }
      fileCount++;
      const sizeKB = (fileStats.size / 1024).toFixed(2);
      console.log(`${indent}[文件] ${entry.name}  (${sizeKB} KB)`);
      results.push({ type: 'file', name: entry.name, path: fullPath, size: fileStats.size, depth });
    }
  }
}

console.log(`\n===== 扫描目标: ${TARGET_ROOT} =====\n`);
scan(TARGET_ROOT);

console.log(`\n===== 汇总 =====`);
console.log(`文件夹总数: ${folderCount}`);
console.log(`文件总数:   ${fileCount}`);
console.log(`总计:       ${folderCount + fileCount} 项`);

// 输出 JSON 供后续脚本消费
const outputPath = path.join(__dirname, 'scan-result.json');
fs.writeFileSync(outputPath, JSON.stringify(results, null, 2), 'utf-8');
console.log(`\n详细结果已写入: ${outputPath}`);
