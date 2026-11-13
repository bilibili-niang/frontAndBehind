# seo-push-log-check — 生产库 SEO 推送审计 / 修复变更 / 端到端验证

> 2026-11-13「SEO推送零效与日志断更修复需求」（`.docs/11-13/`）配套脚本集。
> 初衷是只读审计（query 系列），修复实施后扩展出数据变更（update/set-notify）与端到端验证（e2e/check-log）。

## 脚本清单

| 脚本 | 类型 | 用途 |
|------|------|------|
| `query.py` ~ `query5.py` | 只读 | 五轮递进审计：seo_push_log 现状 → 调度/工作流现状 → 落库断点 → DDL/warn 通道 → 双时区窗口复核（根因定位全过程，见改动记录） |
| `probe-container.py` | 只读 | SSH 容器探针：dist 是否含新代码、warn_error.log、docker stdout 的 `[seo]` 告警、容器时钟（根因实锤：`Data too long for column 'urlList'`） |
| `env-probe.py` | 只读 | 生产 `.env.production` 中 SEO 键 set/empty/ABSENT（脱敏）——决策 #23 engines 只配 indexnow 的依据 |
| `check-log.py` | 只读 | 核查 seo_push_log 最新行：截断字节数 / urlList 行数（≤100）/ errorMsg 透传 |
| `update-workflow23.py [engines]` | **变更** | 备份（时间戳文件）→ 单行 UPDATE #23 的 seoPushEngines.engines → 读回校验；不传参默认 `indexnow`，失败语义验证传 `google_sitemap` |
| `set-notify-user.py` | **变更** | #23 补配 `settings.onFailureNotifyUserId=icestone`（失败站内信开关，原 NULL 静默） |
| `e2e-trigger-verify.py` | 验证 | 登录生产 API → 触发 SEO workflowTrigger → 轮询 run 终态（autocommit 防 REPEATABLE READ 快照漏新行）→ 打印步骤输出与 seo_push_log 最新 3 行 |
| `workflow23-nodes-backup-*.json` | 备份 | #23 nodes 变更前原值（首份为 google_sitemap 原始配置，回滚用它写回） |

## 运行

```bash
# 仓库根目录
PYTHONIOENCODING=utf-8 python .temp/seo-push-log-check/query.py        # 审计
PYTHONIOENCODING=utf-8 python .temp/seo-push-log-check/e2e-trigger-verify.py  # 端到端
```

## 约束

- **query/probe/env/check 系列只读**（SELECT/SHOW/grep/inspect）；update/set-notify 为需求授权的生产数据变更（均先备份+读回校验）
- 连接凭据来自项目 memory `prod-access-credentials`（外网 23303 端口）；本地脚本不复用 app `.env`（其 DATABASE_HOST=127.0.0.1 是服务器侧视角）
- 登录生产 API 需浏览器 UA（CF 边缘 403 Python-urllib 默认 UA）
- 单节查询失败不中断整体（try/except + rollback），便于表结构变更时继续出其余报告

## 关联

- 推送链路代码：`backend/apps/crossPlatformBackend/src/service/SeoCronService/index.ts`
- 模型：`src/schema/SeoPushLog/index.ts`（engine ENUM 定义处）
- 迁移：`backend/apps/crossPlatformBackend/src/migrations/2026-11-13-002-seo-push-log-engine-baidu.ts`
- 实施背景：`.docs/10-22/SEO推送配置实施记录.md`；本轮：`.docs/11-13/SEO推送零效与日志断更修复需求.md`
