#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""探测登录后光猫的 shell 能力和目录结构，找 XML 备份路径"""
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
    try:
        idx, _, data = tn.expect(encoded, timeout=timeout)
        if idx >= 0:
            # 用匹配到的 pattern 的编码解码
            _, enc = encs[idx]
            try:
                return data.decode(enc, errors="ignore"), enc
            except Exception:
                return data.decode("latin1", errors="ignore"), "latin1"
        return data.decode("latin1", errors="ignore"), "latin1"
    except Exception as e:
        return f"[expect-exception] {e}", "latin1"

def sh(tn, cmd, timeout=12, enc="gbk"):
    prompts = ["$", "#", ">", ":"]
    tn.write((cmd + "\n").encode("ascii"))
    # try multi encodings
    out_parts = []
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            chunk = tn.read_until(b"XxX_No_PrOmPt_XxX", timeout=0.5)
            if chunk:
                try:
                    out_parts.append(chunk.decode(enc, errors="ignore"))
                except Exception:
                    out_parts.append(chunk.decode("latin1", errors="ignore"))
        except Exception:
            pass
        # 扫描提示符
        all_out = "".join(out_parts)
        hit = False
        for p in prompts:
            # 只看最后一行
            lines = all_out.rstrip().splitlines()
            last = lines[-1] if lines else ""
            if last.endswith(p) or last.rstrip().endswith(p):
                hit = True
                break
        if hit:
            break
        time.sleep(0.1)
    return "".join(out_parts)


def strip_echo(output, cmd):
    lines = output.splitlines()
    # 去掉第一行（命令回显）和最后一行（提示符）
    if lines and lines[0].strip() == cmd.strip():
        lines = lines[1:]
    if lines:
        last = lines[-1].strip()
        if len(last) <= 3 and any(p in last for p in ["$", "#", ">", ":"]):
            lines = lines[:-1]
    return "\n".join(lines).strip()


def main():
    print(f"[*] Connecting telnet {HOST}:23 ...")
    tn = telnetlib.Telnet(HOST, 23, timeout=TIMEOUT)

    # login
    out, enc = read_until(tn, ["login:", "Login:", "username:", "Username:"])
    print(f"[login prompt] enc={enc}: {out[-150:]}")
    tn.write((USR + "\n").encode("ascii"))

    out, enc = read_until(tn, ["Password:", "password:"])
    print(f"[password prompt] enc={enc}: {out[-150:]}")
    tn.write((PSW + "\n").encode("ascii"))

    # shell
    out, enc = read_until(tn, ["$", "#", ">"])
    print(f"[shell arrived] enc={enc}: last 200 chars: {out[-200:]}")

    # ========================================
    # 开始探测
    # ========================================
    print("\n" + "=" * 70)
    print("  SHELL 能力探测")
    print("=" * 70)

    for probe in [
        ("whoami", "whoami"),
        ("id", "id"),
        ("pwd", "pwd"),
        ("当前目录 ls", "ls"),
        ("当前目录 ls -la", "ls -la"),
        ("help", "help"),
        ("?", "?"),
        ("查看可用命令 ls /bin", "ls /bin"),
        ("查看可用命令 ls /sbin", "ls /sbin"),
        ("查看可用命令 ls /usr/bin", "ls /usr/bin 2>/dev/null || echo no_usr_bin"),
    ]:
        label, cmd = probe
        print(f"\n--- [{label}] $ {cmd} ---")
        out = sh(tn, cmd, timeout=10, enc=enc)
        print(strip_echo(out, cmd)[:800])

    print("\n" + "=" * 70)
    print("  /config 目录结构")
    print("=" * 70)

    for probe in [
        ("ls /config", "ls /config"),
        ("ls -la /config", "ls -la /config 2>/dev/null || echo lsfailed"),
        ("find /config -name '*.xml' 2>/dev/null | head -30", "find /config -name '*.xml' 2>/dev/null | head -30"),
        ("find / -maxdepth 3 -name 'backup*' 2>/dev/null | head -30", "find / -maxdepth 3 -name 'backup*' 2>/dev/null | head -30"),
        ("find / -maxdepth 4 -name '*.xml' -size +1k 2>/dev/null | head -40", "find / -maxdepth 4 -name '*.xml' -size +1k 2>/dev/null | head -40"),
    ]:
        label, cmd = probe
        print(f"\n--- [{label}] $ {cmd} ---")
        out = sh(tn, cmd, timeout=25, enc=enc)
        print(strip_echo(out, cmd)[:1000])

    # 如果发现了 /config/workb，尝试更多方式
    print("\n" + "=" * 70)
    print("  workb 目录尝试（多种文件读取方式）")
    print("=" * 70)
    for probe in [
        ("cd /config/workb; pwd; ls -la", "cd /config/workb && pwd && ls -la"),
        ("cat /config/workb/backup_lastgood.xml 2>&1 | head -30", "cat /config/workb/backup_lastgood.xml 2>&1 | head -30"),
        ("ls /config/workb 2>&1 || echo nosuchdir", "ls /config/workb 2>&1 || echo nosuchdir"),
    ]:
        label, cmd = probe
        print(f"\n--- [{label}] $ {cmd} ---")
        out = sh(tn, cmd, timeout=15, enc=enc)
        print(strip_echo(out, cmd)[:800])

    # 如果 /config/workb 权限受限，尝试直接 grep（你手册里的办法）
    print("\n" + "=" * 70)
    print("  直接 grep 关键字（你的手册方式）")
    print("=" * 70)
    for probe in [
        ("grep -r CMCCAdmin /config 2>/dev/null | head -20", "grep -r CMCCAdmin /config 2>/dev/null | head -20"),
        ("grep -ir aucTeleAccount /config 2>/dev/null | head -20", "grep -ir aucTeleAccount /config 2>/dev/null | head -20"),
        ("grep -i -n \"admin\" /config/workb/backup_lastgood.xml 2>&1 | head -20",
         "grep -i -n \"admin\" /config/workb/backup_lastgood.xml 2>&1 | head -20"),
        ("grep -i -n \"password\" /config/workb/backup_lastgood.xml 2>&1 | head -20",
         "grep -i -n \"password\" /config/workb/backup_lastgood.xml 2>&1 | head -20"),
    ]:
        label, cmd = probe
        print(f"\n--- [{label}] ---")
        out = sh(tn, cmd, timeout=20, enc=enc)
        print(strip_echo(out, cmd)[:1200])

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
