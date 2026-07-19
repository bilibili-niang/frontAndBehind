# CLAUDE.md 与 README 文档改进记录

> 日期：2026-07-16
> 范围：`CLAUDE.md`（+95/-16 行）+ `README.md`（5 处端口/栈修正）
> 触发：用户跑 `/init`，发现现有 CLAUDE.md 内容过时 / 与实际代码不一致

---

## 1. 背景

`/init` 语义：已存在 CLAUDE.md 时输出改进建议清单。本次改进分三批：
- 批 1：事实修正（端口 / Controller 数 / skill 数）+ 核心规则补全
- 批 2：可选改进（BMAD agent 数 / type 表 / 维护标记）
- 批 3：README 同步 + §8.4 状态复核 + 文档记录

---

## 2. 事实修正（与实际代码核对后）

| 项 | 修正前 | 修正后 | 核对依据 |
|----|--------|--------|----------|
| fileManagerServer 端口 | 3001（README/CLAUDE.md/AGENTS.md 都错） | **30999**（`main.ts` 默认） | `backend/apps/fileManagerServer/src/main.ts:31` |
| fileManagerServer 栈 | Express（README）/ koa-router（CLAUDE.md）/ Koa（AGENTS.md） 三处不一致 | **Koa 2.x + koa-router** | `main.ts:24` 用 `createKoaApp`，`package.json` 关键词 `koa` |
| Admin 前端端口 | 5173（README） | **3300** | `vite.config.ts` 默认端口 |
| admin 后端 Controller 数 | 19 + 2 SEO | **21 业务域** | `src/controller/` 实际目录 |
| 项目 skill 总数 | 22 | **26**（INDEX.md 全景表，含两个并列 #21） | `skills/INDEX.md` |
| BMAD agent 数 | 10 角色 | **11**（master/analyst/pm/architect/dev/quinn/sm/ux-designer/tech-writer/quick-flow-solo-dev/help） | `.claude/skills/bmad-*/SKILL.md` 实际 11 个 |

---

## 3. 规则补全

### CLAUDE.md 新增内容

- §0.1 测试账号（`admin/123456` / `guest/123456`）—— AI 调试直接用，不询问
- §0 准则表加 `团队启动` / `/bmad-*` 前缀触发映射
- §3 根目录命令加 `pnpm api:test:all`
- §3 独立工作区加 `fileManagerBackend:dev:quiet` / `:debug` / `:test:everything` 等 6 个 script
- §3 测试表加单文件测试命令（`tsx --test` / `node --test`）
- §4 加 mini-app 包结构（`@pkg/deck` / `@pkg/survey` / `@pkg/shared`）
- §6 加 type 表（feat/fix/docs/style/refactor/perf/test/build/ci/chore）
- §6.5 环境变量表（`crossPlatformBackend` / `fileManagerServer` / admin front / mini-app）
- §6.6 CI 与部署（GitHub Actions + `TAILWIND_DISABLE_OXIDE=1` + Vercel + superutils.db 禁提交）
- §7 速查加 5 行（`ant-design-vue` 直引 / 单文件 >1000 行 / fileManagerServer SQL / 调试清理 / 测试位置例外）
- §8.5 加 fileManagerServer SQL 废弃行 + 「持续维护中」标记

### README.md 修正

- §技术栈：fileManagerServer Express → Koa + koa-router
- §访问地址：Admin 前端 5173 → 3300；文件管理后端 3001 → 30999
- §顶层目录速查：fileManagerServer 描述同步
- §项目简介：去掉 Express 字样

---

## 4. §8.4 方案状态复核（2026-07-16）

| 方案 | 原状态 | 复核后 | 依据 |
|------|--------|--------|------|
| 方案 1：全量请求日志 | 待实施 | schema + Repository 已落地，**中间件接入待实施** | `RequestLogRepository.ts` 存在，app/index.ts 未引用 |
| 方案 2：SEO 后端化 | 进行中 | ✅ **已落地** | `SeoController` + `SeoProtocolController` + `SeoCronService` 都存在 |
| 方案 3：BMAD 集成 | 规划阶段 | ✅ **已落地**（11 skill） | `.claude/skills/bmad-*/SKILL.md` 实际 11 个 |

CLAUDE.md §8.4 已同步更新。

---

## 5. 未做项（后续可优化）

| 项 | 说明 | 批 4 状态 |
|----|------|----------|
| AGENTS.md 与 README 同源差异 | AGENTS.md fileManagerServer 端口 3001 过期 | ✅ 已改（3001 → 30999，两处） |
| `useSearchTable` 业务使用率 | §8.3 缺口复核 | ✅ 0 引用（仍准确） |
| `_workspace/` superutils-orchestrator 使用率 | §8.3 缺口复核 | ✅ 1 个文件（仍准确） |
| `reqResolve` / `reqToast` 补全率 | 复核：6 处 / 2 文件 | ✅ 已复核，仍偏低 |
| `useTableAction` 引用率 | §8.3 未列，复核 0 引用 | ✅ 同步加入 §8.3 |

---

## 6. 改动文件清单

- `CLAUDE.md` —— +119/-16（约 423 行）
- `README.md` —— 6 处端口/栈修正
- `AGENTS.md` —— fileManagerServer 端口 3001 → 30999（2 处）
- `.docs/07-16/CLAUDE.md与README文档改进记录.md` —— 本文件

未做 `git commit`（遵守 AGENTS.md 强制规则：用户说"现在帮我 commit"之前不能 commit）。