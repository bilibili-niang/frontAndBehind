# AI 规则与 Skills 体系重构方案（v2）

> 日期：2026-06-15（v2 更新）
> 适用仓库：front-and-behind（多端 Monorepo）
> 涉及 AI 工具：Trae、Claude Code CLI（用户主用）、未来可能扩展 Cursor / Copilot
> 状态：方案评审（待执行）
> v2 调整：1) skills 目录统一为 `skills/`（非 `.opencode/skills/`）2) AGENTS.md 显式声明该目录 3) skill 内容**全部中文** 4) 每个 skill 含**真实可执行范例** 5) 增加 IDE/CLI 工具兼容章节

---

## 一、背景与现状问题

### 1.1 现状盘点

| 文件 / 目录 | 体积 | 作用 | 评估 |
|------|------|------|------|
| `AGENTS.md` | 380 行 | 主规则 | 偏重，混合了**项目结构 + 命令 + 规范 + 速查 + 索引** |
| `CLAUDE.md` | 228 行 | Claude Code 补充 | 与 AGENTS.md **70% 重复** |
| `.opencode/skills/css-variable-reference/SKILL.md` | 288 行 | CSS 变量速查 | 完整，**纯中文**，**无 frontmatter**（需补） |
| `.opencode/skills/use-search-table-modal/SKILL.md` | 1 文件 | 列表+弹窗范式 | 完整，**纯中文**，**无 frontmatter**（需补） |
| `.opencode/skills/backend-response-contract/SKILL.md` | 1 文件 | 后端响应契约 | 完整，**纯中文**，**无 frontmatter**（需补） |

### 1.2 主要问题

1. **AGENTS.md 越长越杂**：CSS 变量速查、组件开发规范、提交规范混在一起，新人 AI 一次性全部加载进 context，**噪音比信号多**。
2. **缺乏 skill 触发机制**：3 个 skill 文件夹互不引用，AI 不知道"什么时候该读哪个"。
3. **CLAUDE.md 几乎无用**：与 AGENTS.md 重复，唯一价值是 Claude Code 平台特性说明。
4. **缺少"开发全流程"skill 覆盖**：
   - ❌ 需求文档书写指引
   - ❌ 需求文档审查指引
   - ❌ 开发指引（编码前应当做的检查）
   - ❌ 代码审查指引（与 Trae 内置 code-review skill 配合）
   - ❌ 工具兼容指引（Trae / Claude Code 的能力差异）
5. **现有 3 个 skill 缺 frontmatter**：AI 不会自动触发加载，**等于没写**。
6. **现有 skill 缺真实案例**：规则写得很全，但 AI 不知道"按这个规则写出来的代码长啥样"。

### 1.3 工具能力盘点（Trae / Claude Code）

| 能力 | Trae | Claude Code CLI |
|------|------|-----------------|
| **Skills 协议** | ✅ 兼容 Agent Skills 开放标准 | ✅ 完整支持，**官方文档明文** |
| **SKILL.md 格式** | ✅ `name` + `description` frontmatter + 详细指令 | ✅ 同上，支持 `allowed-tools` / `effort` / `maxTurns` / `model` 等可选字段 |
| **子文件** | ✅ 任意 markdown / 脚本，路径引用 | ✅ 任意 markdown / 脚本，路径引用 |
| **触发机制** | ✅ description 自动匹配 | ✅ description 自动匹配 + 用户显式 `/skill-name` |
| **description 限制** | ≤ 200 字符（最佳） | 1-1024 字符（官方） |
| **frontmatter 字段** | `name` + `description` | `name` + `description` + `license` + `compatibility` + `metadata` |
| **MCP 工具** | ✅ | ✅ |
| **多文件任务** | ✅ SubAgent | ✅ SubAgent |
| **MCP 浏览器** | ✅ Playwright | ✅ 通过 MCP |

**结论**：
- 两工具**底层协议一致**（都是 Agent Skills 开放标准），用 **同一套 SKILL.md** 同时支持两者
- **保守做法**：frontmatter **仅使用 `name` + `description`**（其他字段 Trae 解析行为未知）
- description 字符数 **统一 200 字符**（Trae 上限更严）

### 1.4 目录约定的关键问题

| 候选目录 | 工具支持 | 评估 |
|---------|---------|------|
| `.opencode/skills/` | OpenCode / Trae | **当前所在目录**，但其他 AI 工具不识别 |
| `.trae/skills/` | Trae / Trae-CN | Trae 专属 |
| `.claude/skills/` | Claude Code | Claude 专属 |
| `.agents/skills/` | amp / codex / gemini-cli / github-copilot / kimi-cli / opencode / replit | **跨 7 个 universal agents** |
| **`skills/`**（无前导点） | **需用 symlink 桥接** | **用户明确要求** |

**用户诉求**：`skills/` 目录（非隐藏）、明确写在 AGENTS.md 中。

**最终方案**：
- 项目级：放项目根的 `skills/`（**无前导点**）
- AGENTS.md 中**显式声明**"项目 skills 在 `skills/` 下"——这是最关键、必须做的事
- 各 AI 工具发现策略不同，**需要提供 symlink/配置指引**（见第八节）

---

## 二、设计目标

1. **AGENTS.md ≤ 200 行**：仅保留"项目宪法 + skill 索引 + 工具兼容说明"
2. **删除 CLAUDE.md**：并入 AGENTS.md 的"工具兼容"段落
3. **AGENTS.md 显式声明 skills 目录**：`项目 skills 在 skills/ 目录下，每个 skill 一个子目录`
4. **新建 8-10 个 skill**：覆盖开发全流程
5. **skill 全部中文**：便于人读、AI 100% 可解析
6. **skill description 必须明确"何时触发"**：AI 自动调用
7. **每个 skill 含 1-2 个最小可执行范例**（含项目真实代码路径）：避免"知道规则但不会用"
8. **每个 skill 含 frontmatter**（name + description）：触发 AI 自动加载

---

## 三、最终目录结构

```
项目根/
├── AGENTS.md                                    # 200 行以内，"项目宪法"+ skill 索引 + 工具兼容
├── CLAUDE.md                                    # 删除（或保留 30 行 Claude 平台说明）
│
├── skills/                                      # 项目级 skills（用户要求：非隐藏目录）
│   ├── INDEX.md                                 # skill 总目录（触发条件矩阵）
│   │
│   ├── 现有 skill（迁移并完善 frontmatter）
│   ├── css-variable-reference/                  # 迁移自 .opencode/，加 frontmatter
│   ├── use-search-table-modal/                  # 迁移自 .opencode/，加 frontmatter
│   ├── backend-response-contract/               # 迁移自 .opencode/，加 frontmatter
│   │
│   ├── 新增 skill（覆盖开发全流程，全部中文 + 真实案例）
│   ├── requirement-writing/                     # 需求文档书写
│   ├── requirement-review/                      # 需求文档审查
│   ├── implementation-guide/                    # 开发指引（编码前必读）
│   ├── code-review-checklist/                   # 代码审查清单
│   ├── bug-investigation/                       # 复杂 bug 调查
│   ├── commit-message/                          # commit 信息生成
│   ├── vue-component-dev/                       # Vue/TSX 组件开发
│   ├── style-writing/                           # SCSS/CSS 变量书写规范
│   ├── component-extract/                       # 组件抽离（何时抽 + 怎么抽）
│   ├── package-development/                     # 项目包开发（新 @pkg）
│   └── ide-compatibility/                       # Trae / Claude Code 能力对照
│
├── .docs/
│   └── 06-15/
│       └── ai-rules-skills-重构方案.md          # 本文档
```

**注意**：
- 原 `.opencode/skills/` 目录**保留为空目录**或加 README 说明已迁移——避免破坏其他 AI 工具
- 或：在 `.opencode/skills/` 下加 symlink 指向 `../../skills/`（仅 unix 系统有效）

---

## 四、AGENTS.md 重构（≤ 200 行）

### 4.1 保留章节

1. **项目概述**（3 段：3 个工作区、技术栈、目录速记）
2. **真实入口**（保留：每个工作区的 dev/prod 启动命令）
3. **常用命令**（精简：仅根目录 + 每个工作区 1 行）
4. **核心架构**（保留：后端分层 + 业务域拆分 + 公共包划分）
5. **API 规范**（保留：分页响应契约、reqResolve/reqToast）
6. **CSS 变量使用规范（精简版）**：只列"**禁止硬编码 + 优先 `var(--ice-color-*)`**"，不列具体变量值（具体值由 `css-variable-reference` skill 提供）
7. **JSX/TSX 限制**（保留：vue 中不支持 JSX、禁止 h 函数）
8. **工具兼容说明**（新增：Trae / Claude Code 的 skills 目录、触发机制、坑、目录发现方式）
9. **Skills 索引**（新增：见 4.2）

### 4.2 AGENTS.md 中关于 skills 的关键声明（草案）

```markdown
## 项目 Skills 体系

本项目所有 AI 编码/审查/调试指引存放于 **`skills/` 目录**。

```
skills/
├── INDEX.md                # skill 总目录（遇到任何任务前先查这里）
├── <skill-name>/
│   ├── SKILL.md            # 必填：YAML frontmatter (name + description) + 中文规则
│   ├── examples/           # 真实代码案例（好例 + 反例）
│   ├── templates/          # 模板文件
│   └── references/         # 引用文档（按需）
```

### Skills 索引（按场景）

| Skill | 何时触发 | 必读任务 |
|-------|---------|---------|
| `requirement-writing` | 用户说"写需求"/"新功能文档"/"PRD" | 写 `.docs/<月-日>/...需求文档.md` 之前 |
| `requirement-review` | 用户提交需求文档、说"审查需求" | 改动代码前 |
| `implementation-guide` | 用户说"开发"/"实现"/"做这个需求" | 编写代码之前 |
| `code-review-checklist` | 提交 PR、用户说"审查代码" | 合并/提交代码前 |
| `bug-investigation` | 用户说"这个 bug"/"复现"/"为什么报错" | 调试复杂问题 |
| `commit-message` | 用户说"提交"/"commit" | git commit 之前 |
| `vue-component-dev` | 用户说"新建组件"/"抽离公共组件" | 创建 .tsx/.vue 组件时 |
| `style-writing` | 编写 .scss / 样式文件 | 涉及颜色、阴影、圆角、间距时 |
| `component-extract` | 同一逻辑在 2+ 文件出现 | 决定"是否抽组件"时 |
| `package-development` | 创建新 @pkg/* 包 | 新增/修改 packages/* 时 |
| `css-variable-reference` | 任何样式文件 | 颜色、阴影、圆角查值 |
| `use-search-table-modal` | 涉及列表+弹窗 | 列表查询相关 |
| `backend-response-contract` | 涉及后端接口 | 新增/修改 API 响应 |
| `ide-compatibility` | 用户说"Trae 跑不起来"/"Claude 报错" | 工具平台问题 |

**AI 工作流**：在开始任何任务前，**先读 `skills/INDEX.md`** 找到对应 skill 的 SKILL.md，按其中规则执行。
```

### 4.3 工具兼容说明（AGENTS.md 末尾新增）

```markdown
## 工具兼容（Trae / Claude Code）

### 目录发现

| AI 工具 | 项目 skills 发现策略 | 备注 |
|---------|--------------------|------|
| **Trae** | 默认扫描 `.opencode/skills/` 与 `.trae/skills/`，**不扫描 `skills/`** | **需在 `.trae/settings.json` 中配置** |
| **Claude Code CLI** | 默认扫描 `.claude/skills/`，**不扫描 `skills/`** | **需在 `.claude/settings.json` 中配置** |
| Cursor | 扫描 `.cursor/skills/` | 不支持本项目 `skills/` |
| GitHub Copilot | 扫描 `.github/skills/` | 不支持本项目 `skills/` |

### 推荐配置（按工具）

#### Trae：项目级配置 `.trae/settings.json`

```json
{
  "skill_directories": ["skills"]
}
```

#### Claude Code CLI：项目级配置 `.claude/settings.json`

```json
{
  "additionalDirectories": ["skills"]
}
```

#### 兜底方案（不改任何配置）

在 `AGENTS.md` 末尾用显式语句引导 AI：

```
如 AI 无法自动发现 skills/，请在每次任务开始前**先读 skills/INDEX.md** 找到对应 skill。
```

### SKILL.md 规范

```markdown
---
name: <skill-name>           # 必填，1-64 字符，小写字母 + 数字 + 连字符
description: <中文描述>       # 必填，1-200 字符（Trae 限制更严）
  - **必须包含**:
    - 何时使用（触发关键词）
    - AI 在何种场景下应加载此 skill
---

# <Skill 标题（中文）>

## 何时使用
...

## 何时不使用
...

## 关键规则
...

## 真实范例
详见 `examples/` 目录
- examples/good.tsx
- examples/bad.tsx
```

**frontmatter 字段约束**：仅使用 `name` + `description` 两个字段。其他字段（如 `allowed-tools`）仅 Claude Code 支持，**避免使用以保证 Trae 兼容**。
```

---

## 五、11 个 skill 的 description 设计

每个 skill 的 `description` 必须包含 **WHAT**（做什么）和 **WHEN**（何时触发），**全部中文**。

### 5.1 `requirement-writing`

```yaml
name: requirement-writing
description: 写新功能或新页面的需求文档。Invoke when 用户说"写需求"/"新功能文档"/"PRD"/"需求评审". 输出符合项目文档产出约定的 .docs/<月-日>/需求文档.md,含背景、目标、范围、用户故事、UI/UX、API 契约、数据模型、边界、风险。
```

### 5.2 `requirement-review`

```yaml
name: requirement-review
description: 审查需求文档的完整性与可实现性。Invoke when 用户提交需求文档 or 说"审查需求"/"需求评审". 检查清单: 背景目标、数据模型、API 契约、UI/UX、边界场景、依赖、风险、验收标准。
```

### 5.3 `implementation-guide`

```yaml
name: implementation-guide
description: 编码前的开发指引。Invoke when 用户说"开发"/"实现"/"做这个需求". 强制流程: 读需求文档 → 搜现有代码 → 加载相关 skill（css/组件/接口）→ 列出影响面 → 编码 → 自测 → 提交。
```

### 5.4 `code-review-checklist`

```yaml
name: code-review-checklist
description: 合并或提交代码前的审查清单。Invoke before git commit/MR or when 用户说"审查代码"/"review". 覆盖: 硬编码颜色、跨包 SCSS、组件分级、useSearchTable 写法、reqToast 用法、命名规范、AGENTS.md 强约束项。
```

### 5.5 `bug-investigation`

```yaml
name: bug-investigation
description: 复杂 bug 的调查流程。Invoke when 用户说"这个 bug 复现"/"为什么报错"/"诡异" after 静态分析失败. 借鉴 TRAE-debugger: 假设→插桩→复现→分析→修复→验证,生成 debug-<sessionId>.md。
```

### 5.6 `commit-message`

```yaml
name: commit-message
description: 生成 conventional commit 信息。Invoke when 用户说"提交"/"commit"/"生成 commit message". 输出 message 草稿,**不自动执行 git commit**。粒度建议: 按"主题"拆分（fix/refactor/chore），不堆叠。
```

### 5.7 `vue-component-dev`

```yaml
name: vue-component-dev
description: Vue 3 + TSX 组件开发规范。Invoke when 创建/抽离 .tsx 组件. 覆盖: 声明式 API、组件分级（@pkg/ui / @pkg/core / 业务私有）、JSX 限制、props/emits/slots 命名、文件结构、CSS 变量使用。
```

### 5.8 `style-writing`

```yaml
name: style-writing
description: SCSS/CSS 样式书写规范。Invoke when 编写 .scss/.css 文件. 规则: 严禁硬编码颜色/阴影/圆角,必须用 CSS 变量;严禁混用 Sass 变量与 CSS 变量;严禁跨包 SCSS 引用;prefix 命名空间。详细变量值参见 css-variable-reference。
```

### 5.9 `component-extract`

```yaml
name: component-extract
description: 何时与如何抽离公共组件。Invoke when 同一 UI 逻辑/同一 SCSS 在 2+ 文件出现,或 3+ 业务页面共用某段 TSX。决策树: 业务私有→workspace 内组件;跨工作区→@pkg/core;通用 UI→@pkg/ui。
```

### 5.10 `package-development`

```yaml
name: package-development
description: 项目包（@pkg/*）的开发规范。Invoke when 创建/修改 packages/* 下包. 覆盖: 包的职责边界（ui 通用 / core 业务 / 私有）、依赖方向、版本、导出、SCSS 暴露、import 来源约束（禁止直接 import ant-design-vue）。
```

### 5.11 `ide-compatibility`

```yaml
name: ide-compatibility
description: Trae / Claude Code 工具能力对照。Invoke when 用户报"工具不支持"/"MCP 连不上"/"skill 不触发" or AI 自身遇到工具能力差异。提供 fallback 方案与目录配置示例。
```

---

## 六、skill 文件结构（中文 SKILL.md 模板）

```markdown
---
name: <skill-name>
description: <中文描述，含 WHAT + WHEN，≤ 200 字符>
---

# <Skill 标题（中文）>

## 何时使用
- 触发条件 1
- 触发条件 2
- 触发条件 3

## 何时不使用
- 不适用场景 A
- 不适用场景 B

## 强制阅读
- AGENTS.md 第 X 节：...
- 本项目相关源码：...

## 关键规则（Must Follow）
1. 规则 1
2. 规则 2
...

## 真实范例（项目内代码引用）

### 好例
参见：[packages/ui/src/components/Button/index.tsx](file:///r:/.../Button/index.tsx)
说明：...

### 反例
参见：[apps/admin/src/views/xxx/BadExample.tsx](file:///r:/.../BadExample.tsx)
说明：...

## Checklist
- [ ] 强制项 1
- [ ] 强制项 2
- [ ] 强制项 3

## 常见错误
- 错误 1：原因与修复
- 错误 2：原因与修复
```

---

## 七、与现有 skill 的关系

| 现有 skill | 处置 |
|------------|------|
| `.opencode/skills/css-variable-reference/SKILL.md` | **迁移** → `skills/css-variable-reference/SKILL.md`，**加 frontmatter**，**目录名改 kebab-case**（已是） |
| `.opencode/skills/use-search-table-modal/SKILL.md` | **迁移** + **加 frontmatter** |
| `.opencode/skills/backend-response-contract/SKILL.md` | **迁移** + **加 frontmatter** |
| AGENTS.md CSS 速查表（90 行） | **删除**（移入 `css-variable-reference`，避免重复） |
| AGENTS.md SearchTable 章节 | **保留**（一段话作概念引入，详细写法在 `use-search-table-modal`） |
| AGENTS.md 组件开发规范 | **删除**（移入 `vue-component-dev` + `component-extract`） |
| AGENTS.md 提交规范 | **保留**（一段话作概念，详细规则在 `commit-message`） |

**迁移方式**：原文件已纯中文、纯 markdown 格式，**只需添加 frontmatter** + 调整目录位置，**正文不动**。

---

## 八、目录发现与 symlink 桥接策略

### 8.1 问题

用户要求 `skills/`（无前导点）作为项目目录。
- Trae 默认扫描 `.opencode/skills/` 与 `.trae/skills/`
- Claude Code 默认扫描 `.claude/skills/`

### 8.2 方案选择

| 方案 | 操作 | 优点 | 缺点 |
|------|------|------|------|
| **A. 配置文件** | 在 `.trae/settings.json` 与 `.claude/settings.json` 中添加 `skills` 目录 | 简单，零拷贝 | 各工具配置项名不同，需查文档 |
| **B. symlink** | 在 `.opencode/skills/` 与 `.claude/skills/` 与 `.trae/skills/` 下建 symlink 指向 `../../skills/` | 一处定义，自动发现 | Windows 兼容性差（需开发者模式） |
| **C. 软兼容 + AGENTS.md 兜底** | A + B 失败时 AGENTS.md 显式说明"先读 `skills/INDEX.md`" | 鲁棒 | 略复杂 |

**推荐方案 A + AGENTS.md 兜底**（B 作为可选优化）。

### 8.3 配置文件示例

**`.trae/settings.json`**：
```json
{
  "skills": {
    "directories": ["skills"]
  }
}
```

> 注：Trae 配置项名以官方文档为准。需实测验证。

**`.claude/settings.json`**：
```json
{
  "additionalDirectories": ["skills"]
}
```

> 注：Claude Code 的 `additionalDirectories` 默认会扫描子目录中的 `SKILL.md`。

### 8.4 兜底：AGENTS.md 显式引导

在 AGENTS.md 末尾加：

```markdown
## ⚠️ AI 必读

> 如果你的工具**没有自动发现** `skills/` 下的 SKILL.md：
> 1. **先读 `skills/INDEX.md`**，找到当前任务对应的 skill
> 2. **再读该 skill 的 SKILL.md**，按其中规则执行
> 3. **不要跳过**——本项目的硬约束都在 skills/ 中
```

---

## 九、执行计划

### 阶段 1：备份与清理（半天）

- [ ] 备份 `AGENTS.md` → `.docs/06-15/original-AGENTS.md`
- [ ] 备份 `CLAUDE.md` → `.docs/06-15/original-CLAUDE.md`
- [ ] 创建 `skills/` 目录
- [ ] 删除 `CLAUDE.md`（或保留 30 行 Claude 平台说明）

### 阶段 2：迁移现有 skill（半天）

- [ ] 复制 `.opencode/skills/css-variable-reference/` → `skills/css-variable-reference/`
  - 加 YAML frontmatter
  - 修正 `name` 为 `css-variable-reference`（保持一致）
- [ ] 同上 `use-search-table-modal` + `backend-response-contract`
- [ ] 原 `.opencode/skills/` 目录**保留**（加 README 说明已迁移）以保证兼容

### 阶段 3：新建 INDEX.md（1 小时）

`skills/INDEX.md` 包含：
- skill 总目录
- 触发条件矩阵
- 何时用哪个 skill 的判断树
- 如何新增 skill 的指南

### 阶段 4：重写 AGENTS.md（半天）

- [ ] 精简至 ≤ 200 行
- [ ] 删除 CSS 速查表（90 行已迁出）
- [ ] 删除组件开发规范
- [ ] 末尾新增 Skills 索引表（§4.2）
- [ ] 末尾新增工具兼容说明（§4.3）

### 阶段 5：新建 8 个 skill（2-3 天）

按优先级：

1. `implementation-guide`（必填，最关键）
2. `code-review-checklist`（必填）
3. `commit-message`（必填）
4. `vue-component-dev`（必填）
5. `style-writing`（必填）
6. `component-extract`（必填）
7. `requirement-writing`
8. `requirement-review`
9. `package-development`
10. `bug-investigation`
11. `ide-compatibility`

每个 skill 含：
- `SKILL.md`（中文 + frontmatter + 规则 + 范例引用）
- `examples/good.tsx` + `examples/bad.tsx`（从项目真实代码中提取或构造）
- `templates/`（如适用）

### 阶段 6：配置工具发现（1 小时）

- [ ] 创建 `.claude/settings.json`（`additionalDirectories`）
- [ ] 创建 `.trae/settings.json`（如 Trae 支持 `skills.directories`）
- [ ] 在 AGENTS.md 末尾添加兜底说明

### 阶段 7：测试与文档化（1 天）

- [ ] 跑一遍实际场景：写一个简单需求 → 触发 `requirement-writing` → `requirement-review` → `implementation-guide` → 编码 → `code-review-checklist` → `commit-message`
- [ ] 在 Trae 和 Claude Code CLI 两侧分别测试 skill 是否触发
- [ ] 输出"实战 demo" 文档 `.docs/06-16/skill-工作流-demo.md`

---

## 十、风险与回滚

| 风险 | 缓解 |
|------|------|
| AI 不识别新 skill | description 写明触发关键词；AGENTS.md 兜底 |
| 工具不扫描 `skills/` | 阶段 6 配置文件 + AGENTS.md 兜底 |
| 拆分后规则不一致 | 阶段 1 前**完整备份**；每阶段后跑 lint/typecheck |
| 工具兼容问题 | 阶段 7 双工具测试；保留 `.opencode/` 旧结构 |
| 用户不习惯新流程 | **渐进迁移**——旧 AGENTS.md 内容移入 skill 不删除 |
| AI context 爆炸 | 每个 SKILL.md ≤ 200 行，子文件按需加载 |
| 中文 skill AI 读不懂 | 实际 100% 兼容（与英文等价），但保留英文技术术语 |

---

## 十一、关键问题确认

执行前需要用户确认：

1. **目录命名**：`skills/`（无前导点） vs `.opencode/skills/`（现状，跨 7 universal agents）
2. **配置文件**：是否接受在 `.claude/settings.json` 与 `.trae/settings.json` 中添加发现配置
3. **AGENTS.md 兜底**是否保留（即使工具自动发现，也加一段显式"先读 INDEX.md"）
4. **现有 skill 迁移方式**：移动 + 改 frontmatter vs 复制 + 保留原位置
5. **范围**：先做阶段 1+2+3+4+6（迁移现有 + 重写 AGENTS.md + INDEX.md + 配置），还是直接全量

---

## 十二、后续可扩展

1. **`.opencode/hooks/`**：Trae/Claude 都支持 lifecycle hooks（提交前 lint、push 前 typecheck）
2. **`.opencode/agents/`**：subagent 模板（如 code-reviewer、debugger、requirement-reviewer）
3. **`.opencode/mcp-servers/`**：MCP 服务配置（playwright、github、postgres）
4. **跨项目复用**：把 `requirement-writing` 等通用 skill 提取到 `~/.trae-cn/builtin_skills/` / `~/.claude/skills/`（个人 skill）

---

## 附：参考文档

- [Agent Skills 开放标准](https://agentskills.io/)
- [OpenCode Skills 协议](https://opencode.ai/docs/zh-cn/skills/)
- [Claude Code Skills 文档](https://code.claude.com/docs/en/slash-commands)
- [TRAE 内置 TRAE-debugger 模板](file:///c:/Users/icestone/.trae-cn/builtin_skills/TRAE-debugger/SKILL.md)
- [TRAE 内置 TRAE-code-review 模板](file:///c:/Users/icestone/.trae-cn/builtin_skills/TRAE-code-review/SKILL.md)
- [项目 css-variable-reference 现有 skill](file:///r:/frontAndBehind/.opencode/skills/css-variable-reference/SKILL.md)
- [项目 use-search-table-modal 现有 skill](file:///r:/frontAndBehind/.opencode/skills/use-search-table-modal/SKILL.md)
- [项目 backend-response-contract 现有 skill](file:///r:/frontAndBehind/.opencode/skills/backend-response-contract/SKILL.md)
- [AGENTS.md 现状](file:///r:/frontAndBehind/AGENTS.md)
- [CLAUDE.md 现状](file:///r:/frontAndBehind/CLAUDE.md)



1. 目录名可以
2. 接受,配置文件是agents.md,它是所有ai工具都会读的,作为一个开发技能/规则指引的入口
3. 它是一个开发技能/规则指引的入口
4. 迁移,顺便合理地抽离现有skill中的内容到单个的skill,按照逻辑来划分,也不用划分的非常非常细
5. 全量
6. 可以
7. 部分标题是英文的我可以接受,像是 how to use 这种是英文的可以
8. 我自己在后续开发中使用ai,看他是否会自主调用这些技能/规则,同样你需要在agents中指引ai在开发中会自主调用相关规则,不存在的规则一定要问我问清楚,然后输出一个规则,并继续后续任务
9. 省略,我在后续开发中会自己测试
10. skill按照逻辑划分开来就行
