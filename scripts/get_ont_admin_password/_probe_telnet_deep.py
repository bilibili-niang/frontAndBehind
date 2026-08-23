#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""深入提取 telnet.html 中 set_telnet_enabled_url 的参数构造"""
import re
import urllib.request

HOST = "192.168.1.1"
URL = f"http://{HOST}/webcmcc/telnet.html"

req = urllib.request.Request(URL, headers={"User-Agent": "Mozilla/5.0"})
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

# 1. 定位 set_telnet_enabled_url 附近 2000 字符上下文
print("=" * 70)
print("[*] set_telnet_enabled_url 上下文（各方向 1500 字符）")
print("=" * 70)
for m in re.finditer(r"set_telnet_enabled_url", content):
    s = max(0, m.start() - 1500)
    e = min(len(content), m.end() + 1500)
    ctx = content[s:e]
    # 去除过长空白
    clean = re.sub(r"\n{3,}", "\n\n", ctx)
    print(clean)
    print("\n" + "-" * 70 + "\n")

# 2. 定位 check_telnet_account 上下文
print("=" * 70)
print("[*] check_telnet_account 上下文（各方向 1500 字符）")
print("=" * 70)
for m in re.finditer(r"check_telnet_account", content):
    s = max(0, m.start() - 1500)
    e = min(len(content), m.end() + 1500)
    ctx = content[s:e]
    clean = re.sub(r"\n{3,}", "\n\n", ctx)
    print(clean)
    print("\n" + "-" * 70 + "\n")

# 3. factoryfun 函数体
print("=" * 70)
print("[*] factoryfun / 赋值式函数 (var xxx = function / xxx = function)")
print("=" * 70)
assign_funcs = re.findall(
    r"(?:var\s+)?([A-Za-z_$][\w$]*)\s*=\s*function\s*([^)]*)\)\s*\{",
    content
)
af = re.finditer(
    r"(?:var\s+)?([A-Za-z_$][\w$]*)\s*=\s*function\s*\(([^)]*)\)\s*\{",
    content
)
for m in af:
    print(f"  {m.group(1)}({m.group(2)})")

# 4. 所有赋值给 param[...] 的字段
print("\n" + "=" * 70)
print("[*] param[...] = ... 所有参数赋值")
print("=" * 70)
p_assigns = re.findall(r"param\[['\"]([^'\"]+)['\"]\]\s*=\s*([^;\n]+)", content)
seen = set()
for k, v in p_assigns:
    key = f"{k}={v.strip()}"
    if key not in seen:
        seen.add(key)
        print(f"  param['{k}'] = {v.strip()}")

# 5. 所有 AES / encrypt / 加密相关调用
print("\n" + "=" * 70)
print("[*] encrypt / aes / cipher 等相关调用")
print("=" * 70)
crypto_pat = re.compile(r"([A-Za-z_][\w]*encrypt[A-Za-z_]*|AES\w*|getCrypto\w*|cipher\w*)\s*\(([^)]*)\)", re.I)
for m in crypto_pat.finditer(content):
    print(f"  {m.group(1)}({m.group(2)[:200]})")
