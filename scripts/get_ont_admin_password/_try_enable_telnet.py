#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""尝试直接通过 HTTP CGI 开启光猫 Telnet（明文 POST）"""
import re
import urllib.request
import urllib.parse
import socket
import time

HOST = "192.168.1.1"
BASE = f"http://{HOST}"


def check_port23(timeout: float = 1.5) -> bool:
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    s.settimeout(timeout)
    try:
        s.connect((HOST, 23))
        return True
    except Exception:
        return False
    finally:
        s.close()


def post(path: str, data: dict) -> str:
    url = BASE + path
    body = urllib.parse.urlencode(data).encode("utf-8")
    req = urllib.request.Request(url, data=body, method="POST", headers={
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "Mozilla/5.0",
        "Referer": f"{BASE}/webcmcc/telnet.html",
    })
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            raw = resp.read()
            print(f"  HTTP {resp.status}, len={len(raw)}")
            for enc in ("utf-8", "gbk", "latin1"):
                try:
                    return raw.decode(enc)
                except UnicodeDecodeError:
                    continue
            return raw.decode("utf-8", errors="ignore")
    except Exception as e:
        print(f"  POST 异常: {type(e).__name__}: {e}")
        return ""


print("=" * 60)
print(f"[*] 开启前，23 端口: {'✅ 开' if check_port23() else '❌ 关'}")
print("=" * 60)

# 策略 1: 直接 POST 到 set_telnet_enabled_url.cgi（JS 里 url+'.cgi'）
# 尝试多种参数组合
candidates = [
    # 根据 JS: mode_name=url, telnet_lan_enabled=1, telnet_wan_enabled=1, cmd=1
    {"mode_name": "set_telnet_enabled_url", "telnet_lan_enabled": "1",
     "telnet_wan_enabled": "1", "cmd": "1", "nonedata": "1"},
    # 不带 mode_name
    {"cmd": "1", "telnet_lan_enabled": "1", "telnet_wan_enabled": "1"},
    # 只有 IF_ACTION
    {"IF_ACTION": "enabletelnet", "enabletelnet": "1"},
    # 类似 entelnet.cgi 风格
    {"enable": "1", "telnet_enable": "1"},
    # 检查账号接口
]

for i, data in enumerate(candidates, 1):
    print(f"\n[尝试 {i}/{len(candidates)}] POST /boaform/set_telnet_enabled_url.cgi")
    print(f"  参数: {data}")
    resp = post("/boaform/set_telnet_enabled_url.cgi", data)
    if resp:
        snippet = re.sub(r"\s+", " ", resp).strip()
        print(f"  响应: {snippet[:500]}")
    if check_port23():
        print(f"\n[+] ✅ 23 端口已开放！尝试 {i} 的参数组合成功")
        break
    time.sleep(1.5)

print("\n" + "=" * 60)
print(f"[*] 最终，23 端口: {'✅ 已开 🎉' if check_port23() else '❌ 仍关闭（需要手动点页面按钮开启）'}")
print("=" * 60)
