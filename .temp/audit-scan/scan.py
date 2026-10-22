# -*- coding: utf-8 -*-
"""规范符合性全仓扫描（依据 skills/style-writing、code-review-checklist、AGENTS §7/§8 强约束）。
逐规则输出违规定位，按目录聚合。只读扫描。"""
import io, os, re, json
from collections import defaultdict

ROOT = r'P:/frontAndBehind'
SCAN_DIRS = [
    'frontApps/apps/admin/src',
    'frontApps/apps/file-manager/src',
    'frontApps/packages',
    'backend/apps/crossPlatformBackend/src',
    'backend/apps/fileManagerServer/src',
    'mini-app/apps/admin/src',
    'mini-app/packages',
]
EXCLUDE_DIRS = {'node_modules', 'dist', '.temp', 'coverage'}

def iter_files(sub):
    base = os.path.join(ROOT, sub)
    for dirpath, dirnames, filenames in os.walk(base):
        dirnames[:] = [d for d in dirnames if d not in EXCLUDE_DIRS]
        for fn in filenames:
            yield os.path.join(dirpath, fn)

def rel(p): return os.path.relpath(p, ROOT).replace('\\', '/')

viol = defaultdict(list)   # rule -> [ (file, line, snippet) ]
def add(rule, path, lineno, snippet):
    viol[rule].append((rel(path), lineno, snippet.strip()[:120]))

ts_like = ('.ts', '.tsx', '.vue', '.js')
scss_like = ('.scss', '.css', '.less')

for sub in SCAN_DIRS:
    if not os.path.isdir(os.path.join(ROOT, sub)):
        continue
    for path in iter_files(sub):
        ext = os.path.splitext(path)[1].lower()
        r = rel(path)
        try:
            lines = io.open(path, encoding='utf-8').read().split('\n')
        except Exception:
            continue
        is_node_runtime = '/backend/' in r
        for i, line in enumerate(lines, 1):
            st = line.strip()
            if st.startswith('//') or st.startswith('*') or st.startswith('/*'):
                continue
            # R1 硬编码颜色（scss/css，排除变量定义文件与 var() 回退）
            if ext in scss_like:
                for m in re.finditer(r'(?<![\w-])(#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|rgba?\([^)]*\))', line):
                    seg = m.group(0)
                    if seg.lower() in ('#fff', '#000', '#ffffff', '#000000'):
                        continue
                    if 'var(' in line and seg in line and re.search(r'var\(--[^)]+,\s*' + re.escape(seg), line):
                        continue
                    add('R1-硬编码颜色(scss)', path, i, f'{seg} | {st[:90]}')
            # R2 行内样式
            if ext in ts_like and ('.vue' in r or '.tsx' in r or '.ts' in r):
                if re.search(r'style=\{\{|\bstyle="', line) and 'import' not in line:
                    add('R2-行内样式', path, i, st[:100])
            # R3 深路径 import
            m = re.search(r"from ['\"](@pkg/[^']+)src/", line)
            if m: add('R3-@pkg深路径import', path, i, st[:100])
            # R4 直接 antd
            if re.search(r"from ['\"]ant-design-vue['\"]", line):
                add('R4-直接import ant-design-vue', path, i, st[:100])
            # R5 h() 渲染（仅前端）
            if ext in ts_like and '/frontApps/' in r and re.search(r'\bh\(\s*[\'"]\w', line):
                add('R5-h()渲染DOM', path, i, st[:100])
            # R6 emoji 图标
            if ext in ts_like and re.search(r'[\U0001F300-\U0001F9FF\u2705\u274C\u26A0\u2B50]', line):
                if 'emojiDict' not in r and 'emoji-picker' not in r:
                    add('R6-emoji图标', path, i, st[:80])
            # R7 successMsg ''
            if "successMsg: ''" in line or 'successMsg: ""' in line:
                add('R7-successMsg空串', path, i, st[:80])
            # R8 console 残留（前端；后端 console.error 视为合规）
            if ext in ts_like and '/frontApps/' in r and re.search(r'\bconsole\.(log|debug)\(', line):
                add('R8-console残留(前端)', path, i, st[:100])
            # R10 --tw-
            if '--tw-' in line:
                add('R10-tw变量', path, i, st[:80])
            # R11 跨包 SCSS 引用
            if ext in scss_like and re.search(r'@(use|import)\s+["\'].*(@pkg|packages/)', line):
                add('R11-跨包SCSS引用', path, i, st[:100])
            # R12 rgba(var(--xxx),α)
            if ext in scss_like and re.search(r'rgba\(\s*var\(', line):
                add('R12-rgba(var())', path, i, st[:100])
            # R14 Controller 内 SQL（后端 controller 目录）
            if is_node_runtime and '/controller/' in r and re.search(r'sequelize\.query|\.query\(`|SELECT .+ FROM ', line, re.I):
                add('R14-Controller内SQL', path, i, st[:100])
            # R18 ant- 前缀类名（前端 tsx/scss 新增禁用）
            if ext in ts_like and '/frontApps/' in r and re.search(r'className=["\'][^"\']*\bant-', line):
                add('R18-ant-前缀类名', path, i, st[:100])

# R9 超千行文件（前端 src）
for sub in SCAN_DIRS:
    if not os.path.isdir(os.path.join(ROOT, sub)):
        continue
    for path in iter_files(sub):
        if os.path.splitext(path)[1].lower() in ts_like:
            try:
                n = io.open(path, encoding='utf-8').read().count('\n') + 1
            except Exception:
                continue
            if n > 1000:
                add('R9-超千行文件', path, 1, f'{n} 行')

out = {k: v for k, v in viol.items()}
io.open(os.path.join(ROOT, '.temp/audit-scan/result.json'), 'w', encoding='utf-8').write(
    json.dumps(out, ensure_ascii=False, indent=1))
print('=== 规则违规统计 ===')
for k in sorted(viol, key=lambda k: -len(viol[k])):
    print(f'{k}: {len(viol[k])}')
