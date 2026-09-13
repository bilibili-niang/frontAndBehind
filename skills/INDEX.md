# 项目 Skills 总目录

> 本目录是**所有 AI 工具读取的 skills 入口**。
> AGENTS.md 末尾会指引 AI 在开始任务前**先读本 INDEX.md** 找到对应 skill。

---

## How to use this INDEX

1. **AI 在每次任务开始前**：先读本 INDEX.md → 匹配当前任务到下表 → 加载对应 skill 的 SKILL.md
2. **如果任务跨多个 skill**：按"开发流程"列的顺序依次加载
3. **如果找不到对应 skill**：必须**先问用户**确认意图，再继续（不要自行编造规则）

---

## Skills 全景（按开发流程排序）

### 项目特定技能（skills/）

| # | Skill | 触发关键词 | 何时使用 |
|---|-------|-----------|---------|
| 0 | `docs-convention` | "写文档"/"改文档"/"补文档"/".docs/" | 项目任何文档的存放规范、命名、模板选择 |
| 1 | `requirement-writing` | "写需求"/"新功能文档"/"PRD" | 写新功能/新页面的需求文档 |
| 2 | `requirement-review` | "审查需求"/"需求评审" | 提交需求文档后、编码前的审查 |
| 3 | `implementation-guide` | "开发"/"实现"/"做这个需求" | 编码前的强制 7 步流程 |
| 4 | `vue-component-dev` | "新建组件"/"抽组件"/"封装组件" | 创建/抽离 .tsx 组件 |
| 5 | `style-writing` | 写 .scss/.css 文件、"手绘"/"涂鸦"/"doodle" | 涉及颜色/阴影/圆角/间距时，含手绘涂鸦风规范 |
| 6 | `css-variable-reference` | "查变量"/"颜色值"/"阴影值"/"doodle变量" | 查具体 CSS 变量值，含 `--doodle-*` 体系 |
| 7 | `use-search-table-modal` | "列表"/"弹窗"/"useSearchTable" | 列表查询 + 弹层展示 |
| 8 | `use-crud-form` | "useCrud"/"新增"/"编辑"/"删除"/"SchemaForm"/"toolbar" | 列表页 CRUD 表单与操作列 |
| 9 | `backend-response-contract` | "接口响应"/"分页协议"/"返回结构" | 新增/修改 API 响应 |
| 10 | `backend-controller-dev` | "写接口"/"controller"/"路由处理" | 后端 Controller 开发 |
| 11 | `backend-dto-dev` | "写DTO"/"定义类型"/"请求体验证" | 后端 DTO 定义与验证 |
| 12 | `backend-service-dev` | "写service"/"业务逻辑"/"service层" | 后端 Service 层开发 |
| 13 | `backend-swagger-doc` | "swagger"/"接口文档"/"tags分组" | Swagger API 文档编写 |
| 14 | `component-extract` | "抽组件"/"复用"/"公共化" | 决定"是否抽公共组件"时 |
| 15 | `package-development` | "建包"/"修改 @pkg" | 创建/修改 packages/* 下包 |
| 16 | `code-review-checklist` | "审查代码"/"提交前"/"review" | 提交 commit/MR 前自检 |
| 17 | `commit-message` | "提交"/"commit"/"生成提交信息" | 准备 commit 信息 |
| 18 | `bug-investigation` | "这个 bug"/"复现"/"为什么报错" | 复杂 bug 的系统化调查 |
| 19 | `systematic-debugging` | "调试"/"排查"/"根因"/"为什么报错" | 系统化调试流程，先定位根因再修复 |
| 20 | `ide-compatibility` | "Trae 报错"/"Claude 报错"/"工具问题" | AI 工具/平台问题 |
| 21 | `ui-style-guide` | "板报"/"画报"/"UI风格"/"组件风格" | 板报/画报风格UI约束，与项目CSS变量系统兼容 |
| 22 | `stylized-card-interaction` | "风格化卡片"/"卡片切换"/"卡片hover"/"卡片过渡" | 固定尺寸卡片的主题色、hover背景、摘要/详情切换与交互动画 |
| 23 | `sql-optimizer` | "慢查询"/"SQL优化"/"索引"/"N+1" | MySQL 查询优化、索引建议、执行计划分析 |
| 24 | `api-tester` | "测试接口"/"调接口"/"API测试" | REST 端点测试、响应验证 |
| 25 | `monorepo-manager` | "monorepo"/"依赖同步"/"workspace" | pnpm workspace 依赖管理、跨包问题排查 |
| 26 | `security-audit` | "安全审计"/"漏洞"/"密钥泄露" | 代码安全扫描、OWASP 审查、依赖 CVE 检查 |
| 27 | `ai-development-requirement` | "AI开发需求"/"需求分析" | AI 辅助需求开发 |
| 28 | `component-development-guide` | "组件开发指南"/"组件规范" | 组件开发最佳实践 |
| 29 | `temp-scripts` | "临时脚本"/"调试脚本"/"数据库脚本" | 临时脚本存放规范，必须放 `.temp/` 目录 |
| 30 | `ace-taffy` | "塔菲"/"taffy"/"永雏塔菲"/"小菲"/"猫叫"/"喵" | 调用永雏塔菲人格 skill，生成微博文案/开播口播/营业短句/对话回复（人格角色，非开发类） |
| 31 | `page-design` | "页面设计"/"UI设计"/"重构页面"/"页面丑"/"交互不合理"/"改版"/"优化页面" | 页面设计/改版全流程：用户任务→信息架构→线框→视觉层级→交互动效→状态自检，先出方案再编码 |
| 32 | `frontend-design` | "视觉设计"/"设计感"/"去AI味"/"避免模板化"/配合 page-design | Anthropic 官方视觉设计技能：独特视觉方向、排版、反模板默认款自检、两遍法（token方案→对照brief自检→编码） |
| 33 | `share-resource-actions` | "资源操作"/"管理员操作"/"加管理按钮"/"检测链接"/"下架上架"/"提码找回"/"TMDB刮削"/"ShareResourceActions" | 在展示单个分享资源的页面接入管理员操作按钮组，或扩展 share 域 WS 进度型异步任务 |
| 34 | `xiaohei` | "小黑配图"/"Ian风格"/"正文配图"/"配图建议" | 生成 Ian 风格中文正文配图（小黑 IP、纯白手绘） |
| 35 | `session-board` | "会话公告"/"session-board"/"群聊"/"多会话"/"并行会话"/"报到"/"撞车"/"群里问" | 多 AI 会话群聊协作（chat/ 三天一届单文件）：开工入群报到声明文件范围，git 写操作前必查群里消息防暂存区争用；跨会话问题直接群里问，其他会话接话讨论。随项目提交 |

### 全局技能（.zcode/skills/）

| # | Skill | 触发关键词 | 何时使用 |
|---|-------|-----------|---------|
| 1 | `brainstorming` | "头脑风暴"/"设计"/"探索需求" | 创造性工作前探索用户意图和需求 |
| 2 | `cavecrew` | "委派子代理"/"use cavecrew" | 压缩子代理输出，节省上下文空间 |
| 3 | `chinese-documentation` | "中文文档"/"写文档" | 中文技术文档编写规范 |
| 4 | `chinese-git-workflow` | "git工作流"/"分支管理" | 中文团队 Git 工作流规范 |
| 5 | `create-adaptable-composable` | "创建composable"/"可组合函数" | 创建可复用的 Vue composable |
| 6 | `dispatching-parallel-agents` | "并行代理"/"同时执行" | 并行派遣多个子代理执行任务 |
| 7 | `evolving-tone` | "语气"/"风格"/"调教" | 控制 LLM 输出语气风格 |
| 8 | `executing-plans` | "执行计划"/"按计划开发" | 按既定计划执行开发任务 |
| 9 | `finishing-a-development-branch` | "完成分支"/"合并分支" | 开发分支完成后的收尾工作 |
| 10 | `harness` | "团队启动"/"构建团队"/"agent架构" | 构建 agent 团队架构 |
| 11 | `imagegen` | "生成图片"/"创建图像"/"AI画图" | AI 生成或编辑图像 |
| 12 | `load-global-memory` | "加载记忆"/"读取记忆" | 加载全局记忆文件 |
| 13 | `mcp-builder` | "创建MCP"/"MCP工具" | 构建 MCP 工具/服务器 |
| 14 | `openai-docs` | "OpenAI文档"/"API文档" | 查询 OpenAI API 文档 |
| 15 | `plugin-creator` | "创建插件"/"plugin" | 创建 ZCode 插件 |
| 16 | `ponytail` | "ponytail"/"最简方案"/"lazy mode" | 强制使用最懒但有效的解决方案 |
| 17 | `project-context` | "项目上下文"/"项目结构" | SuperUtils 项目全局架构上下文 |
| 18 | `shared-backend-dev` | "后端开发"/"shared后端" | 通用后端开发技能 |
| 19 | `shared-frontend-dev` | "前端开发"/"shared前端" | 通用前端开发技能 |
| 20 | `skill-creator` | "创建技能"/"新建skill" | 创建新的 ZCode 技能 |
| 21 | `skill-installer` | "安装技能"/"install skill" | 安装 ZCode 技能 |
| 22 | `subagent-driven-development` | "子代理开发"/"代理驱动" | 使用子代理驱动开发流程 |
| 23 | `superutils-orchestrator` | "superutils开发"/"工具箱开发" | SuperUtils 项目前后端协作开发 |
| 24 | `test-driven-development` | "TDD"/"测试驱动" | 测试驱动开发流程 |
| 25 | `using-git-worktrees` | "git worktree"/"工作树" | 使用 Git worktree 并行开发 |
| 26 | `using-superpowers` | "superpowers"/"高级功能" | 使用 ZCode 高级功能 |
| 27 | `verification-before-completion` | "验证"/"完成前检查" | 完成任务前的验证流程 |
| 28 | `workflow-runner` | "运行工作流"/"workflow" | 执行预定义工作流 |
| 29 | `writing-plans` | "写计划"/"制定计划" | 编写开发计划 |
| 30 | `writing-skills` | "写技能"/"创建skill" | 编写 ZCode 技能文档 |
| 31 | `xiaohei` | "小黑配图"/"Ian风格" | 生成 Ian 风格中文正文配图 |
| 32 | `日报生成` | "生成日报"/"写日报"/"daily report" | 按 O/KR 格式生成工程师日报 |
| 33 | `生成svn提交信息` | "svn提交"/"svn commit" | 为 SVN 项目生成规范提交信息 |

### BMAD 方法论技能（.claude/skills/bmad-*）

> 由 BMAD-METHOD v6.12.0 installer 装入（2026-09-07）。29 个 skill，扫描路径 `.claude/skills/`。完整 BMAD 工作目录在项目根 `_bmad/`，文档输出在 `_bmad-output/`。
>
> **与本项目 `skills/` 开发规范 skill 不同**：BMAD skill 是多 agent 协作任务模板（brainstorming / PRD / arch / sprint 等），通过 `bmad-help` 入口调度；本项目 `skills/` 是开发规范（编码/审查/调试）。两者并存，互不替代。

| 阶段 | Skill | 触发词 | 用途 |
|------|-------|--------|------|
| Core | `bmad-help` | "bmad 怎么用" | BMAD 总入口，路由到任意 skill |
| Core | `bmad-brainstorming` | "头脑风暴"/"想法" | 结构化创意发散 |
| Core | `bmad-advanced-elicitation` | "深挖需求" | 高级需求引导 |
| Core | `bmad-forge-idea` | "锻造想法" | 概念验证 |
| Core | `bmad-deep-recon` | "深度调研" | 深度技术调研 |
| Core | `bmad-party-mode` | "多角色讨论" | 多视角评审 |
| Core | `bmad-review` | "BMAD审查" | BMAD 输出审查 |
| Core | `bmad-customize` | "定制 BMAD" | 自定义 BMAD 配置 |
| BMM Agent | `bmad-agent-analyst` | "分析师" | 业务分析 agent |
| BMM Agent | `bmad-agent-pm` | "PM" | 产品经理 agent |
| BMM Agent | `bmad-agent-architect` | "架构师" | 架构设计 agent |
| BMM Agent | `bmad-agent-dev` | "开发者" | 开发执行 agent |
| BMM Agent | `bmad-agent-ux-designer` | "UX" | UX 设计 agent |
| Plan | `bmad-product-brief` | "产品简报" | 写产品简报 |
| Plan | `bmad-prd` | "PRD" | 写产品需求文档 |
| Plan | `bmad-prfaq` | "PRFAQ" | 写 PRFAQ 文档 |
| Plan | `bmad-spec` | "规格说明" | 写技术规格 |
| Plan | `bmad-architecture` | "架构设计" | 架构方案 |
| Plan | `bmad-ux` | "UX设计" | UX 方案 |
| Plan | `bmad-create-epics-and-stories` | "史诗故事" | 拆史诗与故事 |
| Plan | `bmad-sprint-planning` | "冲刺规划" | 迭代计划 |
| Plan | `bmad-project-context` / `bmad-generate-project-context` | "项目上下文" | 项目知识生成 |
| Ship | `bmad-build` | "BMAD构建" | 全流程构建 |
| Ship | `bmad-build-auto` | "自动构建" | 自动化构建 |
| Ship | `bmad-code-review` | "BMAD代码审查" | BMAD 流程的代码审查 |
| Ship | `bmad-correct-course` | "纠正方向" | 迭代纠偏 |
| Ship | `bmad-qa-generate-e2e-tests` | "E2E测试" | 生成端到端测试 |
| Ship | `bmad-walkthrough` | "BMAD走查" | 走查演示 |
| Ship | `bmad-retrospective` | "BMAD回顾" | 迭代回顾 |

### agents 专属技能（.agents/skills/，当前仅声明，未安装）

| # | Skill | 触发关键词 | 何时使用 |
|---|-------|-----------|---------|
| 1 | `ai-collab-token-save` | "节省token"/"降低成本" | AI 协作 token 节省策略 |
| 2 | `find-skills` | "查找技能"/"find skills" | 搜索可用技能 |

---

## 典型工作流

### A. 新功能开发（最常见）

```
1. requirement-writing    → 写 .docs/<月-日>/xxx需求.md
2. requirement-review     → 审查完整性、可实现性
3. implementation-guide   → 7 步流程
4. (按需加载)
   - vue-component-dev    → 新建/抽组件
   - style-writing        → 写样式
   - use-search-table-modal → 列表+弹窗
   - use-crud-form        → CRUD 表单与操作列
   - backend-response-contract → 后端接口
5. code-review-checklist  → 提交前自检
6. commit-message         → 生成 commit 信息
```

### B. 修 bug

```
1. systematic-debugging   → 系统化四阶段调试（先根因后修复）
2. bug-investigation      → 复杂 bug 的 6 步调查法（若需要）
3. (按需加载相关 skill)
4. code-review-checklist  → 修复后自检
5. commit-message         → 生成 commit 信息
```

### C. 纯重构 / 清理

```
1. implementation-guide   → 7 步流程（重点在"读现有代码"）
2. component-extract      → 决定是否抽组件
3. code-review-checklist  → 自检
4. commit-message         → 生成 commit 信息
```

### D. 后端接口开发（新增 API）

```
1. backend-dto-dev        → 定义请求/响应类型
2. backend-controller-dev → 编写 Controller（routeConfig + tags）
3. backend-service-dev    → 编写业务逻辑
4. backend-swagger-doc    → 完善 Swagger 文档
5. backend-response-contract → 确保响应格式统一
6. code-review-checklist  → 提交前自检
7. commit-message         → 生成 commit 信息
```

### E. 后端修复 bug

```
1. bug-investigation       → 系统化调查（若静态分析无法定位）
2. systematic-debugging    → 四阶段调试流程
3. (按需加载相关 skill)
4. code-review-checklist  → 修复后自检
5. commit-message         → 生成 commit 信息
```

---

## SKILL.md 文件结构规范

每个 skill 必须遵守：

```markdown
---
name: <kebab-case>
description: <中文，含 WHAT + WHEN + 触发词，≤ 200 字符>
---

# <Skill 标题>

## 何时使用
- 触发条件 1
- ...

## 何时不使用
- ...

## 强制阅读
- AGENTS.md 第 X 节
- 项目内源码路径

## 关键规则（Must Follow）
1. ...
2. ...

## 真实范例（项目内代码）
- 好例：[path/to/good.tsx](file:///...)
- 反例：[path/to/bad.tsx](file:///...)

## Checklist
- [ ] ...

## 常见错误
- ...
```

**frontmatter 字段约束**：仅使用 `name` + `description` 两个字段。其他字段（`allowed-tools` 等）仅 Claude Code 支持，**避免使用以保证 Trae 兼容**。

---

## 如何新增一个 skill

1. **必须先和用户确认**：是否真的需要新 skill？还是应该归到现有 skill？
2. 创建 `skills/<skill-name>/SKILL.md`
3. 按上述结构编写
4. 更新本 INDEX.md 全景表
5. 同步 AGENTS.md 的 Skills 索引表
6. 在用户后续使用中观察是否被 AI 正确触发；如未触发，优化 `description` 的关键词

---

## 关键约束（所有 skill 通用）

| 约束 | 说明 |
|------|------|
| **中文为主** | skill 内容中文，英文技术术语保留 |
| **真实范例** | 引用项目内真实代码路径（`file:///...`），不用伪代码 |
| **frontmatter 极简** | 仅 `name` + `description`，不冒险用其他字段 |
| **description ≤ 200 字符** | Trae 限制更严 |
| **目录名 kebab-case** | `vue-component-dev`，不是 `vueComponentDev` |
| **SKILL.md 目标 ≤ 200 行** | 超长内容拆到 `references/` 子文件（2026-08 实测仍有 9 个超 200 行：style-writing 708、css-variable-reference 634 等，待拆分） |

---

## 工具发现配置（参考）

各 AI 工具默认扫描的 skills 目录：

| 工具 | 默认扫描目录 | 需配置项 |
|------|------------|---------|
| Trae | `.opencode/skills/`、`.trae/skills/` | `.trae/settings.json` |
| Claude Code CLI | `.claude/skills/` | `.claude/settings.json` 的 `additionalDirectories` |
| OpenCode | `.opencode/skills/`、`.agents/skills/` | 自动发现 |
| GitHub Copilot | `.github/skills/` | 不支持本项目 `skills/` |

**本项目 skills 在 `skills/`（无前导点）**。各工具需在配置中显式声明。

兜底：AGENTS.md 末尾的"AI 必读"段落。

---

## 技能清理记录

**最后更新：2026-08-26**

### 已删除的重复技能

从 `.agents/skills/` 删除了 29 个与 `.zcode/skills/` 重复的技能：
- brainstorming, chinese-code-review, chinese-commit-conventions, chinese-documentation, chinese-git-workflow, create-adaptable-composable, dispatching-parallel-agents, executing-plans, finishing-a-development-branch, mcp-builder, receiving-code-review, requesting-code-review, subagent-driven-development, systematic-debugging, test-driven-development, using-git-worktrees, using-superpowers, verification-before-completion, vue-best-practices, vue-debug-guides, vue-development-guides, vue-jsx-best-practices, vue-options-api-best-practices, vue-pinia-best-practices, vue-router-best-practices, vue-testing-best-practices, workflow-runner, writing-plans, writing-skills

从 `.zcode/skills/` 删除了冗余技能：
- codereview（功能不完整，保留 code-review-checklist）
- chinese-code-review（与项目技能重叠）
- receiving-code-review（合并到工作流）
- requesting-code-review（合并到工作流）
- git-commit（保留项目版 commit-message）
- chinese-commit-conventions（与项目技能重叠）
- 生成提交记录（功能太简陋）
- systematic-debugging（保留项目版）
- vue-best-practices（保留项目版 vue-component-dev）
- vue-development-guides（与项目版重叠）
- vue-debug-guides, vue-jsx-best-practices, vue-options-api-best-practices, vue-pinia-best-practices, vue-router-best-practices, vue-testing-best-practices（与项目版重叠）
- vue开发规范（功能太基础）

### 已优化的技能描述

- `cavecrew`：英文 → 中文
- `harness`：韩文 → 中文
- `ponytail`：英文 → 中文
- `imagegen`：英文 → 中文
- `evolving-tone`：移除不符合项目规范的表述
- `生成svn提交信息`：补充详细描述
