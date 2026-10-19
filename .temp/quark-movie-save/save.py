"""夸克网盘批量转存脚本：把指定剧集分享里最大的单片文件转存到自己网盘 /movie 目录。

数据源：admin_project.share 表（fileTree 仅作参考，实际以 sharepage/detail 实时列表为准，
因为转存需要 share_fid_token——只有实时接口返回）。
流程：stoken → 递归列目录 → 全部文件按 size 降序取 top N → 确保目标目录存在 → save+task 轮询。

用法：python save.py
配置：下方 TARGETS（标题/分享链接/提取码）与 TOP_N。cookie 从 cron_config.quark_play_cookie 读取。
"""
import json
import time
import urllib.request
import urllib.parse
import pymysql

# ---- 配置 ----
TOP_N = 2  # 每部剧转存最大的 N 个单片
TARGET_DIR_NAME = "movie"
DB = dict(host="122.51.117.18", port=23303, user="root", password="mysql_azHdJz",
          database="admin_project", charset="utf8mb4", connect_timeout=10)

# (标题, shareId) —— shareId 用于查 url/extractCode
# TARGETS = [  # 第一轮（2026-10-19，已完成）
#     ("苦尽柑来遇见你", "57c59ef6b47b4db28cdb5b949388de1c"),
#     ("混沌少年时", "f5884fe1d3084f8091fbb48e39cf74ac"),
#     ("驯鹿宝贝", "a67fed630c7e4c0fa74a0405a3bec472"),
#     ("One Day", "191e8903da4249c39849d1f4e020e408"),
#     ("后翼弃兵", "b211e2bec6824897b64d272c71eea477"),
# ]
TARGETS = [  # 第二轮：pan-crawl 手动任务（task 485872e2）收录后
    ("难以置信", "4e24d7507998465f9146bfc8bb66e86f"),
    ("黑死病", "ef16dbed39304325803cdef82dd63337"),
    ("无罪之最", "d6cf25771d46419894b9692ab8d90d5a"),
    ("我知道你是谁", "053affcccbdb4d958247ff4ab41c893c"),
]

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) "
      "quark-cloud-drive/2.5.20 Chrome/100.0.4896.160 Electron/18.3.5.4-b478491100 Safari/537.36 Channel/pckk_other_ch")
QS = "pr=ucpro&fr=pc"


def load_cookie() -> str:
    conn = pymysql.connect(**DB)
    cur = conn.cursor()
    cur.execute("SELECT configValue FROM cron_config WHERE configKey='quark_play_cookie'")
    row = cur.fetchone()
    conn.close()
    return json.loads(row[0])["cookie"]


COOKIE = load_cookie()


def api(url: str, method: str = "GET", body: dict | None = None):
    req = urllib.request.Request(url, method=method)
    req.add_header("user-agent", UA)
    req.add_header("referer", "https://pan.quark.cn/")
    req.add_header("accept", "application/json, text/plain, */*")
    req.add_header("cookie", COOKIE)
    data = None
    if body is not None:
        data = json.dumps(body).encode()
        req.add_header("content-type", "application/json")
    with urllib.request.urlopen(req, data=data, timeout=30) as res:
        return json.loads(res.read().decode())


def stoken_of(pwd_id: str, passcode: str) -> str:
    r = api("https://drive-h.quark.cn/1/clouddrive/share/sharepage/token?pr=ucpro&fr=pc", "POST",
            {"pwd_id": pwd_id, "passcode": passcode})
    if r.get("code") != 0:
        raise RuntimeError(f"stoken 失败: {r.get('message')} (code {r.get('code')})")
    return r["data"]["stoken"]


def list_all(pwd_id: str, stoken: str, pdir_fid: str = "0", path: str = "") -> list:
    """递归列分享目录，返回 [(path, fid, share_fid_token, size), ...]（仅文件）"""
    files, page = [], 1
    while True:
        q = urllib.parse.urlencode({"pr": "ucpro", "fr": "pc", "pwd_id": pwd_id, "stoken": stoken,
                                    "pdir_fid": pdir_fid, "_page": page, "_size": "115", "_fetch_total": "1"})
        r = api(f"https://drive-pc.quark.cn/1/clouddrive/share/sharepage/detail?{q}")
        if r.get("code") != 0:
            raise RuntimeError(f"列目录失败: {r.get('message')}")
        d = r.get("data") or {}
        for e in d.get("list") or []:
            name = e.get("file_name") or e.get("share_name") or ""
            fpath = f"{path}/{name}"
            if e.get("dir") or e.get("file_type") == 0 or e.get("obj_category") == 1:
                files += list_all(pwd_id, stoken, e["fid"], fpath)
            else:
                files.append((fpath, e["fid"], e.get("share_fid_token"), e.get("size") or 0))
        total = int(d.get("_metadata") or {}).get("total") if isinstance(d.get("_metadata"), dict) else None
        metas = d.get("_metadata")
        total = (metas or {}).get("total") if isinstance(metas, dict) else None
        if total is not None and page * 115 >= total:
            break
        if not (d.get("list") or []):
            break
        page += 1
    return files


def ensure_dir(name: str) -> str:
    q = urllib.parse.urlencode({"pr": "ucpro", "fr": "pc", "pdir_fid": "0", "_page": "1", "_size": "100", "_fetch_total": "1"})
    r = api(f"https://drive-pc.quark.cn/1/clouddrive/file/sort?{q}")
    if r.get("code") == 0:
        for f in (r.get("data") or {}).get("list") or []:
            if f.get("file_name") == name and (f.get("dir") or f.get("file_type") == 0):
                return f["fid"]
    m = api(f"https://drive-pc.quark.cn/1/clouddrive/file?{QS}", "POST",
            {"pdir_fid": "0", "file_name": name, "dir_path": "", "dir_init_lock": False})
    if m.get("code") != 0:
        raise RuntimeError(f"建目录失败: {m.get('message')}")
    return m["data"]["fid"]


def save_files(pwd_id, stoken, files: list, to_fid: str):
    r = api(f"https://drive-pc.quark.cn/1/clouddrive/share/sharepage/save?{QS}", "POST", {
        "fid_list": [f[1] for f in files],
        "fid_token_list": [f[2] for f in files],
        "to_pdir_fid": to_fid, "pwd_id": pwd_id, "stoken": stoken, "pdir_fid": "0", "scene": "link",
    })
    if r.get("code") != 0:
        raise RuntimeError(f"转存失败: {r.get('message')} (code {r.get('code')})")
    task_id = str((r.get("data") or {}).get("task_id") or "")
    for _ in range(20):
        time.sleep(3)
        t = api(f"https://drive-pc.quark.cn/1/clouddrive/task?{QS}&task_id={task_id}&retryfetch=true")
        td = (t.get("data") or {})
        if t.get("code") != 0:
            raise RuntimeError(f"任务查询失败: {t.get('message')}")
        if td.get("status") == 2:
            return td.get("save_result", {}).get("save_as_top_fids")
        if td.get("status") >= 3:
            raise RuntimeError(f"转存任务失败: {td}")
    raise RuntimeError("转存任务超时")


def human(n): return f"{n / 1024**3:.2f}GB"


def main():
    conn = pymysql.connect(**DB)
    cur = conn.cursor()
    movie_fid = ensure_dir(TARGET_DIR_NAME)
    print(f"目标目录 {TARGET_DIR_NAME} fid={movie_fid}")
    for title, share_id in TARGETS:
        print(f"\n===== {title} ({share_id}) =====")
        cur.execute("SELECT url, extractCode FROM share WHERE id=%s", (share_id,))
        url, code = cur.fetchone()
        pwd_id = url.split("/s/")[1].split("?")[0].strip()
        try:
            stoken = stoken_of(pwd_id, (code or "").strip())
            files = list_all(pwd_id, stoken)
            files.sort(key=lambda f: f[3], reverse=True)
            print(f"共 {len(files)} 个文件；最大的几个：")
            for f in files[:5]:
                print(f"  {human(f[3]):>9} {f[0]}")
            pick = [f for f in files[:TOP_N] if f[2]]
            if not pick:
                print("!! 无可转存文件（缺 share_fid_token）")
                continue
            save_files(pwd_id, stoken, pick, movie_fid)
            print(f"✅ 已转存 {len(pick)} 个: " + ", ".join(f[0] for f in pick))
        except Exception as exc:
            print(f"❌ {title}: {exc}")
        time.sleep(2)
    conn.close()


if __name__ == "__main__":
    main()
