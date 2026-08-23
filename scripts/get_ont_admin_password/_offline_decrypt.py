#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
离线解密分析: 光猫 XML 加密文件 (head: C2 02 00 00)
尝试: 1) 头结构分析 2) XOR 暴力 3) AES ECB/CBC 常见硬编码 key
4) XTEA/XXTEA 5) 与已知明文 dnsmasq.conf 对比（如果有对应加密版）
"""
import os
import struct
import sys

from Crypto.Cipher import AES
from Crypto.Util.Padding import unpad

WORKDIR = r"r:\frontAndBehind\scripts\get_ont_admin_password"
FILES = [
    "workb_backup_lastgood.bin",
    "work_lastgood.bin",
    # 还有 dnsmasq 如果我们 dump 了
]

# =========================================================
# 常见光猫 AES key
# =========================================================
COMMON_AES_KEYS = [
    # 字节串；常用 key size 16/24/32
    # ---- CMCC/移动光猫常见（网上公开的）----
    ("ZTE-CMCC-AESKEY-!", b"ZTE-CMCC-AESKEY-!"),
    ("ZTE-CMCC-AESKEY-16", b"ZTE-CMCC-AESKEY-16"),
    ("cmccKey_12345678", b"cmccKey_12345678"),
    ("CMCC_CMCC_AES_KEY", b"CMCC_CMCC_AES_KEY"),
    ("zte!@#$%^&*()_+-=", b"zte!@#$%^&*()_+-="),
    ("ChinaMobile@2018", b"ChinaMobile@2018"),
    ("ChinaMobile@2019", b"ChinaMobile@2019"),
    ("chinamobile_key_", b"chinamobile_key_"),
    ("\x00"*16, b"\x00"*16),
    ("\x00"*24, b"\x00"*24),
    ("\x00"*32, b"\x00"*32),
    ("\xFF"*16, b"\xFF"*16),
    # ---- 中兴常见 ----
    ("ZXV10-HomeGateway", b"ZXV10-HomeGateway"),
    ("zhongxing1234567", b"zhongxing1234567"),
    ("ZTE-NET-KEY#2017", b"ZTE-NET-KEY#2017"),
    ("HomeGateway-2018!", b"HomeGateway-2018!"),
    # ---- 友华/创维/天邑 ----
    ("skyworth012345678", b"skyworth012345678"),
    ("tianyiyundong_key_", b"tianyiyundong_key_"),
    ("968268_CMCC_1234", b"968268_CMCC_1234"),
    ("HT8245CMCC_AESK!", b"HT8245CMCC_AESK!"),
    # ---- 博通/Pon ----
    ("broadcom!passwor", b"broadcom!passwor"),
    ("96338REFDESPASS!", b"96338REFDESPASS!"),
    ("Realtek123456789", b"Realtek123456789"),
    # ---- 我们从 telnet.html 里看到的 6873616e = "hsan" ----
    ("6873616e zeros", bytes.fromhex("6873616e" + "00"*28)),
    ("6873616e full", bytes.fromhex("68" + "73616e"*10 + "68")),
    ("unionman_key_16b", b"unionman_key_16b"),
    ("unionman_ont_key!", b"unionman_ont_key!"),
]

COMMON_IVS = [
    b"\x00"*16,
    b"\xFF"*16,
    bytes.fromhex("01020304050607080102030405060708"),
    bytes.fromhex("31323334353637383132333435363738"),  # 1234567812345678
    b"ZTE-CMCC-AESIV--",
    b"87654321ZYXWVUT!",
]


def looks_like_xml_plaintext(buf: bytes) -> float:
    """返回一个分数，越高越像是明文 XML"""
    if not buf:
        return 0.0
    score = 0.0
    try:
        text = buf.decode("utf-8", errors="ignore")
    except Exception:
        return 0.0
    # 特征：XML 头部关键字
    hits = ["<?xml", "<Value ", "<Instance ", "Name=", "Value=",
            "aucTeleAccountName", "aucTeleAccountPassword", "CMCCAdmin",
            "<PARAMETERS>", "</PARAMETERS>", "<CONFIG_FILE>", "password",
            "InternetGatewayDevice", "UserPassword", "username", "admin",
            "WLAN", "SSID", "PPPoE", "VoIP", "SIP"]
    for h in hits:
        if h in text:
            score += 1.0
    # 可打印字符比例
    printable = sum(1 for b in buf[:4096] if 32 <= b <= 126 or b in (9, 10, 13))
    score += (printable / max(1, min(4096, len(buf)))) * 3.0
    # 字符 <> 比例（XML 有很多 tag）
    score += text.count("<") / max(1.0, len(text)/300.0)
    return score


def xor_byte(data: bytes, k: int) -> bytes:
    return bytes(b ^ k for b in data)


def xor_repeating(data: bytes, key: bytes) -> bytes:
    kl = len(key)
    return bytes(b ^ key[i % kl] for i, b in enumerate(data))


def try_aes(data: bytes, key: bytes, iv: bytes, mode):
    try:
        if mode == AES.MODE_ECB:
            c = AES.new(key, AES.MODE_ECB)
        else:
            c = AES.new(key, AES.MODE_CBC, iv=iv)
        dec = c.decrypt(data)
        # 去 padding (尝试 PKCS7)
        try:
            return unpad(dec, AES.block_size)
        except Exception:
            return dec
    except Exception:
        return None


def try_xtea(data: bytes, key: bytes, n_rounds=32):
    """XTEA decrypt (32-bit block, two 32-bit words at a time). key = 16 bytes (4*32-bit)"""
    if len(key) != 16 or len(data) < 8 or len(data) % 4:
        return None
    out = bytearray()
    delta = 0x9E3779B9
    mask = 0xFFFFFFFF
    k = struct.unpack("<4I", key)
    # little-endian per 2 uint32
    for i in range(0, len(data)-7, 8):
        v0, v1 = struct.unpack("<2I", data[i:i+8])
        s = (delta * n_rounds) & mask
        for r in range(n_rounds):
            v1 = (v1 - (((v0 << 4 ^ v0 >> 5) + v0) ^ (s + k[(s >> 11) & 3]))) & mask
            s = (s - delta) & mask
            v0 = (v0 - (((v1 << 4 ^ v1 >> 5) + v1) ^ (s + k[s & 3]))) & mask
        out.extend(struct.pack("<2I", v0, v1))
    return bytes(out)


def try_xxtea(data: bytes, key: bytes):
    """XXTEA (Corrected Block TEA). key=16 bytes. block = multiple of 4 bytes, >= 8 bytes."""
    if len(key) != 16 or len(data) < 8 or len(data) % 4:
        return None
    def MX(e, p, sumv, y, z, k):
        return ((z >> 5 ^ y << 2) + (y >> 3 ^ z << 4)) ^ ((sumv ^ y) + (k[(p & 3) ^ e] ^ z))
    mask = 0xFFFFFFFF
    k = list(struct.unpack("<4I", key))
    v = list(struct.unpack(f"<{len(data)//4}I", data))
    n = len(v)
    if n < 2:
        return None
    z = v[n-1]
    y = v[0]
    delta = 0x9E3779B9
    q = 6 + 52 // n
    sumv = (q * delta) & mask
    while sumv != 0:
        e = (sumv >> 2) & 3
        for p in range(n-1, 0, -1):
            z = v[p-1]
            v[p] = (v[p] - MX(e, p, sumv, y, z, k)) & mask
        p = 0
        z = v[n-1]
        v[0] = (v[0] - MX(e, p, sumv, y, z, k)) & mask
        sumv = (sumv - delta) & mask
    return struct.pack(f"<{n}I", *v)


def main():
    for fname in FILES:
        path = os.path.join(WORKDIR, fname)
        if not os.path.exists(path):
            print(f"[-] 不存在: {path}")
            continue
        with open(path, "rb") as f:
            data = f.read()
        print("\n" + "#" * 80)
        print(f"# 分析文件: {fname}  size={len(data)} bytes")
        print("#" * 80)
        print(f"  head 64B hex = {data[:64].hex()}")
        print(f"  tail 64B hex = {data[-64:].hex()}")

        # --- 1) 头结构分析 ---
        if len(data) >= 8:
            hdr_magic, hdr_w1 = struct.unpack("<II", data[:8])
            print(f"  [头分析 LE] magic=0x{hdr_magic:08X}  word1=0x{hdr_w1:08X} ({hdr_w1})")
            hdr_magic_be, hdr_w1_be = struct.unpack(">II", data[:8])
            print(f"  [头分析 BE] magic=0x{hdr_magic_be:08X}  word1=0x{hdr_w1_be:08X} ({hdr_w1_be})")
            # word1 很像 CRC 或者 data len
            if len(data) - 8 == hdr_w1:
                print(f"  => 可能 magic(4B) + datalen(4B) = {len(data)-8}!")
            # 可能是 8B header + (len-8)B body
            # 也可能 word1 是 CRC32
            import binascii
            crc_rest = binascii.crc32(data[8:]) & 0xFFFFFFFF
            if crc_rest == hdr_w1:
                print(f"  => word1 == CRC32(body)！ (CRC={crc_rest:08X})")
            # 或者 word1 是整个文件的 crc
            crc_all = binascii.crc32(data) & 0xFFFFFFFF
            print(f"  CRC32(body) = 0x{crc_rest:08X};  CRC32(all) = 0x{crc_all:08X}")

        body_slices = {
            "skip0_all": data,
            "skip8_body": data[8:] if len(data) > 8 else None,
            "skip16_body": data[16:] if len(data) > 16 else None,
            "skip4_body": data[4:] if len(data) > 4 else None,
        }

        # --- 2) XOR 单字节暴力 (0x00~0xFF 对各种偏移后的 body) ---
        print("\n--- 2) XOR 单字节暴力 (前 10 高分) ---")
        best_xor = []
        for slname, sl in body_slices.items():
            if sl is None:
                continue
            # 对齐到 AES block 大小（否则 AES 后面会失败）
            for k in range(256):
                x = xor_byte(sl, k)
                s = looks_like_xml_plaintext(x)
                if s > 3.0:
                    best_xor.append((s, slname, k, x[:160]))
        best_xor.sort(reverse=True)
        for s, slname, k, preview in best_xor[:10]:
            p = preview.decode("utf-8", errors="ignore").replace("\n", "\\n")
            print(f"  score={s:5.2f}  slice={slname:14s}  key=0x{k:02X}({k:3d})  preview={p[:120]!r}")

        # --- 3) XOR 多字节常见 key 暴力 ---
        print("\n--- 3) XOR 多字节常见 key 暴力 (前 10 高分) ---")
        best_xor2 = []
        common_str_keys = [
            b"unionman", b"cmcc", b"CMCC", b"zte", b"ZTE", b"homegw", b"HomeGateway",
            b"admin", b"password", b"12345678", b"hsan", b"union", b"OntPasswor",
            b"xgpon_u2d5", b"HSANHomeGateway", b"6873616e",
            bytes(range(1, 17)), bytes(range(16, 0, -1)),
            b"\x55"*8, b"\xAA"*8,
        ]
        for slname, sl in body_slices.items():
            if sl is None:
                continue
            for key in common_str_keys:
                if not key:
                    continue
                x = xor_repeating(sl, key)
                s = looks_like_xml_plaintext(x)
                if s > 3.0:
                    best_xor2.append((s, slname, key, x[:160]))
        best_xor2.sort(reverse=True)
        for s, slname, key, preview in best_xor2[:10]:
            p = preview.decode("utf-8", errors="ignore").replace("\n", "\\n")
            print(f"  score={s:5.2f}  slice={slname:14s}  key={key!r}  preview={p[:120]!r}")

        # --- 4) AES ECB/CBC + 常见 key/iv ---
        print("\n--- 4) AES 常见硬编码 key 尝试 (前 15 高分) ---")
        best_aes = []
        for slname, sl in body_slices.items():
            if sl is None or len(sl) < 16:
                continue
            # 取 <= block 整数倍
            sl_aligned = sl[: (len(sl) // 16) * 16]
            for kname, key in COMMON_AES_KEYS:
                if len(key) not in (16, 24, 32):
                    continue
                # ECB
                d = try_aes(sl_aligned, key, None, AES.MODE_ECB)
                if d:
                    s = looks_like_xml_plaintext(d)
                    if s > 4.0:
                        best_aes.append((s, f"ECB key={kname}", slname, d[:160]))
                # CBC
                for iv in COMMON_IVS:
                    d = try_aes(sl_aligned, key, iv, AES.MODE_CBC)
                    if d:
                        s = looks_like_xml_plaintext(d)
                        if s > 4.0:
                            best_aes.append((s, f"CBC key={kname} iv={iv[:8].hex()}..", slname, d[:160]))
        best_aes.sort(reverse=True)
        for s, mode, slname, preview in best_aes[:15]:
            p = preview.decode("utf-8", errors="ignore").replace("\n", "\\n")
            print(f"  score={s:5.2f}  {mode:60s}  sl={slname:14s}  prev={p[:120]!r}")

        # --- 5) XTEA / XXTEA 常见 key ---
        print("\n--- 5) XTEA/XXTEA 尝试 (前 10 高分) ---")
        best_tea = []
        # 常用 16B key
        tea_keys = [
            b"unionman_key_16b", b"CMCC_CMCC_TEA_K!", b"zte_tea123456789",
            b"ZTE-CMCC-TEA-KEY!", b"HomeGatewayTEAky", b"unionman_ont_tea",
            b"\x00"*16, b"\xFF"*16, bytes.fromhex("6873616e"*4),
            b"1234567890123456", b"password__AES_IV", b"xgpon_u2d5_key16",
        ]
        for slname, sl in body_slices.items():
            if sl is None or len(sl) < 8:
                continue
            # 取 4B 整数倍
            sl4 = sl[: (len(sl)//4)*4]
            for k in tea_keys:
                if len(k) != 16:
                    continue
                # XTEA rounds
                for rounds in (16, 32):
                    d = try_xtea(sl4, k, rounds)
                    if d:
                        s = looks_like_xml_plaintext(d)
                        if s > 3.0:
                            best_tea.append((s, f"XTEA r{rounds} k={k!r}", slname, d[:160]))
                d = try_xxtea(sl4, k)
                if d:
                    s = looks_like_xml_plaintext(d)
                    if s > 3.0:
                        best_tea.append((s, f"XXTEA k={k!r}", slname, d[:160]))
        best_tea.sort(reverse=True)
        for s, mode, slname, preview in best_tea[:10]:
            p = preview.decode("utf-8", errors="ignore").replace("\n", "\\n")
            print(f"  score={s:5.2f}  {mode:60s}  sl={slname:14s}  prev={p[:120]!r}")

        # --- 6) 如果 /config/work/dnsmasq.conf 的 base64 dump 存在，读取它做已知明文攻击 ---
        dnsmasq_bin = os.path.join(WORKDIR, "work_dnsmasq.bin")
        if os.path.exists(dnsmasq_bin):
            with open(dnsmasq_bin, "rb") as f:
                dnsmasq_plain = f.read()
            print(f"\n--- 6) 已知明文 dnsmasq ({len(dnsmasq_plain)}B) 攻击: 取前 64B 与两文件前 64B 逐 XOR ---")
            pa = dnsmasq_plain[:64]
            for slname, sl in body_slices.items():
                if sl is None:
                    continue
                pb = sl[:64]
                xor_ab = bytes(a ^ b for a, b in zip(pa, pb))
                print(f"  plain[:64] XOR {fname}[{slname}][:64] = {xor_ab.hex()}")
                # 如果 xor_ab 完全重复，就是重复 key
                for klen in range(1, 33):
                    if all(xor_ab[i] == xor_ab[i % klen] for i in range(len(xor_ab))):
                        print(f"  => 发现 {klen} 字节重复 XOR key = {xor_ab[:klen].hex()} = {xor_ab[:klen]!r}")

    print("\n[*] 全部完成")


if __name__ == "__main__":
    main()
