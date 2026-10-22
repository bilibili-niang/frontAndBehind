# -*- coding: utf-8 -*-
"""v2：排除 ant-design-vue fork 与变量定义文件；小类别全量定位"""
import io, os, re, json
from collections import Counter

ROOT = r'P:/frontAndBehind'
SCAN_DIRS = [
    'frontApps/apps/admin/src', 'frontApps/apps/file-manager/src', 'frontApps/packages',
    'backend/apps/crossPlatformBackend/src', 'backend/apps/fileManagerServer/src',
    'mini-app/apps/admin/src', 'mini-app/packages',
]
EXCLUDE = {'node_modules', 'dist', '.temp'}
FORK = 'frontApps/packages/ant-design-vue/'
# 变量定义文件（R1 豁免：定义 --xxx 必然写字面量）
VAR_FILES = re.compile(r'(settings|variables|theme|tokens|design-tokens)[^/]*\.s?css$')

def iter_files(sub):
    base = os.path.join(ROOT, sub)
    for dirpath, dirnames, filenames in os.walk(base):
        dirnames[:] = [d for d in dirnames if d not in EXCLUDE]
        for fn in filenames:
            yield os.path.join(dirpath, fn)

def rel(p): return os.path.relpath(p, ROOT).replace('\\', '/')

res = {}
for sub in SCAN_DIRS:
    if not os.path.isdir(os.path.join(ROOT, sub)):
        continue
    for path in iter_files(sub):
        r = rel(path)
        if r.startswith(FORK):
            continue
        ext = os.path.splitext(path)[1].lower()
        try:
            lines = io.open(path, encoding='utf-8').read().split('\n')
        except Exception:
            continue
        for i, line in enumerate(lines, 1):
            st = line.strip()
            if st.startswith('//') or st.startswith('*'):
                continue
            if ext in ('.scss', '.css', '.less') and not VAR_FILES.search(r):
                for m in re.finditer(r'(?<![\w-])(#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|rgba?\([^)]*\))', line):
                    seg = m.group(0)
                    if seg.lower() in ('#fff', '#000', '#ffffff', '#000000'):
                        continue
                    res.setdefault('R1硬编码颜色', []).append(f'{r}:{i} {seg} | {st[:80]}')
                if re.search(r'rgba\(\s*var\(', line):
                    res.setdefault('R12rgba(var)', []).append(f'{r}:{i} {st[:80]}')
                if re.search(r'@(use|import)\s+["\'].*(@pkg|packages/)', line):
                    res.setdefault('R11跨包SCSS', []).append(f'{r}:{i} {st[:80]}')
    # 单列小规则（全量列出）
for sub in SCAN_DIRS:
    if not os.path.isdir(os.path.join(ROOT, sub)):
        continue
    for path in iter_files(sub):
        r = rel(path)
        if r.startswith(FORK):
            continue
        ext = os.path.splitext(path)[1].lower()
        if ext not in ('.ts', '.tsx', '.vue', '.js'):
            continue
        try:
            lines = io.open(path, encoding='utf-8').read().split('\n')
        except Exception:
            continue
        for i, line in enumerate(lines, 1):
            st = line.strip()
            if st.startswith('//'):
                continue
            m = re.search(r"from ['\"](@pkg/[^']+)src/", line)
            if m: res.setdefault('R3深路径import', []).append(f'{r}:{i} {m.group(1)}')
            if re.search(r"from ['\"]ant-design-vue['\"]", line):
                res.setdefault('R4直接antd(apps层)', []).append(f'{r}:{i} {st[:80]}')

for k in res:
    c = Counter(x.split(':')[0] for x in res[k])
    print(f'== {k}: {len(res[k])} 处 / {len(c)} 文件')
    for f, n in c.most_common(10):
        print(f'   {n:3} {f}')
io.open(os.path.join(ROOT, '.temp/audit-scan/v2.json'), 'w', encoding='utf-8').write(
    json.dumps(res, ensure_ascii=False, indent=1))
