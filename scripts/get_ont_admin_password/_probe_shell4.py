#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""第四轮：修正管道问题——不用 2>/dev/null 和 | 管道，直接 dump XML base64 + 搜进程内存"""
import os
import sys
import time
import base64 as _b64
import warnings

with warnings.catch_warnings():
    warnings.simplefilter("ignore", category=DeprecationWarning)
    import telnetlib

HOST = "192.168.1.1"
USR = "user"
PSW = "gdgw9%hb"
TIMEOUT = 15
SAVEDIR = r"r:\frontAndBehind\scripts\get_ont_admin_password"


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


def sh_no_pipes(tn, cmd, timeout=60, enc="ascii"):
    """执行命令，不依赖管道/重定向，按字节流收集直到提示符。
    返回原始字符串。"""
    tn.write((cmd + "\n").encode("ascii"))
    out_parts = []
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            chunk = tn.read_until(b"XxX_No_PrOmPt_XxX", timeout=0.4)
            if chunk:
                try:
                    out_parts.append(chunk.decode(enc, errors="ignore"))
                except Exception:
                    out_parts.append(chunk.decode("latin1", errors="ignore"))
        except Exception:
            pass
        all_out = "".join(out_parts)
        lines = all_out.rstrip().splitlines()
        if lines:
            last = lines[-1].strip()
            # 提示符：必须短 + 包含 $/#/>
            if len(last) < 120 and ("-ash:" not in last) and \
               (last.rstrip().endswith("$") or last.rstrip().endswith("#") or last.rstrip().endswith(">")) \
               and ("base64" not in last.lower()):
                # 避免 base64 输出恰好以 "$" 结尾
                break
        time.sleep(0.03)
    return "".join(out_parts)


def strip_cmd_echo(output, cmd):
    lines = output.splitlines()
    # 找到命令本身的回显行并去掉
    i = 0
    while i < len(lines) and lines[i].strip() != cmd.strip():
        i += 1
    if i < len(lines):
        lines = lines[i + 1:]
    # 去掉最后一行提示符
    if lines:
        last = lines[-1].strip()
        if len(last) < 120 and (last.endswith("$") or last.endswith("#") or last.endswith(">")):
            lines = lines[:-1]
    return "\n".join(lines)


def save_b64_to_bin(b64_body: str, save_prefix: str):
    """清理 base64 文本（去掉换行/脏字符），decode 写 .bin，同步写 .b64"""
    import re
    clean = re.sub(r"[^A-Za-z0-9+/=]", "", b64_body)
    b64_path = os.path.join(SAVEDIR, save_prefix + ".b64")
    bin_path = os.path.join(SAVEDIR, save_prefix + ".bin")
    with open(b64_path, "w", encoding="ascii") as f:
        f.write(clean)
    try:
        while len(clean) % 4:
            clean += "="
        raw = _b64.b64decode(clean)
        with open(bin_path, "wb") as f:
            f.write(raw)
        return len(clean), len(raw), b64_path, bin_path, raw[:64].hex()
    except Exception as e:
        return len(clean), None, b64_path, None, f"decode-err: {e}"


def main():
    tn = telnetlib.Telnet(HOST, 23, timeout=TIMEOUT)
    read_until(tn, ["login:", "Login:"])
    tn.write((USR + "\n").encode("ascii"))
    read_until(tn, ["Password:", "password:"])
    tn.write((PSW + "\n").encode("ascii"))
    read_until(tn, ["$", "#", ">"])
    print("[+] Login OK\n")

    # =========================================
    # 1) 完整进程列表 (ps)
    # =========================================
    print("=" * 70)
    print("  1) 完整进程列表")
    print("=" * 70)
    out = sh_no_pipes(tn, "ps", timeout=15)
    cleaned = strip_cmd_echo(out, "ps")
    print(cleaned[:3000])

    # =========================================
    # 2) /proc/*/cmdline 列出所有进程名 (不用管道)
    # =========================================
    print("\n" + "=" * 70)
    print("  2) /proc/*/cmdline (不用管道，遍历 + 打印前 40 个)")
    print("=" * 70)
    out = sh_no_pipes(tn,
        "for p in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29 30 31 32 33 34 35 36 37 38 39 40 50 60 70 80 90 100 110 120 130 140 150 160 170 180 190 200 210 220 230 240 250 260 270 280 290 300 400 500 600 700 800 900 1000 1100 1200 1300 1400 1500 1600 1700 1800 1900 2000; do f=/proc/$p/cmdline; if test -r $f; then echo \"[pid=$p] $(cat $f | tr '\\0' ' ')\"; fi; done",
        timeout=60)
    cleaned = strip_cmd_echo(out,
        "for p in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29 30 31 32 33 34 35 36 37 38 39 40 50 60 70 80 90 100 110 120 130 140 150 160 170 180 190 200 210 220 230 240 250 260 270 280 290 300 400 500 600 700 800 900 1000 1100 1200 1300 1400 1500 1600 1700 1800 1900 2000; do f=/proc/$p/cmdline; if test -r $f; then echo \"[pid=$p] $(cat $f | tr '\\0' ' ')\"; fi; done")
    print(cleaned[:4000])

    # =========================================
    # 3) 进程 /proc/$httpd_pid/environ 和 /proc/$httpd_pid/maps (找疑似 httpd 进程号)
    # =========================================
    # 先判断 web 进程：通常是 boa 或 httpd 或 lighttpd 或 mini_httpd
    print("\n" + "=" * 70)
    print("  3) 搜索进程名里的 web/管理相关进程 (boa/httpd/lighttpd/mini/http/manage)")
    print("=" * 70)
    out = sh_no_pipes(tn,
        "for p in $(ls /proc); do case $p in ''|*[!0-9]*) continue;; esac; f=/proc/$p/cmdline; if test -r $f; then c=$(cat $f); case \"$c\" in *boa*|*httpd*|*lighttpd*|*mini*|*manage*|*nginx*|*tr069*|*web*) echo \"[pid=$p] $c\";; esac; fi; done",
        timeout=45)
    cleaned = strip_cmd_echo(out,
        "for p in $(ls /proc); do case $p in ''|*[!0-9]*) continue;; esac; f=/proc/$p/cmdline; if test -r $f; then c=$(cat $f); case \"$c\" in *boa*|*httpd*|*lighttpd*|*mini*|*manage*|*nginx*|*tr069*|*web*) echo \"[pid=$p] $c\";; esac; fi; done")
    print(cleaned[:3000])

    # =========================================
    # 4) 两个 XML base64 dump (完全不用管道/重定向！)
    # =========================================
    print("\n" + "=" * 70)
    print("  4) backup_lastgood.xml 完整 base64 dump")
    print("=" * 70)
    out = sh_no_pipes(tn, "base64 /config/workb/backup_lastgood.xml", timeout=120)
    cleaned = strip_cmd_echo(out, "base64 /config/workb/backup_lastgood.xml")
    b64l, binl, b64p, binp, head_hex = save_b64_to_bin(cleaned, "workb_backup_lastgood")
    print(f"  保存: b64_len={b64l}, bin_len={binl}")
    print(f"    b64: {b64p}")
    if binp:
        print(f"    bin: {binp}")
        print(f"    head64_hex = {head_hex}")
    else:
        print(f"    [解码失败] {head_hex}")
        print(f"    前 200 字符 b64 原始: {cleaned[:200]}")

    print("\n" + "=" * 70)
    print("  5) lastgood.xml (work/) 完整 base64 dump")
    print("=" * 70)
    out = sh_no_pipes(tn, "base64 /config/work/lastgood.xml", timeout=120)
    cleaned = strip_cmd_echo(out, "base64 /config/work/lastgood.xml")
    b64l, binl, b64p, binp, head_hex = save_b64_to_bin(cleaned, "work_lastgood")
    print(f"  保存: b64_len={b64l}, bin_len={binl}")
    print(f"    b64: {b64p}")
    if binp:
        print(f"    bin: {binp}")
        print(f"    head64_hex = {head_hex}")
    else:
        print(f"    [解码失败] {head_hex}")
        print(f"    前 200 字符 b64 原始: {cleaned[:200]}")

    # =========================================
    # 6) 进程内存里搜关键字（用 grep -a -m3，不用管道）
    # =========================================
    print("\n" + "=" * 70)
    print("  6) /proc/*/environ + /proc/*/mem + /proc/*/smaps + /proc/*/stack 搜关键字")
    print("=" * 70)
    for kw in ["CMCCAdmin", "aucTele", "TeleAccount", "TelePass", "UserPassword", "AdminPassword", "user_admin", "adminpass"]:
        out = sh_no_pipes(tn,
            f"for p in $(ls /proc); do case $p in ''|*[!0-9]*) continue;; esac; "
            f"for f in /proc/$p/environ /proc/$p/cmdline /proc/$p/mem; do "
            f"if test -r $f; then grep -a -m3 -i '{kw}' $f; if test $? -eq 0; then echo \"(from pid=$p file=$f)\"; fi; fi; "
            f"done; done",
            timeout=120)
        cleaned = strip_cmd_echo(out,
            f"for p in $(ls /proc); do case $p in ''|*[!0-9]*) continue;; esac; "
            f"for f in /proc/$p/environ /proc/$p/cmdline /proc/$p/mem; do "
            f"if test -r $f; then grep -a -m3 -i '{kw}' $f; if test $? -eq 0; then echo \"(from pid=$p file=$f)\"; fi; fi; "
            f"done; done")
        if cleaned.strip():
            print(f"\n  关键字 [{kw}] 命中:")
            print("  " + cleaned.replace("\n", "\n  ")[:3000])
        else:
            print(f"  关键字 [{kw}] 无命中")

    # =========================================
    # 7) 最后：确认 dnsmasq.conf 完整读取（验证我们的读取没问题）
    # =========================================
    print("\n" + "=" * 70)
    print("  7) dnsmasq.conf 完整 base64 (对照验证 dump 机制)")
    print("=" * 70)
    out = sh_no_pipes(tn, "base64 /config/work/dnsmasq.conf", timeout=30)
    cleaned = strip_cmd_echo(out, "base64 /config/work/dnsmasq.conf")
    b64l, binl, b64p, binp, head_hex = save_b64_to_bin(cleaned, "work_dnsmasq")
    print(f"  保存: b64_len={b64l}, bin_len={binl}")
    if binp:
        print(f"    bin: {binp}")
        # 读文本预览
        try:
            with open(binp, "rb") as f:
                txt = f.read().decode("utf-8", errors="ignore")
            print(f"    前 1000 字符文本:\n{txt[:1000]}")
        except Exception as e:
            print(f"    读 bin 失败: {e}")

    tn.close()
    print("\n[*] DONE")


if __name__ == "__main__":
    main()
