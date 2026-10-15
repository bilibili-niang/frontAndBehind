# 出品国家回填（share_film.originCountries / share.tmdbMeta.originCountry）

2026-10-15 国家筛选需求：存量影片行缺 originCountries（TMDB 详情 origin_country），批量回填。

## 集合与量级

- share_film：tmdbId>0 且 movie/tv 且 originCountries IS NULL，实测 **4202 行**（2026-10-15）
- 新增资源由富化链路自动写入（tmdbDetailToMeta → findOrCreateFilm / ItemEnrichJob），无需重复跑

## 运行（必须在生产服务器，本地 TMDB 不通）

```bash
# 服务器 /opt/projects/frontAndBehind 下：
cp .temp/backfill-origin-country/backfill.mts backend/apps/crossPlatformBackend/.tmp-backfill.ts
cd backend/apps/crossPlatformBackend
npx ts-node --transpile-only --compiler-options '{"module":"commonjs","moduleResolution":"node","esModuleInterop":true}' ./.tmp-backfill.ts
rm ./.tmp-backfill.ts
```

限速 300ms/请求，4202 行约 25 分钟；断点续跑（IS NULL 天然跳过）。

## 状态

- [x] 生产回填完成（2026-10-15 12:43 服务器执行）：4112 有国家 / 6 无数据 / 12 失败（0.3%）；
  share_item（4249 行）与 share.tmdbMeta（3298 行）经 join 同步补齐
