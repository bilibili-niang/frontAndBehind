# 项目长期备忘（frontAndBehind monorepo）

## 工作流约定（用户明确要求，必须遵守）

- **功能完成即提交推送**：用户没有条件人工确认视觉效果/运行产物，每个功能 lint + typecheck 验证通过后，就直接 commit 并 push，不要询问"要不要先人工确认"。方案文档先落 `.docs/`，代码验证后即推。
- **提交隔离**：工作区常有多个会话并行改动（如 pan-crawl、json-render 等），每次只精确 `git add` 本次需求的文件，逐项复核 staged 清单，绝不混入其他会话/需求的改动。
- **推送前**：`git fetch origin` + `git rev-list --count main..origin/main` 确认远端无新提交（多会话并行易非快进）。

## 关键规范

- 遵循根目录 `AGENTS.md`（§7.8 页面标题单一数据源 / §15 typecheck 口径等）。
- commit message 按项目 `skills/commit-message/SKILL.md` 规范，主题行中文、正文列要点。
- 前端样式强制 CSS 变量，禁止硬编码色值；管理后台页面禁传 useSearchTable title（ESLint 已拦截）。
- 调试日志写 `.log/` 目录；方案文档写 `.docs/MM-DD/`。
