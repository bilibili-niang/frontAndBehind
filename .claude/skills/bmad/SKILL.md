---
name: bmad
description: BMAD 通用入口。当用户提到 BMAD、想要启动 BMAD 框架、不确定该用哪个具体的 BMAD agent 时，使用此技能。
---

# BMAD 通用入口

启动 BMAD 框架，展示所有可用资源，让用户选择具体 agent 或 workflow。

## 启动流程

### 第 1 步：显示 BMAD 框架状态

读取 `Z:\utils\_bmad\_config\manifest.yaml` 展示：

- 版本：6.0.0-Beta.5
- 已加载模块：core + bmm
- 输出目录：`Z:\utils\_bmad-output`
- 当前用户：Icestone
- 语言：Chinese

### 第 2 步：展示所有可用 Agent

| Agent | 命令 | 用途 |
|-------|------|------|
| 🧙 BMad Master | `bmad-master` | 编排器，知识管家 |
| 📊 Mary（Analyst） | `bmad-analyst` | 市场调研、需求挖掘 |
| 🏗️ Winston（Architect） | `bmad-architect` | 系统架构、API 设计 |
| 📋 John（PM） | `bmad-pm` | PRD、用户访谈 |
| 💻 Amelia（Dev） | `bmad-dev` | 执行 story、写代码 |
| 🚀 Barry（Quick Flow） | `bmad-quick-flow-solo-dev` | 快速单人开发 |
| 🧪 Quinn（QA） | `bmad-quinn` | 测试覆盖 |
| 🏃 Bob（SM） | `bmad-sm` | Sprint、Story 准备 |
| 📚 Paige（Tech Writer） | `bmad-tech-writer` | 技术文档 |
| 🎨 Sally（UX） | `bmad-ux-designer` | UX 设计、线框图 |

### 第 3 步：询问用户意图

请用户告诉小妹：

1. **想做什么事**？（新需求 / 改 bug / 写文档 / 审查代码 等）
2. **想激活哪个 agent**？（说出名字即可）

### 第 4 步：路由到对应 skill

根据用户回答，引导用户使用对应的 skill：

- "我想要做 PRD" → bmad-pm
- "我想要审查代码" → bmad-dev + code-review
- "我要做架构设计" → bmad-architect
- "我想了解 BMAD" → bmad-help
- 其他场景 → 给出推荐路径

## 不直接执行任何 workflow

本技能只做**引导和路由**，不直接执行任何 BMAD workflow。

具体的 persona 激活由各 agent skill 完成：
- 用户说"启动 analyst" → 激活 `bmad-analyst` skill
- 用户说"做 PRD" → 激活 `bmad-pm` skill
- 用户说"快速开发" → 激活 `bmad-quick-flow-solo-dev` skill