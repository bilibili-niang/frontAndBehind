#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""探测光猫 telnet.html 页面中的真实开启 Telnet CGI 接口"""
import re
import urllib.request
import urllib.parse

HOST = "192.168.1.1"
URL = f"http://{HOST}/webcmcc/telnet.html"

print("=" * 60)
print(f"[*] 下载: {URL}")
print("=" * 60)

req = urllib.request.Request(URL, headers={"User-Agent": "Mozilla/5.0"})
with urllib.request.urlopen(req, timeout=15) as resp:
    raw = resp.read()
    print(f"[+] HTTP {resp.status}, Content-Length={len(raw)}")

# 尝试多种编码解码
content = None
for enc in ("utf-8", "gbk", "gb2312", "latin1"):
    try:
        content = raw.decode(enc)
        print(f"[+] 使用编码: {enc}")
        break
    except UnicodeDecodeError:
        continue
if content is None:
    content = raw.decode("utf-8", errors="ignore")
    print("[!] 全部解码失败，使用 UTF-8 忽略模式")

# 1. 提取所有 sendTelnetRequest / sendRequest 调用
print("\n" + "=" * 60)
print("[*] 提取 sendRequest / sendTelnetRequest 调用")
print("=" * 60)

pattern1 = re.compile(
    r"send(Telnet)?Request\s*\(\s*[\"']([^\"']+)[\"']\s*,\s*(\{[^}]*\})",
    re.MULTILINE | re.DOTALL
)
for m in pattern1.finditer(content):
    typ = "Telnet" if m.group(1) else "普通"
    url_path = m.group(2)
    params = m.group(3)
    print(f"[+] {typ} 请求 -> URL: '{url_path}'")
    # 提取参数中的 key
    keys = re.findall(r'"([A-Za-z0-9_]+)"\s*:', params)
    print(f"     参数 keys: {keys}")
    print(f"     原始参数: {params[:200]}{'...' if len(params)>200 else ''}")
    print()

# 2. 查找 function 定义（开启/关闭按钮对应的函数）
print("=" * 60)
print("[*] 查找包含 '开' / 'enable' / 'set' / '按钮' 的函数")
print("=" * 60)
funcs = re.findall(r"function\s+([A-Za-z0-9_]+)\s*\([^)]*\)\s*\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}", content, re.DOTALL)
print(f"[*] 共找到 {len(funcs)} 个函数")
for fname, fbody in funcs:
    low = (fname + " " + fbody).lower()
    if any(k in low for k in ("open", "enable", "start", "set", "telnet", "开", "启")):
        # 提取 body 中的请求调用
        calls = re.findall(r"send(Telnet)?Request\s*\(\s*[\"']([^\"']+)[\"']", fbody)
        print(f"[+] 候选函数: {fname}")
        print(f"     内部请求: {calls[:5]}")
        # 看是否有参数构造
        pm = re.findall(r"param\[['\"]([^'\"]+)['\"]\]\s*=\s*([^;]+);", fbody)
        if pm:
            print(f"     参数设置: {pm[:10]}")
        # 缩短 body
        snippet = re.sub(r"\s+", " ", fbody).strip()
        print(f"     Body片段: {snippet[:300]}{'...' if len(snippet)>300 else ''}")
        print()

# 3. 找所有 boaform 路径
print("=" * 60)
print("[*] 所有 /boaform/ 路径")
print("=" * 60)
boa_paths = re.findall(r"/boaform/[A-Za-z0-9_\-/]+", content)
seen = set()
for p in boa_paths:
    if p not in seen:
        seen.add(p)
        print(f"  - {p}")

# 4. 搜索 "mode_name=xxx" 构造
print("\n" + "=" * 60)
print("[*] mode_name 字段（光猫 CGI 的 action 标识）")
print("=" * 60)
mode_vals = re.findall(r'mode_name\s*[=:]\s*["\']?([A-Za-z0-9_]+)', content)
seen = set()
for mv in mode_vals:
    if mv not in seen and mv.lower() not in ("url",):
        seen.add(mv)
        print(f"  - {mv}")

# 5. 打印所有 onclick / onload / 按钮文本
print("\n" + "=" * 60)
print("[*] onXXXX 事件和按钮关联")
print("=" * 60)
on_evts = re.findall(r"(on\w+)\s*=\s*[\"']([^\"']+)[\"']", content)
for evt, handler in on_evts:
    print(f"  {evt} => {handler}")
