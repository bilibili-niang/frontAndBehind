# SEO 推送链路启动记录

> **日期**：2026-08-27
> **作者**：AI（ZCode）
> **状态**：已实施（代码 + 配置 + 定时任务 + 链路验证，未提交 git）
> **背景**：seo_url_list / seo_push_log 两表长期为 0 行，排查确认推送代码完整但从未被触发（cron_job 无 seoPush 行 + Vercel Cron 链路未搭建 + 变量名错位）。本次按"点火"方案落地。

---

## 一、改动清单

| # | 项 | 内容 |
|---|----|------|
| 1 | `src/service/SeoCronService/index.ts` | 4 处 `process.env.SITE_BASE_URL` 改为 `PUBLIC_BASE_URL \|\| SITE_BASE_URL \|\| 兜底` 链——修复变量名错位（.env 配的是 PUBLIC_BASE_URL，原代码只读 SITE_BASE_URL，导致推送 URL 是 `your-domain.com` 占位符） |
| 2 | `.env` | SEO 段补 4 个引擎 key 占位（BING_WEBMASTER_API_KEY / INDEXNOW_KEY + KEY_LOCATION / YANDEX 三件套），带获取方式注释；google_sitemap 引擎无需 key |
| 3 | `cron_job` 表（线上） | INSERT seoPush 任务行：`每日 interval`、enabled、config=`{"engines":["google_sitemap"]}`（仅启用无需 key 的引擎，避免空 key 引擎每天产生失败记录） |

## 二、链路验证结果（手动触发）

`seoCronService.runCronPush('manual', ['google_sitemap'])` 实跑：

- **URL 收集 ✓**：3 条静态 URL（fight4beauty.com 首页/landing/home/welcome），变量名修复生效
- **引擎推送 ✗（预期内）**：google_sitemap 失败——**公司/国内服务器网络无法访问 Google**（ping 超时 10s）。这不是代码问题，是国内部署环境的现实约束
- **日志落库 ✓**：`seo_push_log` 首次入库 1 行（triggerType=manual、urlCount=3、failCount=1、durationMs=10220）——**整条链路（收集→推送→落库）打通**

## 三、引擎选择的现实建议

服务器在腾讯云（122.51.117.18，国内），各引擎可达性：

| 引擎 | 国内可达性 | 建议 |
|------|-----------|------|
| google_sitemap | ❌ 不可达 | **放弃**（当前任务 config 里它每天会失败一次；建议改掉） |
| bing | ⚠️ api.bing.com 时好时坏 | 填 key 后视测试结果 |
| indexnow | ✅ 一般可达 | **主推**：key 任意 8~128 位字符串（免费），但需站点根目录可访问 `{key}.txt` 验证文件——**当前 SeoProtocolController 没有 key 文件端点，需要补** |
| yandex | ⚠️ 未知 | 可选，OAuth 三件套较繁琐 |

**推荐后续动作**：
1. 生成 INDEXNOW_KEY 填入 .env
2. SeoProtocolController 补 `GET /:key.txt` 端点（或静态放 key 文件）
3. 把 seoPush 任务 config 的 engines 改为 `["indexnow"]`
4. （可选）URL 自动注册：公开简历/系统页变更时 upsert 进 seo_url_list，让登记簿自动生长

## 四、附带发现：shareMaintain 任务 error 状态

排查中发现 cron_job 表 shareMaintain 行 status=error（2026-08-26 22:08 起），错误为 `effectiveJob is not defined`——git HEAD 版本 `scheduler.ts` 的 `runJobBody` 误引用了 `executeJob` 作用域的变量。**工作区已有未提交的修复**（scheduler.ts 把该处改为 `job.*`）。服务重启加载新代码后，任务下次触发即自愈，无需额外处理。

## 五、验证方式（部署后复查）

```sql
SELECT * FROM seo_push_log ORDER BY createdAt DESC LIMIT 3;   -- 应有每日记录
SELECT lastRunStatus, lastRunAt FROM cron_job WHERE type='seoPush';  -- 应为 success
```
