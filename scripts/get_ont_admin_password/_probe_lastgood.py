#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""读取 /config/work/lastgood.xml 明文版 + grep 账号密码"""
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


def sh(tn, cmd, timeout=20, enc="ascii"):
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
        all_out = "".join(out_parts)
        lines = all_out.rstrip().splitlines()
        last = lines[-1].strip() if lines else ""
        if (last.endswith("$") or last.endswith("#") or last.endswith(">")) \
           and len(last) < 80 and "-ash:" not in last:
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

    print("=" * 70)
    print("  1) ls -la /config/work/")
    print("=" * 70)
    out = sh(tn, "ls -la /config/work/", timeout=8)
    print(strip(out, "ls -la /config/work/"))

    print("\n" + "=" * 70)
    print("  2) head -c 2000 /config/work/lastgood.xml  (前 2000 字节看结构)")
    print("=" * 70)
    out = sh(tn, "head -c 2000 /config/work/lastgood.xml", timeout=10)
    print(strip(out, "head -c 2000 /config/work/lastgood.xml"))

    print("\n" + "=" * 70)
    print("  3) grep -i -n 'admin' /config/work/lastgood.xml (手册方法)")
    print("=" * 70)
    out = sh(tn, 'grep -i -n "admin" /config/work/lastgood.xml', timeout=20)
    print(strip(out, 'grep -i -n "admin" /config/work/lastgood.xml')[:4000])

    print("\n" + "=" * 70)
    print("  4) grep -i -n 'password' /config/work/lastgood.xml (手册方法)")
    print("=" * 70)
    out = sh(tn, 'grep -i -n "password" /config/work/lastgood.xml', timeout=20)
    print(strip(out, 'grep -i -n "password" /config/work/lastgood.xml')[:4000])

    print("\n" + "=" * 70)
    print("  5) grep -i -n 'CMCCAdmin\\|aucTeleAccount\\|TeleAccount' /config/work/lastgood.xml")
    print("=" * 70)
    out = sh(tn, "grep -i -nE 'CMCCAdmin|aucTeleAccount|TeleAccount' /config/work/lastgood.xml", timeout=20)
    print(strip(out, "grep -i -nE 'CMCCAdmin|aucTeleAccount|TeleAccount' /config/work/lastgood.xml")[:4000])

    print("\n" + "=" * 70)
    print("  6) grep -i 'aucTeleAccountName\\|aucTeleAccountPassword\\|UserPassword' -n /config/work/lastgood.xml")
    print("=" * 70)
    out = sh(tn, "grep -nE 'aucTeleAccountName|aucTeleAccountPassword|UserPassword' /config/work/lastgood.xml", timeout=20)
    print(strip(out, "grep -nE 'aucTeleAccountName|aucTeleAccountPassword|UserPassword' /config/work/lastgood.xml")[:4000])

    tn.close()
    print("\n[*] DONE")


if __name__ == "__main__":
    main()
