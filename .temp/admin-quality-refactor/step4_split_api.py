# -*- coding: utf-8 -*-
"""拆分 api/share/index.ts（1255 行）为域文件；index.ts re-export 保持调用方零改动。"""
import io, re, os

SRC = 'api/share/index.ts'
s = io.open(SRC, encoding='utf-8').read()

# ---- 按 section 标记切块 ----
markers = []
for m in re.finditer(r'^// =+ .*$|^// =+===+.*$', s, re.M):
    markers.append((m.start(), s[m.start():m.end()].strip()))
markers.append((len(s), 'END'))

sections = {}
for i in range(len(markers) - 1):
    start, title = markers[i]
    # 跳过文件头注释块（位置 443 之前是 header imports + 首个标记）
    sections[title] = s[start:markers[i + 1][0]]

header_end = min(m[0] for m in markers)
header = s[:header_end]

def sec(prefix):
    for k, v in sections.items():
        if k.startswith('// =' + '=' * 0) and prefix in k:
            return v
    for k, v in sections.items():
        if prefix in k:
            return v
    raise KeyError(prefix)

sec_types      = sec('类型定义')
sec_public     = sec('C 端公开') + sec('R3 作品聚合') + sec('item 化读路径')
sec_admin      = sec('后台管理') + sec('标签系统') + sec('资源审查队列') + sec('夸克管理端转存') + sec('Excel 导入')
sec_jobs       = sec('链接健康检测') + sec('文件树刷新') + sec('TMDB 批量匹配') + sec('手动匹配') + sec('条目批量 TMDB 刮削')
sec_report     = sec('侵权投诉')
sec_itemmanage = sec('条目管理（share_item')

domains = {
    'public.ts': sec_public,
    'admin.ts': sec_admin,
    'jobs.ts': sec_jobs,
    'report.ts': sec_report,
    'itemManage.ts': sec_itemmanage,
}

# ---- 抽取全部导出类型到 types.ts ----
type_names = []  # (name, decl) 保持原顺序
type_decl_pat = re.compile(r'^export (interface|type) (\w+)', re.M)
bodies = sec_types + ''.join(domains.values())
# 收集全部导出类型名
all_type_names = set(type_decl_pat.findall('')) # placeholder
name_order = []
for m in re.finditer(r'^export (?:interface|type) (\w+)[^\n]*\n', bodies, re.M):
    name = m.group(1)
    if name not in name_order:
        name_order.append(name)

def extract_types(text):
    """从 text 中移除 export interface/type 声明块（到下一个顶层 export 或块结束）。"""
    out = []
    idx = 0
    removed = []
    pat = re.compile(r'^export (interface|type) (\w+)', re.M)
    for m in pat.finditer(text):
        pass
    # 逐块处理：找到每个 export interface/type，向后扫描到声明结束（大括号配平或分号）
    lines = text.split('\n')
    result = []
    i = 0
    cur_name = None
    while i < len(lines):
        line = lines[i]
        m = re.match(r'^export (interface|type) (\w+)', line)
        if m:
            decl = [line]
            if m.group(1) == 'interface':
                depth = line.count('{') - line.count('}')
                i += 1
                while i < len(lines) and depth > 0:
                    depth += lines[i].count('{') - lines[i].count('}')
                    decl.append(lines[i])
                    i += 1
            else:
                # type X = ...; 可能多行（括号配平）或单行分号
                depth = line.count('(') - line.count(')') + line.count('{') - line.count('}') + line.count('[') - line.count(']')
                ended = line.rstrip().endswith(';')
                i += 1
                while i < len(lines) and (depth > 0 or not ended):
                    nl = lines[i]
                    depth += nl.count('(') - nl.count(')') + nl.count('{') - nl.count('}') + nl.count('[') - nl.count(']')
                    decl.append(nl)
                    if nl.rstrip().endswith(';'):
                        ended = True
                    i += 1
            removed.append('\n'.join(decl))
            result.append('@@TYPE%d@@' % (len(removed) - 1))
            continue
        result.append(line)
        i += 1
    return '\n'.join(result), removed

types_from_sec, t0 = extract_types(sec_types)
types_bodies = {}
all_removed = list(t0)
for name, body in domains.items():
    nb, removed = extract_types(body)
    types_bodies[name] = nb
    all_removed.extend(removed)

types_file = header + '\n// ============ 类型定义（全模块共享，2026-10-22 拆分自 index.ts） ============\n' + sec_types
for d in all_removed:
    types_file += '\n' + d + '\n'

# 每个 domain 文件中用到的类型名（扫词边界）
def used_types(body):
    used = []
    for name in name_order:
        if re.search(r'\b' + name + r'\b', body):
            used.append(name)
    return used

HEADER_IMPORTS = '''import { reqResolve } from "@pkg/utils";
import type { ReqResolveResult, ResponseChain } from "@pkg/utils";
import type { SearchableMetaSource, TmdbMetaSource } from "@pkg/config";
import request from "@/api/request";
import type {
  RequestPagination,
  ResponseBody,
  PaginationData,
} from "@/api/request";
'''

os.makedirs('api/share', exist_ok=True)
io.open('api/share/types.ts', 'w', encoding='utf-8', newline='').write(types_file)

for fname, body in types_bodies.items():
    ut = used_types(body)
    imp = ('import type {\n  ' + ',\n  '.join(ut) + ',\n} from "./types";\n') if ut else ''
    content = ('/**\n * Share API — ' + fname + '（2026-10-22 拆分自 index.ts，调用方经 index.ts re-export 零改动）\n */\n'
               + HEADER_IMPORTS + imp + body)
    io.open('api/share/' + fname, 'w', encoding='utf-8', newline='').write(content)

index_new = '''/**
 * Share API 客户端（域拆分入口）
 *
 * 2026-10-22 由单文件 1255 行拆分为域文件；本文件仅 re-export，
 * 调用方 import 路径（@/api/share）零改动。
 */

export * from "./types";
export * from "./public";
export * from "./admin";
export * from "./jobs";
export * from "./report";
export * from "./itemManage";
'''
io.open(SRC, 'w', encoding='utf-8', newline='').write(index_new)

# ---- 校验：导出名集合一致 ----
before = set(re.findall(r'^export (?:const|function|async function|interface|type) (\w+)', bodies, re.M))
# bodies 已剔除类型；重新从原文收集
orig = s
before = set(re.findall(r'^export (?:const|async function|function|interface|type) (\w+)', orig, re.M))
after_files = io.open('api/share/types.ts', encoding='utf-8').read() + ''.join(
    io.open('api/share/' + f, encoding='utf-8').read() for f in domains)
after = set(re.findall(r'^export (?:const|async function|function|interface|type) (\w+)', after_files, re.M))
print('before', len(before), 'after', len(after))
print('missing', before - after)
print('extra', after - before)
