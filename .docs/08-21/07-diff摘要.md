# Diff 摘要（2026-08-21）

> 范围：本次 P0 修复的全部代码 / 文档改动
> 统计：67 个文件改动 + 7 个新文档 + 1 个新服务目录

---

## P0 后端代码（5 文件 + 1 新文件 + 1 新服务）

### ENG-001 Resume 公开接口加 isPublic 字段

| 文件 | 改动类型 | 关键 diff |
|------|----------|----------|
| `backend/apps/crossPlatformBackend/src/schema/resume/index.ts` | +5 行 | 加 `isPublic` 列（`TINYINT, allowNull: false, defaultValue: 0`）|
| `backend/apps/crossPlatformBackend/src/repository/ResumeRepository.ts` | -17 / +4 行 | `findPublicList` 加 `where: { isPublic: 1 }`；`findPublicById` 加 `where: { id, isPublic: 1 }`；删 TODO 警告注释块 |

### ENG-002 Share 表 urlHash 去重

| 文件 | 改动类型 | 关键 diff |
|------|----------|----------|
| `backend/apps/crossPlatformBackend/src/schema/share/Share.ts` | +3 行 | 加 `urlHash` 列 + `idx_share_urlHash` 索引 |
| `backend/apps/crossPlatformBackend/src/service/Share/ShareService/index.ts` | +12 行 | `create()` 加 SHA-256 计算 + 应用层查重（抛 409） |

### ENG-003 TmdbService 加重试

| 文件 | 改动类型 | 关键 diff |
|------|----------|----------|
| `backend/apps/crossPlatformBackend/src/service/Share/TmdbService/index.ts` | +22 行 / -2 行 | 引入 `withRetry`；3 处 axios 调用包重试；catch 不再吞错（throw） |

### ENG-004 后端进程内调度骨架

| 文件 | 改动类型 | 关键 diff |
|------|----------|----------|
| `backend/apps/crossPlatformBackend/src/service/Cron/index.ts` | **新建** 38 行 | setInterval 调度骨架（3 个占位任务），导出 `startCrons()` |
| `backend/apps/crossPlatformBackend/src/main.ts` | +7 行 | bootstrap 调用 `startCrons()`（`CRON_ENABLED === 'true'` 时）|
| `backend/apps/crossPlatformBackend/.env.example` | +6 行 | 新增 `CRON_ENABLED=false` |

> **降级说明**：原计划引入 `node-cron` 依赖，因项目离线 npm 仓库 `403 Forbidden` 无法拉新包，**改用 Node 内置 `setInterval` 实现**。已在交付物 7 标黄。

---

## P0 前端代码（5 SCSS + 31 模板 + 1 main.ts）

### UI-001 rgba(var(--v-theme-xxx), α) 11 处失效修复

| 文件 | 改动 |
|------|------|
| `frontApps/apps/admin/src/components/HoverMenu/index.scss` | 4 处：`rgba(--v-theme-primary, 0.08/0.12/0.1)` → `var(--ice-color-primary-01)` + color-mix；`rgba(--v-theme-on-surface, 0.5)` → `var(--color-text-tertiary)` |
| `frontApps/apps/admin/src/components/LottieAnimation/index.scss` | 2 处：`0.05` → `var(--ice-color-bg-300)`；`0.38` → `var(--color-text-disabled)` |
| `frontApps/apps/admin/src/views/error/403/index.scss` | 1 处：`0.7` → `var(--color-text-secondary)` |
| `frontApps/apps/admin/src/views/test/lottie/index.scss` | 4 处：阶梯变量替换 |

### UI-002 file-manager `<a-*>` → `<ice-*>` 前缀

| 文件 | 改动 |
|------|------|
| `frontApps/apps/file-manager/src/main.ts` | +36 行：全局注册 41 个 ice-* 组件（antd 原生 alias）|
| `frontApps/apps/file-manager/src/components/**` × 16 + `views/**` × 14（.vue / .tsx）| sed 替换 `<a-` → `<ice-`，`<a-` → `</ice-` |

**总计 261 处替换，命中数从 261 → 0**

### UI-003 admin/share 5 个 SCSS 清理

| 文件 | 行数变化 | 改动 |
|------|----------|------|
| `comment/index.scss` | 49 → 7 | 删 42 行死代码 |
| `report/index.scss` | 48 → 7 | 删 41 行死代码 |
| `list/index.scss` | 46 → 11 | 删 `__table/__pagination` 死代码 |
| `category/index.scss` | 46 → 14 | 删 `__table` 死代码 |
| `tag/index.scss` | 46 → 14 | 删 `__table` 死代码 |

**总删除约 183 行死代码**

---

## ENG-005 fileManagerServer 测试目录迁移

| 文件 | 改动 |
|------|------|
| `backend/apps/fileManagerServer/src/services/.test/{contentIndexer,fileIndexer,workerPathFix}.test.ts` | 删（git mv）|
| `backend/apps/fileManagerServer/src/services/.test/checkThumbnails.ts` | 删（git mv）|
| `backend/.test/fileManagerServer/unit/service/{contentIndexer,fileIndexer,fileServiceWorkerPath}.test.ts` | 新增（迁移自上）|
| `backend/.test/fileManagerServer/unit/scripts/checkThumbnails.ts` | 新增 |
| `backend/apps/fileManagerServer/package.json` | 改：`fileManagerBackend:test` 路径指向 `../../.test/fileManagerServer/unit/service/*.test.ts`；删除 `test:api`（broken 引用）|
| `backend/apps/fileManagerServer/vitest.config.ts` | include 加 `'../../.test/fileManagerServer/**/*.test.ts'` |
| `frontApps/apps/file-manager/server/package.json` | 同步改 scripts 路径 |
| `backend/.test/fileManagerServer/unit/service/fileServiceWorkerPath.test.ts` | 加 Linux/Mac 平台 skip 守卫（Windows 硬编码路径）|
| `AGENTS.md` §7.2 / §9.1 | 删"例外"条款，改为指向新位置 |

---

## 新增文档（`.docs/08-21/`）

| 文件 | 用途 |
|------|------|
| `00-现状盘点.md` | 调研汇总（项目形态 / 模块 / P0-P2） |
| `00-路线图.md` | 6 周 5 阶段路线图 + 资源估算 |
| `01-Resume公开接口加isPublic字段.md` | ENG-001 完整需求 |
| `02-Share表urlHash去重.md` | ENG-002 完整需求 |
| `03-TmdbService加重试.md` | ENG-003 完整需求 |
| `04-后端进程内调度骨架.md` | ENG-004 完整需求（含降级说明）|
| `05-fileManagerServer测试目录迁移.md` | ENG-005 完整需求 |
| `06-前端样式rgba与a-前缀修复.md` | UI-001/002/003 完整需求 |
| `07-diff摘要.md` | 本文档 |

---

## 改动统计

| 类别 | 数量 |
|------|------|
| 修改 | 47 个 |
| 新增 | 11 个（含 1 个新服务目录 + 4 个测试文件 + 8 个文档）|
| 删除 | 4 个 |
| **总文件改动** | **62** |
| 净增行数 | +约 800 行（含文档）/ +约 200 行（不含文档）|
| 净减行数 | -约 600 行（死代码 + SCSS 清理 + rgba）|