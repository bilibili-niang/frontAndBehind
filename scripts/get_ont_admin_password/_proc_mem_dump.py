#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""基础探测：/tmp 可写？/proc/PID/mem 实际能读多少字节？cat后base64拷出离线搜"""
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


def sh(tn, cmd, timeout=600, enc="ascii"):
    tn.write((cmd + "\n").encode("ascii"))
    out_parts = []
    deadline = time.time() + timeout
    last_read = time.time()
    while time.time() < deadline:
        try:
            chunk = tn.read_until(b"XxX_No_PrOmPt_XxX", timeout=1.0)
            if chunk:
                out_parts.append(chunk.decode(enc, errors="ignore"))
                last_read = time.time()
        except Exception:
            pass
        all_out = "".join(out_parts)
        lines = all_out.rstrip().splitlines()
        if lines:
            last = lines[-1].strip()
            if 0 < len(last) < 140 and ("-ash:" not in last) and \
               (last.rstrip().endswith("$") or last.rstrip().endswith("#") or last.rstrip().endswith(">")) \
               and time.time() - last_read > 0.6:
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
        if len(last) < 140 and (last.endswith("$") or last.endswith("#") or last.endswith(">")):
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

    # --- 1) /tmp 是否可写？---
    print("=== 1) /tmp 可写性测试 ===")
    out = sh(tn, "touch /tmp/_ai_test && ls -la /tmp/_ai_test && echo TMP_WRITABLE_OK && rm /tmp/_ai_test", timeout=20)
    cleaned = strip_echo(out, "touch /tmp/_ai_test && ls -la /tmp/_ai_test && echo TMP_WRITABLE_OK && rm /tmp/_ai_test")
    print(cleaned)

    # --- 2) 直接统计 /proc/1809/mem 可读多少字节 (cat|wc -c 不要用重定向！用 cat 后 echo，或把 wc 放后面) ---
    print("\n=== 2) cat /proc/1809/mem | wc -c  (不使用重定向) ===")
    out = sh(tn, "wc -c /proc/1809/mem; head -c 1048576 /proc/1809/mem | wc -c", timeout=30)
    print(strip_echo(out, "wc -c /proc/1809/mem; head -c 1048576 /proc/1809/mem | wc -c"))

    # --- 3) 如果 /tmp 可写，就 head 8MB 进程内存到 /tmp 下，再 base64 整个文件出来 ---
    # 但不用重定向 2> ，直接用 > 写 > /tmp 应该 OK（/tmp 是普通文件目录，权限宽松）
    print("\n=== 3) 尝试 dump PID=1809(cms) 内存前 16MB -> /tmp/cms_16m.bin ===")
    out = sh(tn,
             "ls -la /tmp 2>&1 | head -30; "
             "head -c 16777216 /proc/1809/mem > /tmp/cms_16m.bin; "
             "echo EXIT=$?; ls -la /tmp/cms_16m.bin",
             timeout=120)
    cleaned = strip_echo(out,
             "ls -la /tmp 2>&1 | head -30; "
             "head -c 16777216 /proc/1809/mem > /tmp/cms_16m.bin; "
             "echo EXIT=$?; ls -la /tmp/cms_16m.bin")
    print(cleaned[:2000])

    # --- 4) 如果文件存在且大小>0，就整个 base64 输出出来（不要管道），直接 base64 文件名 ---
    file_exists = "cms_16m.bin" in cleaned and ("No such" not in cleaned)
    if file_exists:
        # 先看大小
        import re
        m = re.search(r"cms_16m\.bin\s+(\d+)", cleaned)
        size = int(m.group(1)) if m else 0
        print(f"\n=== 4) cms_16m.bin size={size} bytes -> base64 dump 保存到 Windows ===")
        if 0 < size < 80 * 1024 * 1024:  # 80MB 以下都尝试
            out = sh(tn, "base64 /tmp/cms_16m.bin", timeout=600)
            b64_body = strip_echo(out, "base64 /tmp/cms_16m.bin")
            # 清理 base64 字符
            only = [c for c in b64_body if c in "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/="]
            b64 = "".join(only)
            save_b64 = os.path.join(SAVEDIR, "proc_1809_cms_16m.b64")
            save_bin = os.path.join(SAVEDIR, "proc_1809_cms_16m.bin")
            with open(save_b64, "w") as f:
                f.write(b64)
            try:
                while len(b64) % 4:
                    b64 += "="
                raw = _b64.b64decode(b64)
                with open(save_bin, "wb") as f:
                    f.write(raw)
                print(f"  [✓] saved! bin={len(raw)} bytes -> {save_bin}")
                # 直接搜关键字
                KEYS = [b"CMCCAdmin", b"aucTeleAccountName", b"aucTeleAccountPassword",
                        b"UserPassword", b"TeleAccountPassword", b"TeleAccountName",
                        b"AdminPassword", b"admin_password", b"password=",
                        b"PPPoEPassword", b"WPA", b"PreSharedKey", b"Passphrase",
                        b"<Value Name=", b"<PARAMETERS>"]
                hits = []
                for k in KEYS:
                    idx = raw.find(k)
                    while idx != -1:
                        ctx = raw[max(0, idx-32):min(len(raw), idx+len(k)+128)]
                        hits.append((k.decode("latin1", errors="replace"), idx, ctx))
                        if len(hits) > 30:
                            break
                        idx = raw.find(k, idx + 1)
                    if len(hits) > 30:
                        break
                if hits:
                    print("\n🎉 直接在 dump 的进程内存中命中关键字！")
                    for k, idx, ctx in hits[:30]:
                        try:
                            ctx_str = ctx.decode("utf-8", errors="replace")
                        except Exception:
                            ctx_str = str(ctx)
                        print(f"  [key={k!r}] @offset={idx}")
                        print(f"    context: {ctx_str!r}")
                    with open(os.path.join(SAVEDIR, "proc_1809_cms_keywords.txt"), "w", encoding="utf-8") as f:
                        for k, idx, ctx in hits:
                            ctx_str = ctx.decode("utf-8", errors="replace")
                            f.write(f"[{k}] @0x{idx:08x}:\n  {ctx_str}\n\n")
                else:
                    print("  [!] 前 16MB 内未命中，尝试用 strings 抽可打印串再搜？")
                    # 抽 strings
                    import re as _re
                    strings_found = _re.findall(rb"[\x20-\x7e]{8,}", raw)
                    print(f"  strings (>=8): {len(strings_found)} 条")
                    # 保存 strings 到文件（去重排序）
                    uniq = sorted(set(strings_found))
                    sp = os.path.join(SAVEDIR, "proc_1809_cms_16m_strings.txt")
                    with open(sp, "wb") as f:
                        f.write(b"\n".join(uniq))
                    print(f"  已保存 strings: {sp} ({len(uniq)} unique)")
                    # 最后再 grep 一次 strings
                    for kw in ["CMCCAdmin", "aucTele", "TeleAccount", "TelePass", "UserPassword", "AdminPass"]:
                        for s in uniq:
                            if kw.encode("ascii", errors="ignore") in s:
                                print(f"  🎯 [{kw}] -> {s.decode('latin1', errors='replace')!r}")
            except Exception as e:
                print(f"  [!] base64 解码失败: {e} (b64 len={len(b64)})")
                import traceback
                traceback.print_exc()
        else:
            print(f"  文件太大 ({size} bytes) 或为0，跳过")
    else:
        print("  [!] 未能生成 /tmp/cms_16m.bin，尝试其他办法：直接 grep 带偏移读 maps 段 + base64")

    # --- 5) 备份清理：删除临时文件 ---
    print("\n=== 5) 清理 /tmp 临时文件 ===")
    out = sh(tn, "ls -la /tmp; rm -f /tmp/cms_16m.bin /tmp/_ai_test; echo DONE", timeout=30)
    print(strip_echo(out, "ls -la /tmp; rm -f /tmp/cms_16m.bin /tmp/_ai_test; echo DONE")[:1200])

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
