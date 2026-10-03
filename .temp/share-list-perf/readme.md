# share-list-perf（分享列表接口极致优化，2026-10-04）

需求：用户反馈「网盘分享的列表接口一般查询比较缓慢」，要求优化到极致。三只探针均**只读**，对 dev 库（=生产数据 1.57 万行/104MB）实测定位后实施四项优化并回归。

## 探针清单

| 脚本 | 作用 |
|------|------|
| `probe.mts` | mysql2 直连库：表规模/索引清单 + 各筛选形态耗时×2 + EXPLAIN（注意：探针漏 ORDER BY 会低估筛选形态，真值以后端日志为准） |
| `probe-service.mts` | 进程内调 service：paginate(findAndCountAll) 与 tags 分段计时 |
| `resp1000*.json` | size=1000 响应快照（载荷剖析用，临时产物） |

## 定位过程（教训：curl 计时含 Windows shell ~200ms 开销，服务端真值要从 loggerMiddleware 日志取）

1. SQL 直连全形态 30-100ms（预热）→ 第一反应「DB 没问题」是**错的**
2. 服务端日志真值：health=1ms（基线极低，P0 假设被推翻）；列表最好 207ms / 典型 500-600ms / 尾延迟 1.6-2.2s
3. 根因 1：`sourceType IN (2值)` 破坏组合索引全局序 → **所有列表查询都对 1.4 万胖行（tmdbMeta ~1-2KB）扫描+filesort**，冷 buffer pool 时读盘 ~30MB = 尾延迟
4. 根因 2：findAndCountAll 的 COUNT→SELECT 串行
5. 根因 3：载荷浪费——`aiReviewResult` 审计 JSON 占 51%（390KB/千行），`tmdbMeta.overview` 列表无人消费

## 实施的四项优化

| # | 改动 | 文件 |
|---|------|------|
| 1 | 筛选组合索引 ×4（sourceType+aiReviewStatus/linkStatus/status/platform+createdAt DESC+id ASC），启动 sync 自动建 | `schema/share/Share.ts` |
| 2 | 分页快路径 `listParallel`：①COUNT 与「只查 id」并行（覆盖索引，filesort 只排微缩键）→ ②按 20 个 id PK 点查胖行 → 按 id 序还原 | `repository/ShareRepository.ts` |
| 3 | 列表投影瘦身：`tmdbMeta` JSON_REMOVE overview/backdropPath；`aiReviewResult` 只投影 `{kind, rejectedWorksCount}`（前端 hover 同步改读 count） | `service/Share/ShareService/index.ts` + `views/admin/share/list/index.tsx` |
| 4 | 启动预热：垫热连接池 + share 首页查询（admin/C 端两个口径），fire-and-forget | `main.ts` |

## 前后对照（服务端耗时，loggerMiddleware 真值）

| 形态 | 优化前 | 优化后 |
|------|--------|--------|
| admin 默认 size=20 | 207ms 最好 / ~500-600 典型 / 1.6-2.2s 尾延迟 | **182ms 稳定** |
| admin aiReviewStatus=passed | 961ms | **184ms**（5.2×） |
| admin linkStatus=1 | （同形态尾延迟） | **190ms** |
| C 端 size=20 | 608ms | **395ms** |
| admin size=1000 | 1817ms / 1.18MB | **625ms / 0.76MB（-35%）** |

## 残留与后续

- C 端剩余 ~395ms 的大头是 `hasTree` 的 fileTree JSON 逐行判定（普通索引无解）：解法=生成列+索引或维护真布尔列，涉及生产 DDL 策略，单独立项
- keyword 双路 LIKE（title 列 + tmdbMeta.originalTitle JSON）仍是扫描形态，~200ms 可接受；要极致走 ngram 全文索引，单独立项
- 生产用户体感还含 CF 隧道网络往返（代码外），服务端 ~180ms + 网络
