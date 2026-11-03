# -*- coding: utf-8 -*-
"""盘点 clipboard 迁移壳的 58 个消费文件：导入行形态、@pkg/utils 既有导入名（防冲突）、调用处计数。"""
import os
import re
import subprocess

ROOT = r"Z:\frontAndBehind\frontApps\apps\admin\src"

out = subprocess.run(["grep", "-rl", "utils/clipboard", "."], cwd=ROOT, capture_output=True, text=True).stdout
files = sorted(l.strip().replace("\\", "/") for l in out.splitlines() if l.strip())
print("total files:", len(files))

for f in files:
    src = open(os.path.join(ROOT, f), encoding="utf-8").read()
    pkg_names = re.findall(r"import\s*\{([^}]*)\}\s*from\s*['\"]@pkg/utils['\"]", src)
    cb_imports = [l.strip() for l in src.splitlines() if "utils/clipboard" in l]
    # copyTextWithToast / copyText 调用处计数（排除 import 行本身）
    call_ctt = len(re.findall(r"\bcopyTextWithToast\s*\(", src))
    call_ct = len(re.findall(r"(?<![\w.])copyText\s*\(", src)) - call_ctt
    flag = " << DUP" if any(re.search(r"\b(copyText|copyTextWithToast|writeClipboard)", n) for n in pkg_names) else ""
    print(f"{f} | pkg_utils={[[x.strip() for x in n.split(',')] for n in pkg_names]}{flag} | calls: toast={call_ctt} silent={call_ct} | imports={cb_imports}")
