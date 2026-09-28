# -*- coding: utf-8 -*-
"""
海报错挂排查第三轮：影响面评估。
  1. q:黄海% 全部缓存行（含 titleMatcher 的 candidates 数组）——验证「movie=黄海 vs tv=黄金神威
     的 popularity 对决」假说
  2. share_item 全表扫描：externalSource=tmdb 且 dice(title, originalTitle)=0 的行——
     「条目标题与 TMDB 原始标题字面零重叠」的疑似错配清单（正常外语片也可能命中，需人工抽验）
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


def dice(a: str, b: str) -> float:
    if len(a) < 2 or len(b) < 2:
        return 1.0 if a == b else 0.0
    bg = lambda s: {s[i:i + 2] for i in range(len(s) - 1)}
    A, B = bg(a), bg(b)
    inter = len(A & B)
    return 2 * inter / (len(A) + len(B)) if (len(A) + len(B)) else 0.0


with conn.cursor() as c:
    print("===== 1. q:黄海% 缓存全行（titleMatcher candidates 形态完整打印） =====")
    c.execute(
        "SELECT source, cacheKey, mediaType, retrievedAt, meta FROM tmdb_meta_cache WHERE cacheKey LIKE %s",
        ("q:%黄海%",),
    )
    for r in c.fetchall():
        meta = json.loads(r["meta"]) if isinstance(r["meta"], (str, bytes)) else r["meta"]
        if isinstance(meta, dict) and isinstance(meta.get("candidates"), list):
            print(f"[{r['cacheKey']}] retrievedAt={r['retrievedAt']} candidates:")
            for cd in meta["candidates"]:
                print("   ", json.dumps(cd, ensure_ascii=False))
        else:
            slim = {k: meta.get(k) for k in ("tmdbId", "title", "originalTitle", "mediaType", "year") }
            print(f"[{r['cacheKey']}] retrievedAt={r['retrievedAt']} 单详情: {json.dumps(slim, ensure_ascii=False)}")

    print("\n===== 2. share_item 全表疑似错配扫描（title vs originalTitle dice=0） =====")
    c.execute(
        "SELECT id, groupKey, title, originalTitle, kind, externalId, matchStatus, "
        "matchConfidence, year, posterPath, status FROM share_item "
        "WHERE externalSource = 'tmdb' AND externalId != ''"
    )
    rows = c.fetchall()
    zero, low = [], []
    for r in rows:
        t, o = r["title"] or "", r["originalTitle"] or ""
        if not t or not o:
            continue
        d = dice(t, o)
        if d == 0:
            zero.append(r)
        elif d < 0.2:
            low.append(r)
    print(f"总 tmdb item 数: {len(rows)}；dice=0: {len(zero)} 条；0<dice<0.2: {len(low)} 条")
    print("\n-- dice=0 样本（前 25 条，按 matchConfidence 降序）--")
    zero.sort(key=lambda r: -(r["matchConfidence"] or 0))
    for r in zero[:25]:
        print(json.dumps({k: r[k] for k in ("title", "originalTitle", "kind", "externalId", "matchConfidence", "year", "status")}, ensure_ascii=False))

    print("\n===== 3. t:黄海 条目（无 TMDB 兜底条目）下的边 =====")
    c.execute("SELECT id FROM share_item WHERE groupKey = 't:黄海:movie:0'")
    alt = c.fetchall()
    for it in alt:
        c.execute(
            "SELECT m.shareId, s.title, s.platform, s.status, m.createdAt FROM share_item_map m "
            "JOIN share s ON s.id = m.shareId WHERE m.itemId = %s",
            (it["id"],),
        )
        for r in c.fetchall():
            print(json.dumps(r, ensure_ascii=False, default=str))

conn.close()
print("\nDone.")
