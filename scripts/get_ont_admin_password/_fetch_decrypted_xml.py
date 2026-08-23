#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""直接 cat /tmp/.lastgood_decrypt.xml，这是系统解密后的明文 XML！"""
import os
import sys
import time
import base64 as _b64
import warnings
import re as _re
with warnings.catch_warnings():
    warnings.simplefilter("ignore", category=DeprecationWarning)
    import telnetlib

HOST = "192.168.1.1"
USR = "user"
PSW = "gdgw9%hb"
TIMEOUT = 15


def read_until(tn, patterns, timeout=TIMEOUT):
    encs = []
    for p in patterns:
        for e in ("ascii", "gbk", "utf-8", "latin1"):
            try:
                encs.append((p.encode(e), e))
            except Exception:
                pass
    encoded = [p for p, _ in encs]
    idx, _, data = tn.expect(encoded, timeout=timeout)
    if idx >= 0:
        _, enc = encs[idx]
        try:
            return data.decode(enc, errors="ignore"), enc
        except Exception:
            return data.decode("latin1", errors="ignore"), "latin1"
    return data.decode("latin1", errors="ignore"), "latin1"


def sh(tn, cmd, timeout=600, enc="utf-8"):
    tn.write((cmd + "\n").encode("ascii"))
    out_parts = []
    deadline = time.time() + timeout
    last_read = time.time()
    while time.time() < deadline:
        try:
            chunk = tn.read_until(b"XxX_No_PrOmPt_XxX", timeout=1.0)
            if chunk:
                # 尝试多编码解码
                decoded = None
                for e_candidate in (enc, "gbk", "utf-8", "latin1"):
                    try:
                        decoded = chunk.decode(e_candidate, errors="ignore")
                        break
                    except Exception:
                        continue
                if decoded is None:
                    decoded = chunk.decode("latin1", errors="ignore")
                out_parts.append(decoded)
                last_read = time.time()
        except Exception:
            pass
        all_out = "".join(out_parts)
        lines = all_out.rstrip().splitlines()
        if lines:
            last = lines[-1].strip()
            if 0 < len(last) < 160 and ("-ash:" not in last) and ("cat:" not in last) and \
               (last.rstrip().endswith("$") or last.rstrip().endswith("#") or last.rstrip().endswith(">")) \
               and time.time() - last_read > 0.7:
                break
        if time.time() - last_read > 60:
            break
        time.sleep(0.05)
    return "".join(out_parts)


def strip_echo(output, cmd):
    lines = output.splitlines()
    i = 0
    while i < len(lines) and lines[i].strip() != cmd.strip():
        i += 1
    if i < len(lines):
        lines = lines[i+1:]
    if lines:
        last = lines[-1].strip()
        if len(last) < 160 and (last.endswith("$") or last.endswith("#") or last.endswith(">")):
            lines = lines[:-1]
    return "\n".join(lines)


def main():
    tn = telnetlib.Telnet(HOST, 23, timeout=TIMEOUT)
    read_until(tn, ["login:", "Login:"])
    tn.write((USR + "\n").encode("ascii"))
    read_until(tn, ["Password:", "password:"])
    tn.write((PSW + "\n").encode("ascii"))
    read_until(tn, ["$", "#", ">"])
    print("[+] Login OK\n")

    SAVEDIR = r"r:\frontAndBehind\scripts\get_ont_admin_password"

    # --- 1) ls -la 这个文件 + head 前 20 行 + 检查是不是 XML ---
    print("=== 1) 检查 /tmp/.lastgood_decrypt.xml 是不是明文 XML ===")
    out = sh(tn, "ls -la /tmp/.lastgood_decrypt.xml; echo '--- first 30 lines ---'; head -n 30 /tmp/.lastgood_decrypt.xml", timeout=40, enc="utf-8")
    cleaned = strip_echo(out, "ls -la /tmp/.lastgood_decrypt.xml; echo '--- first 30 lines ---'; head -n 30 /tmp/.lastgood_decrypt.xml")
    print(cleaned[:4000])

    # --- 2) grep 手册里的关键字（admin / password / CMCCAdmin / aucTele）---
    print("\n=== 2) grep 手册关键字 ===")
    grep_cmds = [
        ('grep -i -n "admin" /tmp/.lastgood_decrypt.xml | head -40',
         '含 "admin" 的行（前40行）'),
        ('grep -i -n "password" /tmp/.lastgood_decrypt.xml | head -60',
         '含 "password" 的行（前60行）'),
        ('grep -i -n -E "CMCCAdmin|aucTele|TeleAccount" /tmp/.lastgood_decrypt.xml',
         '含超级账号的关键字（CMCCAdmin / aucTele / TeleAccount）'),
        ('grep -n -E "aucTeleAccountName|aucTeleAccountPassword|UserPassword|AdminPassword" /tmp/.lastgood_decrypt.xml',
         '按手册 <Value Name="aucTeleAccountName" Value="CMCCAdmin"/> 的属性名'),
    ]
    for cmd, desc in grep_cmds:
        print(f"\n--- {desc} ---")
        out = sh(tn, cmd, timeout=60, enc="utf-8")
        cleaned = strip_echo(out, cmd)
        print(cleaned[:5000])

    # --- 3) 整个文件 base64 拷出保存到 Windows（以后可以慢慢离线搜）---
    print("\n=== 3) 整个文件 base64 dump 保存到 Windows ===")
    out = sh(tn, "base64 /tmp/.lastgood_decrypt.xml", timeout=600, enc="ascii")
    b64_body = strip_echo(out, "base64 /tmp/.lastgood_decrypt.xml")
    only = [c for c in b64_body if c in "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/="]
    b64 = "".join(only)
    save_b64 = os.path.join(SAVEDIR, "tmp_lastgood_decrypt_xml.b64")
    save_xml = os.path.join(SAVEDIR, "tmp_lastgood_decrypt.xml")
    with open(save_b64, "w", encoding="ascii") as f:
        f.write(b64)
    try:
        while len(b64) % 4:
            b64 += "="
        raw = _b64.b64decode(b64)
        with open(save_xml, "wb") as f:
            f.write(raw)
        print(f"  [✓] OK: b64_len={len(b64)}, xml_size={len(raw)} bytes")
        print(f"    XML: {save_xml}")
        # 尝试找账号密码
        xml_text = None
        for enc_cand in ("utf-8", "gbk", "latin1"):
            try:
                xml_text = raw.decode(enc_cand)
                print(f"    编码: {enc_cand}")
                break
            except Exception:
                continue
        if xml_text is None:
            xml_text = raw.decode("latin1", errors="replace")
        # 正则匹配 <Value Name="aucTeleAccountName" Value="XXX"/>
        patterns = [
            r'<Value\s+Name="(aucTeleAccountName)"\s+Value="([^"]*)"\s*/?>',
            r'<Value\s+Name="(aucTeleAccountPassword)"\s+Value="([^"]*)"\s*/?>',
            r'<Value\s+Name="(UserPassword)"\s+Value="([^"]*)"\s*/?>',
            r'<Value\s+Name="(AdminPassword)"\s+Value="([^"]*)"\s*/?>',
            r'<Value\s+Name="(CMCCAdmin[^"]*)"\s+Value="([^"]*)"\s*/?>',
            r'<[^>]*Name="(Username)"\s+Value="([^"]*)"[^>]*/?>',
            r'<[^>]*Name="(Password)"\s+Value="([^"]*)"[^>]*/?>',
            r'<[^>]*Name="(PPP.*Password)"\s+Value="([^"]*)"[^>]*/?>',
            r'<[^>]*Name="(.*Password.*)"\s+Value="([^"]{1,128})"[^>]*/?>',
            r'<[^>]*Name="(PreSharedKey|WPA.*Key|KeyPassphrase)"\s+Value="([^"]*)"[^>]*/?>',
        ]
        print("\n=== 4) 正则匹配 XML 中的账号密码键值对 ===")
        found = False
        for pat in patterns:
            for m in _re.finditer(pat, xml_text, flags=_re.IGNORECASE):
                name, value = m.group(1), m.group(2)
                # 跳过空值
                if not value:
                    continue
                found = True
                print(f"  🎯 [{name}] = {value!r}")
                if "password" in name.lower() or "Pass" in name or "Password" in name:
                    print(f"    ★★★ 这可能是超级密码！请直接使用！ ★★★")
                elif "CMCCAdmin" in value:
                    print(f"    ★★★ 这就是超级管理员账号名！ ★★★")
        if not found:
            print("  未找到完全匹配的键，用全文搜索代替")
            # 全文搜 CMCCAdmin 前后 150 字符
            for kw in ["CMCCAdmin", "aucTeleAccountPassword", "aucTeleAccountName", "UserPassword"]:
                idx = xml_text.find(kw)
                n = 0
                while idx != -1 and n < 5:
                    ctx = xml_text[max(0, idx-100): min(len(xml_text), idx+len(kw)+200)]
                    print(f"\n  [全文搜索关键字 {kw}] 位置 {idx}:")
                    print(f"    ... {ctx!r} ...")
                    idx = xml_text.find(kw, idx+1)
                    n += 1
    except Exception as e:
        import traceback
        print(f"  [!] base64 解码/解析失败: {e}")
        traceback.print_exc()
        print(f"  已保存 base64: {save_b64}")

    tn.close()
    print("\n[*] DONE")


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\n^C cancelled")
        sys.exit(130)
    except Exception as e:
        import traceback
        traceback.print_exc()
        sys.exit(99)
