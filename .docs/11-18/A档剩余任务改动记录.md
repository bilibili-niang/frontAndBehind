# A 档剩余任务改动记录

> 状态：进行中
> 日期：2026-11-18
> 关联文档：[A档剩余任务实施方案.md](./A档剩余任务实施方案.md)、[构建打包速度优化诊断.md](./构建打包速度优化诊断.md)
> 关联 TODO：资料库《攒点工具 · 11-18 提交剩余任务 TODO》#01/02/09/14/17/18

## 1. 改动总览

| # | 任务 | 状态 | 验证结果 |
|---|------|------|---------|
| 01 | pnpm 配置迁移到 pnpm-workspace.yaml | ✅ 完成 | install 零警告，lockfile overrides 版本不变（vue 3.5.39 / vue-router 4.6.4） |
| 02 | dev 移除 ESLint 插件 | ✅ 完成 | 引用归零；development 模式构建 7480 模块通过 |
| 09 | 后端 lint 存量清理 | ✅ 完成 | lint EXIT=0 零错误；typecheck EXIT=0 |
| 14 | 小程序 gsap 依赖清理 | ✅ 完成 | 源码零引用；lockfile 已移除（Packages: -1） |
| 17 | CSP unsafe-eval 收紧 | ✅ 完成（构建态验证） | 移除后 build + typecheck + 79 测试全过；产物 0 处 eval/new Function |
| 18 | 基准项目扩展 | ✅ 完成 | vueuse-core / element-plus 首测通过（数据见 §3） |
| 附加 | code-scope contracts alias 修复 | ✅ 完成 | vite build EXIT=0（此前因 dist 缺 LINK_STATUS 构建失败） |
| 附加 | admin lint 崩溃修复 | ✅ 完成 | 补缺失的 `.gitignore`（`--ignore-path` 指向它但文件从未入库）；清理 `isTest` 级联残留；`move-dist.mjs` 空块加注释（既有问题）。前端 lint 归零 |

## 2. 主要改动明细

### 2.1 frontApps 配置（01 / 02）

- `frontApps/pnpm-workspace.yaml`：新增 `overrides`（vue 3.5.39 / vue-router 4.6.4）与 `onlyBuiltDependencies`（electron、esbuild、@swc/core、@parcel/watcher、core-js、vue-demi、sass-embedded）。
- `frontApps/package.json`：删除整个 `pnpm` 段；删除 `vite-plugin-eslint` 依赖。
- `frontApps/apps/admin/vite.config.ts`：删除 eslint import、`isDev` 变量及 dev-only 插件块。
- 原理：pnpm 10 从 package.json 读 `onlyBuiltDependencies` 已废弃；vite-plugin-eslint 与 lint 命令/git hook 能力重叠，拖慢热更新。

### 2.2 backend lint 清理（09）

36 处清零，改动模式三类：
- 删除未使用 import（Blog/Workflow/Quiz 等纯死代码，逐符号核对零引用后删）；
- 本地未用变量加 `_` 前缀（保留赋值副作用，如 `main.ts` 的 envCfg fail-fast 校验）;
- `mailTemplates.ts` 4 处全角空格 U+3000 → 普通空格（邮件 HTML 排版语义不变）。

踩坑记录（重要，防复发）：
1. `schema/blog/BlogArticleTag.ts` / `BlogUserAction.ts`：`@Index` 在装饰器参数中使用（`unique: true`），`Unique` 装饰器才未用——批量替换时删错符号导致 typecheck 失败，已修正为保留 Index 删 Unique。
2. `GoldService` 的 `shouldLog`：lint 报未使用但实际在 205 行使用——系批量脚本中间态产生的假象，恢复导入后 lint/typecheck 双绿。教训：批量改 import 后必须 lint + typecheck 双验证，不能只看其一。

### 2.3 mini-app（14）

- `mini-app/packages/utils/package.json`：删除 `gsap` 依赖；lockfile 同步更新。

### 2.4 code-scope（17 + 附加修复）

- `apps/code-scope/index.html`：CSP `script-src` 移除 `'unsafe-eval'`。依据：当前源码无 antd/cssinjs 依赖（旧注释的收紧理由已过时），产物扫描 0 处 `eval`/`new Function`，无 Vue 运行时模板编译。原注释同步更新。
- **附加修复** `apps/code-scope/vite.config.ts`：新增 `@zandian/contracts` alias 指向 TS 源码（与 admin 同款策略）。原因：今天提交 `82b62b66`（META_SOURCES 下沉契约）使 `packages/config` 重导出 `LINK_STATUS`，而 contracts 的 `dist/` 是 CJS 产物（`__exportStar` 动态重导出），Rollup 静态分析无法识别，构建报 `"LINK_STATUS" is not exported`；且 dist 与 src 存在不同步风险（src 14:30 改、dist 14:22 建）。**这是今天契约提交引入的构建回归，已修复。**

### 2.6 附加修复（复核时发现）

- `frontApps/apps/admin/.gitignore`：新建（该文件从未入库，而 lint 脚本 `--ignore-path .gitignore` 依赖它，本地缺失导致 lint 直接崩溃）。
- `frontApps/apps/admin/vite.config.ts`：删除 `isTest` 变量（删 visualizer/isDev 后的级联未使用残留）。
- `frontApps/apps/admin/scripts/move-dist.mjs`：空 `catch {}` 块加注释（既有 lint 错误，非本次引入，顺手清零）。

### 2.7 基准项目扩展（18）

- `code-scope/.test/fixtures/vueuse-core`（@vueuse/core 15.0.0，npm pack）
- `code-scope/.test/fixtures/element-plus`（2.14.8，npm pack，6891 文件/57M）
- fixtures 目录已 gitignore（章程 §7），不进 git。

## 3. 基准首测结果（待 element-plus 完成后补全）

| 项目 | 规模 | 耗时 | 结果 | 状态 |
|------|------|------|------|------|
| @vueuse/core 15.0.0 | 4 文件（dist 改名 pkg-dist 绕开排除） | 1.3s | 860 符号/0 边/187 问题 | ⚠️ 全为公共 API 误报 |
| element-plus 2.14.8 | 4270 文件 / 14669 符号 / 11260 边 | 278s | 746 未引用文件/552 未引用导出，共 1298 条，解析失败 0 | ⚠️ 以公共 API 误报为主，规模性能达标 |

**关键发现**：
1. npm 库包的"未引用"全是**公共 API 误报**——库的对外导出本就无内部消费者。引擎的"未引用导出"检测对 library 形态项目系统性误报，印证调研文档 E1（框架隐式入口规则库）的必要性：需要"入口=package.json exports"的库形态识别。
2. **规模性能达标**：element-plus 4270 文件/14669 符号单次 278s（含 ts-morph 全量解析），无崩溃、解析失败 0；F10 万级场景的真实数据点。
3. 扫描器默认排除 `dist` 目录名，npm 包产物若全在 dist 则扫到 0 文件（vueuse 首测踩到，改名 pkg-dist 绕开）；这属于"库产物非源码"的固有限制（项目记忆 §1.2 已有记载），无需改引擎。

## 4. 未验证项 / 后续

1. **17 CSP 运行时走查**：构建态证据充分，但 Electron 窗口白屏与否需人工启动确认（无头环境无法验证 GUI）。回滚方式：恢复 index.html 的 `'unsafe-eval'` 一词。
2. **dev server 直启验证**（02）：沙箱拦截 `.vite/deps` 缓存清理（498 文件超批量删除阈值），改用 development 模式构建验证配置加载，dev 热更新需人工确认。
3. code-scope `codeScope:build` 脚本引用不存在的 `typecheck` 脚本名（实际是 `codeScope:typecheck`），既有 bug 未修（超出本次范围）。

## 5. 回滚方式

- 01/02/14：`git revert` 对应 commit 即可，lockfile 同步还原。
- 09：均为删符号/加前缀，revert 单 commit。
- 17：恢复 index.html 中 `'unsafe-eval'` 一词 + vite.config.ts 注释。
- 附加 alias：删除 vite.config.ts 的 alias 块与 fileURLToPath import。
