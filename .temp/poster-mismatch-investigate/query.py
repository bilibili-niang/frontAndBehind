# -*- coding: utf-8 -*-
"""
海报错挂排查（0928/0929）：「黄海」影片详情页海报显示黄金神威2。
只读查询生产库，搞清三件事：
  1. TMDB 259882 到底是什么影片（tmdb_meta_cache id:259882 的原始 meta）
  2. share_item 里 externalId=259882 的条目行（「黄海」标题与 posterPath 存在哪层）
  3. 挂在该条目下的资源边（share_item_map → share），各自 title/tmdb_meta
密码从 backend .env.development 读取，本脚本零写库。
"""
import json
import os
import sys

import pymysql

sys.stdout.reconfigure(encoding="utf-8")

ENV_PATH = os.path.join(
    os.path.dirname(__file__), "..", "..", "backend", "apps", "crossPlatformBackend", ".env.development"
)

env = {}
with open(ENV_PATH, "r", encoding="utf-8") as f:
    for line in f:
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            env[k.strip()] = v.strip()

conn = pymysql.connect(
    host=env["DATABASE_HOST"],
    port=int(env.get("DATABASE_PORT", "3306")),
        user=env.get("DATABASE_USER") or env.get("USER_NAME", "root"),
    password=env["DATABASE_PASSWORD"],
    database=env["DATABASE_NAME"],
    charset="utf8mb4",
    cursorclass=pymysql.cursors.DictCursor,
)


def dump(rows, limit_meta=None):
    for r in rows:
        row = dict(r)
        if "meta" in row and isinstance(row["meta"], (str, bytes)):
            try:
                meta = json.loads(row["meta"])
                keys = ["id", "title", "original_title", "name", "original_name",
                        "release_date", "first_air_date", "poster_path", "mediaType",
                        "year", "overview"]
                slim = {k: meta.get(k) for k in keys if meta.get(k) is not None}
                if limit_meta and meta.get("overview"):
                    slim["overview_head"] = meta["overview"][:80]
                row["meta_slim"] = slim
            except Exception as e:
                row["meta_slim"] = f"parse fail: {e}"
            del row["meta"]
        if "tmdbMeta" in row and isinstance(row["tmdbMeta"], (str, bytes)):
            try:
                meta = json.loads(row["tmdbMeta"])
                keys = ["id", "title", "originalTitle", "posterPath", "mediaType",
                        "releaseDate", "year", "source", "externalId"]
                row["tmdbMeta_slim"] = {k: meta.get(k) for k in keys if meta.get(k) is not None}
            except Exception as e:
                row["tmdbMeta_slim"] = f"parse fail: {e}"
            del row["tmdbMeta"]
        print(json.dumps(row, ensure_ascii=False, default=str))


with conn.cursor() as c:
    print("===== 1. tmdb_meta_cache id:259882（TMDB 详情缓存） =====")
    c.execute(
        "SELECT source, cacheKey, mediaType, retrievedAt, hitCount, meta "
        "FROM tmdb_meta_cache WHERE cacheKey IN ('id:259882') OR cacheKey LIKE 'q:%259882%'"
    )
    dump(c.fetchall())

    print("\n===== 2. tmdb_meta_cache 搜索缓存 q:黄海 =====")
    c.execute(
        "SELECT source, cacheKey, mediaType, retrievedAt, meta "
        "FROM tmdb_meta_cache WHERE cacheKey LIKE %s",
        ("q:%黄海%",),
    )
    dump(c.fetchall(), limit_meta=True)

    print("\n===== 3. share_item externalId=259882 =====")
    c.execute(
        "SELECT id, groupKey, title, externalSource, externalId, seasonNumber, "
        "kind, year, voteAverage, posterPath, status, createdAt, updatedAt "
        "FROM share_item WHERE externalId = '259882'"
    )
    items = c.fetchall()
    dump(items)

    print("\n===== 4. 挂在上述条目下的资源边（share_item_map → share） =====")
    for it in items:
        c.execute(
            "SELECT m.shareId, s.title, s.platform, s.status, s.linkStatus, s.sourceType, "
            "s.urlHead, s.createdAt FROM share_item_map m "
            "JOIN (SELECT id, title, platform, status, linkStatus, sourceType, "
            "LEFT(url, 60) AS urlHead, createdAt FROM share) s ON s.id = m.shareId "
            "WHERE m.itemId = %s",
            (it["id"],),
        )
        for r in c.fetchall():
            print(json.dumps(r, ensure_ascii=False, default=str))

    print("\n===== 5. 反查：title 含「黄海」的 share_item（可能同一片子多条目） =====")
    c.execute(
        "SELECT id, groupKey, title, externalSource, externalId, posterPath, status "
        "FROM share_item WHERE title LIKE %s LIMIT 20",
        ("%黄海%",),
    )
    dump(c.fetchall())

conn.close()
print("\nDone.")
