import fs from 'fs';
import path from 'path';
import os from 'os';

const targetDir = 'Z:\\nvme16-18672148720\\nnnn\\zip';
const outputPath = path.join('R:', 'frontAndBehind', 'scripts', '文夹件名获取', 'first_level_folders.txt');

async function main() {
  console.log('检查目标目录:', targetDir);
  
  try {
    const exists = fs.existsSync(targetDir);
    console.log('目录存在检查:', exists);
    
    if (!exists) {
      console.error('错误: 目标目录不存在');
      process.exit(1);
    }

    const stat = fs.statSync(targetDir);
    console.log('目录状态:', stat.isDirectory() ? '是目录' : '不是目录');

    console.log('开始读取目录内容...');
    const entries = await fs.promises.readdir(targetDir, { withFileTypes: true });
    console.log(`读取到 ${entries.length} 个条目`);
    
    const folders = entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);

    console.log(`过滤后 ${folders.length} 个文件夹`);
    console.log('----------------------------------------');

    const content = folders.join(os.EOL) + os.EOL;
    await fs.promises.mkdir(path.dirname(outputPath), { recursive: true });
    await fs.promises.writeFile(outputPath, content, 'utf-8');

    folders.forEach((name) => console.log(name));
    console.log('----------------------------------------');
    console.log('结果已写入:', outputPath);
  } catch (err) {
    console.error('捕获到异常:');
    console.error('错误代码:', err.code);
    console.error('错误信息:', err.message);
    console.error('完整错误:', err);
    process.exit(1);
  }
}

main();
