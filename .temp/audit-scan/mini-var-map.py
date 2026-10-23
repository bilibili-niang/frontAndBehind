# -*- coding: utf-8 -*-
"""mini-app R1 硬编码颜色 → 已注入的 $color-* 变量（高置信映射，只动 scss，跳过变量/主题定义文件）"""
import io, os, re

ROOT = r'P:/frontAndBehind/mini-app'
SCAN = ['apps/admin/src', 'packages/core/src', 'packages/deck/src', 'packages/ui/src']
SKIP = re.compile(r'(variables\.scss|mixins\.scss|theme\.scss)$')

# 高置信映射：字面量 → 注入变量（语义一致）
MAP = {
    '#333333': '$color-text-base', '#333': '$color-text-base',
    '#666666': '$color-text-secondary', '#666': '$color-text-secondary',
    '#999999': '$color-text-tertiary', '#999': '$color-text-tertiary',
    'rgba(0, 0, 0, 0.85)': '$color-text-base', 'rgba(0,0,0,0.85)': '$color-text-base',
    'rgba(0, 0, 0, 0.6)': '$color-text-secondary', 'rgba(0,0,0,0.6)': '$color-text-secondary',
    'rgba(0, 0, 0, 0.5)': '$color-text-tertiary', 'rgba(0,0,0,0.5)': '$color-text-tertiary',
    'rgba(0, 0, 0, 0.35)': '$color-text-disabled', 'rgba(0,0,0,0.35)': '$color-text-disabled',
    '#eb2f06': '$color-error',
    '#2ecc71': '$color-success',
    '#f1c40f': '$color-warn',
    '#1677ff': '$color-info',
    '#3b82f6': '$color-primary',
    '#ff2b60': '$color-price',
    '#f5f6fa': '$color-bg-default',
}

changed = {}
total = 0
for sub in SCAN:
    base = os.path.join(ROOT, sub)
    if not os.path.isdir(base):
        continue
    for dp, dn, fn in os.walk(base):
        for f in fn:
            if not f.endswith(('.scss', '.css')):
                continue
            p = os.path.join(dp, f)
            rel = os.path.relpath(p, ROOT).replace('\\', '/')
            if SKIP.search(rel):
                continue
            s = io.open(p, encoding='utf-8').read()
            orig = s
            n = 0
            for lit, var in MAP.items():
                hits = len(re.findall(re.escape(lit) + r'(?![\w-])', s, flags=re.I))
                if hits:
                    s = re.sub(re.escape(lit) + r'(?![\w-])', var, s, flags=re.I)
                    n += hits
            if n and s != orig:
                io.open(p, 'w', encoding='utf-8', newline='').write(s)
                changed[rel] = n
                total += n

print('=== mini-app R1 变量化结果 ===')
print('替换总数:', total, '| 文件数:', len(changed))
for k, v in sorted(changed.items(), key=lambda x: -x[1])[:15]:
    print(f'{v:4} {k}')
