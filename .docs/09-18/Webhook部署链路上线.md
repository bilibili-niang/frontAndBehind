# Webhook 部署链路上线（替代 GitHub Actions 部署）

> 日期：2026-09-18
> 背景：GitHub Actions 免费额度被私有仓库 CI 耗尽，自 2026-09-05 起所有 workflow 2 秒即失败（官方 annotations：扣款失败/需提额），生产部署断链。P4/P5 代码已于 09-17 经 paramiko 手动通道部署（见 [P4远程库部署清单.md §13](../09-17/P4远程库部署清单.md)）。本次把部署链路改为 **webhook → 服务器 git pull**，不再消耗 Actions 分钟数。
> 状态：**✅ 已上线并全链路验证**（签名 → 分支过滤 → 拉取 → 安装 → 重启 → 自检，真实 push 已部署生效）

---

## 1. 新部署链路

```
本地 push main → GitHub 仓库 webhook（push 事件，HMAC 签名）
  → http://122.51.117.18:9000/hooks/deploy-backend（adnanh/webhook v2.8.0，root 常驻 systemd）
  → 规则层校验（github-deploy.json）：payload-hmac-sha256 签名 + X-GitHub-Event=push + ref=refs/heads/main
  → deploy-backend.sh：git fetch/reset（只读 deploy key）→ pnpm install → docker restart admin-prod
  → 部署后自检：容器状态 + 127.0.0.1:30033/api/health，全程落日志 deploy-backend.log
```

前端不受影响：仍由 Vercel 按 push main 自动构建发布（免费）。

## 2. 服务器侧组件（/opt/webhook-hooks/）

| 文件 | 说明 |
|------|------|
| `github-deploy.json` | hook 定义：`deploy-backend`（新）+ `deploy-frontend`（旧模板，未启用）。触发规则三连：`payload-hmac-sha256`（secret 内联在配置中，与 GitHub webhook config.secret 同源）→ `X-GitHub-Event: push` → `payload.ref == refs/heads/main` |
| `deploy-backend.sh` | 部署脚本：`git fetch --depth=1 origin main` + `git reset --hard origin/main`（未跟踪的 `.env`/`node_modules`/上传目录不受影响）→ `yes \| CI=true pnpm install` → `docker restart admin-prod` → 自检落日志；`flock` 防并发；`export HOME=/root`（systemd 环境无 HOME，否则 git 读不到 safe.directory） |
| `deploy-backend.secret` | 留档的历史调试产物（校验已上移规则层，脚本不再读它） |
| `gh_deploy_ed25519` | 只读 deploy key 私钥（600；公钥挂 GitHub 仓库 Deploy keys：`webhook-deploy@122.51.117.18`，read_only=true，id 163627748） |
| `deploy-backend.log` | 部署日志（校验/同步/install/重启/自检全程记录） |

仓库本体的改造：`/opt/projects/frontAndBehind` 由 CI scp 目录改造为 git 仓（`git init` + 浅 fetch + `reset --hard origin/main`），remote 指向 `git@github.com:bilibili-niang/frontAndBehind.git` 走 deploy key。

服务管理：`systemctl restart webhook`（9000 端口，外网可达，配置改动自动重载）。

## 3. GitHub 仓库侧

| 项 | 状态 |
|----|------|
| Webhook（**新建 id 680940440**） | `http://122.51.117.18:9000/hooks/deploy-backend`，content_type=json，secret=897dc818242c4401489e83c77fd7b7f9bcfc248731a0b791（旧 668330925 已删除） |
| Actions `Backend Deploy`（339812566） | **已 disable**（API：`PUT /actions/workflows/{id}/disable`） |
| Actions `Frontend Build`（292210989） | **已 disable**（前端发布走 Vercel，本 workflow 仅构建校验，停用以止损） |
| Deploy key（id 163627748） | `webhook-deploy@122.51.117.18`，只读 |

> 恢复 Actions：Settings → Actions → 各 workflow re-enable（额度恢复后）。Vercel 部署与 Actions 无关，始终生效。

## 4. 踩坑记录（重要）

1. **webhook 会重排 JSON body，脚本侧 HMAC 是死路**：`content_type: json` 时 adnanh/webhook 把 body 解析后按 key 字母序重新序列化再传给脚本（GitHub 原始体 `ref` 开头 → 脚本收到 `after` 开头），字节变了 HMAC 必然不匹配。**正确做法 = 规则层原生 `payload-hmac-sha256`**（对原始字节算 HMAC，GitHub 专用），不要在脚本里手工校验。本地小 body 探测可能侥幸通过（恰好已是字母序），极难排查——本次用了「落盘收到的 body → 与 delivery API 存档逐字节对比」才定位。
2. **webhook match 规则结构**：`source/name` 必须嵌在 `parameter` 对象里（`{"match":{"type":"value","parameter":{"source":"payload","name":"ref"},"value":"refs/heads/main"}}`），拍平写报 `no source for value retrieval`（500）。
3. **systemd 服务无 `$HOME`**：脚本必须 `export HOME=/root`，否则 git 的 `--global` safe.directory 读不到，fetch 报 dubious ownership；根治用 `git config --system --add safe.directory /opt/projects/frontAndBehind`。
4. **pnpm install 交互确认会挂死后台任务**：root 与 ubuntu 的 store 不同时 pnpm 询问「清空 modules 重装？」——用 `yes | CI=true pnpm install` 非交互化。
5. **浅 fetch 首次很慢**：仓库快照 ~189MB，国内服务器连 GitHub 首次 `--depth=1` 需 10~20 分钟；后续增量 fetch 秒级。初始化用 nohup 后台跑。
6. **paramiko 通道超时 ≠ 远程进程死亡**：exec_command 超时只断本地读，远程 fetch 仍在跑并持锁；重复启动撞 `index.lock`。先 `pgrep -fa git` 查活。
7. webhook 命令退出码默认**不上抛** GitHub（仍回 200）；触发规则不匹配时静默回 200 不执行——排查先看 `journalctl -u webhook` 再看 `deploy-backend.log`。

## 5. 日常运维

- **回滚一次部署**：SSH 上服务器 `cd /opt/projects/frontAndBehind && sudo git reset --hard <目标commit>` + `sudo docker restart admin-prod`；或本地 `git revert` + push（自动再部署）。
- **手动重触发**：GitHub → Settings → Webhooks → deploy-backend → Redeliver；或等下一次 push。
- **排查顺序**：GitHub webhook 页 Recent Deliveries（响应码）→ `journalctl -u webhook` → `/opt/webhook-hooks/deploy-backend.log`。
- **paramiko 手动通道保留**：`.temp/three-model-migrate/deploy-backend.py` 仍可用（webhook 故障兜底）。

## 6. 端到端验证（2026-09-18）

- [x] 服务器 git 仓初始化 + 同步 origin/main（`.env`/`node_modules` 完好）
- [x] 无签名/签名不符请求被拒（规则层拦截，journal 可见）
- [x] GitHub test delivery 触发真实部署：签名通过 → 代码同步 f15c37d → 2e384db → install 完成 → 容器重启 → health[200]（deploy-backend.log 01:33:57）
- [x] 真实 push 端到端复验：本文档提交推送后由 webhook 自动部署（见会话记录）
