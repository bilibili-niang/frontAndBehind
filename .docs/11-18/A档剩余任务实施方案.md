# A 档剩余任务实施方案

> 日期：2026-11-18
> 作者：WorkBuddy
> 状态：已批准
> 关联：[攒点工具 · 11-18 提交剩余任务 TODO](https://www.workbuddy.cn/space/d/AkPNhOne5ODhTx4LJM6lVu)、[构建打包速度优化诊断.md](构建打包速度优化诊断.md)

## 1. 背景

2026-11-18 提交了一批代码与文档，文档中留下 27 条剩余任务。逐条对照当前代码后，确认其中 7 条属于纯本地低风险可落地项（A 档），用户确认执行 A 档全部。**封版 v0.3.0（TODO 15）本次跳过**——封版时机需单独拍板，且属于发布动作，不与其他改动混做。

## 2. 目标

- 消除 pnpm 10 配置漂移风险、dev 热更新的 ESLint 开销、小程序未使用依赖、后端 lint 存量错误。
- 收紧 CodeScope 的 CSP unsafe-eval，扩展基准项目集。
- 所有改动可在单工作区内回滚，逐项验证，不引入功能回退。

## 3. 备选方案

### 方案 A：一次性全改再统一验证

- 优点：省事。
- 缺点：出问题难定位是哪一项引入，违背"逐项可回滚"要求。

### 方案 B（选用）：逐项改 + 逐项验证

- 优点：每项独立提交/回滚，风险隔离；符合 implementation-guide 的"列影响面 → 编码 → 自测"流程。
- 缺点：验证命令多，耗时略长。

### 选型理由

6 项横跨 frontApps / mini-app / backend / code-scope 四个区域，互不耦合，方案 B 能把问题锁在单项内。

## 4. 影响面与实施计划

| # | 任务 | 改动文件 | 验证命令 |
|---|------|---------|---------|
| 01 | pnpm 配置迁移 | `frontApps/pnpm-workspace.yaml`（+）、`frontApps/package.json`（-pnpm 段） | `pnpm install --frozen-lockfile --ignore-scripts` + 比对 lockfile overrides |
| 02 | dev 移除 ESLint 插件 | `frontApps/apps/admin/vite.config.ts`（-import/注释/插件块）、`frontApps/package.json`（-依赖） | `adminFront:dev` 启动 + `adminFront:lint` 仍可用 |
| 09 | 后端 lint 存量清理 | `backend/apps/crossPlatformBackend/src/**`（散布文件） | `pnpm --filter @pkg/koa-api adminBackend:lint` 复跑到 0 |
| 14 | 小程序 gsap 清理 | `mini-app/packages/utils/package.json`、lockfile | 全仓 grep gsap 归零 + H5 构建 |
| 17 | CSP 收紧复核 | `frontApps/apps/code-scope/index.html` | 移除 unsafe-eval → build → 启动走查；异常即回退 |
| 18 | 基准项目扩展 | `codeScope/.test/fixtures/*`（解压产物）、`codeScope/项目记忆.md` | `codeScope:cli <fixture>` 跑批无异常 |

## 5. 关键纠偏（基于当前代码核对）

1. **TODO 01 描述有误**：`overrides` 在 pnpm 10.13.1 下仍生效（lockfile 第 7-9 行有 overrides 段且版本正确），真正必须迁的是 `onlyBuiltDependencies`（pnpm 10 breaking change）。迁移时三段整体搬移，保持等价。
2. **TODO 04 的 Sass 静默已完成**：`vite.config.ts:18` 与 `:297` 已加 `silenceDeprecations`，本次不再处理。
3. **TODO 26 D1 分发模式已拍板**：ADR-006 记录 2026-09-12 拍板"免费自用，架构预留开源"，仅调研文档未同步，本次只在收尾阶段纠偏文档。

## 6. 风险与回滚

| 风险 | 等级 | 回滚方案 |
|------|------|---------|
| pnpm 迁移后 install 失败或版本漂移 | P1 | 恢复 `package.json` 的 pnpm 段，删 workspace yaml 对应段，`pnpm install` |
| 移除 ESLint 后 dev 无即时提示 | P2 | 恢复 `vite.config.ts` 插件块与依赖；lint 命令始终可用兜底 |
| lint 清理误删有用变量 | P1 | 逐文件小步改，`adminBackend:typecheck` 验证 |
| gsap 清理后构建失败 | P1 | 恢复依赖声明 + `pnpm install` |
| CSP 收紧后 cssinjs 运行时报错 | P1 | 恢复 `'unsafe-eval'` 到 `index.html`，留档为"不可行需备案" |
| 基准扩展污染工作区 | P2 | fixtures 本就 gitignore，可整体删除 |

## 7. 验证清单

- [ ] 01：lockfile overrides 版本未变（vue 3.5.39 / vue-router 4.6.4）
- [ ] 02：dev 启动正常，`adminFront:lint` 可执行
- [ ] 09：`adminBackend:lint` 归零
- [ ] 14：全仓 gsap 零引用
- [ ] 17：build 通过 + 启动走查无 CSP 报错（或回退留档）
- [ ] 18：两个新基准包 CLI 跑批无异常

## 8. 后续行动

- 收尾阶段写改动记录文档，并把纠偏同步回资料库 TODO 清单。
- B 档 12 条、C 档 8 条待用户另行排期；TODO 15 封版待拍板。
