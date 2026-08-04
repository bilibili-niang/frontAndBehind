#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""下载 telnet.html 依赖的 3 个加密 JS，查找 encrypt_info / getCryptoAesInfo 实现"""
import re
import urllib.request
import os

HOST = "192.168.1.1"
BASE = f"http://{HOST}/webcmcc/script"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "_tmp_js")
os.makedirs(OUT, exist_ok=True)

files = ["bigInt.js", "nc.js", "aes_1.js"]
downloaded = {}

for fn in files:
    url = f"{BASE}/{fn}"
    print(f"[*] 下载 {fn} ...")
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0", "Referer": f"http://{HOST}/webcmcc/telnet.html"})
        with urllib.request.urlopen(req, timeout=15) as resp:
            raw = resp.read()
            content = None
            for enc in ("utf-8", "gbk", "gb2312", "latin1"):
                try:
                    content = raw.decode(enc)
                    break
                except UnicodeDecodeError:
                    continue
            if content is None:
                content = raw.decode("utf-8", errors="ignore")
            downloaded[fn] = content
            outfile = os.path.join(OUT, fn)
            with open(outfile, "w", encoding="utf-8") as f:
                f.write(content)
            print(f"    ✅ {len(content)} 字符 -> {outfile}")
    except Exception as e:
        print(f"    ❌ {type(e).__name__}: {e}")
        downloaded[fn] = ""

print("\n" + "=" * 70)
print("[*] 在所有 JS 中搜索关键字: encrypt_info / getCryptoAesInfo / web_dh_pub / aucTele")
print("=" * 70)

for fn, content in downloaded.items():
    if not content:
        continue
    print(f"\n--- {fn} ---")

    # 找函数定义
    for pat_name in [
        r"(?:function\s+(encrypt_info|getCryptoAesInfo|sendRequest\d*)\s*\([^)]*\)\s*\{)",
        r"(?:var\s+(encrypt_info|getCryptoAesInfo|sendRequest\d*)\s*=\s*function)",
        r"(?:(encrypt_info|getCryptoAesInfo|sendRequest\d*)\s*=\s*function)",
    ]:
        for m in re.finditer(pat_name, content):
            name = m.group(1) or m.group(2) or m.group(3)
            s = max(0, m.start() - 30)
            e = min(len(content), m.end() + 400)
            snippet = re.sub(r"\s+", " ", content[s:e]).strip()
            print(f"  [函数定义] {name}(): ...{snippet[:400]}...")

    # 找关键词附近
    for kw in ["encrypt_info(", "getCryptoAesInfo(", "web_dh_pub", "aes", "AES"]:
        idxs = [m.start() for m in re.finditer(re.escape(kw), content, re.I)][:3]
        if idxs:
            print(f"  [关键词] '{kw}' 出现在 {len([m.start() for m in re.finditer(re.escape(kw), content, re.I)])} 处，示例:")
            for i, pos in enumerate(idxs):
                s = max(0, pos - 80)
                e = min(len(content), pos + 200)
                snippet = re.sub(r"\s+", " ", content[s:e]).strip()
                print(f"    ({i+1}) ...{snippet[:300]}...")

# 打印 nc.js 开头 3000 字符（最可能含 encrypt_info 定义）
print("\n" + "=" * 70)
print("[*] nc.js 前 4000 字符")
print("=" * 70)
if "nc.js" in downloaded and downloaded["nc.js"]:
    print(downloaded["nc.js"][:4000])
print("\n" + "=" * 70)
print("[*] aes_1.js 前 3000 字符")
print("=" * 70)
if "aes_1.js" in downloaded:
    print(downloaded["aes_1.js"][:3000])
