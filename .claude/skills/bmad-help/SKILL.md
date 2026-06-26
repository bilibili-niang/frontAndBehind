---
name: bmad-help
description: BMAD 帮助中心。当用户想了解 BMAD 能干什么、有哪些 agent 和 workflow 可用、不确定该用哪个 BMAD agent 时，使用此技能。
---

# BMAD 帮助中心技能

为用户展示 BMAD 框架的完整资源、使用建议和场景推荐。

## 第一部分：项目状态检查

读取以下配置文件：
1. `Z:\utils\_bmad\_config\manifest.yaml` —— 已安装模块和 IDE 集成
2. `Z:\utils\_bmad\_config\agent-manifest.csv` —— 可用 agents
3. `Z:\utils\_bmad\_config\workflow-manifest.csv` —— 可用 workflows
4. `Z:\utils\_bmad\_config\task-manifest.csv` —— 可用 tasks

## 第二部分：可用 Agent 清单

按模块分组展示：

### Core 模块
- **bmad-master** 🧙 —— BMad Master 执行器、知识管家、工作流编排器

### BMM 模块
- **analyst** 📊 (Mary) —— 商业分析师，市场调研、需求挖掘
- **architect** 🏗️ (Winston) —— 系统架构师，分布式系统、API 设计
- **dev** 💻 (Amelia) —— 开发者，严格按 story 落地实现
- **pm** 📋 (John) —— 产品经理，PRD 创建、需求对齐
- **quick-flow-solo-dev** 🚀 (Barry) —— 快速单人开发，最小仪式感
- **quinn** 🧪 (Quinn) —— QA 工程师，快速测试覆盖
- **sm** 🏃 (Bob) —— Scrum Master，故事准备、敏捷仪式
- **tech-writer** 📚 (Paige) —— 技术文档编写者
- **ux-designer** 🎨 (Sally) —— UX 设计师

## 第三部分：常用 Workflow 路径

### 1. 分析阶段
- `brainstorming` —— 引导式头脑风暴
- `create-product-brief` —— 创建产品简介
- `research` —— 市场/技术/领域调研

### 2. 规划阶段
- `create-prd` —— 创建/验证/编辑 PRD
- `create-ux-design` —— UX 设计规划

### 3. 方案设计
- `create-architecture` —— 架构设计
- `create-epics-and-stories` —— 拆解 epic 和故事
- `check-implementation-readiness` —— 实施前验证

### 4. 实施阶段
- `create-story` —— 创建下一个 story
- `dev-story` —— 执行 story 实现
- `code-review` —— 对抗式代码审查
- `correct-course` —— 中途需求变更
- `sprint-planning` / `sprint-status` —— Sprint 管理
- `retrospective` —— Epic 复盘

### 5. 快速流程
- `quick-spec` —— 创建 tech-spec
- `quick-dev` —— 快速实现

### 6. 项目治理
- `document-project` —— 给棕地项目生成 AI 参考文档
- `generate-project-context` —— 生成项目上下文

### 7. 多人协作
- `party-mode` —— 所有 agent 群聊模式

## 第四部分：典型用户场景推荐

### 场景 A：新想法 / 需求
1. 激活 `bmad-analyst` —— 启动商业分析师
2. 执行 brainstorming → research → create-product-brief
3. 输出到 `Z:\utils\_bmad-output\planning-artifacts\`

### 场景 B：准备做新功能
1. 激活 `bmad-pm` —— 启动产品经理
2. 执行 create-prd → create-ux-design（如有 UI）
3. 输出 PRD 文档

### 场景 C：技术选型 / 架构设计
1. 激活 `bmad-architect` —— 启动架构师
2. 执行 create-architecture
3. 输出架构文档

### 场景 D：开始写代码
1. 确认 PRD + Architecture + Stories 已完成
2. 激活 `bmad-sm` 创建 story
3. 激活 `bmad-dev` 执行 dev-story
4. 激活 `bmad-quinn` 写测试

### 场景 E：小改动 / 单人快速开发
1. 激活 `bmad-quick-flow-solo-dev` —— 启动 Barry
2. 执行 quick-spec（如需要）→ quick-dev
3. 极简流程

### 场景 F：给现有项目做 AI 友好的文档
1. 激活 `bmad-master` 或 `bmad-tech-writer`
2. 执行 document-project workflow
3. 输出到 `Z:\utils\_bmad-output\`

### 场景 G：审查刚写的代码
1. 激活 `bmad-dev`
2. 执行 code-review workflow
3. 对抗式审查，自动找出 3-10 个问题

## 第五部分：与现有项目体系的关系

| 体系 | 范围 | 典型用途 |
|------|------|---------|
| 项目 `skills/`（20 个） | 具体编码规范 | 写 Vue 组件、写 CSS、API 规范、提交规范 |
| BMAD agents（10 个） | 角色 + 工作流编排 | 需求分析、架构设计、PRD、Stories、Sprint 管理 |

**建议分工**：
- 写代码 / 调试 bug → 项目 skills
- 需求分析 / 架构设计 / 流程规划 → BMAD agents
- 生成 PRD / 架构文档 / Stories → BMAD

## 第六部分：项目上下文

- **项目根目录**：`Z:\utils`
- **BMAD 目录**：`Z:\utils\_bmad`
- **输出目录**：`Z:\utils\_bmad-output`
- **当前用户**：Icestone
- **语言**：Chinese
- **项目类型**：SuperUtils 全栈 Monorepo

## 用法

告诉小妹需求，小妹会推荐具体 agent / workflow。例如：

- "我要做一个新的用户权限模块"
- "怎么拆解现有 SuperUtils 的功能"
- "帮我审查刚写的 Vue 组件"
- "我准备做新功能，先做 PRD"