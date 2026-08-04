#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
纯 Python 复刻 CMCC 光猫 HSANHomeGateway 的 Telnet 开启流程
步骤：
  1) POST /boaform/web_gen_dh_key.cgi -> 拿动态 AES-256 KEY (auc_private)
  2) 用 AES-256-CBC + PKCS7 + 随机16字节IV 加密 usr/psw
     输出格式: IV(32hex) + CIPHERTEXT_HEX
  3) POST /boaform/check_telnet_account.cgi -> 校验通过才能真开
  4) POST /boaform/set_telnet_enabled_url.cgi -> cmd=1 开 LAN侧23端口
  5) 检查23端口是否开放；开放后可用于后续Telnet取密码
"""
import json
import os
import random
import re
import socket
import sys
import urllib.parse
import urllib.request
import uuid

try:
    from Crypto.Cipher import AES
    from Crypto.Util.Padding import pad
except ImportError:
    print("[!] 缺少 pycryptodome，正在尝试自动安装 ...")
    import subprocess
    r = subprocess.run([sys.executable, "-m", "pip", "install", "-q", "pycryptodome"],
                       capture_output=True, text=True, timeout=180)
    if r.returncode != 0:
        print(f"[-] 安装失败，请手动执行: pip install pycryptodome")
        print(f"    stderr: {r.stderr[:800]}")
        sys.exit(10)
    try:
        from Crypto.Cipher import AES
        from Crypto.Util.Padding import pad
    except Exception as e:
        print(f"[-] 安装后仍无法导入: {e}")
        sys.exit(11)
    print("[+] pycryptodome 安装成功")

HOST = "192.168.1.1"
BASE = f"http://{HOST}"
TIMEOUT = 12

USR = "user"
PSW = "gdgw9%hb"


def log(msg, level="INFO"):
    pfx = {"INFO": "[*]", "OK": "[+]", "WARN": "[!]", "ERR": "[-]", "STEP": "[=>]"}[level]
    col = {"INFO": "\033[94m", "OK": "\033[92m", "WARN": "\033[93m",
           "ERR": "\033[91m", "STEP": "\033[95m"}[level]
    rst = "\033[0m"
    print(f"{col}{pfx}{rst} {msg}")


def _post(path: str, data: dict) -> tuple:
    """
    模拟 sendTelnetRequest:
      - POST url+".cgi"
      - Content-Type: application/x-www-form-urlencoded
      - 自动加 mode_name=<path>&nonedata=<rnd> (除非 param 自带 mode_name)
    """
    url = BASE + path + ".cgi"
    form = dict(data)
    if "mode_name" not in form:
        form["mode_name"] = path
    if "nonedata" not in form:
        form["nonedata"] = str(random.random())
    body = urllib.parse.urlencode(form).encode("utf-8")
    req = urllib.request.Request(url, data=body, method="POST", headers={
        "Content-Type": "application/x-www-form-urlencoded",
        "Cache-Control": "no-cache",
        "User-Agent": "Mozilla/5.0",
        "Referer": f"{BASE}/webcmcc/telnet.html",
        "X-Requested-With": "XMLHttpRequest",
    })
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
            raw = resp.read()
    except urllib.error.HTTPError as e:
        raw = e.read() if hasattr(e, "read") else b""
        log(f"HTTP {e.code} for {path}.cgi", "WARN")
    text = None
    for enc in ("utf-8", "gbk", "latin1"):
        try:
            text = raw.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    if text is None:
        text = raw.decode("utf-8", errors="ignore")
    # 解析 JSON (响应 webdata = webdata.data)
    data_out = None
    retcode = None
    try:
        jobj = json.loads(text)
        retcode = jobj.get("retcode")
        data_out = jobj.get("data", data_out)
    except Exception:
        data_out = None
    return text, retcode, data_out


def _aes_encrypt_hex(plaintext: str, key_hex: str) -> str:
    """
    复刻 encrypt_info():
      - AES-256-CBC, PKCS7
      - 随机 16B IV
      - 返回: IV_HEX(32) + CIPHERTEXT_HEX
    """
    key_bytes = bytes.fromhex(key_hex.strip().lower())
    if len(key_bytes) not in (16, 24, 32):
        # fallback: 固定 6873616E + 零填充
        key_bytes = bytes.fromhex(
            "6873616e" + "0" * (64 - 8))
    iv = os.urandom(16)
    cipher = AES.new(key_bytes, AES.MODE_CBC, iv)
    ct = cipher.encrypt(pad(plaintext.encode("utf-8"), AES.block_size))
    return iv.hex() + ct.hex()


def check_port_23(timeout=2.0) -> bool:
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    s.settimeout(timeout)
    try:
        s.connect((HOST, 23))
        return True
    except Exception:
        return False
    finally:
        s.close()


def main():
    log("HSANHomeGateway (CMCC 光猫) 自动开启 Telnet", "STEP")
    log(f"目标光猫: {HOST}   账号: {USR}   密码: {'*'*len(PSW)}")

    port_before = check_port_23()
    log(f"开启前 23 端口: {'✅ 开放' if port_before else '❌ 关闭'}",
        "OK" if port_before else "WARN")
    if port_before:
        log("Telnet 已开，直接跳到取密码步骤。", "OK")
        return 0

    # =========================================================
    # 步骤 1: 拿动态 AES KEY
    # =========================================================
    log("步骤 1/4: POST /boaform/web_gen_dh_key 获取动态 AES KEY", "STEP")
    raw, rc, data = _post("/boaform/web_gen_dh_key", {"web_dh_pub": ""})
    log(f"  HTTP retcode={rc}, 响应: {raw[:300]}")
    enc_key_hex = None
    if isinstance(data, dict):
        val = data.get("auc_private") or data.get("web_stuff") or ""
        if isinstance(val, str) and len(val) >= 32:
            enc_key_hex = val.lower()
            log(f"  拿到 AES KEY: {enc_key_hex[:16]}... ({len(enc_key_hex)} hex)", "OK")
    if not enc_key_hex:
        # fallback 固定 KEY
        enc_key_hex = "6873616e" + "0" * 56
        log(f"  DH接口无 KEY，使用 fallback 固定 KEY: {enc_key_hex[:16]}...", "WARN")

    # =========================================================
    # 步骤 2: 校验 Telnet 账号 (encrypt_info(USR), encrypt_info(PSW))
    # =========================================================
    log("步骤 2/4: 加密并校验 Telnet 账号 (check_telnet_account)", "STEP")
    enc_name = _aes_encrypt_hex(USR, enc_key_hex)
    enc_pwd  = _aes_encrypt_hex(PSW, enc_key_hex)
    log(f"  加密后 telnet_name: {enc_name[:40]}...({len(enc_name)} chars)")
    log(f"  加密后 telnet_password: {enc_pwd[:40]}...({len(enc_pwd)} chars)")

    raw, rc, d = _post("/boaform/check_telnet_account", {
        "telnet_name": enc_name,
        "telnet_password": enc_pwd,
    })
    log(f"  响应 retcode={rc}, raw: {raw[:400]}")
    ok = (rc == "0" or rc == 0 or
          (isinstance(d, dict) and str(d.get("result", "")).lower() == "success") or
          ("success" in raw.lower() and "incorrect" not in raw.lower()))
    if not ok:
        log("校验失败！请确认光猫背面 USER 标签上的账号密码", "ERR")
        log("  常见账号: user/admin/root; 常见密码: 背面标签打印的一串字符", "WARN")
        log("  你也可以手动浏览器打开 http://192.168.1.1/webcmcc/telnet.html?usr=user&psw=<密码>&cmd=1  试试", "WARN")
        return 2

    log("账号校验通过 ✅", "OK")

    # =========================================================
    # 步骤 3: 开启 LAN 侧 Telnet (cmd=1 => lan=1, wan=0)
    # =========================================================
    log("步骤 3/4: POST set_telnet_enabled_url 开启 LAN 侧 Telnet", "STEP")
    raw, rc, d = _post("/boaform/set_telnet_enabled_url", {
        "cmd": "1",
        "telnet_port": "23",
        "telnet_lan_enabled": "1",
        "telnet_wan_enabled": "0",
        "default_flag": "1",
    })
    log(f"  响应 retcode={rc}, raw: {raw[:400]}")
    if rc != "0" and rc != 0 and not ("SUCCESS" in raw or "success" in raw.lower()):
        log("开启返回非成功，可能需要重试", "WARN")

    # =========================================================
    # 步骤 4: 等待端口开放
    # =========================================================
    log("步骤 4/4: 等待 23 端口开放 ...", "STEP")
    open_flag = False
    for i in range(10):
        if check_port_23():
            open_flag = True
            log(f"  端口已开！(第 {i+1} 次检查)", "OK")
            break
        import time
        time.sleep(1.0)
    if not open_flag:
        log("  10 秒内 23 端口仍未开放，可能需要手动点击页面或检查账号", "ERR")
        log("  手动: 浏览器打开 http://192.168.1.1/webcmcc/telnet.html?usr=user&psw=gdgw9%hb&cmd=1  等待出现 alert('open telnet success!')", "WARN")
        return 3

    log("🎉 Telnet 已成功开启，准备取超级管理员 (CMCCAdmin) 密码", "OK")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        print("\n[!] 用户中断")
        sys.exit(130)
    except Exception as e:
        import traceback
        log(f"未预期异常: {type(e).__name__}: {e}", "ERR")
        traceback.print_exc()
        sys.exit(99)
