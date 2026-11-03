# -*- coding: utf-8 -*-
"""clipboard 迁移壳收敛：58 个消费文件 import 切到 @pkg/utils 真实导出，删除壳文件。

映射关系（壳文件 views/tools/utils/clipboard.ts:6 自述）：
- 壳 copyTextWithToast = @pkg/utils copyText（自带 toast，successMsg 可选）
- 壳 copyText          = @pkg/utils writeClipboard（静默，返回 boolean）
"""
import os
import re
import subprocess

ROOT = r"Z:\frontAndBehind\frontApps\apps\admin\src"
SHELL = os.path.join(ROOT, "views", "tools", "utils", "clipboard.ts")

# 精确匹配两种壳 import 行（组1=引号内相对路径）
CB_IMPORT_RE = re.compile(
    r"^import \{ (copyTextWithToast|copyText) \} from '(\.{1,2}/utils/clipboard)'\r?\n",
    re.MULTILINE,
)

out = subprocess.run(["grep", "-rl", "utils/clipboard", "."], cwd=ROOT, capture_output=True, text=True).stdout
files = sorted(l.strip().replace("\\", "/") for l in out.splitlines() if l.strip())
print("consumers:", len(files))

changed = []
for f in files:
    path = os.path.join(ROOT, f)
    src = open(path, encoding="utf-8", newline="").read()
    m = CB_IMPORT_RE.search(src)
    if not m:
        print(f"!! NO-IMPORT-MATCH: {f}")
        continue
    shell_name, _rel = m.group(1), m.group(2)
    real_name = "copyText" if shell_name == "copyTextWithToast" else "writeClipboard"
    new_import = f"import {{ {real_name} }} from '@pkg/utils'\n"

    before_calls = len(re.findall(rf"\b{shell_name}\s*\(", src)) - 1  # 扣掉 import 行内的名字（import 行无括号，此计数即调用处）
    body = CB_IMPORT_RE.sub(new_import, src, count=1)
    # 调用处改名（含跨行实参的 "name(" 形态）；writeClipboard 无括号裸引用已事先排查为零
    body = re.sub(rf"\b{shell_name}\s*\(", f"{real_name}(", body)
    residue = len(re.findall(rf"\b{shell_name}\b", body))
    if residue:
        print(f"!! RESIDUE {residue}x {shell_name} in {f}")
        continue
    if body != src:
        open(path, "w", encoding="utf-8", newline="").write(body)
        changed.append((f, shell_name, real_name, before_calls))

print(f"changed files: {len(changed)}")
for f, s, r, n in changed:
    print(f"  {f}: {s} -> {r} ({n} call sites)")

if os.path.exists(SHELL):
    os.remove(SHELL)
    print("shell deleted:", SHELL)
else:
    print("!! shell missing:", SHELL)
