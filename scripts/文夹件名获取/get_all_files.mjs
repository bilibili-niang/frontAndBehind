import fs from 'fs';
import path from 'path';
import os from 'os';

const targetDir = 'Z:\\nvme16-18672148720\\nnnn\\zip';
const outputPath = path.join('R:', 'frontAndBehind', 'scripts', '文夹件名获取', 'all_files.txt');

async function getAllFiles(dir) {
  const results = [];
  
  async function walk(currentDir) {
    let entries;
    try {
      entries = await fs.promises.readdir(currentDir, { withFileTypes: true });
    } catch (err) {
      console.error(`无法读取目录: ${currentDir}`, err);
      return;
    }
    
    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
      } else {
        const relPath = path.relative(targetDir, fullPath);
        results.push(relPath);
      }
    }
  }
  
  await walk(dir);
  return results;
}

async function main() {
  console.log('目标目录:', targetDir);
  console.log('开始递归扫描所有文件...');
  
  try {
    const files = await getAllFiles(targetDir);
    console.log(`共找到 ${files.length} 个文件`);
    
    files.sort((a, b) => a.localeCompare(b, 'zh-CN'));
    
    const content = files.join(os.EOL) + os.EOL;
    await fs.promises.mkdir(path.dirname(outputPath), { recursive: true });
    await fs.promises.writeFile(outputPath, content, 'utf-8');
    
    console.log('----------------------------------------');
    console.log('前 20 个文件预览：');
    files.slice(0, 20).forEach((f) => console.log(f));
    if (files.length > 20) {
      console.log(`... 还有 ${files.length - 20} 个文件`);
    }
    console.log('----------------------------------------');
    console.log('完整结果已写入:', outputPath);
  } catch (err) {
    console.error('执行出错:', err);
    process.exit(1);
  }
}

main();
