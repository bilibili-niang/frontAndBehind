#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""第二轮：找明文配置路径 + 分析 backup_lastgood.xml 加密格式 + 找解密工具"""
import os
import sys
import time
import telnetlib
import warnings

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


def sh(tn, cmd, timeout=15, enc="ascii"):
    tn.write((cmd + "\n").encode("ascii"))
    out_parts = []
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            chunk = tn.read_until(b"XxX_No_PrOmPt_XxX", timeout=0.6)
            if chunk:
                try:
                    out_parts.append(chunk.decode(enc, errors="ignore"))
                except Exception:
                    out_parts.append(chunk.decode("latin1", errors="ignore"))
        except Exception:
            pass
        # 判断是否回到提示符
        all_out = "".join(out_parts)
        lines = all_out.rstrip().splitlines()
        last = lines[-1].strip() if lines else ""
        # 提示符特征：以 / 开头的路径 + $ 或以 ~/config 等开头 + $
        if (last.endswith("$") or last.endswith("#") or last.endswith(">")) and \
           (" " not in last or last.count("$") == 1 and not last.startswith("-")):
            # 简单规则：只取 $/#/> 结尾 且 不含 shell 错误
            if "-ash:" not in last and "grep:" not in last and "cat:" not in last \
               and "head:" not in last and "ls:" not in last:
                break
        time.sleep(0.05)
    return "".join(out_parts)


def strip(output, cmd):
    lines = output.splitlines()
    if lines and lines[0].strip() == cmd.strip():
        lines = lines[1:]
    if lines:
        last = lines[-1].strip()
        if (last.endswith("$") or last.endswith("#") or last.endswith(">")) and len(last) < 60:
            lines = lines[:-1]
    return "\n".join(lines).strip()


def main():
    print(f"[*] Connecting telnet {HOST}:23 ...")
    tn = telnetlib.Telnet(HOST, 23, timeout=TIMEOUT)

    read_until(tn, ["login:", "Login:"])
    tn.write((USR + "\n").encode("ascii"))

    read_until(tn, ["Password:", "password:"])
    tn.write((PSW + "\n").encode("ascii"))

    read_until(tn, ["$", "#", ">"])
    print("[+] Login OK")

    # =========================================
    # 1) 解密/解压工具在 /bin /sbin 里吗？
    # =========================================
    print("\n" + "=" * 70)
    print("  解密/压缩/分析工具扫描")
    print("=" * 70)
    tools = "base64 od hexdump xxd gunzip zcat gzip bzip2 bunzip2 unzip unlzma unlzma unlzx openssl ssl aes decr dec zstd unzstd tar cpio dd strings busybox".split()
    for t in tools:
        out = sh(tn, f"which {t} 2>&1; ls -l /bin/{t} /sbin/{t} 2>&1", timeout=5)
        cleaned = strip(out, f"which {t} 2>&1; ls -l /bin/{t} /sbin/{t} 2>&1")
        ok = ("not found" not in cleaned) and ("Permission denied" not in cleaned) and \
             ("No such file" not in cleaned) and len(cleaned) > 1
        if ok:
            print(f"  [✓] {t:15s} => {cleaned[:200]}")
    print("  (以上为可用工具)")

    # =========================================
    # 2) 分析 backup_lastgood.xml 前 128 字节 (od -An -c -N128, od -An -tx1 -N32)
    # =========================================
    print("\n" + "=" * 70)
    print("  backup_lastgood.xml 文件头分析")
    print("=" * 70)
    for label, cmd in [
        ("文件大小 ls -la", "ls -la /config/workb/backup_lastgood.xml"),
        ("od -An -tx1 -N64 (hex dump)", "od -An -tx1 -N64 /config/workb/backup_lastgood.xml"),
        ("od -An -c -N128 (字符)", "od -An -c -N128 /config/workb/backup_lastgood.xml"),
        ("strings 前30行可打印串", "strings -n 4 /config/workb/backup_lastgood.xml 2>&1 | head -30"),
        ("base64 前64字节", "dd if=/config/workb/backup_lastgood.xml bs=1 count=64 2>&1 | base64"),
    ]:
        out = sh(tn, cmd, timeout=8)
        print(f"\n  [{label}]")
        print("  " + strip(out, cmd).replace("\n", "\n  ")[:1500])

    # =========================================
    # 3) 其他目录：/config/work /config/conf /config/custom /config/upgrade
    # =========================================
    print("\n" + "=" * 70)
    print("  其他 /config 子目录扫描 (找明文配置)")
    print("=" * 70)
    for d in ["work", "conf", "custom", "upgrade"]:
        for label, cmd in [
            (f"/config/{d} ls", f"ls -la /config/{d}"),
            (f"/config/{d} 所有.xml", f"ls /config/{d}/*.xml 2>&1 | head -30"),
            (f"/config/{d} 递归 grep CMCCAdmin", f"grep -lir CMCCAdmin /config/{d} 2>&1 | head -10"),
            (f"/config/{d} 递归 grep 'aucTeleAccount'", f"grep -lir aucTeleAccount /config/{d} 2>&1 | head -10"),
        ]:
            out = sh(tn, cmd, timeout=20)
            cleaned = strip(out, cmd)
            if cleaned and "can't create" not in cleaned and "Permission denied" not in cleaned \
               and "No such file" not in cleaned and "not found" not in cleaned:
                print(f"\n  [{label}]")
                print("  " + cleaned.replace("\n", "\n  ")[:1200])

    # =========================================
    # 4) 全盘搜关键字：用 grep 直接搜二进制文件
    #    grep -a 把二进制当文本搜
    # =========================================
    print("\n" + "=" * 70)
    print("  全盘搜关键字 (可能较慢，限30秒)")
    print("=" * 70)
    for kw in ["CMCCAdmin", "aucTeleAccount", "TeleAccountName", "aucPassword", "admin", "password", "UserPassword"]:
        out = sh(tn, f"grep -ailr '{kw}' /etc /config /tmp /var /mnt 2>&1 | head -10", timeout=30)
        cleaned = strip(out, f"grep -ailr '{kw}' /etc /config /tmp /var /mnt 2>&1 | head -10")
        if cleaned and "can't create" not in cleaned and "No such" not in cleaned:
            print(f"\n  关键字 [{kw}] 在以下文件出现:")
            print("  " + cleaned.replace("\n", "\n  ")[:1000])

    # =========================================
    # 5) 试试能否直接 cat 出 /etc/passwd /etc/shadow (看看 root)
    # =========================================
    print("\n" + "=" * 70)
    print("  系统账号 /etc/passwd shadow 等")
    print("=" * 70)
    for label, cmd in [
        ("/etc/passwd", "cat /etc/passwd"),
        ("/etc/shadow", "cat /etc/shadow 2>&1"),
        ("/etc/group", "cat /etc/group"),
        ("/var 里的配置", "ls -la /var 2>&1 | head -30"),
        ("/etc 里的相关配置", "ls /etc/*.conf /etc/*.cfg /etc/*.xml 2>&1 | head -40"),
        ("/etc 里 telnet/account 相关配置文件名", "grep -lira 'admin\\|account\\|CMCC' /etc 2>&1 | head -30"),
    ]:
        out = sh(tn, cmd, timeout=20)
        cleaned = strip(out, cmd)
        if cleaned:
            print(f"\n  [{label}]")
            print("  " + cleaned.replace("\n", "\n  ")[:2000])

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
