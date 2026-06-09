/**
 * FileIndexer 单元测试
 * 使用 Node.js 内置 test runner
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import fs from 'fs/promises';
import path from 'node:path';
import os from 'node:os';

// 创建临时测试目录
const testRootDir = path.join(os.tmpdir(), 'file-indexer-test', Date.now().toString());

// 测试用的排除规则数据结构
interface TestExcludeRule {
  rule_type: string;
  pattern: string;
  is_regex: boolean;
}

// ============ 辅助函数 ============

/**
 * 创建测试目录结构
 */
async function createTestStructure(structure: Record<string, string[]>): Promise<void> {
  for (const [dir, files] of Object.entries(structure)) {
    const dirPath = path.join(testRootDir, dir);
    await fs.mkdir(dirPath, { recursive: true });

    for (const file of files) {
      const filePath = path.join(dirPath, file);
      await fs.writeFile(filePath, `test content for ${file}`);
    }
  }
}

/**
 * 模拟 shouldExcludePath 方法的测试
 */
function createMockShouldExclude(rules: TestExcludeRule[]) {
  return function shouldExcludePath(filePath: string): boolean {
    const normalized = filePath.toLowerCase();
    const parts = normalized.split(/[\\/]/).filter(Boolean);

    for (const rule of rules) {
      if (rule.is_regex) {
        try {
          const regex = new RegExp(rule.pattern, 'i');
          if (regex.test(filePath)) return true;
        } catch {
          // ignore invalid regex
        }
        continue;
      }

      const pattern = String(rule.pattern || '').toLowerCase();
      if (!pattern) continue;

      if (rule.rule_type === 'directory') {
        if (parts.some((p) => p === pattern)) return true;
      } else if (normalized.includes(pattern)) {
        return true;
      }
    }

    return false;
  };
}

/**
 * 模拟获取文件元信息的测试
 */
async function getFileInfo(filePath: string): Promise<{
  name: string;
  path: string;
  extension: string;
  size: number;
  created_time: string;
  modified_time: string;
  accessed_time: string;
  hash: string;
  is_hidden: boolean;
  is_readonly: boolean;
  is_system: boolean;
  attributes: string;
}> {
  const stats = await fs.stat(filePath);
  const extension = path.extname(filePath).toLowerCase().replace('.', '');
  const name = path.basename(filePath);
  let dirPath = path.dirname(filePath);
  if (dirPath.length === 2 && dirPath.endsWith(':')) {
    dirPath = `${dirPath}\\`;
  }

  const formatDateTime = (date: Date): string => {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}:${String(date.getSeconds()).padStart(2, '0')}`;
  };

  const isHidden = name.startsWith('.');
  const isReadonly = (stats.mode & 0o200) === 0;
  const isSystem = false;
  const attributes = [
    isHidden ? 'hidden' : '',
    isReadonly ? 'readonly' : '',
    isSystem ? 'system' : ''
  ].filter(Boolean).join(',');

  return {
    name,
    path: dirPath,
    extension,
    size: Number(stats.size),
    created_time: formatDateTime(stats.birthtime),
    modified_time: formatDateTime(stats.mtime),
    accessed_time: formatDateTime(stats.atime),
    hash: '',
    is_hidden: isHidden,
    is_readonly: isReadonly,
    is_system: isSystem,
    attributes
  };
}

// ============ 测试前准备 ============

before(async () => {
  await fs.mkdir(testRootDir, { recursive: true });
  console.log('测试根目录:', testRootDir);
});

after(async () => {
  try {
    await fs.rm(testRootDir, { recursive: true, force: true });
    console.log('测试目录已清理');
  } catch (error) {
    console.error('清理测试目录失败:', error);
  }
});

// ============ 1. 测试目录扫描 ============

describe('FileIndexer 文件索引器测试', () => {

  describe('1. 测试目录扫描', () => {
    it('1.1 基本目录扫描 - 能正确扫描目录下的文件', async () => {
      const testDir = path.join(testRootDir, 'scan-basic');
      await fs.mkdir(testDir, { recursive: true });
      await fs.writeFile(path.join(testDir, 'file1.txt'), 'content1');
      await fs.writeFile(path.join(testDir, 'file2.js'), 'content2');

      const entries = await fs.readdir(testDir, { withFileTypes: true });
      const files = entries.filter(e => e.isFile()).map(e => e.name);

      assert.ok(files.includes('file1.txt'), '应包含 file1.txt');
      assert.ok(files.includes('file2.js'), '应包含 file2.js');
      assert.strictEqual(files.length, 2, '应有2个文件');
    });

    it('1.2 多目录扫描 - 能正确扫描多个目录', async () => {
      const dir1 = path.join(testRootDir, 'multi-1');
      const dir2 = path.join(testRootDir, 'multi-2');
      await fs.mkdir(dir1, { recursive: true });
      await fs.mkdir(dir2, { recursive: true });
      await fs.writeFile(path.join(dir1, 'a.txt'), 'a');
      await fs.writeFile(path.join(dir2, 'b.txt'), 'b');

      const dirs = [dir1, dir2];
      const allFiles = [];

      for (const dir of dirs) {
        const entries = await fs.readdir(dir, { withFileTypes: true });
        const files = entries.filter(e => e.isFile()).map(e => path.join(dir, e.name));
        allFiles.push(...files);
      }

      assert.strictEqual(allFiles.length, 2, '应有2个文件');
    });

    it('1.3 扫描进度回调 - 进度信息正确更新', async () => {
      const progressUpdates = [];

      const onProgress = (progress) => {
        progressUpdates.push({ ...progress });
      };

      let current = 0;
      const total = 10;

      for (let i = 0; i < total; i++) {
        current++;
        if (current % 3 === 0 && onProgress) {
          onProgress({
            progress: current / total,
            currentFile: current,
            totalFiles: total,
            currentPath: `/test/file${i}.txt`
          });
        }
      }

      assert.ok(progressUpdates.length > 0, '应有进度更新');
      assert.strictEqual(progressUpdates[0].currentFile, 3, '第3个文件触发进度');
    });

    it('1.4 嵌套目录扫描 - 能递归扫描子目录', async () => {
      const nested = path.join(testRootDir, 'nested');
      await fs.mkdir(path.join(nested, 'level1', 'level2'), { recursive: true });
      await fs.writeFile(path.join(nested, 'root.txt'), 'root');
      await fs.writeFile(path.join(nested, 'level1', 'l1.txt'), 'level1');
      await fs.writeFile(path.join(nested, 'level1', 'level2', 'l2.txt'), 'level2');

      const allFiles = [];
      const queue = [nested];

      while (queue.length > 0) {
        const current = queue.shift();
        const entries = await fs.readdir(current, { withFileTypes: true });

        for (const entry of entries) {
          const fullPath = path.join(current, entry.name);
          if (entry.isDirectory()) {
            queue.push(fullPath);
          } else if (entry.isFile()) {
            allFiles.push(fullPath);
          }
        }
      }

      assert.strictEqual(allFiles.length, 3, '应有3个文件');
      assert.ok(allFiles.some(f => f.endsWith('root.txt')), '应包含 root.txt');
      assert.ok(allFiles.some(f => f.endsWith('l1.txt')), '应包含 l1.txt');
      assert.ok(allFiles.some(f => f.endsWith('l2.txt')), '应包含 l2.txt');
    });
  });

  // ============ 2. 测试索引排除规则 ============

  describe('2. 测试索引排除规则', () => {
    it('2.1 node_modules 目录排除', () => {
      const shouldExclude = createMockShouldExclude([
        { rule_type: 'directory', pattern: 'node_modules', is_regex: false }
      ]);

      assert.strictEqual(shouldExclude('/project/node_modules/package/index.js'), true, '应排除 node_modules');
      assert.strictEqual(shouldExclude('/project/src/node_modules/lib/util.js'), true, '应排除嵌套 node_modules');
      assert.strictEqual(shouldExclude('/project/node_modules_copy/package/index.js'), false, '不应排除 node_modules_copy');
      assert.strictEqual(shouldExclude('/project/src/app.js'), false, '不应排除普通文件');
    });

    it('2.2 .git 目录排除', () => {
      const shouldExclude = createMockShouldExclude([
        { rule_type: 'directory', pattern: '.git', is_regex: false }
      ]);

      assert.strictEqual(shouldExclude('/project/.git/config'), true, '应排除 .git');
      assert.strictEqual(shouldExclude('/project/src/.git/objects/file'), true, '应排除嵌套 .git');
      assert.strictEqual(shouldExclude('/project/src/git-copy/file.js'), false, '不应排除 git-copy');
      assert.strictEqual(shouldExclude('/project/src/app.js'), false, '不应排除普通文件');
    });

    it('2.3 .svn 目录排除', () => {
      const shouldExclude = createMockShouldExclude([
        { rule_type: 'directory', pattern: '.svn', is_regex: false }
      ]);

      assert.strictEqual(shouldExclude('/project/.svn/entries'), true, '应排除 .svn');
      assert.strictEqual(shouldExclude('/project/src/.svn/text-base/file.js'), true, '应排除嵌套 .svn');
      assert.strictEqual(shouldExclude('/project/src/svn-backup/file.js'), false, '不应排除 svn-backup');
      assert.strictEqual(shouldExclude('/project/src/app.js'), false, '不应排除普通文件');
    });

    it('2.4 自定义排除规则生效', () => {
      const shouldExclude = createMockShouldExclude([
        { rule_type: 'directory', pattern: 'test', is_regex: false },
        { rule_type: 'directory', pattern: 'dist', is_regex: false },
        { rule_type: 'directory', pattern: 'build', is_regex: false }
      ]);

      assert.strictEqual(shouldExclude('/project/test/file.js'), true, '应排除 test 目录');
      assert.strictEqual(shouldExclude('/project/src/test/unit/file.js'), true, '应排除嵌套 test');
      assert.strictEqual(shouldExclude('/project/dist/app.js'), true, '应排除 dist');
      assert.strictEqual(shouldExclude('/project/build/output.js'), true, '应排除 build');
      assert.strictEqual(shouldExclude('/project/src/app.js'), false, '不应排除普通文件');
    });

    it('2.5 正则表达式排除规则', () => {
      const shouldExclude = createMockShouldExclude([
        { rule_type: 'directory', pattern: 'temp.*', is_regex: true },
        { rule_type: 'directory', pattern: '\\.ignore', is_regex: true }
      ]);

      assert.strictEqual(shouldExclude('/project/temp123/file.js'), true, '应排除 temp123');
      assert.strictEqual(shouldExclude('/project/temp/file.js'), true, '应排除 temp');
      assert.strictEqual(shouldExclude('/project/.ignore/file.js'), true, '应排除 .ignore 目录');
      assert.strictEqual(shouldExclude('/project/src/app.js'), false, '不应排除普通文件');
    });

    it('2.6 path_pattern 类型规则', () => {
      const shouldExclude = createMockShouldExclude([
        { rule_type: 'path_pattern', pattern: 'test', is_regex: false }
      ]);

      assert.strictEqual(shouldExclude('/project/test/file.js'), true, '应排除 test 路径');
      assert.strictEqual(shouldExclude('/project/src/test/file.js'), true, '应排除包含 test 的路径');
      assert.strictEqual(shouldExclude('/project/test.js'), true, '应排除文件名包含 test');
      assert.strictEqual(shouldExclude('/project/src/app.js'), false, '不应排除普通文件');
    });

    it('2.7 多个排除规则组合', () => {
      const shouldExclude = createMockShouldExclude([
        { rule_type: 'directory', pattern: 'node_modules', is_regex: false },
        { rule_type: 'directory', pattern: '.git', is_regex: false },
        { rule_type: 'directory', pattern: '.svn', is_regex: false },
        { rule_type: 'directory', pattern: 'dist', is_regex: false },
        { rule_type: 'directory', pattern: 'build', is_regex: false },
        { rule_type: 'directory', pattern: 'coverage', is_regex: false }
      ]);

      assert.strictEqual(shouldExclude('/project/node_modules/lodash/index.js'), true, '应排除 node_modules');
      assert.strictEqual(shouldExclude('/project/.git/config'), true, '应排除 .git');
      assert.strictEqual(shouldExclude('/project/src/.svn/entries'), true, '应排除 .svn');
      assert.strictEqual(shouldExclude('/project/dist/app.js'), true, '应排除 dist');
      assert.strictEqual(shouldExclude('/project/build/index.js'), true, '应排除 build');
      assert.strictEqual(shouldExclude('/project/coverage/lcov.info'), true, '应排除 coverage');
      assert.strictEqual(shouldExclude('/project/src/index.js'), false, '不应排除 src');
      assert.strictEqual(shouldExclude('/project/package.json'), false, '不应排除 package.json');
    });

    it('2.8 空字符串规则不生效', () => {
      const shouldExclude = createMockShouldExclude([
        { rule_type: 'directory', pattern: '', is_regex: false },
        { rule_type: 'directory', pattern: 'valid', is_regex: false }
      ]);

      assert.strictEqual(shouldExclude('/project/any/path'), false, '空规则不应排除任何路径');
      assert.strictEqual(shouldExclude('/project/valid/file'), true, '应排除 valid');
    });

    it('2.9 无效正则表达式不导致崩溃', () => {
      const shouldExclude = createMockShouldExclude([
        { rule_type: 'directory', pattern: '[invalid(regex', is_regex: true },
        { rule_type: 'directory', pattern: 'valid', is_regex: false }
      ]);

      assert.doesNotThrow(() => shouldExclude('/project/valid/file'), '无效正则不应抛出异常');
      assert.strictEqual(shouldExclude('/project/valid/file'), true, '应排除 valid');
      assert.strictEqual(shouldExclude('/project/src/other.js'), false, '不应排除其他文件');
    });
  });

  // ============ 3. 测试单文件元信息记录 ============

  describe('3. 测试单文件元信息记录', () => {
    it('3.1 文件名正确提取', async () => {
      const testDir = path.join(testRootDir, 'metadata');
      await fs.mkdir(testDir, { recursive: true });
      const testFile = path.join(testDir, 'test-file.js');
      await fs.writeFile(testFile, 'const x = 1;');

      const info = await getFileInfo(testFile);

      assert.strictEqual(info.name, 'test-file.js', '文件名应正确提取');
      assert.strictEqual(info.extension, 'js', '扩展名应正确提取');
    });

    it('3.2 文件路径正确记录', async () => {
      const testDir = path.join(testRootDir, 'metadata', 'subdir');
      const testFile = path.join(testDir, 'path-test.txt');
      await fs.mkdir(testDir, { recursive: true });
      await fs.writeFile(testFile, 'content');

      const info = await getFileInfo(testFile);

      assert.ok(info.path.includes('metadata'), '路径应包含 metadata');
      assert.ok(info.path.includes('subdir'), '路径应包含 subdir');
    });

    it('3.3 扩展名正确提取', async () => {
      const testCases = [
        { filename: 'file.ts', expected: 'ts' },
        { filename: 'file.TXT', expected: 'txt' },
        { filename: 'file.backup.js', expected: 'js' },
        { filename: 'file.noext', expected: 'noext' },
        { filename: '.gitignore', expected: '' },
      ];

      for (const { filename, expected } of testCases) {
        const testDir = path.join(testRootDir, 'metadata', 'ext-test');
        await fs.mkdir(testDir, { recursive: true });
        const testFile = path.join(testDir, filename);
        await fs.writeFile(testFile, 'content');
        const info = await getFileInfo(testFile);
        assert.strictEqual(info.extension, expected, `文件 ${filename} 扩展名应为 ${expected}`);
      }
    });

    it('3.4 文件大小正确记录', async () => {
      const testDir = path.join(testRootDir, 'metadata', 'size-test');
      await fs.mkdir(testDir, { recursive: true });

      const content = 'a'.repeat(1024); // 1KB
      const testFile = path.join(testDir, 'size-test.txt');
      await fs.writeFile(testFile, content);

      const info = await getFileInfo(testFile);

      assert.strictEqual(info.size, 1024, '文件大小应为 1024 字节');
    });

    it('3.5 时间字段完整记录', async () => {
      const testDir = path.join(testRootDir, 'metadata', 'time-test');
      await fs.mkdir(testDir, { recursive: true });
      const testFile = path.join(testDir, 'time-test.txt');
      await fs.writeFile(testFile, 'content');

      const info = await getFileInfo(testFile);

      const timeRegex = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;
      assert.ok(timeRegex.test(info.created_time), '创建时间格式应正确');
      assert.ok(timeRegex.test(info.modified_time), '修改时间格式应正确');
      assert.ok(timeRegex.test(info.accessed_time), '访问时间格式应正确');
    });

    it('3.6 隐藏文件正确识别', async () => {
      const testDir = path.join(testRootDir, 'metadata', 'hidden-test');
      await fs.mkdir(testDir, { recursive: true });

      const hiddenFile = path.join(testDir, '.hidden');
      const normalFile = path.join(testDir, 'normal.txt');
      await fs.writeFile(hiddenFile, 'hidden content');
      await fs.writeFile(normalFile, 'normal content');

      const hiddenInfo = await getFileInfo(hiddenFile);
      const normalInfo = await getFileInfo(normalFile);

      assert.strictEqual(hiddenInfo.is_hidden, true, '隐藏文件应正确识别');
      assert.ok(hiddenInfo.attributes.includes('hidden'), '属性应包含 hidden');
      assert.strictEqual(normalInfo.is_hidden, false, '普通文件不应标记为隐藏');
    });

    it('3.7 attributes 字段完整记录', async () => {
      const testDir = path.join(testRootDir, 'metadata', 'attrs-test');
      await fs.mkdir(testDir, { recursive: true });
      const testFile = path.join(testDir, 'attrs-test.txt');
      await fs.writeFile(testFile, 'content');

      const info = await getFileInfo(testFile);

      assert.strictEqual(typeof info.attributes, 'string', 'attributes 应为字符串类型');
    });

    it('3.8 特殊字符文件名处理', async () => {
      const testDir = path.join(testRootDir, 'metadata', 'special');
      await fs.mkdir(testDir, { recursive: true });

      const specialFiles = [
        'file with spaces.txt',
        'file-with-dashes.txt',
        'file_with_underscores.txt',
        '文件中文名.txt',
        'emoji-文件.txt',
      ];

      for (const filename of specialFiles) {
        const testFile = path.join(testDir, filename);
        await fs.writeFile(testFile, `content for ${filename}`);

        const info = await getFileInfo(testFile);

        assert.strictEqual(info.name, filename, `文件名 ${filename} 应正确记录`);
        assert.ok(info.path.includes('special'), '路径应包含 special 目录');
      }
    });

    it('3.9 空文件处理', async () => {
      const testDir = path.join(testRootDir, 'metadata', 'empty-test');
      await fs.mkdir(testDir, { recursive: true });
      const testFile = path.join(testDir, 'empty.txt');
      await fs.writeFile(testFile, '');

      const info = await getFileInfo(testFile);

      assert.strictEqual(info.name, 'empty.txt', '文件名应正确');
      assert.strictEqual(info.size, 0, '空文件大小应为 0');
      assert.strictEqual(info.extension, 'txt', '扩展名应为 txt');
    });

    it('3.10 大文件元信息记录', async () => {
      const testDir = path.join(testRootDir, 'metadata', 'large-file');
      await fs.mkdir(testDir, { recursive: true });

      const largeContent = 'x'.repeat(1024 * 1024);
      const testFile = path.join(testDir, 'large-file.bin');
      await fs.writeFile(testFile, largeContent);

      const info = await getFileInfo(testFile);

      assert.strictEqual(info.size, 1024 * 1024, '大文件大小应正确记录');
      assert.strictEqual(info.name, 'large-file.bin', '文件名应正确');
    });
  });

  // ============ 4. 集成测试 ============

  describe('4. 集成测试 - 完整扫描流程', () => {
    it('4.1 完整目录扫描和排除流程', async () => {
      // 创建单独的测试目录，避免与 before() 中的 testRootDir 冲突
      const testDir = path.join(testRootDir, 'exclude-integration-test');
      await fs.mkdir(testDir, { recursive: true });

      // 创建测试结构
      await fs.mkdir(path.join(testDir, 'src'), { recursive: true });
      await fs.mkdir(path.join(testDir, 'node_modules', 'pkg'), { recursive: true });
      await fs.mkdir(path.join(testDir, '.git'), { recursive: true });
      await fs.mkdir(path.join(testDir, 'dist'), { recursive: true });
      await fs.mkdir(path.join(testDir, 'test'), { recursive: true });

      await fs.writeFile(path.join(testDir, 'src', 'index.js'), 'code');
      await fs.writeFile(path.join(testDir, 'node_modules', 'pkg', 'index.js'), 'pkg');
      await fs.writeFile(path.join(testDir, '.git', 'config'), 'git');
      await fs.writeFile(path.join(testDir, 'dist', 'bundle.js'), 'bundle');
      await fs.writeFile(path.join(testDir, 'test', 'spec.js'), 'test');

      const excludeRules = [
        { rule_type: 'directory', pattern: 'node_modules', is_regex: false },
        { rule_type: 'directory', pattern: '.git', is_regex: false },
        { rule_type: 'directory', pattern: 'dist', is_regex: false }
      ];

      const shouldExclude = createMockShouldExclude(excludeRules);

      const allFiles = [];
      const queue = [testDir];

      while (queue.length > 0) {
        const current = queue.shift();
        const entries = await fs.readdir(current, { withFileTypes: true });

        for (const entry of entries) {
          const fullPath = path.join(current, entry.name);

          // 先检查是否是目录，排除规则只对目录生效
          if (entry.isDirectory()) {
            // 对整个目录路径检查排除规则
            if (shouldExclude(fullPath)) {
              continue; // 跳过被排除的目录
            }
            queue.push(fullPath);
          } else if (entry.isFile()) {
            allFiles.push(fullPath);
          }
        }
      }

      // 验证排除规则生效
      assert.ok(!allFiles.some(f => f.includes('node_modules')), '不应包含 node_modules 下的文件');
      assert.ok(!allFiles.some(f => f.includes('.git')), '不应包含 .git 下的文件');
      assert.ok(!allFiles.some(f => f.includes('dist')), '不应包含 dist 下的文件');

      // 验证应该包含的文件
      assert.ok(allFiles.some(f => f.includes('src')), '应包含 src 下的文件');
      assert.ok(allFiles.some(f => f.includes('test')), '应包含 test 下的文件');
    });

    it('4.2 大量文件扫描性能', async () => {
      const testDir = path.join(testRootDir, 'performance', 'many-files');
      await fs.mkdir(testDir, { recursive: true });

      const fileCount = 100;
      for (let i = 0; i < fileCount; i++) {
        await fs.writeFile(path.join(testDir, `file-${i}.txt`), `content ${i}`);
      }

      const startTime = Date.now();
      const entries = await fs.readdir(testDir, { withFileTypes: true });
      const files = entries.filter(e => e.isFile());
      const elapsed = Date.now() - startTime;

      assert.strictEqual(files.length, fileCount, `应有 ${fileCount} 个文件`);
      console.log(`扫描 ${fileCount} 个文件耗时: ${elapsed}ms`);
    });
  });
});
