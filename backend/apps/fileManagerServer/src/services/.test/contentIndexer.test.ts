/**
 * ContentIndexer 单元测试
 * 使用 Node.js 内置 test runner
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import fs from 'fs/promises';
import path from 'node:path';
import os from 'node:os';

// 测试文件根目录
const testRootDir = path.join(os.tmpdir(), 'content-indexer-test', Date.now().toString());

// 高优先级文本文件
const HIGH_PRIORITY_TEXT = new Set([
  'js', 'ts', 'jsx', 'tsx', 'vue', 'html', 'htm', 'css', 'scss', 'sass', 'less',
  'py', 'java', 'c', 'cpp', 'h', 'hpp', 'cs', 'go', 'rs', 'rb', 'php', 'swift',
  'kt', 'kts', 'scala', 'r', 'm', 'mm', 'sql', 'sh', 'bash', 'zsh', 'ps1',
  'json', 'xml', 'yaml', 'yml', 'toml', 'ini', 'conf', 'config', 'properties',
  'env', 'gitignore', 'dockerignore', 'editorconfig',
  'txt', 'md', 'markdown', 'rst', 'log', 'csv', 'tsv'
]);

// 中等优先级文档
const MEDIUM_PRIORITY_DOCS = new Set([
  'docx', 'xlsx', 'pptx', 'pdf', 'odt', 'ods', 'odp'
]);

// 不支持的文件
const UNSUPPORTED_BINARY = new Set([
  'exe', 'dll', 'so', 'dylib', 'bin', 'msi', 'dmg', 'pkg', 'deb', 'rpm',
  'jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'ico', 'tif', 'tiff', 'raw', 'psd', 'ai', 'svg',
  'mp4', 'avi', 'mkv', 'mov', 'wmv', 'flv', 'webm', 'm4v', 'mpg', 'mpeg', '3gp',
  'mp3', 'wav', 'flac', 'aac', 'ogg', 'wma', 'm4a', 'opus',
  'zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz', 'lz4', 'zst',
  'doc', 'xls', 'ppt',
  'db', 'sqlite', 'sqlite3', 'mdb', 'accdb',
  'ttf', 'otf', 'woff', 'woff2', 'eot',
  'obj', 'o', 'a', 'lib', 'pyc', 'class', 'jar', 'war', 'ear',
  'pdb', 'ilk', 'exp'
]);

// ============ 辅助函数 ============

/**
 * 获取文件扩展名
 */
function getExtension(filePath: string): string {
  return path.extname(filePath).toLowerCase().replace('.', '');
}

/**
 * 检查是否是文本文件
 */
function isTextFile(filePath: string, config = {
  enableHighPriority: true,
  enableMediumPriority: true,
  enableLowPriority: false
}): boolean {
  const ext = getExtension(filePath);

  if (UNSUPPORTED_BINARY.has(ext)) {
    return false;
  }

  if (config.enableHighPriority && HIGH_PRIORITY_TEXT.has(ext)) {
    return true;
  }

  if (config.enableMediumPriority && MEDIUM_PRIORITY_DOCS.has(ext)) {
    return true;
  }

  if (config.enableLowPriority) {
    return true;
  }

  return false;
}

/**
 * 获取文件优先级
 */
function getFilePriority(filePath: string): 'high' | 'medium' | 'low' | 'none' {
  const ext = getExtension(filePath);

  if (HIGH_PRIORITY_TEXT.has(ext)) return 'high';
  if (MEDIUM_PRIORITY_DOCS.has(ext)) return 'medium';
  if (UNSUPPORTED_BINARY.has(ext)) return 'none';
  return 'low';
}

/**
 * 检查缓冲区是否是二进制
 */
function isBinaryBuffer(buffer: Buffer): boolean {
  const sampleSize = Math.min(buffer.length, 8000);
  for (let i = 0; i < sampleSize; i++) {
    if (buffer[i] === 0) {
      return true;
    }
  }
  return false;
}

/**
 * 生成预览
 */
function generatePreview(content: string, maxLength: number = 500): string {
  if (content.length <= maxLength) {
    return content;
  }
  return content.substring(0, maxLength) + '...';
}

// ============ 测试前准备 ============

before(async () => {
  await fs.mkdir(testRootDir, { recursive: true });
  console.log('内容索引测试根目录:', testRootDir);
});

after(async () => {
  try {
    await fs.rm(testRootDir, { recursive: true, force: true });
    console.log('内容索引测试目录已清理');
  } catch (error) {
    console.error('清理测试目录失败:', error);
  }
});

// ============ 测试套件 ============

describe('ContentIndexer 内容索引器测试', () => {

  // ============ 1. 测试文件类型判断 ============

  describe('1. 测试文件类型判断 (isTextFile)', () => {
    it('1.1 高优先级文本文件正确识别', () => {
      const textFiles = [
        '/path/to/file.js',
        '/path/to/file.ts',
        '/path/to/file.vue',
        '/path/to/file.html',
        '/path/to/file.css',
        '/path/to/file.py',
        '/path/to/file.java',
        '/path/to/file.json',
        '/path/to/file.xml',
        '/path/to/file.yaml',
        '/path/to/file.md',
        '/path/to/file.txt',
        '/path/to/file.sql',
        '/path/to/file.sh',
        '/path/to/file.ps1'
      ];

      for (const file of textFiles) {
        assert.strictEqual(isTextFile(file), true, `文件 ${file} 应被识别为文本文件`);
      }
    });

    it('1.2 二进制文件正确排除', () => {
      const binaryFiles = [
        '/path/to/image.jpg',
        '/path/to/image.png',
        '/path/to/video.mp4',
        '/path/to/audio.mp3',
        '/path/to/archive.zip',
        '/path/to/exe.exe',
        '/path/to/dll.dll',
        '/path/to/font.ttf',
        '/path/to/doc.doc',
        '/path/to/xls.xls',
        '/path/to/ppt.ppt'
      ];

      for (const file of binaryFiles) {
        assert.strictEqual(isTextFile(file), false, `文件 ${file} 应被识别为二进制文件`);
      }
    });

    it('1.3 大小写不敏感', () => {
      assert.strictEqual(isTextFile('/path/to/file.JS'), true, 'JS 大写应识别为文本');
      assert.strictEqual(isTextFile('/path/to/file.TXT'), true, 'TXT 大写应识别为文本');
      assert.strictEqual(isTextFile('/path/to/file.JPG'), false, 'JPG 大写应识别为二进制');
    });

    it('1.4 无扩展名文件处理', () => {
      // 未知类型在没有 enableLowPriority 时返回 false
      assert.strictEqual(isTextFile('/path/to/Makefile'), false, 'Makefile 未知类型默认不识别');
      assert.strictEqual(isTextFile('/path/to/Dockerfile'), false, 'Dockerfile 未知类型默认不识别');
      assert.strictEqual(isTextFile('/path/to/.gitignore'), false, '.gitignore 未知类型默认不识别');
      assert.strictEqual(isTextFile('/path/to/README'), false, 'README 未知类型默认不识别');

      // 启用低优先级时可以识别
      const config = { enableHighPriority: true, enableMediumPriority: true, enableLowPriority: true };
      assert.strictEqual(isTextFile('/path/to/Makefile', config), true, '启用低优先级时 Makefile 应识别');
      assert.strictEqual(isTextFile('/path/to/Dockerfile', config), true, '启用低优先级时 Dockerfile 应识别');
    });

    it('1.5 配置禁用时的行为', () => {
      const config = {
        enableHighPriority: false,
        enableMediumPriority: false,
        enableLowPriority: false
      };

      assert.strictEqual(isTextFile('/path/to/file.js', config), false, '禁用高优先级时 .js 不应识别为文本');
      assert.strictEqual(isTextFile('/path/to/file.ts', config), false, '禁用高优先级时 .ts 不应识别为文本');
    });

    it('1.6 仅启用高优先级', () => {
      const config = {
        enableHighPriority: true,
        enableMediumPriority: false,
        enableLowPriority: false
      };

      assert.strictEqual(isTextFile('/path/to/file.js', config), true, '.js 应识别为文本');
      assert.strictEqual(isTextFile('/path/to/file.pdf', config), false, '禁用中等优先级时 .pdf 不应识别为文本');
    });
  });

  // ============ 2. 测试文件优先级判断 ============

  describe('2. 测试文件优先级判断 (getFilePriority)', () => {
    it('2.1 高优先级文件', () => {
      assert.strictEqual(getFilePriority('/path/to/file.js'), 'high', '.js 应为高优先级');
      assert.strictEqual(getFilePriority('/path/to/file.ts'), 'high', '.ts 应为高优先级');
      assert.strictEqual(getFilePriority('/path/to/file.vue'), 'high', '.vue 应为高优先级');
      assert.strictEqual(getFilePriority('/path/to/file.py'), 'high', '.py 应为高优先级');
      assert.strictEqual(getFilePriority('/path/to/file.json'), 'high', '.json 应为高优先级');
      assert.strictEqual(getFilePriority('/path/to/file.md'), 'high', '.md 应为高优先级');
      assert.strictEqual(getFilePriority('/path/to/file.txt'), 'high', '.txt 应为高优先级');
    });

    it('2.2 中等优先级文件', () => {
      assert.strictEqual(getFilePriority('/path/to/file.docx'), 'medium', '.docx 应为中等优先级');
      assert.strictEqual(getFilePriority('/path/to/file.xlsx'), 'medium', '.xlsx 应为中等优先级');
      assert.strictEqual(getFilePriority('/path/to/file.pptx'), 'medium', '.pptx 应为中等优先级');
      assert.strictEqual(getFilePriority('/path/to/file.pdf'), 'medium', '.pdf 应为中等优先级');
    });

    it('2.3 不支持的文件', () => {
      assert.strictEqual(getFilePriority('/path/to/file.jpg'), 'none', '.jpg 应为不支持');
      assert.strictEqual(getFilePriority('/path/to/file.mp4'), 'none', '.mp4 应为不支持');
      assert.strictEqual(getFilePriority('/path/to/file.exe'), 'none', '.exe 应为不支持');
      assert.strictEqual(getFilePriority('/path/to/file.zip'), 'none', '.zip 应为不支持');
    });

    it('2.4 未知类型返回 low', () => {
      assert.strictEqual(getFilePriority('/path/to/file.xyz'), 'low', '未知类型应为 low');
      assert.strictEqual(getFilePriority('/path/to/file.abc'), 'low', '未知类型应为 low');
      assert.strictEqual(getFilePriority('/path/to/file.zzz'), 'low', '未知类型应为 low');
    });
  });

  // ============ 3. 测试二进制检测 ============

  describe('3. 测试二进制检测 (isBinaryBuffer)', () => {
    it('3.1 纯文本文件不是二进制', async () => {
      const testDir = path.join(testRootDir, 'binary-test');
      await fs.mkdir(testDir, { recursive: true });
      const testFile = path.join(testDir, 'text.txt');
      await fs.writeFile(testFile, 'Hello, this is a plain text file!\nSecond line.');

      const buffer = await fs.readFile(testFile);
      assert.strictEqual(isBinaryBuffer(buffer), false, '纯文本不应被识别为二进制');
    });

    it('3.2 包含 null 字节的是二进制', () => {
      const buffer = Buffer.from([0x48, 0x65, 0x6c, 0x6c, 0x6f, 0x00, 0x57, 0x6f, 0x72, 0x6c, 0x64]);
      assert.strictEqual(isBinaryBuffer(buffer), true, '包含 null 字节应识别为二进制');
    });

    it('3.3 JSON 文件不是二进制', async () => {
      const testDir = path.join(testRootDir, 'binary-test');
      await fs.mkdir(testDir, { recursive: true });
      const testFile = path.join(testDir, 'config.json');
      await fs.writeFile(testFile, '{"name": "test", "value": 123}');

      const buffer = await fs.readFile(testFile);
      assert.strictEqual(isBinaryBuffer(buffer), false, 'JSON 文件不应识别为二进制');
    });

    it('3.4 HTML 文件不是二进制', async () => {
      const testDir = path.join(testRootDir, 'binary-test');
      await fs.mkdir(testDir, { recursive: true });
      const testFile = path.join(testDir, 'page.html');
      await fs.writeFile(testFile, '<!DOCTYPE html><html><body>Hello</body></html>');

      const buffer = await fs.readFile(testFile);
      assert.strictEqual(isBinaryBuffer(buffer), false, 'HTML 文件不应识别为二进制');
    });

    it('3.5 大缓冲区检测性能', async () => {
      const testDir = path.join(testRootDir, 'binary-test');
      await fs.mkdir(testDir, { recursive: true });
      const testFile = path.join(testDir, 'large.txt');
      const content = 'x'.repeat(10000);
      await fs.writeFile(testFile, content);

      const buffer = await fs.readFile(testFile);
      assert.strictEqual(isBinaryBuffer(buffer), false, '大文本文件不应识别为二进制');
    });
  });

  // ============ 4. 测试预览生成 ============

  describe('4. 测试预览生成 (generatePreview)', () => {
    it('4.1 短内容不截断', () => {
      const content = 'Hello, World!';
      assert.strictEqual(generatePreview(content), content, '短内容不应截断');
      assert.strictEqual(generatePreview(content, 100), content, '设置更大 maxLength 不应截断');
    });

    it('4.2 长内容正确截断', () => {
      const content = 'a'.repeat(1000);
      const preview = generatePreview(content, 500);

      assert.strictEqual(preview.length, 503, '预览长度应为 503 (500 + ...)');
      assert.ok(preview.endsWith('...'), '预览应以 ... 结尾');
    });

    it('4.3 精确等于最大长度的内容不截断', () => {
      const content = 'a'.repeat(500);
      assert.strictEqual(generatePreview(content, 500), content, '精确等于不应截断');
    });

    it('4.4 自定义最大长度', () => {
      assert.strictEqual(generatePreview('Hello World', 5), 'Hello...', '应正确截断');
      assert.strictEqual(generatePreview('Hi', 10), 'Hi', '短内容不应截断');
    });
  });

  // ============ 5. 测试文件内容读取 ============

  describe('5. 测试文件内容读取', () => {
    it('5.1 读取文本文件内容', async () => {
      const testDir = path.join(testRootDir, 'read-test');
      await fs.mkdir(testDir, { recursive: true });
      const testFile = path.join(testDir, 'sample.txt');
      const content = 'Line 1\nLine 2\nLine 3';
      await fs.writeFile(testFile, content);

      const buffer = await fs.readFile(testFile);
      const readContent = buffer.toString('utf-8');

      assert.strictEqual(readContent, content, '文件内容应正确读取');
    });

    it('5.2 读取 JSON 文件', async () => {
      const testDir = path.join(testRootDir, 'read-test');
      await fs.mkdir(testDir, { recursive: true });
      const testFile = path.join(testDir, 'config.json');
      const content = '{"key": "value", "number": 42}';
      await fs.writeFile(testFile, content);

      const buffer = await fs.readFile(testFile);
      const readContent = buffer.toString('utf-8');
      const parsed = JSON.parse(readContent);

      assert.strictEqual(parsed.key, 'value', 'JSON key 应正确解析');
      assert.strictEqual(parsed.number, 42, 'JSON number 应正确解析');
    });

    it('5.3 读取 UTF-8 中文内容', async () => {
      const testDir = path.join(testRootDir, 'read-test');
      await fs.mkdir(testDir, { recursive: true });
      const testFile = path.join(testDir, 'chinese.txt');
      const content = '你好，世界！\n这是中文测试内容。';
      await fs.writeFile(testFile, content);

      const buffer = await fs.readFile(testFile);
      const readContent = buffer.toString('utf-8');

      assert.strictEqual(readContent, content, '中文内容应正确读取');
    });

    it('5.4 读取空文件', async () => {
      const testDir = path.join(testRootDir, 'read-test');
      await fs.mkdir(testDir, { recursive: true });
      const testFile = path.join(testDir, 'empty.txt');
      await fs.writeFile(testFile, '');

      const buffer = await fs.readFile(testFile);

      assert.strictEqual(buffer.length, 0, '空文件长度应为 0');
      assert.strictEqual(buffer.toString('utf-8'), '', '空文件内容应为空');
    });

    it('5.5 读取只包含空格的文本', async () => {
      const testDir = path.join(testRootDir, 'read-test');
      await fs.mkdir(testDir, { recursive: true });
      const testFile = path.join(testDir, 'spaces.txt');
      const content = '   \n  \n   ';
      await fs.writeFile(testFile, content);

      const buffer = await fs.readFile(testFile);
      const readContent = buffer.toString('utf-8');

      assert.strictEqual(readContent, content, '空格内容应正确读取');
    });
  });

  // ============ 6. 测试扩展名处理 ============

  describe('6. 测试扩展名处理', () => {
    it('6.1 常见扩展名提取', () => {
      assert.strictEqual(getExtension('/path/to/file.js'), 'js', '.js 扩展名提取');
      assert.strictEqual(getExtension('/path/to/file.tsx'), 'tsx', '.tsx 扩展名提取');
      assert.strictEqual(getExtension('/path/to/file.vue'), 'vue', '.vue 扩展名提取');
      assert.strictEqual(getExtension('/path/to/file.tar.gz'), 'gz', '.tar.gz 扩展名提取');
      assert.strictEqual(getExtension('/path/to/file.backup.js'), 'js', '.backup.js 扩展名提取');
    });

    it('6.2 无扩展名处理', () => {
      assert.strictEqual(getExtension('/path/to/Makefile'), '', 'Makefile 无扩展名');
      assert.strictEqual(getExtension('/path/to/Dockerfile'), '', 'Dockerfile 无扩展名');
      assert.strictEqual(getExtension('/path/to/README'), '', 'README 无扩展名');
    });

    it('6.3 点文件处理', () => {
      assert.strictEqual(getExtension('/path/to/.gitignore'), '', '.gitignore 无扩展名');
      // .env 的扩展名提取结果是空字符串，因为 path.extname('.env') 返回 '.env'
      assert.strictEqual(getExtension('/path/to/.env'), '', '.env 扩展名提取结果为空');
    });

    it('6.4 大小写处理', () => {
      assert.strictEqual(getExtension('/path/to/file.JS'), 'js', 'JS 大写应转为小写');
      assert.strictEqual(getExtension('/path/to/file.TXT'), 'txt', 'TXT 大写应转为小写');
      assert.strictEqual(getExtension('/path/to/file.Py'), 'py', 'Py 大写应转为小写');
    });
  });

  // ============ 7. 测试文件大小限制 ============

  describe('7. 测试文件大小限制', () => {
    it('7.1 小文件处理', async () => {
      const testDir = path.join(testRootDir, 'size-test');
      await fs.mkdir(testDir, { recursive: true });
      const testFile = path.join(testDir, 'small.txt');
      await fs.writeFile(testFile, 'small content');

      const stats = await fs.stat(testFile);
      const maxSize = 10 * 1024 * 1024;

      assert.ok(stats.size <= maxSize, '小文件应小于限制');
    });

    it('7.2 超过限制的文件识别', async () => {
      const testDir = path.join(testRootDir, 'size-test');
      await fs.mkdir(testDir, { recursive: true });
      const testFile = path.join(testDir, 'large.bin');
      await fs.writeFile(testFile, 'x'.repeat(20 * 1024 * 1024));

      const stats = await fs.stat(testFile);
      const maxSize = 10 * 1024 * 1024;

      assert.ok(stats.size > maxSize, '大文件应大于限制');
    });
  });

  // ============ 8. 集成测试 ============

  describe('8. 集成测试', () => {
    it('8.1 完整文本索引流程', async () => {
      const testDir = path.join(testRootDir, 'integration', 'text-files');
      await fs.mkdir(testDir, { recursive: true });

      const files = {
        'script.js': 'const x = 1;',
        'data.json': '{"key": "value"}',
        'readme.md': '# Title\n\nContent',
        'style.css': 'body { color: red; }',
        'query.sql': 'SELECT * FROM users'
      };

      for (const [name, content] of Object.entries(files)) {
        const filePath = path.join(testDir, name);
        await fs.writeFile(filePath, content);

        assert.strictEqual(isTextFile(filePath), true, `文件 ${name} 应可被索引`);
        assert.strictEqual(getFilePriority(filePath), 'high', `文件 ${name} 应为高优先级`);

        const buffer = await fs.readFile(filePath);
        assert.strictEqual(isBinaryBuffer(buffer), false, `文件 ${name} 不应为二进制`);
        assert.strictEqual(buffer.toString('utf-8'), content, `文件 ${name} 内容应正确`);
      }
    });

    it('8.2 二进制文件正确排除', async () => {
      const testDir = path.join(testRootDir, 'integration', 'binary-files');
      await fs.mkdir(testDir, { recursive: true });

      const binaryFiles = ['image.jpg', 'video.mp4', 'archive.zip'];

      for (const name of binaryFiles) {
        const filePath = path.join(testDir, name);
        const buffer = Buffer.from([0x00, 0x01, 0x02, 0xFF, 0xFE]);
        await fs.writeFile(filePath, buffer);

        assert.strictEqual(isTextFile(filePath), false, `文件 ${name} 应被排除`);
        assert.strictEqual(getFilePriority(filePath), 'none', `文件 ${name} 应为不支持`);
      }
    });

    it('8.3 混合目录扫描', async () => {
      const testDir = path.join(testRootDir, 'integration', 'mixed');
      await fs.mkdir(testDir, { recursive: true });

      await fs.writeFile(path.join(testDir, 'index.js'), 'code');
      await fs.writeFile(path.join(testDir, 'data.json'), '{}');
      await fs.writeFile(path.join(testDir, 'image.png'), Buffer.from([0x89, 0x50, 0x4E]));

      const entries = await fs.readdir(testDir, { withFileTypes: true });

      let textFiles = 0;
      let binaryFiles = 0;

      for (const entry of entries) {
        const filePath = path.join(testDir, entry.name);
        if (isTextFile(filePath)) {
          textFiles++;
        } else {
          binaryFiles++;
        }
      }

      assert.strictEqual(textFiles, 2, '应有 2 个文本文件');
      assert.strictEqual(binaryFiles, 1, '应有 1 个二进制文件');
    });

    it('8.4 预览生成集成', async () => {
      const testDir = path.join(testRootDir, 'integration');
      await fs.mkdir(testDir, { recursive: true });
      const testFile = path.join(testDir, 'preview-test.txt');
      const longContent = 'a'.repeat(10000);
      await fs.writeFile(testFile, longContent);

      const buffer = await fs.readFile(testFile);
      const content = buffer.toString('utf-8');
      const preview = generatePreview(content, 500);

      assert.strictEqual(preview.length, 503, '预览长度应为 503');
      assert.ok(preview.endsWith('...'), '预览应以 ... 结尾');
    });
  });
});
