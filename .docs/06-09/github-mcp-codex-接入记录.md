# GitHub MCP Codex 接入记录

## 背景

- 目标：让 Codex 直接连接 GitHub，读取仓库、提交记录、Pull Request、GitHub Actions 运行状态。
- 当前仓库：`bilibili-niang/frontAndBehind`

## 已完成配置

- 已在 `C:\Users\ZHONG\.codex\config.toml` 中加入 GitHub 官方远程 MCP 配置：

```toml
[mcp_servers.github]
url = "https://api.githubcopilot.com/mcp/"
bearer_token_env_var = "GITHUB_PAT_TOKEN"
```

- 已通过 Windows 用户环境变量配置 `GITHUB_PAT_TOKEN`
- 已重启 Codex

## 当前验证结果

已验证通过：

- 可以读取当前 GitHub 登录身份
- 当前账号为 `bilibili-niang`
- 可以读取仓库 `bilibili-niang/frontAndBehind` 的提交记录

当前仍存在的问题：

- 读取部分仓库接口时返回 `403 Resource not accessible by personal access token`
- 已出现过的接口：`list_pull_requests`

## 已确认的排查信息

- 已确认选择了仓库 `bilibili-niang/frontAndBehind`
- 已使用 Fine-grained PAT
- 已为该仓库分配较高权限
- 已确认至少包含 `Actions` 权限

## 当前推断

当前更可能不是 MCP 配置错误，而是以下几类问题之一：

- GitHub token 权限修改后，页面未最终点击 `Update`
- Codex 未在 token 权限最终更新后重新完整重启
- Fine-grained PAT 对部分接口存在兼容性或权限模型限制

## 后续建议

建议按以下顺序继续验证：

1. 在 GitHub token 编辑页确认点击 `Update`
2. 重新执行环境变量写入命令
3. 完全退出 Codex 并重新打开
4. 再次测试仓库 PR / Actions 读取能力

如果仍然出现 `403`，建议下一步临时改用 `classic PAT` 进行对照验证，至少授予：

- `repo`
- `workflow`

## 安全提醒

- 本次会话中旧的 PAT 曾被明文发送到对话里
- 该 token 应视为已泄露
- 建议删除旧 token，并重新创建新的 token 再继续使用
