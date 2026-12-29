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
| 0 | `docs-convention` | "写文档"/"改文档"/"补文档"/".docs/" | 项目任何文档的存放规范、命名、模板选择与公开仓库脱敏 |
| 1 | `requirement-writing` | "写需求"/"新功能文档"/"PRD" | 写新功能/新页面的需求文档，遵守公开仓库隐私脱敏 |
| 2 | `requirement-review` | "审查需求"/"需求评审" | 提交需求文档后、编码前的完整性与隐私公开化审查 |
| 3 | `implementation-guide` | "开发"/"实现"/"做这个需求" | 编码前的强制 7 步流程 |
| 4 | `vue-component-dev` | "新建组件"/"抽组件"/"封装组件" | 创建/抽离 .tsx 组件 |
| 5 | `style-writing` | 写 .scss/.css 文件 | 涉及颜色/阴影/圆角/间距时，工程约束与写法 |
| 6 | `css-variable-reference` | "查变量"/"颜色值"/"阴影值" | 查已定义 CSS 变量值与禁止项 |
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
| 21 | `stylized-card-interaction` | "风格化卡片"/"卡片切换"/"卡片hover"/"卡片过渡" | 固定尺寸卡片的主题色、hover背景、摘要/详情切换与交互动画 |
| 22 | `sql-optimizer` | "慢查询"/"SQL优化"/"索引"/"N+1" | MySQL 查询优化、索引建议、执行计划分析 |
| 23 | `api-tester` | "测试接口"/"调接口"/"API测试" | REST 端点测试、响应验证 |
| 24 | `monorepo-manager` | "monorepo"/"依赖同步"/"workspace" | pnpm workspace 依赖管理、跨包问题排查 |
| 25 | `security-audit` | "安全审计"/"漏洞"/"密钥泄露" | 代码安全扫描、OWASP 审查、依赖 CVE 检查 |
| 26 | `temp-scripts` | "临时脚本"/"调试脚本"/"数据库脚本" | 临时脚本存放规范，放本地 `.temp/` 目录（不入库） |
| 27 | `ace-taffy` | "塔菲"/"taffy"/"永雏塔菲"/"小菲"/"猫叫"/"喵" | 调用永雏塔菲人格 skill，生成微博文案/开播口播/营业短句/对话回复（人格角色，非开发类） |
| 28 | `page-design` | "页面设计"/"UI设计"/"重构页面"/"页面丑"/"交互不合理"/"改版"/"优化页面" | 页面设计/改版全流程：用户任务→信息架构→线框→视觉层级→交互动效→状态自检，先出方案再编码 |
| 29 | `frontend-design` | "视觉设计"/"设计感"/"去AI味"/"避免模板化"/配合 page-design | Anthropic 官方视觉设计技能：独特视觉方向、排版、反模板默认款自检、两遍法（token方案→对照brief自检→编码） |
| 30 | `share-resource-actions` | "资源操作"/"管理员操作"/"加管理按钮"/"检测链接"/"下架上架"/"提码找回"/"TMDB刮削"/"ShareResourceActions" | 在展示单个分享资源的页面接入管理员操作按钮组，或扩展 share 域 WS 进度型异步任务 |
| 31 | `xiaohei` | "小黑配图"/"Ian风格"/"正文配图"/"配图建议" | 生成 Ian 风格中文正文配图（小黑 IP、纯白手绘） |
| 32 | `tasteful-ui` | "评审界面"/"对比截图"/"视觉改版"/"页面实测"/"品味" | 品味化界面评审与浏览器实测（本地化自 DonkeyKing01/tasteful-ui-skill v3.1）：保留现有设计系统，用表达/解释/决策三透镜定位最值得改的一处 |

> 历史隐藏技能目录（`.zcode/skills/`、`.claude/skills/`、`.agents/skills/`、`.trae/skills/`）已随公开化清理，不再索引。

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
| **SKILL.md 主文件 ≤ 200 行** | 超长内容拆到 `references/` 子文件，主文件保留规则与 Checklist、文末集中索引（人格技能除外） |
