# seo-audit — SEO 双域名改造配套脚本

> 创建：2026-11-20 · 关联需求：`.docs/11-20/SEO双域名推送与收录改造.md`
> 性质：只读审计 + 一次性生产数据变更脚本，可重复执行（幂等）

## 背景

2026-11-20 探索 SEO 现状并实施「www + zandian 两站各自独立收录」改造时留下的一组脚本。
全部连生产库 `122.51.117.18:23303/admin_project`（连接口径同 `.env.development`，只读为主）。

## 脚本清单

| 脚本 | 用途 | 类型 |
|---|---|---|
| `query-logs.mts` | 读 `seo_push_log` / `seo_url_list`，核实推送真实运行情况（各引擎成败、最近一次时间） | 只读 |
| `query-jobs.mts` | 读 `cron_job` / `workflow_definition`，核实 seoPush 调度配置与工作流节点 | 只读 |
| `query-workflow-detail.mts` | 读 `workflow_definition id=23` 节点 JSON + `cron_job` 触发配置 | 只读 |
| `query-cron-config.mts` | 读 `cron_config` 全量 key，确认 sitemap 物化快照是否存在 | 只读 |
| `backup-wf23.mts` | 改库前备份 `workflow_definition id=23` 节点 JSON → `workflow-23-backup.json` | 只读 + 写本地 |
| `migrate-wf23-sitegroups.mts` | 一次性：把 `#23` 的 `seoPushEngines` 节点 `config.urls` → `config.siteGroups`，`engines` → `indexnow,baidu` | **写生产库**（幂等） |
| `verify-rewrite.mts` | 验证前端 `rewriteSeoTags`/`resolveSiteBase` 与后端 `resolveSiteBases`/`resolveSiteBaseForHost` 纯函数（20 项断言） | 只读 |
| `gen-og-cover.py` | 生成 `frontApps/apps/admin/public/og-cover.png`（1200×630，Pillow） | 生成静态资源 |

## 用法

```bash
cd backend/apps/crossPlatformBackend

# 只读审计
npx tsx ../../../.temp/seo-audit/query-logs.mts
npx tsx ../../../.temp/seo-audit/query-jobs.mts
npx tsx ../../../.temp/seo-audit/query-cron-config.mts

# 逻辑验证（20 项断言，不连库的部分）
npx tsx ../../../.temp/seo-audit/verify-rewrite.mts

# 生产变更（先备份，再迁移；迁移幂等，重复执行会跳过）
npx tsx ../../../.temp/seo-audit/backup-wf23.mts
npx tsx ../../../.temp/seo-audit/migrate-wf23-sitegroups.mts

# OG 图（需 Pillow：pip install pillow）
python ../../../.temp/seo-audit/gen-og-cover.py
```

## 坑记录（实测）

1. **列名是驼峰不是下划线**：`seo_push_log` 用 `triggerType/urlCount/successCount/failCount/durationMs/errorMsg/createdAt`，
   `seo_url_list` 用 `lastPushedAt`，`cron_config` 用 `configKey/configValue`——Sequelize 模型未开 `underscored`。
   首版脚本写 `created_at` 直接 `Unknown column` 报错。
2. **`workflow_definition` 无 `definition` 列**：节点在 `nodes`（JSON），不是 `definition`。
3. **ESM 动态 import Windows 盘符**：`await import('R:/...')` 报 `ERR_UNSUPPORTED_ESM_URL_SCHEME`，
   须 `new URL('file:///R:/...').href`。
4. **`cron_job.config` 是 JSON 对象不是字符串**：直接 `String(r.config)` 得 `[object Object]`，需 `JSON.stringify`。
5. **`nodes` 列回读可能是对象数组也可能是 JSON 字符串**：两种形态都要兜（本仓 `nodes` 实测为数组）。

## 状态台账

- 2026-11-20：完成现状审计（indexnow 每日全量 ok、google_sitemap 恒 fail、baidu 从未跑、
  `www/sitemap.xml` 500、zandian `/sitemap.xml` 被 CF 挑战页 403）
- 2026-11-20：`workflow-23-backup.json` 已落盘（4 节点，改前 `config.urls={{a.urls}}`）
- 2026-11-20：`migrate-wf23-sitegroups.mts` 已执行，回读确认 `config.siteGroups={{a.siteGroups}}`、`engines=indexnow,baidu`
- 待办：服务器 `.env.production` 补 `PUBLIC_BASE_URL_SECONDARY`（SSH，用户侧）
- 待办：百度 token / Google GSC 验证文件（用户侧登录平台）
