#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
make_storyboard.py — 把结构化分镜数据渲染成「美化版」Excel 表格。

输入：
  - JSON 文件（推荐）：含 title / meta / columns(字段key) / rows(对象数组)
  - CSV 文件：首行为中文表头，其余为数据
  - 也支持从 stdin 读取（- 作输入）

输出：
  - 美化 .xlsx：标题合并、表头配色、边框、自动换行、冻结表头、隔行底色、时长合计
  - 可选 --html：同时导出可打印的 HTML 版本

依赖：openpyxl（缺失时自动 pip 安装到当前解释器）。

用法：
  python make_storyboard.py data.json -o 分镜表.xlsx
  python make_storyboard.py data.csv  --html
  cat data.json | python make_storyboard.py - -o out.xlsx
"""

import argparse
import csv
import io
import json
import sys
from pathlib import Path

# ---- 依赖自检（便携性） ----------------------------------------------------
try:
    import openpyxl
except ImportError:  # pragma: no cover
    import subprocess
    print("[info] 未检测到 openpyxl，正在安装…", file=sys.stderr)
    subprocess.check_call([sys.executable, "-m", "pip", "install", "--quiet", "openpyxl"])
    import openpyxl

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

# 字段 key -> 中文表头
FIELD_CN = {
    "ep": "集",
    "scene": "场",
    "daynight": "日/夜",
    "inout": "内/外",
    "set": "场景",
    "shot": "镜号",
    "size": "景别",
    "camera": "摄法 / 运镜",
    "cast": "角色",
    "action": "画面内容",
    "dialogue": "台词 / 对白",
    "sound": "音效 / 音乐",
    "duration": "页数",
    "seconds": "时长(秒)",
    "sec": "秒数",
    "extra": "特约",
    "mass": "群众",
    "props": "道具",
    "vfx": "视效",
    "note": "备注",
    "angle": "角度",
    "lighting": "光线",
    "cum": "累计",
    "image": "分镜图",
}

# 列宽（按中文表头；v8.1 按爸爸手改排版校准）
WIDTHS = {
    "集": 4.4,
    "场": 4.4,
    "日/夜": 4.4,
    "内/外": 4.8,
    "场景": 12.8,
    "镜号": 7.7,
    "景别": 8,
    "摄法 / 运镜": 13,
    "角色": 10,
    "画面内容": 36,
    "台词 / 对白": 26,
    "音效 / 音乐": 20,
    "页数": 4.3,
    "时长(秒)": 10,
    "秒数": 4.4,
    "特约": 12.4,
    "群众": 10,
    "道具": 12,
    "视效": 12.5,
    "备注": 22,
    "分镜图": 31.8,
    "角度": 9,
    "光线": 9,
    "累计": 10,
}

# 景别 -> 浅色底（一眼区分景深层次；浅色主题安全）
SIZE_FILLS = {
    "大远景": "D6E4F7", "远景": "D6E4F7",
    "全景": "E2EFDA",
    "中景": "FFF2CC",
    "近景": "FCE4D6",
    "特写": "FBDBD8", "大特写": "FBDBD8",
    "黑场": "E7E6E6",
}

# 场次分组条底色（用于同场合并单元格）
SCENE_FILL = "D9E1F2"

# 日/夜 氛围色
DAYNIGHT_FILLS = {"日": "FFF3CD", "夜": "D6E0F5", "晨": "FFF9E6", "黄昏": "FDE7D0"}

# 角色独占列（每个角色一列，出场打 ✓）
CHECK = "✓"
ROLE_COLS = set()  # expand_roles 时填充，用于窄列宽

# 样式常量
NAVY = "1F3864"          # 表头深蓝
TITLE_FILL = "D9E1F2"    # 标题浅蓝
ZEBRA = "F2F6FC"         # 隔行底色
TOTAL_FILL = "FFF2CC"    # 合计行暖黄
THIN = Side(style="thin", color="BFBFBF")
BORDER = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)


# ---------------------------------------------------------------------------
def load_data(path: str):
    """读取 JSON / CSV，返回 (title, meta_text, headers_cn, rows, roles)。"""
    raw = sys.stdin.read() if path == "-" else Path(path).read_text(encoding="utf-8")

    if path == "-" or path.lower().endswith(".json"):
        data = json.loads(raw)
        title = data.get("title", "分镜表")
        meta = data.get("meta", {}) or {}
        meta_text = "　".join(f"{k}：{v}" for k, v in meta.items()) if meta else ""
        roles = data.get("roles", []) or []
        if "columns" in data and "rows" in data:
            headers_cn = [FIELD_CN.get(c, str(c)) for c in data["columns"]]
            rows = []
            for r in data["rows"]:
                row = [r.get(c, "") for c in data["columns"]]
                if roles:
                    v = r.get("roles", [])
                    if isinstance(v, str):
                        v = [p.strip() for p in v.replace("／", "/").split("/") if p.strip()]
                    row.append(v)  # 尾部携带出场角色，expand_roles 消费
                rows.append(row)
        elif "headers" in data and "rows" in data:
            headers_cn = list(data["headers"])
            rows = [list(r) for r in data["rows"]]
            roles = []
        else:
            raise ValueError("JSON 需含 columns+rows 或 headers+rows")
        return title, meta_text, headers_cn, rows, roles

    # CSV
    text = raw
    reader = csv.reader(io.StringIO(text))
    lines = list(reader)
    if not lines:
        raise ValueError("CSV 为空")
    headers_cn = lines[0]
    rows = lines[1:]
    title = Path(path).stem if path != "-" else "分镜表"
    return title, "", headers_cn, rows, []


def col_width(name: str) -> int:
    if name in ROLE_COLS:
        return 3.7
    return WIDTHS.get(name, 14)


def expand_roles(headers, rows, roles):
    """每个角色独占一列，出场打 ✓。

    roles: 角色名列表（如 ["陈","影"]）
    - 替换原「角色」列的位置；若无「角色」列，插在「台词 / 对白」之前
    - 行内出场角色写在 row["roles"]（列表或 "陈/影" 字符串）；无则全空
    """
    if not roles:
        return headers, rows
    ROLE_COLS.clear()
    ROLE_COLS.update(roles)
    cast_idx = next((i for i, h in enumerate(headers) if h == "角色"), None)
    if cast_idx is not None:
        new_headers = headers[:cast_idx] + list(roles) + headers[cast_idx + 1:]  # 替换
        cut = cast_idx + 1
    else:
        cast_idx = next((i for i, h in enumerate(headers) if h == "台词 / 对白"), next((i for i, h in enumerate(headers) if h == "音效 / 音乐"), len(headers) - 1) + 1)
        new_headers = headers[:cast_idx] + list(roles) + headers[cast_idx:]  # 插入，不吞列
        cut = cast_idx
    out = []
    for row in rows:
        raw = row.pop() if row and isinstance(row[-1], list) else []  # load_data 尾部携带的出场角色
        present = set(raw or [])
        vals = [CHECK if r in present else "" for r in roles]
        out.append(row[:cut] + vals + row[cut:])
    return new_headers, out


def is_duration_col(name: str) -> bool:
    """数值统计列：页数 / 秒数 / 时长 / 累计（合计行逐列汇总）。"""
    return any(k in name for k in ("页数", "秒数", "时长")) or name == "duration"


def parse_page(v) -> float:
    """解析页数值：支持 '1 3/8' / '3/8' / '1.375' / 1.375 / 2，返回 float（页）。"""
    if isinstance(v, (int, float)):
        return float(v)
    s = str(v).strip().replace("－", "-")
    if not s:
        return 0.0
    try:
        parts = s.split()
        total = 0.0
        for p in parts:
            if "/" in p:
                num, den = p.split("/", 1)
                total += float(num) / float(den)
            else:
                total += float(p)
        return total
    except ValueError:
        return 0.0


def is_cum_col(name: str) -> bool:
    return "累计" in name


def augment_cumulative(headers, rows):
    """有时长列且无累计列时，自动追加「累计(秒)」列（累加到当前行为止）。"""
    if any(is_cum_col(h) for h in headers):
        return headers, rows
    dur_idx = next((i for i, h in enumerate(headers) if is_duration_col(h)), None)
    if dur_idx is None:
        return headers, rows
    headers = headers + [FIELD_CN["cum"]]
    out, run = [], 0.0
    for row in rows:
        try:
            run += parse_page(row[dur_idx])
        except (ValueError, TypeError, IndexError):
            pass
        out.append(list(row) + [round(run, 4)])
    return headers, out


# ---------------------------------------------------------------------------
def build_xlsx(title, meta_text, headers, rows, out_path, img_h=150):
    wb = Workbook()
    ws = wb.active
    ws.title = "分镜表"

    ncols = len(headers)
    last_col = get_column_letter(ncols)

    # 标题行（第 1 行，合并）
    ws.merge_cells(f"A1:{last_col}1")
    tcell = ws["A1"]
    tcell.value = title + (f"\n{meta_text}" if meta_text else "")
    tcell.font = Font(name="微软雅黑", size=16, bold=True, color="1F3864")
    tcell.fill = PatternFill("solid", fgColor=TITLE_FILL)
    tcell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    tcell.border = BORDER
    ws.row_dimensions[1].height = 34 if not meta_text else 46

    # 表头行（第 2 行）
    for j, name in enumerate(headers, start=1):
        c = ws.cell(row=2, column=j, value=name)
        c.font = Font(name="微软雅黑", size=11, bold=True, color="FFFFFF")
        c.fill = PatternFill("solid", fgColor=NAVY)
        c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        c.border = BORDER
    ws.row_dimensions[2].height = 28.5

    # 数据行
    num_idxs = [i for i, h in enumerate(headers) if is_duration_col(h)]
    scene_cols = [i for i, h in enumerate(headers) if h in ("集", "场", "集 / 场")]
    img_idx = next((i for i, h in enumerate(headers) if h == "分镜图"), None)
    LEFT_COLS = ("画面内容", "台词 / 对白", "音效 / 音乐", "备注", "道具")  # v8.1：视效列改为水平居中（爸爸手改）
    totals = {i: 0.0 for i in num_idxs}
    for i, row in enumerate(rows):
        r = i + 3
        zebra = (i % 2 == 1)
        row_has_img = False
        for j in range(ncols):
            val = row[j] if j < len(row) else ""
            name = headers[j]
            # 分镜图：值为存在的图片路径则嵌入，否则原样写文本
            if img_idx is not None and j == img_idx and val and Path(str(val)).exists():
                from openpyxl.drawing.image import Image as XLImage
                img = XLImage(str(val))
                ratio = img_h / img.height
                img.height = img_h
                img.width = max(1, int(img.width * ratio))
                ws.add_image(img, f"{get_column_letter(j + 1)}{r}")
                val, row_has_img = "", True
            c = ws.cell(row=r, column=j + 1, value=val)
            c.border = BORDER
            # 数值列（页数/秒数/时长/累计）：解析为 float（页数 0.1 粒度，秒数为小数秒）
            if j in totals:
                f = parse_page(val)
                if f > 0 or (isinstance(val, (int, float)) and not isinstance(val, bool)):
                    c.value = round(f, 3)
                totals[j] += parse_page(val) if str(val).strip() else 0.0
            if name in LEFT_COLS:
                c.alignment = Alignment(horizontal="left", vertical="top", wrap_text=True)
            else:
                c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
            if zebra:
                c.fill = PatternFill("solid", fgColor=ZEBRA)
            # 景别配色
            if name == "景别":
                fill = SIZE_FILLS.get(str(val).strip())
                if fill:
                    c.fill = PatternFill("solid", fgColor=fill)
                    c.font = Font(name="微软雅黑", size=10, bold=True)
                else:
                    c.font = Font(name="微软雅黑", size=10)
            # 日/夜氛围色
            elif name == "日/夜":
                fill = DAYNIGHT_FILLS.get(str(val).strip())
                if fill:
                    c.fill = PatternFill("solid", fgColor=fill)
                    c.font = Font(name="微软雅黑", size=10, bold=True)
                else:
                    c.font = Font(name="微软雅黑", size=10)
            # 角色出场 ✓ 加粗
            elif name in ROLE_COLS and str(val).strip() == CHECK:
                c.font = Font(name="微软雅黑", size=11, bold=True, color="1F3864")
            else:
                c.font = Font(name="微软雅黑", size=10)
        ws.row_dimensions[r].height = (img_h * 0.75 + 10) if row_has_img else 30

    # 集 / 场列竖向合并（连续相同值合并并居中，分组一目了然）
    for j in scene_cols:
        start = 0
        for i in range(1, len(rows) + 1):
            cur = rows[i][j] if i < len(rows) else None
            prev = rows[i - 1][j]
            if cur != prev:
                r1, r2 = start + 3, i + 2
                if r2 > r1:
                    # 合并前先把每个格子补好边框与底色（合并后仍显示）
                    for rr in range(r1, r2 + 1):
                        cc = ws.cell(row=rr, column=j + 1)
                        cc.fill = PatternFill("solid", fgColor=SCENE_FILL)
                        cc.border = BORDER
                    ws.merge_cells(
                        start_row=r1, start_column=j + 1, end_row=r2, end_column=j + 1
                    )
                    top = ws.cell(row=r1, column=j + 1)
                    top.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
                    top.font = Font(name="微软雅黑", size=10, bold=True, color="1F3864")
                start = i

    # 页数列按「场」竖向合并（页数按场写：场首镜行填值，其余行留空，合并后显示一个值）
    page_idx = next((i for i, h in enumerate(headers) if "页数" in h), None)
    grp_col = next((i for i, h in enumerate(headers) if h in ("场", "集 / 场")), None)
    if page_idx is not None and grp_col is not None:
        start = 0
        for i in range(1, len(rows) + 1):
            cur = rows[i][grp_col] if i < len(rows) else None
            prev = rows[i - 1][grp_col]
            if cur != prev:
                r1, r2 = start + 3, i + 2
                if r2 > r1:
                    for rr in range(r1, r2 + 1):
                        cc = ws.cell(row=rr, column=page_idx + 1)
                        cc.border = BORDER
                        cc.fill = PatternFill("solid", fgColor=SCENE_FILL)
                    ws.merge_cells(
                        start_row=r1, start_column=page_idx + 1, end_row=r2, end_column=page_idx + 1
                    )
                    top = ws.cell(row=r1, column=page_idx + 1)
                    top.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
                    top.font = Font(name="微软雅黑", size=10, bold=True, color="C00000")
                start = i

    # 合计行：单独最后一行，数值列各自合计对在自己的列下
    if totals:
        r = len(rows) + 3
        for j in range(ncols):
            c = ws.cell(row=r, column=j + 1, value="")
            c.border = BORDER
            c.fill = PatternFill("solid", fgColor=TOTAL_FILL)
            c.alignment = Alignment(horizontal="center", vertical="center")
        label = ws.cell(row=r, column=1, value=f"合计 · {len(rows)} 个镜头")
        label.font = Font(name="微软雅黑", size=10, bold=True)
        label.alignment = Alignment(horizontal="center", vertical="center")
        for j in num_idxs:
            dcell = ws.cell(row=r, column=j + 1, value=round(totals[j], 3))
            dcell.font = Font(name="微软雅黑", size=10, bold=True, color="C00000")
            dcell.alignment = Alignment(horizontal="center", vertical="center")
        ws.row_dimensions[r].height = 24

    # 列宽
    for j, name in enumerate(headers, start=1):
        ws.column_dimensions[get_column_letter(j)].width = col_width(name)

    # 表头筛选（不含合计行）
    if rows:
        ws.auto_filter.ref = f"A2:{last_col}{len(rows) + 2}"

    # 冻结标题 + 表头
    ws.freeze_panes = "A3"
    # 打印适配：A4 横版、按宽度缩放、顶端重复标题
    ws.print_title_rows = "1:2"
    ws.page_setup.orientation = "landscape"
    ws.page_setup.paperSize = ws.PAPERSIZE_A4
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.sheet_view.showGridLines = False
    wb.save(out_path)
    return out_path


def build_html(title, meta_text, headers, rows, out_path):
    head = "".join(f"<th>{h}</th>" for h in headers)
    body = ""
    for i, row in enumerate(rows):
        cls = ' class="zebra"' if i % 2 == 1 else ""
        tds = "".join(f"<td>{str(v).replace(chr(10),'<br>') if v!='' else ''}</td>" for v in row)
        body += f"<tr{cls}>{tds}</tr>\n"
    html = f"""<!DOCTYPE html><html lang="zh"><head><meta charset="utf-8">
<title>{title}</title>
<style>
 * {{ font-family: "Microsoft YaHei", sans-serif; }}
 body {{ margin: 24px; color:#222; }}
 h1 {{ text-align:center; color:#1F3864; font-size:20px; margin:0 0 4px; }}
 .meta {{ text-align:center; color:#666; font-size:12px; margin-bottom:14px; }}
 table {{ border-collapse:collapse; width:100%; font-size:13px; }}
 th {{ background:#1F3864; color:#fff; padding:8px 6px; border:1px solid #BFBFBF; }}
 td {{ border:1px solid #BFBFBF; padding:6px; vertical-align:top; }}
 tr.zebra td {{ background:#F2F6FC; }}
 td.con {{ text-align:center; }}
</style></head><body>
<h1>{title}</h1>
<div class="meta">{meta_text}</div>
<table><thead><tr>{head}</tr></thead><tbody>
{body}</tbody></table>
</body></html>"""
    Path(out_path).write_text(html, encoding="utf-8")
    return out_path


def main():
    ap = argparse.ArgumentParser(description="生成美化版分镜 Excel 表")
    ap.add_argument("input", help="JSON/CSV 路径，或 - 表示 stdin")
    ap.add_argument("-o", "--output", help="输出 .xlsx 路径（默认与输入同名）")
    ap.add_argument("--html", action="store_true", help="同时导出可打印 HTML")
    ap.add_argument("--img-h", type=int, default=150, help="分镜图列图片高度(px)，默认 150")
    args = ap.parse_args()

    title, meta_text, headers, rows, roles = load_data(args.input)
    if roles:  # 每个角色独占一列（✓ 出场标记）
        headers, rows = expand_roles(headers, rows, roles)

    if args.output:
        out = args.output
    else:
        base = "分镜表" if args.input == "-" else Path(args.input).stem
        out = base + ".xlsx"
    if not out.lower().endswith(".xlsx"):
        out += ".xlsx"

    build_xlsx(title, meta_text, headers, rows, out, img_h=args.img_h)
    print(f"[ok] 已生成 Excel：{out}（{len(rows)} 行，{len(headers)} 列）")

    if args.html:
        hpath = Path(out).with_suffix(".html")
        build_html(title, meta_text, headers, rows, str(hpath))
        print(f"[ok] 已生成 HTML：{hpath}")


if __name__ == "__main__":
    main()
