# share_film_map 存量脏主绑定边清理

## 背景

2026-09-19 发现「包含作品」出现多个「整部」、作品页版本错挂：`attachShareFilms`
设计为只增不减，历史自动错配（如 Walter 玩具车电影）或重刮后的旧 `isPrimary=true`
边永久残留。代码层已修复（`MetaMatchService.manualBind/customBind/autoEnrichBySource`
与 `TmdbMetaService.enrichShareLazy/enrichShareNow` 五处在挂新边前先
`detachSharePrimaryEdge`，commit 96c406f7 + 本次），本脚本收敛**存量数据**。

## 口径

- 期望主绑定 film = `share.tmdbMeta` 有效（tmdbId>0 且非 notFound）时
  `share_film` 中 `(tmdbId, mediaType, seasonNumber=0)` 的行
- 该 share 其余 `isPrimary=1` 边 = 脏边，删除
- `tmdbMeta` 无效但仍有 primary 边的 share：**只报告不删除**（语义上应走管理员「解除绑定」）
- 删除后对受影响 film 按 `FilmService.refreshOnlineCount` 同口径重算 `onlineVersionCount`

## 用法

默认连本地库（`.env`），默认 dry-run 只诊断：

```bash
cd backend/apps/crossPlatformBackend
node ../../../.temp/stale-primary-edges-fix/cleanup.mjs
```

加 `--apply` 删除并重算计数：

```bash
node ../../../.temp/stale-primary-edges-fix/cleanup.mjs --apply
```

线上库（23303）同理加连接参数。

## 实测记录（2026-09-19 本地库）

- dry-run：primary 边 3119 条；脏边 share 数与清单见脚本输出（含 0255bbfd 资源残留
  的 Walter 332109 边）
- `--apply` 后复跑 dry-run：脏边 0；0255 资源「包含作品」恢复为 整部+S3 两项；
  作品页 332109（Walter）版本列表不再挂该资源
