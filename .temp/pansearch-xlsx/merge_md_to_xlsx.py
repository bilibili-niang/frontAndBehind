# -*- coding: utf-8 -*-
"""把 aliyunpanshare 仓库的 md 表格合并转换为一个可直接导入的 xlsx。
内容零改动：仅解析现成表格行、按分享链接去重、把链接里的 pwd 参数拆成提取码列。"""
import os, re, glob, sys
from openpyxl import Workbook
from openpyxl.cell import WriteOnlyCell
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter

ROOT = r"C:\Users\icestone\Downloads\网盘链接表格_aliyunpanshare\aliyunpanshare-main"
OUT = r"C:\Users\icestone\Downloads\网盘链接汇总表_aliyunpanshare_2026-10-09.xlsx"

URL_RE = re.compile(r'https?://[^\s|]+')
LINK_BASE_RE = re.compile(r'(https?://[^\s|?]+)')
TIME_RE = re.compile(r'^\d{4}-\d{2}-\d{2}')

def platform_of(url: str) -> str:
    if 'pan.quark.cn' in url: return '夸克'
    if 'alipan.com' in url or 'aliyundrive' in url: return '阿里云盘'
    if 'pan.baidu.com' in url: return '百度网盘'
    if 'pan.xunlei.com' in url: return '迅雷'
    if 'cloud.189.cn' in url: return '天翼'
    if '115.com' in url: return '115'
    if 'lanzou' in url: return '蓝奏云'
    if '123pan' in url: return '123网盘'
    if 'mega.nz' in url: return 'Mega'
    return '其他'

rows = {}          # 基链接 -> row
seen_total = 0
files = glob.glob(os.path.join(ROOT, '**', '*.md'), recursive=True)
for fp in files:
    rel = os.path.relpath(fp, ROOT)
    if not os.path.exists(fp):
        continue
    with open(fp, 'r', encoding='utf-8') as f:
            for line in f:
                line = line.rstrip('\n')
                if not line.strip().startswith('|'):
                    continue
                cols = [c.strip() for c in line.split('|')]
                cols = [c for c in cols if c != '']
                if not cols:
                    continue
                # 找链接列
                link_idx = None
                for i, c in enumerate(cols):
                    m = URL_RE.search(c)
                    if m:
                        link_idx = i
                        break
                if link_idx is None:
                    continue
                if TIME_RE.match(cols[0] or '') or set(cols[0]) <= set('- '):
                    continue  # 分隔行
                url_cell = cols[link_idx]
                m = URL_RE.search(url_cell)
                if not m:
                    continue
                url = m.group(0)
                base_m = LINK_BASE_RE.search(url)
                base = base_m.group(1)
                seen_total += 1
                if base in rows:
                    continue
                # 名称：第一个非空、非链接、非纯时间列
                name = cols[0] if link_idx != 0 else ''
                # 类型：链接列前的一列（若存在且不是名称列）
                kind = ''
                if link_idx >= 2:
                    kind = cols[link_idx - 1]
                # 时间：链接列后第一个形如日期的列
                ts = ''
                for c in cols[link_idx + 1:]:
                    if TIME_RE.match(c):
                        ts = c
                        break
                # 提取码：URL 参数 pwd
                pwd_m = re.search(r'[?&]pwd=([a-zA-Z0-9]+)', url)
                pwd = pwd_m.group(1) if pwd_m else ''
                rows[base] = [name, kind, platform_of(url), url, pwd, ts, rel]

print('原始行数:', seen_total, '| 去重后:', len(rows))

# ---- 写 xlsx（write_only 高效模式；表头走设计系统，3万+数据行保持素净便于导入）----
wb = Workbook(write_only=True)
ws = wb.create_sheet('网盘链接汇总')
headers = ['序号', '资源名称', '资源类型', '网盘平台', '分享链接', '提取码', '发布时间', '来源文件']
header_cells = []
for h in headers:
    c = WriteOnlyCell(ws, value=h)
    c.font = Font(name='Microsoft YaHei', size=11, color='FFFFFF', bold=True)
    c.fill = PatternFill('solid', fgColor='1B2A4A')
    c.alignment = Alignment(horizontal='center', vertical='center')
    header_cells.append(c)
ws.append(header_cells)
widths = [8, 42, 16, 12, 52, 10, 20, 40]
for i, w in enumerate(widths, 1):
    ws.column_dimensions[get_column_letter(i)].width = w
ws.freeze_panes = 'A2'

for n, (base, r) in enumerate(rows.items(), 1):
    ws.append([n, r[0], r[1], r[2], r[3], r[4], r[5], r[6]])

wb.save(OUT)
print('SAVED:', OUT)
