"""夸克资源验证+转存+收录 一步式 CLI（workflow 闸门用）。

用法：python save_cli.py <标题> <分享pwd_id> [提取码]
行为：stoken 验证 → 递归列目录（只挑视频扩展名文件）→ 按体积降序转存 top N 到 /movie
     → 查重后收录 share 表。全链路成功 exit 0，任何一步失败 exit 1（错误打 stderr）。
"""
import json
import sys
import time
import urllib.request
import urllib.parse
import pymysql

TITLE = sys.argv[1]
PID = sys.argv[2]
CODE = sys.argv[3] if len(sys.argv) > 3 else ""
TOP_N = int(sys.argv[4]) if len(sys.argv) > 4 else 2
MOVIE_FID = "3b05e43b58ec4fba91144d373f0469c3"
VIDEO_EXT = (".mp4", ".mkv", ".avi", ".wmv", ".ts", ".flv", ".m2ts", ".mov", ".webm", ".iso", ".rmvb", ".m4v")

DB = dict(host="122.51.117.18", port=23303, user="root", password="mysql_azHdJz",
          database="admin_project", charset="utf8mb4", connect_timeout=10)
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) "
      "quark-cloud-drive/2.5.20 Chrome/100.0.4896.160 Electron/18.3.5.4-b478491100 Safari/537.36 Channel/pckk_other_ch")


def die(msg: str):
    print(f"[FAIL] {msg}", file=sys.stderr)
    sys.exit(1)


def api(url: str, method: str = "GET", body: dict | None = None):
    req = urllib.request.Request(url, method=method)
    for k, v in {"user-agent": UA, "referer": "https://pan.quark.cn/",
                 "accept": "application/json", "cookie": load_cookie()}.items():
        req.add_header(k, v)
    data = json.dumps(body).encode() if body is not None else None
    if data:
        req.add_header("content-type", "application/json")
    try:
        with urllib.request.urlopen(req, data=data, timeout=30) as res:
            return json.loads(res.read().decode())
    except urllib.error.HTTPError as e:
        # 夸克对失效/不存在的分享回 4xx JSON（code 非 0），读出来走统一 die
        try:
            body_json = json.loads(e.read().decode())
            if isinstance(body_json, dict) and body_json.get("code") is not None:
                return body_json
        except Exception:
            pass
        die(f"接口 HTTP {e.code}: 分享可能已失效或链接不存在")


def load_cookie() -> str:
    conn = pymysql.connect(**DB)
    cur = conn.cursor()
    cur.execute("SELECT configValue FROM cron_config WHERE configKey='quark_play_cookie'")
    row = cur.fetchone()
    conn.close()
    return json.loads(row[0])["cookie"]


def stoken() -> str:
    r = api("https://drive-h.quark.cn/1/clouddrive/share/sharepage/token?pr=ucpro&fr=pc",
            "POST", {"pwd_id": PID, "passcode": CODE})
    if r.get("code") != 0:
        die(f"stoken 失败: {r.get('message')} (code {r.get('code')})")
    return r["data"]["stoken"]


def list_all(st: str, pdir: str = "0", path: str = "", acc: list | None = None) -> list:
    acc = acc if acc is not None else []
    page = 1
    while True:
        q = urllib.parse.urlencode({"pr": "ucpro", "fr": "pc", "pwd_id": PID, "stoken": st,
                                    "pdir_fid": pdir, "_page": page, "_size": "115", "_fetch_total": "1"})
        r = api(f"https://drive-pc.quark.cn/1/clouddrive/share/sharepage/detail?{q}")
        if r.get("code") != 0:
            die(f"列目录失败: {r.get('message')}")
        d = r.get("data") or {}
        for e in d.get("list") or []:
            name = e.get("file_name") or ""
            if e.get("dir") or e.get("file_type") == 0 or e.get("obj_category") == 1:
                list_all(st, e["fid"], f"{path}/{name}", acc)
            else:
                acc.append((f"{path}/{name}", e["fid"], e.get("share_fid_token"), e.get("size") or 0))
        metas = d.get("_metadata") or {}
        total = metas.get("total") if isinstance(metas, dict) else None
        if total is not None and page * 115 >= total:
            break
        if not (d.get("list") or []):
            break
        page += 1
    return acc


def main():
    st = stoken()
    files = [f for f in list_all(st) if f[0].lower().endswith(VIDEO_EXT) and f[2]]
    if not files:
        die("目录内没有可转存的视频文件（或全为非视频/缺 token）——疑似假资源")
    total_gb = sum(f[3] for f in files) / 1024 ** 3
    print(f"[OK] 验证通过: {len(files)} 个视频文件 共 {total_gb:.1f}GB")
    files.sort(key=lambda f: f[3], reverse=True)
    pick = files[:TOP_N]
    for f in pick:
        print(f"  pick {f[3] / 1024 ** 3:.2f}GB {f[0][:80]}")

    r = api(f"https://drive-pc.quark.cn/1/clouddrive/share/sharepage/save?pr=ucpro&fr=pc", "POST", {
        "fid_list": [f[1] for f in pick], "fid_token_list": [f[2] for f in pick],
        "to_pdir_fid": MOVIE_FID, "pwd_id": PID, "stoken": st, "pdir_fid": "0", "scene": "link",
    })
    if r.get("code") != 0:
        die(f"转存失败: {r.get('message')} (code {r.get('code')})")
    tid = str((r.get("data") or {}).get("task_id") or "")
    for _ in range(20):
        time.sleep(3)
        td = api(f"https://drive-pc.quark.cn/1/clouddrive/task?pr=ucpro&fr=pc&task_id={tid}&retryfetch=true").get("data") or {}
        if td.get("status") == 2:
            break
        if td.get("status") and td.get("status") >= 3:
            die(f"转存任务失败: {json.dumps(td, ensure_ascii=False)[:200]}")
    else:
        die("转存任务轮询超时")
    print(f"[OK] 转存成功: " + " | ".join(f[0][:60] for f in pick))

    url = f"https://pan.quark.cn/s/{PID}"
    conn = pymysql.connect(**DB)
    cur = conn.cursor()
    cur.execute("SELECT COUNT(*) FROM share WHERE urlHash=MD5(%s)", (url,))
    if cur.fetchone()[0]:
        print("[OK] share 表已有该链接，跳过收录")
    else:
        cur.execute("""INSERT INTO share (id, userId, title, url, urlHash, platform, extractCode, status, viewCount,
            sourceType, taskId, searchQuery, source, linkStatus, createdAt, updatedAt)
            VALUES (REPLACE(UUID(),'-',''), 'system', %s, %s, MD5(%s), 'QUARK', NULL, 0, 0,
            'crawl', 'google-manual-20261019', %s, 'workflow', 1, NOW(), NOW())""",
            (TITLE, url, url, TITLE))
        conn.commit()
        print("[OK] 已收录 share 表")
    conn.close()
    print(f"[DONE] {TITLE} 完成")


if __name__ == "__main__":
    main()
