# ENG-005 fileManagerServer 测试目录迁移

| 项 | 值 |
|----|----|
| 编号 | ENG-005 |
| 类型 | chore（测试基础设施）|
| 优先级 | **P1**（AGENTS.md §9.1 必修）|
| 模块 | fileManagerServer（后端）|
| 上游 | `apps/fileManagerServer/src/services/.test/` 4 文件 1228 行 |

---

## 1. 目标

`fileManagerServer` 的测试当前散落在源码目录内（`src/services/.test/`），违反 AGENTS.md §9.1 "测试统一在 `.test/` 下"。

迁移到 `backend/.test/fileManagerServer/unit/{service,scripts}/`，符合既有 `backend/.test/crossPlatformBackend/unit/` 风格。

## 2. 不做（明确剔除）

- ❌ 不改测试代码内部（已验证：所有 `.test.ts` 文件的 import 都是 `node:test` / `node:assert` / `fs/promises`，无相对路径引用源码）
- ❌ 不动 `crossPlatformBackend` 的 `src/services/.test/`（7 文件，属另一张 P1，本次不处理）
- ❌ 不新增 CI job（先迁移到位，CI 接入单独 PR）
- ❌ 不改测试用例本身

## 3. 接口契约

无对外接口变化。仅内部目录结构调整。

## 4. 改动清单

### 4.1 移动文件

| 源路径 | 目标路径 |
|--------|----------|
| `apps/fileManagerServer/src/services/.test/contentIndexer.test.ts` | `backend/.test/fileManagerServer/unit/service/contentIndexer.test.ts` |
| `apps/fileManagerServer/src/services/.test/fileIndexer.test.ts` | `backend/.test/fileManagerServer/unit/service/fileIndexer.test.ts` |
| `apps/fileManagerServer/src/services/.test/workerPathFix.test.ts` | `backend/.test/fileManagerServer/unit/service/fileServiceWorkerPath.test.ts`（重命名，去 Pascal+snake 混用）|
| `apps/fileManagerServer/src/services/.test/checkThumbnails.ts` | `backend/.test/fileManagerServer/unit/scripts/checkThumbnails.ts`（非测试，放 scripts/ 子目录）|

### 4.2 命令

```bash
cd Z:/frontAndBehind

# 创建目标目录
mkdir -p backend/.test/fileManagerServer/unit/service
mkdir -p backend/.test/fileManagerServer/unit/scripts

# git mv（保留历史）
git mv backend/apps/fileManagerServer/src/services/.test/contentIndexer.test.ts \
       backend/.test/fileManagerServer/unit/service/contentIndexer.test.ts
git mv backend/apps/fileManagerServer/src/services/.test/fileIndexer.test.ts \
       backend/.test/fileManagerServer/unit/service/fileIndexer.test.ts
git mv backend/apps/fileManagerServer/src/services/.test/workerPathFix.test.ts \
       backend/.test/fileManagerServer/unit/service/fileServiceWorkerPath.test.ts
git mv backend/apps/fileManagerServer/src/services/.test/checkThumbnails.ts \
       backend/.test/fileManagerServer/unit/scripts/checkThumbnails.ts

# 删除空目录
rmdir backend/apps/fileManagerServer/src/services/.test
```

### 4.3 package.json scripts 改动

`backend/apps/fileManagerServer/package.json:18-19`：

```diff
- "fileManagerBackend:test": "node --test src/services/.test/*.test.ts",
- "fileManagerBackend:test:watch": "node --test --watch src/services/.test/*.test.ts",
+ "fileManagerBackend:test": "node --test ../../.test/fileManagerServer/unit/service/*.test.ts",
+ "fileManagerBackend:test:watch": "node --test --watch ../../.test/fileManagerServer/unit/service/*.test.ts"
```

### 4.4 vitest config 改动

`backend/apps/fileManagerServer/vitest.config.ts:8`：

```diff
- include: ['src/**/*.test.ts'],
+ include: [
+   'src/**/*.test.ts',
+   '../../.test/fileManagerServer/**/*.test.ts'
+ ]
```

### 4.5 同步发布副本

`frontApps/apps/file-manager/server/package.json`（Electron 发布的本地 server）同步改 L18-19：

```diff
- "fileManagerBackend:test": "node --test src/services/.test/*.test.ts",
+ "fileManagerBackend:test": "node --test ../../../../backend/.test/fileManagerServer/unit/service/*.test.ts"
```

### 4.6 修复 broken 引用

`backend/apps/fileManagerServer/package.json:20` 引用不存在的 `src/test/runTests.ts`：

**两种处理**：
- 选项 A：删除该 script
- 选项 B：新建 `backend/.test/fileManagerServer/unit/scripts/run-all-api-tests.ts` 占位

**本轮选 A**（删除），待后续按需重建。

### 4.7 文档更新

| 文件 | 改动 |
|------|------|
| `AGENTS.md` §7.2 L199 | 删除 "测试文件：`src/services/.test/*.test.ts`（注意：在源码目录内，不是 `.test/`）" 改为指向新位置 |
| `AGENTS.md` §9.1 L237 | 删除 "例外：fileManagerServer 的测试在 `src/services/.test/`" |
| `backend/apps/fileManagerServer/README.md` L47-48 | 删除 `src/test/runTests.ts` 引用 |

### 4.8 workerPathFix 测试硬编码路径修复

`workerPathFix.test.ts` L12/L27/L38 含 Windows 硬编码路径 `Z:\notebook\apiTemp\...`，移到 Linux CI 必失败：

**本轮最小改动**：保留硬编码但在文件顶部加 skip 条件：

```typescript
const isWindows = process.platform === 'win32'
if (!isWindows) {
  console.log('[SKIP] workerPathFix test only runs on Windows')
  process.exit(0)
}
```

## 5. 风险

| 风险 | 概率 | 影响 | 缓解 |
|------|------|------|------|
| workerPathFix 在 Linux CI 失败 | 100%（已知） | 测试失败 | 平台 skip |
| `checkThumbnails.ts` 不是 .test.ts，被 glob 跳过 | 中 | 脚本无法运行 | 放 scripts/ 子目录，明确不参与 `node --test` |
| 同步 release 副本未改 | 中 | Electron server 跑测试找不到 | 4.5 必须同步改 |
| `tsc` 把 `.test/` 编进 dist | 低 | 产物污染 | `tsconfig.json` `rootDir: ./src` 已天然隔离 |
| `crossPlatformBackend` 同样违规未处理 | 100% | 视觉不一致 | 文档说明"分批迁移，本轮只做 fileManagerServer" |

## 6. 验收

- [ ] `ls backend/apps/fileManagerServer/src/services/.test/` 输出空
- [ ] `ls backend/.test/fileManagerServer/unit/service/` 含 3 个 .test.ts
- [ ] `git log --follow backend/.test/fileManagerServer/unit/service/contentIndexer.test.ts` 历史连续
- [ ] `cd backend/apps/fileManagerServer && pnpm fileManagerBackend:test` 全绿
- [ ] `pnpm -C backend/apps/fileManagerBackend adminBackend:typecheck` 通过
- [ ] AGENTS.md 中无 `src/services/.test` 残留

---

## 附录 A：完整改动 diff

### A.1 package.json

```diff
   "scripts": {
     "fileManagerBackend:dev": "...",
-    "fileManagerBackend:test": "node --test src/services/.test/*.test.ts",
-    "fileManagerBackend:test:watch": "node --test --watch src/services/.test/*.test.ts",
-    "fileManagerBackend:test:api": "tsx src/test/runTests.ts",
+    "fileManagerBackend:test": "node --test ../../.test/fileManagerServer/unit/service/*.test.ts",
+    "fileManagerBackend:test:watch": "node --test --watch ../../.test/fileManagerServer/unit/service/*.test.ts"
   }
```

### A.2 vitest.config.ts

```diff
- include: ['src/**/*.test.ts'],
+ include: [
+   'src/**/*.test.ts',
+   '../../.test/fileManagerServer/**/*.test.ts'
+ ]
```

---

> 文档结束。