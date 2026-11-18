# deploy-status-check

只读核对生产后端部署状态，push 之后确认 webhook 链路三件事：

1. 服务器仓库 `/opt/projects/frontAndBehind` 的 HEAD 是否已到目标提交
2. `/opt/webhook-hooks/deploy-backend.log` 尾部（pull / install / 重启 / 自检各步）
3. `admin-prod` 容器存活与重启时间

## 运行

```bash
PYTHONIOENCODING=utf-8 python .temp/deploy-status-check/probe.py
```

- 依赖：paramiko（系统 python 已装）；SSH `ubuntu@122.51.117.18`，docker 走 `sudo -S`
- 只读探针，不改服务器任何状态
- 创建于 2026-11-18（简历 PDF 导出修复期间，用于确认后端 CORP 放宽是否已上线）
