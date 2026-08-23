#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""第三轮：探测 CLI 解密 dump 命令、确认 dnsmasq.conf 明文、把加密 XML 拷出来离线分析"""
import sys
import time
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


def sh(tn, cmd, timeout=25, enc="ascii"):
    tn.write((cmd + "\n").encode("ascii"))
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
        all_out = "".join(out_parts)
        lines = all_out.rstrip().splitlines()
        last = lines[-1].strip() if lines else ""
        if (last.endswith("$") or last.endswith("#") or last.endswith(">")) \
           and len(last) < 80 and "-ash:" not in last and "not found" not in last:
            break
        time.sleep(0.05)
    return "".join(out_parts)


def strip(output, cmd):
    lines = output.splitlines()
    if lines and lines[0].strip() == cmd.strip():
        lines = lines[1:]
    if lines:
        last = lines[-1].strip()
        if (last.endswith("$") or last.endswith("#") or last.endswith(">")) and len(last) < 80:
            lines = lines[:-1]
    return "\n".join(lines).strip()


def main():
    tn = telnetlib.Telnet(HOST, 23, timeout=TIMEOUT)
    read_until(tn, ["login:", "Login:"])
    tn.write((USR + "\n").encode("ascii"))
    read_until(tn, ["Password:", "password:"])
    tn.write((PSW + "\n").encode("ascii"))
    read_until(tn, ["$", "#", ">"])
    print("[+] Login OK\n")

    # =========================================
    # 1) 确认 dnsmasq.conf 是明文
    # =========================================
    print("=" * 70)
    print("  1) cat /config/work/dnsmasq.conf  (前 50 行)")
    print("=" * 70)
    out = sh(tn, "cat /config/work/dnsmasq.conf | head -50", timeout=10)
    print(strip(out, "cat /config/work/dnsmasq.conf | head -50")[:2500])

    # =========================================
    # 2) 探测常见 dump 命令
    # =========================================
    print("\n" + "=" * 70)
    print("  2) 探测常见 CLI / DB dump 命令")
    print("=" * 70)
    cmds_hint = [
        # (显示名, 命令)
        ("sendcmd 完整路径", "find / -name sendcmd 2>&1 | head -5"),
        ("which sendcmd", "which sendcmd; ls -la /bin/sendcmd /usr/bin/sendcmd /sbin/sendcmd 2>&1 | head -10"),
        ("which ssk cspctl cfgcli cfgmgr dbcmd iwpriv wlctl nvram",
         "which ssk cspctl cfgcli cfgmgr dbcmd iwpriv wlctl nvram 2>&1; ls -l /bin/send* /bin/ssk /bin/cfg* /bin/db* /bin/cspctl /bin/nvram 2>&1 | head -30"),
        ("busybox --help", "busybox --help 2>&1 | head -30"),
        ("busybox 内置命令", "busybox --list-full 2>&1 | grep -iE 'cfg|db|send|cli|cmd|ctl' | head -40"),
        ("/bin 完整文件列表", "ls -1 /bin /sbin 2>&1 | sort -u | head -200"),
    ]
    for label, cmd in cmds_hint:
        out = sh(tn, cmd, timeout=25)
        cleaned = strip(out, cmd)
        if cleaned and ("can't create" not in cleaned or len(cleaned) > 150):
            # 只打印有意义的
            print(f"\n  [{label}]")
            print("  " + cleaned.replace("\n", "\n  ")[:2000])

    # =========================================
    # 3) 试常见 dump 命令（中兴/移动光猫通用指令）
    # =========================================
    print("\n" + "=" * 70)
    print("  3) 尝试 DB dump 命令")
    print("=" * 70)
    dump_tests = [
        ("sendcmd 1 DB p DevAuthInfo", "sendcmd 1 DB p DevAuthInfo 2>&1 | head -80"),
        ("sendcmd 1 DB p UserInfo", "sendcmd 1 DB p UserInfo 2>&1 | head -80"),
        ("sendcmd 1 DB p TelnetCfg", "sendcmd 1 DB p TelnetCfg 2>&1 | head -60"),
        ("sendcmd 1 DB p InternetGatewayDevice", "sendcmd 1 DB p InternetGatewayDevice 2>&1 | head -80"),
        ("sendcmd 1 DB p", "sendcmd 1 DB p 2>&1 | head -100"),
        ("sendcmd help", "sendcmd help 2>&1 | head -60"),
        ("cspctl help|?", "cspctl 2>&1 | head -30; cspctl help 2>&1 | head -30"),
        ("cfgmgr dump", "cfgmgr 2>&1 | head -30; cfgmgr -d 2>&1 | head -30; cfgcli dump 2>&1 | head -60"),
        ("nvram show|get all", "nvram show 2>&1 | head -80; nvram get all 2>&1 | head -80"),
    ]
    for label, cmd in dump_tests:
        out = sh(tn, cmd, timeout=40)
        cleaned = strip(out, cmd)
        # 过滤掉纯 "command not found"
        if cleaned and "not found" not in cleaned.split("\n")[0] \
           and "No such file" not in cleaned.split("\n")[0]:
            print(f"\n  [{label}]")
            print("  " + cleaned.replace("\n", "\n  ")[:3000])

    # =========================================
    # 4) 进程内存里搜字符串（找 CMCCAdmin）
    # =========================================
    print("\n" + "=" * 70)
    print("  4) 从进程 /proc/*/cmdline 和 /proc/*/maps + strings 找明文密码")
    print("=" * 70)
    for label, cmd in [
        ("ps / top", "ps 2>&1 | head -50"),
        ("全部进程可执行名", "for p in /proc/[0-9]*; do echo -n \"$p: \"; cat $p/cmdline 2>/dev/null | tr '\\0' ' '; echo; done 2>&1 | head -80"),
        ("httpd 进程 cmdline + environ", "for p in /proc/[0-9]*/cmdline; do if grep -l -a httpd $p 2>/dev/null; then echo \"==> $p <==\"; cat $p | tr '\\0' '\\n'; echo \"==env==\"; pid=$(echo $p|cut -d/ -f3); cat /proc/$pid/environ 2>/dev/null | tr '\\0' '\\n' | head -30; fi; done 2>&1 | head -120"),
        ("/proc/*/mem里搜 CMCCAdmin/aucTele (可能失败)", "for p in /proc/[0-9]*/mem; do pid=$(echo $p|cut -d/ -f3); strings $p 2>/dev/null | grep -i -E 'CMCCAdmin|aucTeleAccount|TelePass' | head -5 && echo \"(in pid=$p)\"; done 2>&1 | head -80"),
    ]:
        out = sh(tn, cmd, timeout=45)
        cleaned = strip(out, cmd)
        if cleaned:
            print(f"\n  [{label}]")
            print("  " + cleaned.replace("\n", "\n  ")[:3000])

    # =========================================
    # 5) 把加密 XML 文件的前 256 字节 base64 出来，离线分析头结构
    # =========================================
    print("\n" + "=" * 70)
    print("  5) 两个XML文件前256字节 (base64) — 用于离线解密分析")
    print("=" * 70)
    for label, path in [
        ("workb backup_lastgood.xml first 256", "/config/workb/backup_lastgood.xml"),
        ("work lastgood.xml first 256", "/config/work/lastgood.xml"),
    ]:
        out = sh(tn, f"dd if={path} bs=1 count=256 2>/dev/null | base64", timeout=10)
        cleaned = strip(out, f"dd if={path} bs=1 count=256 2>/dev/null | base64")
        # 去掉 dd 统计行（xx bytes copied...）
        lines = [l for l in cleaned.splitlines() if l and "byte" not in l and "copied" not in l and "records" not in l]
        b64 = "".join(lines)
        print(f"\n  [{label}]")
        print(f"  base64 = {b64[:500]}")
        # 转 hex 给人看
        try:
            import base64 as _b
            raw = _b.b64decode(b64)
            hexstr = raw[:64].hex()
            print(f"  hex 首 64B = {hexstr}")
            print(f"  len(首256B实际) = {len(raw)}")
        except Exception as e:
            print(f"  b64 decode err: {e}")

    # 6) 全部文件内容 base64 下来给离线解密（两个都拿，版本不同）
    print("\n" + "=" * 70)
    print("  6) 两个 XML 完整 base64 dump (每 4k 一行)")
    print("=" * 70)
    import os as _os
    for path, savename in [
        ("/config/workb/backup_lastgood.xml", "backup_lastgood.b64"),
        ("/config/work/lastgood.xml", "lastgood.b64"),
    ]:
        print(f"\n  ==> 开始 dump: {path} -> {savename} <==")
        out = sh(tn, f"cat {path} | base64", timeout=90)
        cleaned = strip(out, f"cat {path} | base64")
        lines = [l.strip() for l in cleaned.splitlines() if l.strip() and "byte" not in l and "copied" not in l and "records" not in l]
        b64 = "".join(lines)
        savepath = _os.path.join(r"r:\frontAndBehind\scripts\get_ont_admin_password", savename)
        try:
            with open(savepath, "w", encoding="utf-8") as f:
                f.write(b64)
            import base64 as _b64
            raw = _b64.b64decode(b64)
            rawpath = savepath.replace(".b64", ".bin")
            with open(rawpath, "wb") as f:
                f.write(raw)
            print(f"  [✓] 保存 OK: b64={len(b64)}chars, bin={len(raw)} bytes")
            print(f"    b64: {savepath}")
            print(f"    bin: {rawpath}")
            # hex 头
            print(f"    head 64B hex: {raw[:64].hex()}")
        except Exception as e:
            print(f"  [!] 保存失败: {e}")
            print(f"      raw first 120 chars of b64: {b64[:120]}")

    tn.close()
    print("\n[*] DONE")


if __name__ == "__main__":
    main()
