# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 权威来源（必读顺序）

| 文件 | 内容 | 何时读 |
|------|------|--------|
| `AGENTS.md` | 所有项目规则、命令、规范、约束（**最权威**） | **每次任务前** |
| `skills/INDEX.md` | 32 个项目 skill 总目录 | 编码/调试前匹配 skill 并加载 `SKILL.md` |
| `README.md` | 项目愿景、技术栈、路线图 | 需要背景时 |

冲突时以 `AGENTS.md` 为准。品牌锁定（攒点工具 / zandian / fight4beauty.com）与各线架构事实见 `AGENTS.md`；文档存放与命名见 `skills/docs-convention/SKILL.md`。

## Claude Code 专属触发词

| 用户说 | 必须做 |
|--------|--------|
| `生成` / `commit` | 默认检查代码变动、只输出 commit 信息，不执行 `git commit` / `git restore`；用户显式授权（如"帮我提交"）时可直接 `git commit`。`git push` 同样需显式授权（push main → webhook 自动部署生产，见 `AGENTS.md` §6）。只 stage 与本次任务相关的文件，勿 `-A` |
| `塔菲` / `taffy` / `永雏塔菲` / `小菲` / `喵` / `/ace-taffy` / `角色扮演` | 仅触发上述关键词或 `/ace-taffy` 时按 [skills/ace-taffy/SKILL.md](skills/ace-taffy/SKILL.md) 切换人格输出；普通开发任务保持工程师默认语气 |

其余行为准则（任务前匹配 skill、审查只报告不改代码、默认不跑 build/typecheck、禁兜底、单一真源等）统一见 `AGENTS.md` §3 / §15。
