# meta-cache-verify — TMDB 持久缓存命中路径验证脚本

## 这个脚本是干什么的

0922 T5.2（`tmdb_meta_cache` 表 + `MetaCacheService` 读路径埋点）的进程内验证脚本：

1. 直接 `put` 一条伪造的正向 TMDB 缓存（`q:铁血战士`）；
2. 调用 `TmdbMetaService.enrichByTitle('铁血战士')`——预期**命中持久缓存立即返回**（根本不打 TMDB 外网），返回的 `tmdbId` 为伪造值 999001；
3. 连续调两次，验证 `hitCount` 0→1→2；
4. 清理验证数据。

存在原因：公司网络访问 TMDB 今日 13s+/次（`meta-enrich` 的 search+detail 串行超过服务端 15s 超时），端到端富化跑不通；用 SQL 直插缓存行 + 调 `meta-enrich` 验证命中读取路径（命中则秒回、根本不打 TMDB）。

注：`run.mts` 进程内直跑会踩 tsx 模块分身坑（.temp 脚本相对导入的 schema 与 app 内 `@/` 别名导入是两个模块实例，模型未绑定）——保留作记录，实际验证走 `insert-cache.sql` + HTTP 两条路。

## 跑法

```bash
cd backend/apps/crossPlatformBackend
npx cross-env NODE_ENV=development dotenv -e .env.development -- tsx ../../../.temp/meta-cache-verify/run.mts
```

## 预期输出

```
[1] put ok, key = q:铁血战士
[2] enrichByTitle 返回: 铁血战士（缓存验证用） | tmdbId = 999001 | 来自缓存 = true
[3] hitCount = 1 （预期 1）
[4] 第二次调用 hitCount = 2 （预期 2）| 仍返回缓存 = true
[5] 验证数据已清理
```

后端日志同步可见 `[MetaCache] hit source=tmdb key=q:铁血战士 hits=N`。
