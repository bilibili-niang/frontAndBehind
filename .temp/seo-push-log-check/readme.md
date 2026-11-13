# seo-push-log-check — 生产库 SEO 推送日志只读审计

## 用途

只读查询生产 MySQL（122.51.117.18:23303 / admin_project）中 SEO 推送的运行情况：

1. `seo_push_log` 总量与时间范围（推送链路是否还在持续产出）
2. `engine` 列 ENUM 取值（验证 baidu 是否被模型 schema 漏登记）
3. 最近 25 条推送明细（引擎/触发方式/成败/耗时/错误）
4. 按引擎聚合（历史成功率、最近一次推送时间）
5. 近 14 天按天运行情况（节奏是否符合每日 cron）
6. triggerType 分布（cron / manual 占比）
7. 错误信息归类 Top10
8. 失败行明细
9. `cron_job` 中 seoPush / workflowTrigger 任务行（调度配置与启用状态）
10. seoPush 任务最近 `cron_log` 执行记录
11. `workflow_definition` 中引用 seoCollectUrls / seoPushEngines 节点的工作流定义
12. `seo_url_list` 规模

## 运行

```bash
# 仓库根目录
PYTHONIOENCODING=utf-8 python .temp/seo-push-log-check/query.py
```

## 约束

- **只读**：全部为 SELECT / SHOW，不写不改（AGENTS 生产只读审计惯例）
- 连接凭据来自项目 memory `prod-access-credentials`（外网 23303 端口）；本地脚本不复用 app `.env`（其 DATABASE_HOST=127.0.0.1 是服务器侧视角）
- 单节查询失败不中断整体（try/except + rollback），便于表结构变更时继续出其余报告

## 关联

- 推送链路代码：`backend/apps/crossPlatformBackend/src/service/SeoCronService/index.ts`
- 模型：`src/schema/SeoPushLog/index.ts`（engine ENUM 定义处）
- 实施背景：`.docs/10-22/SEO推送配置实施记录.md`
