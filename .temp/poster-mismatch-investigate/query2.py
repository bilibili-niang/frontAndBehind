# -*- coding: utf-8 -*-
"""
海报错挂排查第二轮：查边证据与各资源识别结果。
  1. share_item_map 的 createdAt/evidence/status —— 边是谁在何时用什么证据挂的
  2. 四条 share 行的 tmdbMeta / aiReviewResult —— 各自的识别链路写入了什么
  3. item 侧 originalTitle / overview —— share_item 上存了什么 TMDB 信息
只读，零写库。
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

SHARE_IDS = [
    "21d5838f4b4f4cbbbaa6c53ec4440638",
    "d432e2bf86424288aec2d0ed465ae258",
    "d9080b4f72154ce1bfcadf55e7e992a6",
    "ec14787ccba7439a961b6fbe00a0cc5c",
]
ITEM_ID = "251373391d6242f1aef68e9cdfbc7be9"


def slim_meta(raw, keys, tag):
    if raw is None:
        return None
    try:
        meta = json.loads(raw) if isinstance(raw, (str, bytes)) else raw
    except Exception as e:
        return f"parse fail: {e}"
    if not isinstance(meta, dict):
        return meta
    return {k: meta.get(k) for k in keys if meta.get(k) is not None}


with conn.cursor() as c:
    print("===== 1. share_item_map 边证据 =====")
    c.execute(
        "SELECT id, itemId, shareId, evidence, contentConfidence, status, createdAt, updatedAt "
        "FROM share_item_map WHERE itemId = %s",
        (ITEM_ID,),
    )
    for r in c.fetchall():
        print(json.dumps(r, ensure_ascii=False, default=str))

    print("\n===== 2. share_item 行全文（originalTitle/overview/matchStatus） =====")
    c.execute(
        "SELECT id, groupKey, title, originalTitle, kind, seasonNumber, externalSource, "
        "externalId, matchStatus, matchConfidence, verifiedAt, year, releaseDate, voteAverage, "
        "posterPath, status, createdAt, updatedAt FROM share_item WHERE id = %s",
        (ITEM_ID,),
    )
    for r in c.fetchall():
        print(json.dumps(r, ensure_ascii=False, default=str))

    print("\n===== 3. 四条 share 行的识别痕迹 =====")
    ph = ",".join(["%s"] * len(SHARE_IDS))
    c.execute(
        f"SELECT id, title, platform, sourceType, searchQuery, source, manualMatch, "
        f"aiReviewStatus, aiReviewedAt, aiReviewResult, tmdbMeta FROM share WHERE id IN ({ph})",
        SHARE_IDS,
    )
    for r in c.fetchall():
        row = dict(r)
        row["aiReviewResult_slim"] = slim_meta(
            row.pop("aiReviewResult", None),
            ["tmdbId", "mediaType", "title", "confidence", "reason", "externalId", "kind", "matchType"],
            "ai",
        )
        row["tmdbMeta_slim"] = slim_meta(
            row.pop("tmdbMeta", None),
            ["id", "title", "originalTitle", "posterPath", "mediaType", "releaseDate", "year", "source", "externalId"],
            "tmdb",
        )
        print(json.dumps(row, ensure_ascii=False, default=str))

conn.close()
print("\nDone.")
