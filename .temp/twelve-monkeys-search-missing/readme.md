# 十二猴子 C 端搜索不到排查脚本

## 背景（2026-10-23）

管理后台「分享管理」搜「十二猴子」有 1 条（阿里云盘 / 导入 / 2023-11-27 / 有树 / AI 识别 / 已匹配），
但 C 端「网盘分享」首页作品搜索同关键词显示「暂无作品」。

## 根因（已实锤）

该资源 `share.status = 1`（已下架），C 端公开口径（`buildPublicScopeWhere`）只放行 `status=0`。
且它是「十二猴子」电影条目（e:tmdb:63）+ 美剧条目（e:tmdb:60948）在全库的**唯一成员边**，
works 聚合构建（`buildWorksAggregate`）的「无成员不成卡」过滤把两部作品整部剔除 → 搜索「暂无作品」。
铁证：`/api/share/suggest`（实时查 share 表公开口径）返回 0 条。
另注意：C 端公开接口带 `Cache-Control: s-maxage=300`（CF 边缘缓存），验证须加 `_bust` 参数绕缓存键。
下架的时间与操作者未能定位（近 7 天 app_log 无该 id 记录）；用户 admin 截图的「正常/链体状态」文案
在当前代码与 git 历史均不存在（截图前端版本与仓库不一致）。

## 脚本

- `check.mjs`：直连生产库（读 `.env.development` 的 DATABASE_*）只读排查：share 行公开口径字段、
  边、条目、条目标题反查、works 聚合快照命中分析。
- `republish.mjs`：修复执行——登录生产 → `POST /api/admin/share/batch-status` 把该资源重新上架
  （status 1→0）。服务端 `adminBatchSetStatus` 自带 `invalidateWorksCache()`，聚合一次重算即刷新。

## 执行记录（2026-10-23）

- `republish.mjs`：batch-status → `{affected: 1}`；suggest 立即 0→1 条
- 上架约 12 秒后（重算完成）：`/api/share/items?keyword=十二猴子` total=2（1995 电影 + 2015 美剧恢复）
- C 端浏览器侧因 CF 边缘缓存（5 分钟）可能有短窗陈旧，属设计内

## 运行

```bash
node .temp/twelve-monkeys-search-missing/check.mjs      # 只读排查
node .temp/twelve-monkeys-search-missing/republish.mjs  # 修复（已执行完毕，重复执行幂等）
```

