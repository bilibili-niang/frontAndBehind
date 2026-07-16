#!/usr/bin/env python3
"""替换 file-manager 中虚构的 CSS 变量为字面量。
项目 @pkg/styles 未提供 --font-*/--text-*/--ease-*/--radius-full/--spacing/--ice-color-success*/warning*/info*
这些必须用字面量。"""
import re
import os
import sys

replacements = [
    # 字体族 → 字面量
    (r'var\(--font-sans\)', "'Inter', ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Microsoft YaHei', sans-serif"),
    (r'var\(--font-mono\)', "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Courier New', monospace"),

    # 字重 → 字面量
    (r'var\(--font-weight-light\)', '300'),
    (r'var\(--font-weight-normal\)', '400'),
    (r'var\(--font-weight-medium\)', '500'),
    (r'var\(--font-weight-semibold\)', '600'),
    (r'var\(--font-weight-bold\)', '700'),

    # 字号 → 字面量
    (r'var\(--text-xs\)', '12px'),
    (r'var\(--text-sm\)', '14px'),
    (r'var\(--text-base\)', '16px'),
    (r'var\(--text-lg\)', '18px'),
    (r'var\(--text-xl\)', '20px'),
    (r'var\(--text-2xl\)', '24px'),
    (r'var\(--text-4xl\)', '36px'),

    # 缓动 → 字面量
    (r'var\(--ease-out\)', 'cubic-bezier(0, 0, 0.2, 1)'),
    (r'var\(--ease-in-out\)', 'cubic-bezier(0.4, 0, 0.2, 1)'),

    # 圆角 → 字面量
    (r'var\(--radius-full\)', '9999px'),

    # 间距 → 字面量
    (r'calc\(var\(--spacing\)\s*\*\s*0\.5\)', '2px'),
    (r'calc\(var\(--spacing\)\s*\*\s*1\.5\)', '6px'),
    (r'calc\(var\(--spacing\)\s*\*\s*2\.5\)', '10px'),
    (r'calc\(var\(--spacing\)\s*\*\s*3\.5\)', '14px'),
    (r'calc\(var\(--spacing\)\s*\*\s*1\)', '4px'),
    (r'calc\(var\(--spacing\)\s*\*\s*2\)', '8px'),
    (r'calc\(var\(--spacing\)\s*\*\s*3\)', '12px'),
    (r'calc\(var\(--spacing\)\s*\*\s*4\)', '16px'),
    (r'calc\(var\(--spacing\)\s*\*\s*6\)', '24px'),
    (r'calc\(var\(--spacing\)\s*\*\s*8\)', '32px'),
    (r'calc\(var\(--spacing\)\s*\*\s*12\)', '48px'),
    (r'calc\(var\(--spacing\)\s*\*\s*16\)', '64px'),
    (r'var\(--spacing\)', '4px'),

    # 语义色（项目未提供 success/warning/info 变量） → 字面量
    (r'var\(--ice-color-success\)', '#4caf50'),
    (r'var\(--ice-color-success-light\)', '#81c784'),
    (r'var\(--ice-color-warning\)', '#ff9800'),
    (r'var\(--ice-color-warning-light\)', '#ffb74d'),
    (r'var\(--ice-color-info\)', '#2196f3'),
    (r'var\(--ice-color-info-light\)', '#64b5f6'),
    (r'var\(--ice-color-danger-light\)', '#ef5350'),

    # 玻璃阴影（项目未提供） → 用 ui-shadow-soft 替代
    (r'var\(--ui-glass-shadow\)', 'var(--ui-shadow-soft)'),
    (r'var\(--ui-glass-shadow-hover\)', 'var(--ui-shadow-soft-hover)'),
    (r'var\(--ui-glass-bg\)', 'var(--ui-bg)'),
    (r'var\(--ui-glass-bg-hover\)', 'var(--ui-bg-hover)'),
    (r'var\(--ui-glass-bg-active\)', 'var(--ice-color-bg-200)'),
    (r'var\(--ui-glass-border\)', 'var(--color-border-base)'),
    (r'var\(--ui-glass-border-strong\)', 'var(--color-border-secondary)'),
    (r'var\(--ui-glass-blur\)', '0px'),
]


def main():
    target = 'Z:/frontAndBehind/frontApps/apps/file-manager/src'
    count = 0
    for root, dirs, files in os.walk(target):
        if 'node_modules' in root or 'dist' in root or '.test' in root:
            continue
        for f in files:
            if not (f.endswith('.scss') or f.endswith('.css') or f.endswith('.vue')):
                continue
            path = os.path.join(root, f)
            try:
                with open(path, 'r', encoding='utf-8') as fh:
                    original = fh.read()
                modified = original
                for pattern, replacement in replacements:
                    modified = re.sub(pattern, replacement, modified)
                if modified != original:
                    with open(path, 'w', encoding='utf-8') as fh:
                        fh.write(modified)
                    count += 1
                    print(f'updated: {path}')
            except Exception as e:
                print(f'error {path}: {e}', file=sys.stderr)
    print(f'\n=== total updated: {count} files ===')


if __name__ == '__main__':
    main()