# prod-ops-check-1027

2026-10-27 生产 502 排查与恢复脚本集。

## 事件

- 症状：api.fight4beauty.com 502（CF tunnel 活着，源站 30033 无响应）。
- 根因：2026-10-26 20:33 部署的 `3c9851e4` 带后端 TS 编译错误（SeoCronService 281 行 engine 类型），容器启动 `tsc --incremental` 失败 exit 2，restart 循环每次编译失败再退出，挂 15 小时。
- 修复 commit `10a71109`（家里电脑已推）的 **webhook 部署未触发**（服务器日志无记录）——GitHub 侧投递明细需在仓库 Settings→Webhooks→Recent Deliveries 查。
- 恢复：SSH 以 root 跑 `/opt/webhook-hooks/deploy-backend.sh`（全链路：fetch+reset origin/main / pnpm install / packages dist 重建 / docker restart / health 自检），30 秒 health 200。

## 脚本

- `diag.py`：容器状态/部署日志/容器日志/磁盘内存/端口一次看全。
- `recover.py`：触发部署脚本 + 轮询容器状态与 health。
- `webhook-inspect.py`：webhook 目录与部署脚本内容（脚本名勿用 `inspect.py`，遮蔽标准库）。

## 教训（运维）

1. **后端 push 前必须过 `backend` 侧 tsc**（容器启动即编译，类型错误 = 生产挂死；AGENTS §15 的「默认不 typecheck」不含此部署卡点）。
2. **部署后必验 health**：部署脚本 health[000] 只写日志无告警——挂 15 小时无人知，告警机制待建（可挂 webhook 脚本尾部失败时发 TG/站内信）。
3. 手动恢复命令：`sudo bash /opt/webhook-hooks/deploy-backend.sh`（绕过签名；脚本自带 flock 防重入）。
4. 服务器 `/opt/projects/frontAndBehind/.git` 属 root，ubuntu 用户直接 pull 会 Permission denied——一切代码同步走部署脚本。
