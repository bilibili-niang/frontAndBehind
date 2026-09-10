# cleanup-pan-resource-tag —「网盘资源」标签退役清理

## 背景与目的

「网盘资源」是爬虫入库时默认打的标签（来源属性），覆盖几乎全部资源（473 引用 / 公开口径 298 资源），
作为筛选项没有区分度：选它 ≈ 全量，不选它也挡不住数据出现，与内容类型标签（影片/剧集/动漫/电子书）
同列还会造成"互斥分类"的误解。

2026-09-11 起从标签体系退役：

- **来源表达**统一走 `share.sourceType = 'crawl'`（本来就存在，爬虫资源即此值）
- **标签体系**只保留内容类型标签，由 TMDB 规则 / fileTree 扩展名规则自动打标
- C 端首页标签 chips 与标签筛选因此不再出现「网盘资源」，语义回归"按内容类型过滤"

## 动作

1. 删除 `share_tag_map` 中「网盘资源」标签的全部映射
2. 删除 `share_tag` 中的「网盘资源」标签行

配套代码改动（同批提交）：

- `backend/scripts/seed-share-tags.ts`：内置词表移除「网盘资源」（防止重新初始化时再种回来）
- `backend/src/service/PanCrawl/PanCrawlService.ts`：爬虫入库不再默认打该标签

## 用法

```bash
# 干跑（只统计不删除）
DRY_RUN=1 node --env-file=backend/apps/crossPlatformBackend/.env .temp/cleanup-pan-resource-tag/run.ts

# 实删
node --env-file=backend/apps/crossPlatformBackend/.env .temp/cleanup-pan-resource-tag/run.ts
```

幂等：标签不存在时输出"无需清理"正常退出。

## 执行记录

- 2026-09-11 本地库执行：删除映射 473 条、标签 1 行（详细数值见当次会话记录）。

## 注意

- 该标签此前为 `isBuiltin=true`（种子内置），脚本直接按 name 定位删除，不走后端删除接口
  （内置项接口拒绝删除）。
- 管理端标签管理页无需手工操作；新环境重新 seed 也不会再出现该标签。
