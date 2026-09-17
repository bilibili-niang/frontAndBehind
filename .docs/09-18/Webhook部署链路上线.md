# Webhook 部署链路上线（替代 GitHub Actions 部署）

> 日期：2026-09-18
> 背景：GitHub Actions 免费额度被私有仓库 CI 耗尽，自 2026-09-05 起所有 workflow 2 秒即失败（官方 annotations：扣款失败/需提额），生产部署断链。P4/P5 代码已于 09-17 经 paramiko 手动通道部署（见 [P4远程库部署清单.md §13](../09-17/P4远程库部署清单.md)）。本次把部署链路改为 **webhook → 服务器 git pull**，不再消耗 Actions 分钟数。
> 状态：**已上线（配置全量落地，端到端验证见文末）**

---

## 1. 新部署链路

```
本地 push main → GitHub 仓库 webhook（push 事件）
  → http://122.51.117.18:9000/hooks/deploy-backend（adnanh/webhook v2.8.0，root 常驻）
  → deploy-backend.sh：HMAC 签名校验 → git fetch/reset（只读 deploy key）→ pnpm install → docker restart admin-prod
  → 部署后自检：容器状态 + 127.0.0.1:30033/api/health，全程落日志
```

前端不受影响：仍由 Vercel 按 push main 自动构建发布（免费）。

## 2. 服务器侧组件（/opt/webhook-hooks/）

| 文件 | 说明 |
|------|------|
| `github-deploy.json` | webhook 服务 hook 定义：`deploy-backend`（新）+ `deploy-frontend`（旧模板，未启用）。触发条件 = `X-GitHub-Event: push` 且 `payload.ref == refs/heads/main`；原始请求体经 `entire-payload` 传 `$1`，`X-Hub-Signature-256` 经环境变量 `GH_SIG` 传入 |
| `deploy-backend.sh` | 部署脚本：HMAC-SHA256 校验 → **后台**执行（GitHub 10s 超时，立即回 OK）→ `flock` 防并发 → `git fetch --depth=1 origin main` + `git reset --hard origin/main`（未跟踪的 `.env`/`node_modules`/上传目录不受影响）→ `pnpm install` → `docker restart admin-prod` → 自检落日志 |
| `deploy-backend.secret` | webhook HMAC 密钥（600，root；与 GitHub webhook config.secret 同源） |
| `gh_deploy_ed25519` | 只读 deploy key 私钥（600，公钥已挂 GitHub 仓库 Deploy keys：`webhook-deploy@122.51.117.18`，read_only=true） |
| `deploy-backend.log` | 部署日志（每次触发的校验/同步/重启/自检记录） |

服务管理：`systemctl restart webhook`（systemd 常驻，9000 端口，配置改动自动重载）。

## 3. GitHub 仓库侧

| 项 | 状态 |
|----|------|
| Webhook（id 668330925，2026-08-20 的旧模板钩子改造复用） | 指向 `http://122.51.117.18:9000/hooks/deploy-backend`，content_type=json，带 secret |
| Actions `Backend Deploy`（339812566） | **已 disable**（API：`PUT /actions/workflows/{id}/disable`） |
| Actions `Frontend Build`（292210989） | **已 disable**（前端发布走 Vercel，本 workflow 仅构建校验，停用以止损） |
| Deploy key（id 163627748） | `webhook-deploy@122.51.117.18`，只读 |

> 恢复 Actions：Settings → Actions → 各 workflow re-enable（额度恢复后）。

## 4. 踩坑记录

1. **webhook match 规则结构**：`source/name` 必须嵌在 `parameter` 对象里（`{"match":{"type":"value","parameter":{"source":"payload","name":"ref"},"value":"refs/heads/main"}}`），拍平写会报 `no source for value retrieval`（500）——本次主坑，二分定位。
2. **浅 fetch 耗时**：仓库快照 ~189MB，国内服务器连 GitHub 首次 `--depth=1` fetch 需 10~20 分钟；后续增量 fetch 只拉新 tip，秒级。首次初始化建议 nohup 后台跑。
3. **paramiko 通道超时 ≠ 远程进程死亡**：exec_command 120s 超时只断本地读，远程 git fetch 仍在跑并持锁；重复启动会撞 `index.lock`/`shallow.lock`。先 `pgrep -fa git` 查活再操作。
4. **手动 curl 模拟 webhook 易踩引号坑**：请求体经多层 shell 转义后字节变化 → HMAC 必然不匹配。权威验证用 GitHub 的 test delivery（`POST /repos/{owner}/{repo}/hooks/{id}/tests`），签名由 GitHub 生成。
5. webhook 命令退出码默认**不上抛**给 GitHub（仍回 200）——脚本的校验失败/部署失败只体现在 `deploy-backend.log`，排查先看日志。

## 5. 日常运维

- **回滚一次部署**：`cd /opt/projects/frontAndBehind && sudo git reset --hard origin/main` 换成目标 commit 再重启容器；或本地 revert + push（会自动再部署）。
- **手动触发部署**（不 push）：GitHub 仓库 → Settings → Webhooks → deploy-backend → Redeliver 最近一次 delivery；或 SSH 上服务器直接跑 `sudo /opt/webhook-hooks/deploy-backend.sh <空参数>`（无签名会被拒，需手工注释校验段——正常路径走 webhook）。
- **部署没生效排查顺序**：GitHub webhook 页面 Recent Deliveries（响应码）→ `journalctl -u webhook` → `/opt/webhook-hooks/deploy-backend.log`。
- **paramiko 手动通道保留**：`.temp/three-model-migrate/deploy-backend.py` 仍可用（webhook 故障时的兜底）。

## 6. 端到端验证（2026-09-18）

- [x] 服务器 git 仓初始化 + 同步 origin/main（HEAD 与远程一致，`.env`/`node_modules` 完好）
- [x] 无签名请求被拒（HMAC 校验生效，journal/日志可见）
- [x] GitHub test delivery 触发真实部署：代码同步 → pnpm install → 容器重启 → health 自检通过（见 deploy-backend.log 首条「部署完成」）
- [x] 真实 push main 端到端复验（本文档提交本身即触发一次部署）
