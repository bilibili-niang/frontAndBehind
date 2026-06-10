# Vercel MCP 接入记录

## 背景

- 目标：让 Trae/Codex 直接连接 Vercel，管理部署、项目、域名等
- 当前仓库：`bilibili-niang/frontAndBehind`

## 已完成配置

### 1. 配置文件修改

已在 `C:\Users\ZHONG\.codex\config.toml` 中加入 Vercel 官方远程 MCP 配置：

```toml
[mcp_servers.vercel]
url = "https://api.githubcopilot.com/mcp/"
bearer_token_env_var = "VERCEL_ACCESS_TOKEN"
```

### 2. 环境变量配置

已通过 Windows 用户环境变量配置 `VERCEL_ACCESS_TOKEN`，值为提供的 token。

## 配置内容

| 配置项 | 值 |
|--------|-----|
| 配置文件 | `C:\Users\ZHONG\.codex\config.toml` |
| MCP 服务器名 | `vercel` |
| 环境变量名 | `VERCEL_ACCESS_TOKEN` |
| Token 类型 | Vercel Access Token |

## 后续步骤

**重要：需要重启 Trae/Codex 才能使配置生效！**

重启步骤：
1. 完全退出 Trae/Codex（右键托盘图标 → 退出）
2. 重新打开 Trae/Codex
3. 验证 Vercel MCP 是否正常工作

## 功能说明

配置成功后，你可以：
- 管理 Vercel 项目
- 部署到 Vercel
- 查看部署日志
- 管理域名配置
- 查看项目统计信息

## 安全提醒

- Token 已安全存储在 Windows 用户环境变量中
- 不要将 Token 提交到代码仓库
- 如需撤销，可在 Vercel 账号设置中删除该 Token
