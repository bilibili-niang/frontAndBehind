# .temp 临时脚本目录

本目录存放项目开发过程中使用的临时脚本。

## 脚本清单

### PanCrawl 调试

| 脚本 | 用途 | 状态 |
|------|------|------|
| `check-pan-link.ts` | 网盘分享链接有效性检测 demo（判定 valid/invalid/unknown + 抓取分享标题） | 活跃 |
| `bocha-freshness-test.ts` | Bocha API 搜索新鲜度测试 | 活跃 |
| `collector-cooldown-test.ts` | 关键词采集器冷却逻辑测试 | 活跃 |
| `pan-crawl-counter-test.ts` | 爬取计数逻辑测试 | 活跃 |
| `pan-url-normalize-test.ts` | 网盘链接 URL 归一化测试 | 活跃 |
| `debug-uapi-deepparse.ts` | Uapi Provider deepParse 调试 | 活跃 |
| `illegal-request-audit.mjs` | 非法请求审计 | 活跃 |
| `manual-match-share-tmdb.ts` | 通过接口为指定 share 手动匹配 TMDB（登录→搜索→dry-run→`--bind` 绑定→可选 `--query`/`--title` 修正搜索词与标题） | 活跃 |
| `query-crawl-fail.mjs` / `query-crawl-fail2.mjs` / `query-crawl-fail3.mjs` | 爬取失败记录排查 | 已完成 |
| `query-stuck-now.mjs` | 卡住任务排查 | 已完成 |
| `query-time.mjs` | 耗时查询排查 | 已完成 |
| `recheck.mjs` / `sniff-writer.mjs` | 数据复查/写入嗅探 | 已完成 |
| `check-share.js` | 分享记录检查 | 已完成 |

### 数据库初始化 / 迁移 / seed（原 crossPlatformBackend/scripts/，2026-09-02 迁入）

| 脚本 | 用途 | 状态 |
|------|------|------|
| `init-db.ts` | 建库初始化（MySQL 建库 + 基础表） | 保留（新环境搭建用） |
| `init-permission-tables.ts` | 权限相关表初始化 | 已执行 |
| `seed-user-roles.ts` | 用户角色 seed | 已执行 |
| `seed-permission-data.ts` | 权限/菜单数据 seed | 已执行 |
| `migrate-search-providers.ts` | 一次性迁移：cron_config → pan_crawl_search_provider | 已执行 |
| `migrate-share-urlhash-unique.ts` | share 表 url_hash 唯一索引迁移 | 已执行 |
| `migrate-mark-builtin-providers.ts` | 标记内置 Provider 迁移 | 已执行 |
| `drop-menu-table.ts` | 删除 menu 表 | 已执行 |
| `drop-fm-database.js` | fileManagerServer 删库（危险） | 已执行 |
| `check-indexes.ts` | 调试 @/utils 加载（ResponseCode undefined 排查） | 已完成 |

### API 测试（已随 2026-09-04 老冒烟基建清理移除）

| 脚本 | 用途 | 状态 |
|------|------|------|
| `swagger-e2e.ts` | Swagger 端到端测试（spawn 服务 + 全路由探测） | 已删除 |
| `swagger-smoke-test.ts` | Swagger 冒烟测试 | 已删除 |

### 已删除

| 脚本 | 用途 |
|------|------|
| `check-db.ts` | 检查数据库表记录数 |
| `fix-indexes.ts` | 清理重复索引 |
| `reset-task.ts` | 重置卡住的任务状态 |

## 运行方式

```bash
# 注意：仓库根的 .temp 到本工作区有三级相对路径
cd backend/apps/crossPlatformBackend
npx tsx ../../../.temp/xxx.ts
```

## 注意事项

- 所有临时脚本必须放在本目录
- 脚本会提交到 git，作为项目历史的一部分
- 脚本命名使用 kebab-case
