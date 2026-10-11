# applog-cleanup-20261011（app_log 治理与 dataClean 修复）

背景：2C/1.9G 小服务器 buffer pool 仅 128M，app_log 136MB（26.5w 行）与 share 表（315MB）争抢内存。本次 = 手动清理 + dataClean 代码修复（清理后物理压缩 + 表大小实时读）。

## 手动清理（2026-10-11 16:40~17:00，SSH 直连 SQL）

- 删四类 enrich 管线纯 trace info 日志 **172,765 行**（MetaCache 90612 / MetaEnrich 32981 / bangumiProvider 31491 / anilistProvider 17681），保留 warn+ 与业务写审计（MetaMatchService warn 3.5w、ShareItemService 3.3w 等）
- OPTIMIZE TABLE 物理回收：**136MB → 39MB**（行 265,335 → 92,793）；.ibd 实测 48MB
- 关键发现：写入洪峰源头 = metaEnrich 加速脚本逐条 info 日志（占写入 78%，~26.5w 行/天）；脚本跑完自然停，治本需降 debug 级（未实施，等拍板）

## dataClean 代码修复（本次提交）

两个结构性缺口，均经生产库实测复现：

1. **DELETE 只标记行不缩表**：昨晚任务删 4.7w 行，information_schema 仍报 136MB——白删
   → 修：`AppLogRepository.compactTable()`（OPTIMIZE 重建），job 清理分支末尾调用，message/data 增报压缩后大小
2. **getSizeMB 读 information_schema 默认 24h 统计缓存**：实测任务全程读着过期 135.9MB，
   cleanToSize 循环只能靠 affected==0 跳出 → **把表删到剩 27 行（18:05 删空事故，验证时触发）**
   → 修：getSizeMB 事务钉住池化连接，先 `SET SESSION information_schema_stats_expiry=0` 再查，读到实时大小
   - 坑：循环内 `ANALYZE TABLE` 无效（不刷新该缓存）；`SHOW TABLE STATUS` MySQL 8 同样吃缓存——两者均实测排除

## 验证（dev API 触发真实任务，回环免鉴权）

- 第一次（修缓存前）：删 94,819 行至空、压缩后 19.1MB——暴露缓存问题
- 第二次（修缓存后）：「app_log 0.2MB 未超限」——实时读生效；appender 写入持续正常（分钟级 27→384 行）

## 遗留

- 治本：enrich 逐条日志降 debug 级（改脚本/服务层，等拍板）；否则日志在 40MB 策略线内震荡
- cron_job 配置 max 40MB / target 15MB 偏激进（warn 也可能被清到 15MB 线以下），要保更久调大 target 即可
