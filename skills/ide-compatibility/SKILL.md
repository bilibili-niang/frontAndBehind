---
name: ide-compatibility
description: Trae / Claude Code 工具能力对照与 skill 发现机制。Invoke when 用户报"工具不支持"/"MCP 连不上"/"skill 不触发" or AI 自身遇到工具能力差异. 提供 fallback 方案与 frontmatter 字段兼容性。
---

# ide-compatibility（AI 工具兼容）

## When to use

- 用户报"工具不支持"/"skill 不触发"
- MCP 工具连不上
- 配置新 AI 工具到本项目

## When NOT to use

- AI 工具正常运行（用其他 skill）
- AI 模型选择问题（不在本 skill 范围）

## Source of truth

- AGENTS.md §12 / §14
- `skills/INDEX.md`（skill 总目录）

## 工具能力对照

| 能力 | Trae | Claude Code CLI | OpenCode | GitHub Copilot |
|------|------|----------------|----------|---------------|
| **Skills 协议** | ✅ 兼容 Agent Skills | ✅ 完整支持 | ✅ | ✅ |
| **项目默认扫描** | `.opencode/skills/`、`.trae/skills/` | `.claude/skills/` | `.opencode/`、`.agents/` | `.github/skills/` |
| **MCP 工具** | ✅ | ✅ | ✅ | ✅ |
| **多文件任务** | ✅ SubAgent | ✅ SubAgent | ✅ | ✅ |
| **description 字符限制** | ≤ 200 (实际) | 1-1024 (官方) | 1-1024 | 1-1024 |
| **frontmatter 字段** | name + description | name + description + license + compatibility + metadata | 同 Claude | 同 Claude |

## 本项目 skills 目录

**项目 skills 在 `skills/`（无前导点）**，不在任何工具的默认扫描路径内；需在所用工具的项目配置中显式声明该目录（配置项名称以该工具当前官方文档为准，实测验证）。

历史隐藏目录（`.trae/`、`.claude/`、`.agents/`、`.opencode/`、`.zcode/`）已随公开化清理，不再提供 symlink 或配置脚本；`scripts/` 已迁出本仓。

## frontmatter 兼容性

### 推荐写法（所有工具通用）

```yaml
---
name: my-skill
description: 中文描述，含 WHAT + WHEN，≤ 200 字符
---
```

### 避免使用（Trae 解析行为未知）

`allowed-tools`、`disallowedTools`、`effort`、`maxTurns`、`model` 等额外字段——保守原则：本项目所有 SKILL.md **仅使用** `name` + `description` 两个字段。

## MCP 工具能力

| MCP 服务 | 用途 | 注意事项 |
|---------|------|---------|
| playwright | 浏览器自动化、截图、登录态保持 | 需保持登录态，cookie 注入有效 |
| github | GitHub API（Issue / PR / 文件） | 需配置 token |
| postgres | 数据库直连 | 不推荐生产库 |
| file-system | 文件操作 | 已有 Read/Write/Edit 工具，**无需** |

## Fallback 方案

如果 skill 自动触发不工作：

1. **手动读 `skills/INDEX.md`**：找到对应 skill 路径
2. **用 Read 工具加载** `SKILL.md`
3. **按其中规则执行**

## 常见问题

| 问题 | 解决 |
|------|------|
| 工具找不到 `skills/` | 在该工具项目配置中显式声明 `skills/` 目录 |
| SKILL.md description 不触发 | 改写 description 含明确关键词 |
| MCP playwright 连不上 | 检查 MCP 服务配置 + 重启工具 |
| Cookie 失效跳 login | 用浏览器 MCP 重新登录或注入 mock token |
| 工具自动改文件不放心 | 配 permission 模式：每次改文件需确认 |

## Checklist

- [ ] frontmatter 仅 `name` + `description`
- [ ] description ≤ 200 字符、含 WHAT + WHEN
- [ ] AI 实际能加载 skill（实测）
