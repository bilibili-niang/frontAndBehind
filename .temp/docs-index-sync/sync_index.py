# -*- coding: utf-8 -*-
"""扫描 .docs/ 全部 md vs README.md 索引，输出缺失/失效清单并补全缺失行。

运行：PYTHONIOENCODING=utf-8 python .temp/docs-index-sync/sync_index.py [--apply]
默认 dry-run 只打印；--apply 重写 README.md 索引表（保留表头与说明，行按 目录→文件名 排序）。
"""
import os
import re
import sys

ROOT = r'R:\frontAndBehind\.docs'
README = os.path.join(ROOT, 'README.md')
SKIP_DIRS = {'excels', 'importExcel'}
APPLY = '--apply' in sys.argv


def scan_disk():
    found = {}
    for dirpath, dirnames, filenames in os.walk(ROOT):
        rel = os.path.relpath(dirpath, ROOT)
        top = rel.split(os.sep)[0]
        if top in SKIP_DIRS:
            dirnames.clear()
            continue
        for f in filenames:
            if not f.endswith('.md'):
                continue
            p = os.path.relpath(os.path.join(dirpath, f), ROOT).replace('\\', '/')
            if p == 'README.md':
                continue
            found[p] = os.path.join(dirpath, f)
    return found


def parse_index(text):
    rows = []
    for m in re.finditer(r'^\| `([^`]+)` \| \[([^\]]+)\]\(([^)]+)\) \|$', text, re.M):
        rows.append((m.group(1), m.group(2), m.group(3)))
    return rows


def main():
    text = open(README, encoding='utf-8').read()
    rows = parse_index(text)
    indexed = {r[2] for r in rows}
    disk = scan_disk()
    missing = sorted(set(disk) - indexed)
    stale = sorted(indexed - set(disk))
    print(f'磁盘 {len(disk)} 篇 / 索引 {len(rows)} 行 / 缺失 {len(missing)} / 失效 {len(stale)}')
    if stale:
        print('--- 失效链接（索引指向不存在文件）---')
        for s in stale:
            print(' ', s)
    if not missing:
        print('无缺失，README 无需改动')
        return
    print('--- 缺失（将补入）---')
    for m in missing:
        print(' ', m)
    if not APPLY:
        print('\n(dry-run，加 --apply 才写入)')
        return

    # 补行：目录序（原表已有顺序优先，新目录按名称排序追加到对应位置）
    def dir_key(d):
        # MM-DD 与 YYYY-MM-DD 混排：能解析为月-日的按 2026 年排
        m = re.match(r'^(\d{2})-(\d{2})$', d)
        if m:
            return (2026, int(m.group(1)), int(m.group(2)))
        m = re.match(r'^(\d{4})-(\d{2})-(\d{2})$', d)
        if m:
            return (int(m.group(1)), int(m.group(2)), int(m.group(3)))
        return (9999, 99, 99)

    new_rows = []
    for p in missing:
        d = os.path.dirname(p).replace('\\', '/')
        name = os.path.splitext(os.path.basename(p))[0]
        new_rows.append((d, name, p))
    merged = rows + new_rows
    merged.sort(key=lambda r: (dir_key(r[0]), r[2]))

    header_end = text.index('| 目录 | 文档 |')
    header_line_end = text.index('\n', header_end)
    sep_line_end = text.index('\n', header_line_end + 1)
    head = text[: sep_line_end + 1]
    body = ''.join(f'| `{d}` | [{n}]({p}) |\n' for d, n, p in merged)
    open(README, 'w', encoding='utf-8', newline='\n').write(head + body)
    print(f'\n已写入：补 {len(new_rows)} 行，总 {len(merged)} 行')


if __name__ == '__main__':
    main()
